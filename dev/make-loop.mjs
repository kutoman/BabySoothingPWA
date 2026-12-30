#!/usr/bin/env node
/*
 * Shush – Loop-Schneider (Node 18+, keine npm-Abhängigkeiten, braucht ffmpeg/ffprobe)
 *
 * Macht aus einer langen, „eigentlich schon schleifenden“ Audiodatei einen
 * kurzen, nahtlos loopenden MP3-Ausschnitt für Shush.
 *
 *   node dev/make-loop.mjs <input> [Optionen]
 *
 * Ablauf:
 *   1. Analysiert die Datei (ffmpeg → Mono-PCM 11.025 kHz).
 *   2. Sucht automatisch die Loop-Länge im Bereich --min…--max, bei der der
 *      Klang am Loop-Ende möglichst exakt dem Klang am Loop-Anfang entspricht
 *      (grobe RMS-Hüllkurven-Korrelation, danachsample-genaues Feintuning per
 *      Wellenform-Korrelation). Bei Rausch-/Ambient-Material ist das Ergebnis
 *      praktisch beliebig, aber trotzdem optimal.
 *   3. Baut den Loop mit einem Equal-Power-Crossfade (bzw. linear, wenn die
 *      Wellen am Stoß ohnehin phasengleich sind) über die Nahtstelle:
 *        Ausgabe = [Tail (nach Loop-Ende) × ausblenden + Kopf × einblenden]
 *                  + [Rest des Loops unverändert]
 *      Dadurch ist der Übergang am Loop-Punkt (Dateiende → Dateianfang)
 *      wellenform-kontinuierlich und ohne Klick.
 *   4. Kodiert klein als MP3 (Mono, 96 kbit/s, Loudness-Ziel −20 LUFS).
 *
 * Beispiele:
 *   node dev/make-loop.mjs dev/input/regen.mp3
 *   node dev/make-loop.mjs dev/input/regen.wav --length 45 --start 1:30 -o assets/tracks/regen.mp3
 *   node dev/make-loop.mjs dev/input/shh.flac --min 30 --max 60 --stereo --dry-run
 */

import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';

const ANALYSIS_RATE = 11025; // Mono-Analyseraster für die Wellenform-Korrelation
const ENV_HOP = 110; // RMS-Hüllkurve: ein Wert pro ~10 ms
const SEARCH_STEP_SEC = 0.02; // Raster der groben Loop-Längen-Suche
const ENV_WINDOW_SEC = 6; // Vergleichsfenster der Hüllkurven-Suche
const REFINE_RANGE_SEC = 0.1; // Feintuning-Fenster (±) um jeden Kandidaten
const REFINE_WINDOW_SEC = 0.2; // Wellenform-Fenster fürs Feintuning
const EVAL_WINDOW_SEC = 2.0; // Wellenform-Fenster für die Endbewertung
const TOP_CANDIDATES = 8;

const DEFAULTS = { min: 30, max: 60, lufs: -20, rate: 44100 };

const HELP = `Shush – Loop-Schneider

Macht aus einer langen Audiodatei einen kurzen, nahtlos loopenden MP3-Ausschnitt.

Aufruf:
  node dev/make-loop.mjs <input> [Optionen]

Optionen:
  -o, --out <datei>        Ausgabe-MP3 (Standard: <input>.loop.mp3 neben der Eingabe)
  -l, --length <sek>       Feste Loop-Länge; schaltet die automatische Suche ab
      --min <sek>          Kleinste Loop-Länge der automatischen Suche (Standard 30)
      --max <sek>          Größte Loop-Länge der automatischen Suche (Standard 60)
      --start <sek|auto>   Startstelle im Quellmaterial (Standard: auto, ca. 10 % der Datei)
  -x, --crossfade <sek>    Crossfade-Länge an der Naht (Standard: auto – ca. 2 s bei
                           Rausch-/Ambient-Material, ca. 0,5 s bei gefundenem Muster)
      --curve <auto|equal|linear>
                           Lautstärkeverlauf im Crossfade (Standard: auto – equal-power
                           bei unkorreliertem Material, linear bei phasengleichem)
      --mono               Ausgabe mono (Standard)
      --stereo             Ausgabe stereo
      --bitrate <kbps>     MP3-Bitrate (Standard: 96 mono / 128 stereo)
      --lufs <wert|off>    Loudness-Ziel in LUFS (Standard −20; "off" = keine Normalisierung)
      --rate <hz>          Ausgabe-Samplerate (Standard 44100)
      --title <text>       Titel für den tracks.json-Hinweis (Standard: aus Dateiname)
      --id <slug>          ID für den tracks.json-Hinweis (Standard: aus Dateiname)
      --dry-run            Nur analysieren und den Plan ausgeben, nichts schreiben
  -h, --help               Diese Hilfe

Zeiten: Sekunden ("42", "12.5") oder "mm:ss" ("1:30").
`;

