#!/usr/bin/env node
/*
 * Shush – Projektprüfung (Node 18+, keine Abhängigkeiten)
 *
 *   node dev/check.mjs
 *
 * Prüft:
 *   - Pflichtdateien der App
 *   - tracks.json: Aufbau, doppelte IDs, vorhandene MP3s/Bilder, Größen
 *   - sw.js: alle SHELL_ASSETS existieren, Cache-Namen stimmen mit app.js überein
 *   - manifest.webmanifest: Icons vorhanden und mit korrekten PNG-Maßen
 *
 * Exit-Code 0 = alles in Ordnung, 1 = mindestens ein Fehler.
 */

import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
let errors = 0;
let warnings = 0;

const ok = (message) => console.log(`  [OK]     ${message}`);
const info = (message) => console.log(`  [INFO]   ${message}`);
const warn = (message) => {
  warnings += 1;
  console.log(`  [WARN]   ${message}`);
};
const fail = (message) => {
  errors += 1;
  console.log(`  [FEHLER] ${message}`);
};
const readText = (relativePath) => readFileSync(join(ROOT, relativePath), 'utf8');
const isFile = (relativePath) => {
  try {
    return statSync(join(ROOT, relativePath)).isFile();
  } catch {
    return false;
  }
};
const formatBytes = (bytes) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1048576).toFixed(2).replace('.', ',')} MB`;
};
const formatKiB = (bytes) => `${Math.max(1, Math.round(bytes / 1024))} KB`;

function pngSize(filePath) {
  try {
    const buffer = readFileSync(filePath);
    if (buffer.length < 24) return null;
    if (buffer.toString('latin1', 1, 4) !== 'PNG') return null;
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  } catch {
    return null;
  }
}

function section(title, fn) {
  console.log(`\n${title}`);
  fn();
}

// ---------------------------------------------------------------------------
// 1. Pflichtdateien
// ---------------------------------------------------------------------------
section('App-Dateien', () => {
  const required = [
    'index.html',
    'styles.css',
    'app.js',
    'sw.js',
    'manifest.webmanifest',
    'tracks.json',
    'icons/icon.svg',
    'icons/apple-touch-icon.png',
  ];
  for (const file of required) {
    if (isFile(file)) ok(file);
    else fail(`${file} fehlt`);
  }
});

// ---------------------------------------------------------------------------
// 2. tracks.json
// ---------------------------------------------------------------------------
let trackCount = 0;
let mp3Bytes = 0;

section('tracks.json', () => {
  let data;
  try {
    data = JSON.parse(readText('tracks.json'));
  } catch (error) {
    fail(`tracks.json ist kein gültiges JSON: ${error.message}`);
    return;
  }
  if (!Array.isArray(data)) {
    fail('tracks.json muss ein JSON-Array sein (z. B. [ { "id": ... } ])');
    return;
  }
  if (data.length === 0) {
    warn('tracks.json enthält keine Titel – die App zeigt den leeren Zustand.');
    return;
  }

  const seenIds = new Set();
  const audioExt = new Set(['.mp3', '.m4a', '.ogg', '.wav', '.flac']);
  const imageExt = new Set(['.svg', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif']);

  data.forEach((item, index) => {
    const label = `Eintrag ${index + 1}${item && item.id ? ` ("${item.id}")` : ''}`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      fail(`${label}: muss ein Objekt sein`);
      return;
    }

    const id = typeof item.id === 'string' ? item.id.trim() : '';
    const title = typeof item.title === 'string' ? item.title.trim() : '';
    const file = typeof item.file === 'string' ? item.file.trim() : '';
    const image = typeof item.image === 'string' ? item.image.trim() : '';
    const accent = typeof item.accent === 'string' ? item.accent.trim() : '';

    if (!id) fail(`${label}: "id" fehlt`);
    else if (seenIds.has(id)) fail(`${label}: doppelte "id" (${id})`);
    else seenIds.add(id);

    if (!title) fail(`${label}: "title" fehlt`);
    if (!file) {
      fail(`${label}: "file" fehlt`);
    } else if (!/^[a-z][a-z0-9+.-]*:/i.test(file) && !isFile(file)) {
      fail(`${label}: Audiodatei nicht gefunden: ${file}`);
    } else if (!audioExt.has(extname(file).toLowerCase())) {
      warn(`${label}: unbekannter Audio-Typ "${extname(file)}" (MP3 empfohlen)`);
    } else if (isFile(file)) {
      const size = statSync(join(ROOT, file)).size;
      mp3Bytes += size;
      if (size === 0) fail(`${label}: Audiodatei ist leer: ${file}`);
      else if (size > 3 * 1048576) {
        warn(`${label}: ${file} ist ${formatBytes(size)} groß – für Offline-Speicher sind kleine Dateien besser`);
      } else {
        ok(`${label}: ${title} → ${file} (${formatKiB(size)})`);
      }
    }

    if (image) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(image)) {
        // Externe Bild-URLs werden nicht offline gespeichert.
        warn(`${label}: externes Bild wird nicht offline gespeichert: ${image}`);
      } else if (!isFile(image)) {
        warn(`${label}: Bild nicht gefunden: ${image} (Karte nutzt den Farbverlauf-Fallback)`);
      } else if (!imageExt.has(extname(image).toLowerCase())) {
        warn(`${label}: unbekannter Bild-Typ "${extname(image)}"`);
      }
    } else {
      warn(`${label}: kein "image" gesetzt – Karte zeigt den Farbverlauf-Fallback`);
    }

    if (accent && !/^#[0-9a-f]{3,8}$/i.test(accent)) {
      warn(`${label}: "accent" ist keine Hex-Farbe (${accent}) – Standardfarbe wird verwendet`);
    }
  });

  trackCount = data.length;
  info(`${data.length} Titel, Audiodateien zusammen ${formatBytes(mp3Bytes)}`);
});

// ---------------------------------------------------------------------------
// 3. sw.js: Shell-Assets & Cache-Namen
// ---------------------------------------------------------------------------
section('sw.js', () => {
  let swText;
  try {
    swText = readText('sw.js');
  } catch {
    fail('sw.js nicht lesbar');
    return;
  }

  const shellMatch = /const SHELL_ASSETS = \[([\s\S]*?)\];/.exec(swText);
  if (!shellMatch) {
    fail('SHELL_ASSETS in sw.js nicht gefunden');
  } else {
    const assets = [...shellMatch[1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]);
    let missing = 0;
    for (const asset of assets) {
      if (asset === './' || asset === '.') continue;
      const relative = asset.replace(/^\.\//, '');
      if (!isFile(relative)) {
        missing += 1;
        fail(`SHELL_ASSETS: ${asset} existiert nicht`);
      }
    }
    if (!missing) ok(`SHELL_ASSETS: ${assets.length} Einträge, alle vorhanden`);
  }

  const cacheConst = (text, name) => {
    const match = new RegExp(`const ${name} = ['"]([^'"]+)['"]`).exec(text);
    return match ? match[1] : null;
  };
  let appText = '';
  try {
    appText = readText('app.js');
  } catch {
    /* oben bereits gemeldet */
  }
  for (const name of ['AUDIO_CACHE', 'IMAGE_CACHE', 'DATA_CACHE']) {
    const swValue = cacheConst(swText, name);
    const appValue = cacheConst(appText, name);
    if (!swValue) {
      fail(`sw.js: ${name} nicht gefunden`);
    } else if (appValue && swValue !== appValue) {
      fail(`${name}: sw.js ("${swValue}") und app.js ("${appValue}") stimmen nicht überein`);
    } else if (appValue) {
      ok(`${name}: "${swValue}" (sw.js und app.js gleich)`);
    }
  }

  const versionMatch = /const VERSION = ['"]([^'"]+)['"]/.exec(swText);
  if (versionMatch) {
    const shellVersion = versionMatch[1];
    let labelVersion = null;
    try {
      const labelMatch = /id="appVersion"[^>]*>([^<]+)</.exec(readText('index.html'));
      labelVersion = labelMatch ? labelMatch[1].trim() : null;
    } catch {
      /* index.html oben bereits gemeldet */
    }
    if (!labelVersion) {
      fail(`Versionslabel in index.html (#appVersion) fehlt (sw.js VERSION = ${shellVersion})`);
    } else if (labelVersion !== shellVersion) {
      fail(`Version passt nicht: sw.js VERSION = ${shellVersion}, index.html #appVersion = ${labelVersion}`);
    } else {
      ok(`Version: ${shellVersion} (sw.js und Header-Label in index.html gleich)`);
    }
  }
});