// ---------------------------------------------------------------------------
// Hilfsfunktionen
// ---------------------------------------------------------------------------
function die(message) {
  console.error(`Fehler: ${message}`);
  process.exit(1);
}

function warn(message) {
  console.warn(`Hinweis: ${message}`);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function fmt(value, digits = 2) {
  return value.toFixed(digits).replace('.', ',');
}

function formatDuration(seconds) {
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatPosition(seconds) {
  const m = Math.floor(seconds / 60);
  const rest = (seconds - m * 60).toFixed(1).replace('.', ',');
  return `${m}:${rest.padStart(4, '0')}`;
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1048576).toFixed(2).replace('.', ',')} MB`;
}

function parseTime(value, option) {
  const text = String(value).trim();
  let seconds;
  if (/^\d+:\d{1,2}(\.\d+)?$/.test(text)) {
    const [minutes, secs] = text.split(':');
    seconds = Number(minutes) * 60 + Number(secs);
  } else {
    seconds = Number(text);
  }
  if (!Number.isFinite(seconds) || seconds < 0) {
    die(`Ungültiger Zeitwert für ${option}: "${value}" (Sekunden oder mm:ss).`);
  }
  return seconds;
}

function defaultOutputPath(inputPath) {
  const dir = dirname(inputPath);
  const base = basename(inputPath, extname(inputPath));
  return join(dir, `${base}.loop.mp3`);
}

function slugify(text) {
  return (
    String(text)
      .replace(/ß/g, 'ss')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'track'
  );
}

function titleFromName(name) {
  const cleaned = String(name).replace(/\.loop$/i, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Klang';
  return cleaned.replace(/(^|\s)(\S)/g, (match, space, char) => space + char.toUpperCase());
}

// ---------------------------------------------------------------------------
// Argumente
// ---------------------------------------------------------------------------
function parseArgs(argv) {
  const opts = {
    input: null,
    out: null,
    length: null,
    min: DEFAULTS.min,
    max: DEFAULTS.max,
    start: null,
    crossfade: null,
    curve: 'auto',
    channels: 1,
    bitrate: null,
    lufs: DEFAULTS.lufs,
    rate: DEFAULTS.rate,
    title: null,
    id: null,
    dryRun: false,
    help: false,
    minSet: false,
    maxSet: false,
  };
  const positional = [];

  for (let i = 0; i < argv.length; i += 1) {
    const raw = argv[i];
    if (raw === '--') {
      positional.push(...argv.slice(i + 1));
      break;
    }
    if (!raw.startsWith('-') || raw === '-') {
      positional.push(raw);
      continue;
    }
    let name = raw;
    let inline;
    if (raw.startsWith('--') && raw.includes('=')) {
      const eq = raw.indexOf('=');
      name = raw.slice(0, eq);
      inline = raw.slice(eq + 1);
    }
    const take = () => {
      if (inline !== undefined) {
        const value = inline;
        inline = undefined;
        return value;
      }
      const value = argv[i + 1];
      if (value === undefined) die(`Wert fehlt für ${name}`);
      i += 1;
      return value;
    };
    switch (name) {
      case '-h':
      case '--help':
        opts.help = true;
        break;
      case '-o':
      case '--out':
        opts.out = take();
        break;
      case '-l':
      case '--length':
        opts.length = parseTime(take(), '--length');
        break;
      case '--min':
        opts.min = parseTime(take(), '--min');
        opts.minSet = true;
        break;
      case '--max':
        opts.max = parseTime(take(), '--max');
        opts.maxSet = true;
        break;
      case '--start': {
        const value = take();
        opts.start = value.toLowerCase() === 'auto' ? null : parseTime(value, '--start');
        break;
      }
      case '-x':
      case '--crossfade': {
        const value = take();
        opts.crossfade = value.toLowerCase() === 'auto' ? null : parseTime(value, '--crossfade');
        break;
      }
      case '--curve': {
        const value = take().toLowerCase();
        if (!['auto', 'equal', 'linear'].includes(value)) die('--curve muss auto, equal oder linear sein.');
        opts.curve = value;
        break;
      }
      case '--mono':
        opts.channels = 1;
        break;
      case '--stereo':
        opts.channels = 2;
        break;
      case '--bitrate': {
        const value = Number(take());
        if (!Number.isInteger(value) || value < 32 || value > 320) {
          die('--bitrate muss eine ganze Zahl zwischen 32 und 320 sein (kbit/s).');
        }
        opts.bitrate = value;
        break;
      }
      case '--lufs': {
        const value = take().toLowerCase();
        if (value === 'off') {
          opts.lufs = null;
          break;
        }
        const target = Number(value);
        if (!Number.isFinite(target) || target < -40 || target > -5) {
          die('--lufs muss zwischen -40 und -5 liegen oder "off" sein.');
        }
        opts.lufs = target;
        break;
      }
      case '--rate': {
        const value = Number(take());
        if (!Number.isInteger(value) || value < 8000 || value > 96000) {
          die('--rate muss eine ganze Sample-Rate zwischen 8000 und 96000 sein.');
        }
        opts.rate = value;
        break;
      }
      case '--title':
        opts.title = take();
        break;
      case '--id':
        opts.id = take();
        break;
      case '--dry-run':
        opts.dryRun = true;
        break;
      default:
        die(`Unbekannte Option: ${raw}\nHilfe: node dev/make-loop.mjs --help`);
    }
  }

  if (opts.help) return opts;
  if (positional.length === 0) die('Keine Eingabedatei angegeben.\nHilfe: node dev/make-loop.mjs --help');
  if (positional.length > 1) die('Nur eine Eingabedatei erlaubt.');
  opts.input = positional[0];

  if (opts.length !== null) {
    if (!(opts.length >= 1)) die('--length muss mindestens 1 Sekunde sein.');
    if (opts.minSet || opts.maxSet) warn('--min/--max werden ignoriert, weil --length gesetzt ist.');
  } else {
    if (!(opts.min > 0)) die('--min muss größer als 0 sein.');
    if (opts.max < opts.min) die('--max muss größer oder gleich --min sein.');
    if (opts.max - opts.min < 0.5) die('Der Suchbereich --min bis --max muss mindestens 0,5 s breit sein.');
  }
  if (opts.crossfade !== null && !(opts.crossfade > 0)) die('--crossfade muss größer als 0 sein.');
  if (opts.start !== null && opts.start < 0) die('--start darf nicht negativ sein.');
  return opts;
}

// ---------------------------------------------------------------------------
// ffmpeg / ffprobe
// ---------------------------------------------------------------------------
function requireTools() {
  for (const tool of ['ffmpeg', 'ffprobe']) {
    const res = spawnSync(tool, ['-version'], { stdio: 'ignore' });
    if (res.error) die(`${tool} wurde nicht gefunden – bitte installieren und in den PATH legen.`);
    if (res.status !== 0) die(`${tool} -version ist fehlgeschlagen.`);
  }
}

function ffmpeg(args, what) {
  const res = spawnSync('ffmpeg', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (res.error) die(`ffmpeg konnte nicht gestartet werden: ${res.error.message}`);
  if (res.status !== 0) {
    const details = (res.stderr || '').trim().split(/\r?\n/).slice(-3).join(' | ');
    die(`${what} fehlgeschlagen${details ? `: ${details}` : ''}`);
  }
  return res;
}

function probe(filePath) {
  const res = spawnSync(
    'ffprobe',
    ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', '-select_streams', 'a:0', filePath],
    { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }
  );
  if (res.error || res.status !== 0) {
    die(`ffprobe konnte "${filePath}" nicht lesen: ${(res.stderr || res.error?.message || '').trim()}`);
  }
  let parsed;
  try {
    parsed = JSON.parse(res.stdout);
  } catch {
    die('ffprobe-Ausgabe konnte nicht gelesen werden.');
  }
  const stream = parsed.streams && parsed.streams[0];
  if (!stream) die(`Keine Audiospur in "${filePath}" gefunden.`);
  const duration = parseFloat(parsed.format?.duration ?? stream.duration ?? 'NaN');
  if (!Number.isFinite(duration) || duration <= 0) {
    die(`Dauer von "${filePath}" konnte nicht ermittelt werden.`);
  }
  return {
    duration,
    sampleRate: Number(stream.sample_rate) || null,
    channels: Number(stream.channels) || null,
    codec: stream.codec_name || '?',
    format: parsed.format?.format_name || '?',
  };
}

// ---------------------------------------------------------------------------
// Analyse (Mono, 11.025 kHz)
// ---------------------------------------------------------------------------
function decodeAnalysis(inputPath, tmpDir) {
  const rawPath = join(tmpDir, 'analysis.s16le');
  ffmpeg(
    [
      '-v', 'error', '-nostdin', '-y',
      '-i', inputPath,
      '-vn', '-map', '0:a:0',
      '-ac', '1', '-ar', String(ANALYSIS_RATE),
      '-f', 's16le', '-acodec', 'pcm_s16le',
      rawPath,
    ],
    'Analyse-Dekodierung'
  );
  const buffer = readFileSync(rawPath);
  rmSync(rawPath, { force: true });
  const count = Math.floor(buffer.length / 2);
  const pcm = new Float32Array(count);
  for (let i = 0; i < count; i += 1) pcm[i] = buffer.readInt16LE(i * 2) / 32768;
  return pcm;
}

function rmsEnvelope(pcm) {
  const frames = Math.floor(pcm.length / ENV_HOP);
  const env = new Float32Array(frames);
  for (let f = 0; f < frames; f += 1) {
    const start = f * ENV_HOP;
    let sum = 0;
    for (let i = 0; i < ENV_HOP; i += 1) {
      const v = pcm[start + i];
      sum += v * v;
    }
    env[f] = Math.sqrt(sum / ENV_HOP);
  }
  return { env, fps: ANALYSIS_RATE / ENV_HOP };
}

function pearsonFromSums(n, sa, sb, saa, sbb, sab) {
  const va = saa - (sa * sa) / n;
  const vb = sbb - (sb * sb) / n;
  if (va <= 1e-12 || vb <= 1e-12) return 0;
  const r = (sab - (sa * sb) / n) / Math.sqrt(va * vb);
  return clamp(r, -1, 1);
}

function pearson(a, aStart, b, bStart, len) {
  let sa = 0;
  let sb = 0;
  let saa = 0;
  let sbb = 0;
  let sab = 0;
  for (let i = 0; i < len; i += 1) {
    const x = a[aStart + i];
    const y = b[bStart + i];
    sa += x;
    sb += y;
    saa += x * x;
    sbb += y * y;
    sab += x * y;
  }
  return pearsonFromSums(len, sa, sb, saa, sbb, sab);
}

// Grobe Suche über die RMS-Hüllkurve: findet periodische Strukturen (Wellen,
// Beats, Melodien) zuverlässig, bevor auf Sample-Ebene verfeinert wird.
function coarseSearch(env, fps, startSec, minLen, maxLen) {
  const startFrame = Math.round(startSec * fps);
  const windowFrames = Math.round(ENV_WINDOW_SEC * fps);
  const minAvail = Math.round(1.5 * fps);
  const found = [];

  for (let len = minLen; len <= maxLen + 1e-9; len += SEARCH_STEP_SEC) {
    const lagFrames = Math.round(len * fps);
    const avail = env.length - (startFrame + lagFrames);
    if (avail < minAvail) break;
    const win = Math.min(windowFrames, avail);
    if (win < Math.round(0.75 * fps)) break;
    const r = pearson(env, startFrame, env, startFrame + lagFrames, win);
    found.push({ length: len, r });
  }

  found.sort((a, b) => b.r - a.r);
  const picked = [];
  for (const candidate of found) {
    if (picked.length >= TOP_CANDIDATES) break;
    if (picked.every((p) => Math.abs(p.length - candidate.length) > 0.12)) picked.push(candidate);
  }
  return picked;
}

// Sample-genaues Feintuning: maximiert die Wellenform-Korrelation im Bereich
// approxLag ± REFINE_RANGE_SEC.
function refineLag(pcm, startSample, approxLag) {
  const search = Math.round(REFINE_RANGE_SEC * ANALYSIS_RATE);
  let win = Math.round(REFINE_WINDOW_SEC * ANALYSIS_RATE);
  let lo = Math.max(1, approxLag - search);
  let hi = Math.min(approxLag + search, pcm.length - startSample - 64);
  if (hi < lo) return null;
  win = Math.min(win, pcm.length - startSample - hi);
  if (win < 64) return null;
  // A-Fenster liegt fest bei startSample; seine Statistik ist konstant.
  let sa = 0;
  let saa = 0;
  for (let i = 0; i < win; i += 1) {
    const x = pcm[startSample + i];
    sa += x;
    saa += x * x;
  }
  let bestLag = approxLag;
  let bestR = -Infinity;
  for (let lag = lo; lag <= hi; lag += 1) {
    let sb = 0;
    let sbb = 0;
    let sab = 0;
    const base = startSample + lag;
    for (let i = 0; i < win; i += 1) {
      const y = pcm[base + i];
      sb += y;
      sbb += y * y;
      sab += pcm[startSample + i] * y;
    }
    const r = pearsonFromSums(win, sa, sb, saa, sbb, sab);
    if (r > bestR) {
      bestR = r;
      bestLag = lag;
    }
  }
  return { lag: bestLag, r: bestR };
}

function evalLag(pcm, startSample, lag, windowSec = EVAL_WINDOW_SEC) {
  const avail = pcm.length - startSample - lag;
  const win = Math.min(Math.round(windowSec * ANALYSIS_RATE), avail);
  if (win < 256) return 0;
  return pearson(pcm, startSample, pcm, startSample + lag, win);
}

// ---------------------------------------------------------------------------
// Plan bestimmen
// ---------------------------------------------------------------------------
function analyze(opts, inputPath, info, tmpDir) {
  const duration = info.duration;
  const fixedLength = opts.length;
  const targetMin = fixedLength ?? opts.min;
  const targetMax = fixedLength ?? opts.max;
  const reserveTail = opts.crossfade ?? 2.5;

  // Startstelle
  let start = opts.start;
  if (start === null) {
    const preferred = duration * 0.1;
    const maxStart = duration - (targetMin + Math.min(reserveTail, Math.max(0.5, targetMin / 3)) + 0.05);
    start = Math.max(0, Math.min(preferred, maxStart));
  }
  if (start >= duration - 0.5) {
    die(`--start (${formatPosition(start)}) liegt zu nah am Dateiende (Dauer ${formatDuration(duration)}).`);
  }

  let searchMax = targetMax;
  if (fixedLength === null) {
    const maxFeasible = duration - start - 0.25;
    searchMax = Math.min(targetMax, maxFeasible);
    if (searchMax < targetMin + 0.01) {
      die(
        `Datei zu kurz für einen Loop von ${formatDuration(targetMin)}–${formatDuration(targetMax)} s ab Start ${formatPosition(start)} ` +
          `(Dauer ${formatDuration(duration)}, verfügbar ${fmt(Math.max(0, maxFeasible), 1)} s). ` +
          'Kleinere --min/--length verwenden oder früher starten (--start).'
      );
    }
  } else if (start + fixedLength + 0.02 > duration) {
    die(
      `--length ${fmt(fixedLength, 2)} s passt nicht: ab Start ${formatPosition(start)} stehen nur ` +
        `${fmt(Math.max(0, duration - start), 2)} s zur Verfügung (Dauer ${formatDuration(duration)}).`
    );
  }

  console.log(`Analysiere ${basename(inputPath)} (${formatDuration(duration)}) …`);
  const pcm = decodeAnalysis(inputPath, tmpDir);
  const { env, fps } = rmsEnvelope(pcm);
  const startSample = Math.round(start * ANALYSIS_RATE);

  let lagSamples;
  let rEnv = null;
  let candidateCount = 0;
  let snapped = false;

  if (fixedLength === null) {
    const candidates = coarseSearch(env, fps, start, targetMin, searchMax);
    candidateCount = candidates.length;
    if (candidates.length === 0) {
      die(
        `Zu wenig Material für die automatische Loop-Suche ab Start ${formatPosition(start)} ` +
          `(Dauer ${formatDuration(duration)}, Bereich ${formatDuration(targetMin)}–${formatDuration(searchMax)} s). ` +
          'Bitte --length fest vorgeben oder --start früher wählen.'
      );
    }
    let best = null;
    for (const candidate of candidates) {
      const approxLag = Math.round(candidate.length * ANALYSIS_RATE);
      const refined = refineLag(pcm, startSample, approxLag);
      if (!refined) continue;
      const rLong = evalLag(pcm, startSample, refined.lag);
      if (!best || rLong > best.rLong) {
        best = { lag: refined.lag, rLong, coarseLength: candidate.length, rEnv: candidate.r };
      }
    }
    if (!best) die('Kein gültiger Loop-Kandidat gefunden – bitte --length oder --start anpassen.');
    lagSamples = best.lag;
    rEnv = best.rEnv;
    snapped = true;
  } else {
    lagSamples = Math.round(fixedLength * ANALYSIS_RATE);
  }

  if (lagSamples <= 0 || startSample + lagSamples + 64 > pcm.length) {
    die('Der Loop würde über das Dateiende hinausragen – bitte --start/--length anpassen.');
  }

  const length = lagSamples / ANALYSIS_RATE;
  const rWave = snapped ? evalLag(pcm, startSample, lagSamples) : evalLag(pcm, startSample, lagSamples, 1.0);

  // Crossfade-Länge
  const analysisTail = (pcm.length - startSample - lagSamples) / ANALYSIS_RATE;
  const tailAvailable = Math.max(0, Math.min(duration - (start + length), analysisTail));
  let xfade = opts.crossfade ?? (rWave >= 0.5 ? 0.5 : 2.0);
  const maxXfade = Math.min(length / 3, tailAvailable - 0.01);
  if (maxXfade <= 0.02) {
    die(
      `Nach dem Loop-Ende fehlt Material für den Crossfade (nur ${fmt(Math.max(0, tailAvailable), 2)} s). ` +
        'Bitte --start früher wählen oder eine kürzere --length verwenden.'
    );
  }
  let xfadeClamped = false;
  if (xfade > maxXfade) {
    xfade = maxXfade;
    xfadeClamped = true;
  }

  // Korrelation der beiden Überlappungsstücke (Kopf vs. Material nach Loop-Ende)
  const overlapSamples = Math.min(Math.round(xfade * ANALYSIS_RATE), pcm.length - startSample - lagSamples);
  const rOverlap = overlapSamples > 64 ? pearson(pcm, startSample, pcm, startSample + lagSamples, overlapSamples) : 0;
  let curve = opts.curve;
  if (curve === 'auto') curve = rOverlap > 0.5 ? 'linear' : 'equal';

  return {
    start,
    length,
    lagSamples,
    xfade,
    xfadeClamped,
    curve,
    curveAuto: opts.curve === 'auto',
    rWave,
    rOverlap,
    rEnv,
    snapped,
    candidateCount,
    searchMax,
  };
}

// ---------------------------------------------------------------------------
// Loop bauen & kodieren
// ---------------------------------------------------------------------------
function render(opts, inputPath, outPath, plan, tmpDir) {
  const rate = opts.rate;
  const channels = opts.channels;
  const extractSec = plan.length + plan.xfade + 0.3;
  const rawPath = join(tmpDir, 'window.f32le');

  ffmpeg(
    [
      '-v', 'error', '-nostdin', '-y',
      '-ss', plan.start.toFixed(4),
      '-i', inputPath,
      '-t', extractSec.toFixed(4),
      '-vn', '-map', '0:a:0',
      '-ac', String(channels), '-ar', String(rate),
      '-f', 'f32le', '-acodec', 'pcm_f32le',
      rawPath,
    ],
    'Audio-Extraktion'
  );

  const raw = readFileSync(rawPath);
  rmSync(rawPath, { force: true });
  const samples = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  const framesAvail = Math.floor(samples.length / channels);
  const framesOut = Math.round(plan.length * rate);
  if (framesOut < rate * 0.5) die('Der Loop ist zu kurz (< 0,5 s).');

  let xFrames = Math.min(Math.round(plan.xfade * rate), framesOut, framesAvail - framesOut);
  if (xFrames < Math.round(0.01 * rate) || framesAvail < framesOut) {
    die(
      `Der Quelltext liefert zu wenig Material für den Crossfade (benötigt ${fmt(plan.length + plan.xfade, 2)} s, ` +
        `erhalten ${fmt(framesAvail / rate, 2)} s). Bitte --start früher oder kürzere --length wählen.`
    );
  }

  // Ausgabe = Crossfade(Tail → Kopf) + Rest des Loops.
  // Bei i = 0 ist die Mischung = Tail[0] = Quellmaterial direkt nach dem Loop-Ende,
  // bei i = xFrames ist sie = Kopf[xFrames] = Body[0]. Damit ist die Wellenform
  // an beiden Crossfade-Rändern und über den Loop-Punkt hinweg stetig.
  const out = new Float32Array(framesOut * channels);
  const { curve } = plan;
  for (let i = 0; i < xFrames; i += 1) {
    const t = (i + 0.5) / xFrames;
    let gIn;
    let gOut;
    if (curve === 'linear') {
      gIn = t;
      gOut = 1 - t;
    } else {
      gIn = Math.sin((t * Math.PI) / 2);
      gOut = Math.cos((t * Math.PI) / 2);
    }
    const o = i * channels;
    const tailIdx = (framesOut + i) * channels;
    for (let c = 0; c < channels; c += 1) {
      out[o + c] = samples[o + c] * gIn + samples[tailIdx + c] * gOut;
    }
  }
  out.set(samples.subarray(xFrames * channels, framesOut * channels), xFrames * channels);

  const mixPath = join(tmpDir, 'loop.f32le');
  writeFileSync(mixPath, Buffer.from(out.buffer, out.byteOffset, out.byteLength));

  mkdirSync(dirname(outPath), { recursive: true });
  const bitrate = opts.bitrate ?? (channels === 2 ? 128 : 96);
  const args = [
    '-v', 'error', '-nostdin', '-y',
    '-f', 'f32le', '-ar', String(rate), '-ac', String(channels), '-i', mixPath,
  ];
  if (opts.lufs !== null) args.push('-af', `loudnorm=I=${opts.lufs}:TP=-1.5:LRA=11`);
  args.push(
    '-ar', String(rate), '-ac', String(channels),
    '-c:a', 'libmp3lame', '-b:a', `${bitrate}k`,
    '-map_metadata', '-1', '-write_xing', '1',
    outPath
  );
  ffmpeg(args, 'MP3-Encoding');

  const size = statSync(outPath).size;
  const outInfo = probe(outPath);
  return {
    framesOut,
    xFrames,
    bitrate,
    channels,
    rate,
    bytes: size,
    duration: outInfo.duration,
  };
}

// ---------------------------------------------------------------------------
// Ausgabe
// ---------------------------------------------------------------------------
function describeCurve(curve) {
  return curve === 'linear' ? 'linear' : 'equal-power';
}

function printPlan(opts, info, plan, outPath) {
  const channels = info.channels ? `${info.channels} Kan.` : '';
  const rate = info.sampleRate ? `${info.sampleRate} Hz` : '';
  console.log(`Eingabe:  ${opts.input} (${info.codec}${rate ? `, ${rate}` : ''}${channels ? `, ${channels}` : ''}, ${formatDuration(info.duration)})`);
  if (plan.snapped) {
    console.log(
      `Suche:    ${formatDuration(opts.min)}–${formatDuration(plan.searchMax)} s, ${plan.candidateCount} Kandidaten, ` +
        `Wellenform-Feintuning (Hüllkurven-r=${fmt(plan.rEnv, 2)}, Wellenform-r=${fmt(plan.rWave, 2)})`
    );
  }
  console.log(
    `Plan:     Start ${formatPosition(plan.start)} · Loop ${fmt(plan.length, 2)} s (${plan.snapped ? 'automatisch gefunden' : 'fest vorgegeben'}) · ` +
      `Crossfade ${fmt(plan.xfade, 2)} s (${describeCurve(plan.curve)}${plan.curveAuto ? ', automatisch' : ''}) · ` +
      `Naht-Korrelation r=${fmt(plan.rOverlap, 2)}`
  );
  if (plan.xfadeClamped) {
    warn('Crossfade wurde gekürzt, weil nach dem Loop-Ende nicht genug Material für die gewünschte Länge ist.');
  }
  if (opts.dryRun) {
    console.log(`Ziel:     ${outPath}`);
  } else {
    console.log(`Ziel:     ${outPath}`);
  }
}

function printResult(opts, outPath, plan, result, elapsedMs) {
  const channelLabel = result.channels === 2 ? 'Stereo' : 'Mono';
  const lufsLabel = opts.lufs === null ? 'keine Loudness-Normalisierung' : `Loudness-Ziel ${opts.lufs} LUFS`;
  console.log(
    `Ausgabe:  ${channelLabel} · ${result.rate} Hz · ${result.bitrate} kbit/s · ${fmt(result.duration, 2)} s · ` +
      `${formatBytes(result.bytes)} · ${lufsLabel}`
  );
  console.log(`Fertig in ${fmt(elapsedMs / 1000, 1)} s.`);

  const outBase = basename(outPath, extname(outPath));
  const hintBase = outBase.replace(/\.loop$/i, '');
  const id = opts.id ? slugify(opts.id) : slugify(hintBase);
  const title = opts.title ?? titleFromName(hintBase);
  console.log('');
  console.log('Tipp: Datei in den Ordner assets/tracks/ legen und in tracks.json ergänzen:');
  console.log(
    `  { "id": "${id}", "title": "${title.replace(/"/g, '\\"')}", "file": "assets/tracks/${basename(outPath)}", ` +
      `"image": "assets/tracks/cards/${id}.svg", "accent": "#9be3d0" }`
  );
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(HELP);
    return;
  }
  requireTools();

  const inputPath = resolve(opts.input);
  if (!existsSync(inputPath) || !statSync(inputPath).isFile()) {
    die(`Eingabedatei nicht gefunden: ${opts.input}`);
  }
  const outPath = opts.out ? resolve(opts.out) : defaultOutputPath(inputPath);
  if (outPath === inputPath) die('Ausgabedatei darf nicht dieselbe Datei wie die Eingabe sein.');

  const startedAt = Date.now();
  const info = probe(inputPath);
  if (info.duration < 1.5) die('Die Eingabedatei ist zu kurz (mindestens ~1,5 s nötig).');

  const tmpDir = mkdtempSync(join(tmpdir(), 'shush-loop-'));
  try {
    const plan = analyze(opts, inputPath, info, tmpDir);
    printPlan(opts, info, plan, outPath);
    if (opts.dryRun) {
      console.log('\nDry-Run – es wurde nichts geschrieben.');
      return;
    }
    const result = render(opts, inputPath, outPath, plan, tmpDir);
    printResult(opts, outPath, plan, result, Date.now() - startedAt);
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

main();