// ---------------------------------------------------------------------------
// 4. manifest.webmanifest & Icons
// ---------------------------------------------------------------------------
section('manifest.webmanifest', () => {
  let manifest;
  try {
    manifest = JSON.parse(readText('manifest.webmanifest'));
  } catch (error) {
    fail(`manifest.webmanifest ist kein gültiges JSON: ${error.message}`);
    return;
  }

  if (!manifest.name) fail('manifest: "name" fehlt');
  if (!manifest.short_name) fail('manifest: "short_name" fehlt');
  if (manifest.display !== 'standalone') warn('manifest: "display" ist nicht "standalone"');
  if (!manifest.start_url) fail('manifest: "start_url" fehlt');

  const icons = Array.isArray(manifest.icons) ? manifest.icons : [];
  if (!icons.length) fail('manifest: keine Icons eingetragen');
  let hasMaskable = false;
  for (const icon of icons) {
    const src = typeof icon.src === 'string' ? icon.src.replace(/^\.\//, '') : '';
    if (!src) {
      fail('manifest: Icon ohne "src"');
      continue;
    }
    if (icon.purpose === 'maskable') hasMaskable = true;
    if (!isFile(src)) {
      fail(`manifest: Icon fehlt: ${icon.src}`);
      continue;
    }
    const expected = /^(\d+)x(\d+)$/.exec(icon.sizes || '');
    if (expected && src.toLowerCase().endsWith('.png')) {
      const actual = pngSize(join(ROOT, src));
      if (!actual) {
        fail(`manifest: ${src} ist keine gültige PNG-Datei`);
      } else if (actual.width !== Number(expected[1]) || actual.height !== Number(expected[2])) {
        fail(`manifest: ${src} ist ${actual.width}×${actual.height}, angegeben ist ${icon.sizes}`);
      } else {
        ok(`${src} (${icon.sizes}${icon.purpose ? `, ${icon.purpose}` : ''})`);
      }
    } else {
      ok(src);
    }
  }
  if (icons.length && !hasMaskable) warn('manifest: kein Icon mit purpose "maskable"');
});

// ---------------------------------------------------------------------------
// Zusammenfassung
// ---------------------------------------------------------------------------
console.log('');
if (trackCount > 0) {
  console.log(`Offline-Gesamtgröße aller Titel: ${formatBytes(mp3Bytes)}`);
}
if (errors === 0) {
  console.log(`Ergebnis: in Ordnung (${warnings} Warnung${warnings === 1 ? '' : 'en'})`);
} else {
  console.log(`Ergebnis: ${errors} Fehler, ${warnings} Warnung${warnings === 1 ? '' : 'en'}`);
}
process.exit(errors === 0 ? 0 : 1);
