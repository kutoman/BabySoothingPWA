/* Shush – App-Logik (Vanilla JS, kein Build-Schritt, keine Abhängigkeiten) */
(() => {
  'use strict';

  // ---------------------------------------------------------------------------
  // Konstanten
  // ---------------------------------------------------------------------------
  const TIMER_PRESETS = [0, 15, 30, 60]; // Minuten; 0 = Aus
  const FADE_MS = 60000; // letzte Minute des Sleep-Timers sanft ausblenden
  const TICK_MS = 250;
  const AUDIO_CACHE = 'shush-audio-v2'; // muss zu sw.js passen
  const IMAGE_CACHE = 'shush-images-v1'; // muss zu sw.js passen
  const DATA_CACHE = 'shush-data-v1'; // muss zu sw.js passen
  const DEFAULT_VOLUME = 0.7;
  const LS = {
    volume: 'shush.volume',
    muted: 'shush.muted',
    loop: 'shush.loop',
    track: 'shush.lastTrack',
  };

  const ICONS = {
    play: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 5.2v13.6a1 1 0 0 0 1.52.85l11-6.8a1 1 0 0 0 0-1.7l-11-6.8A1 1 0 0 0 8 5.2Z" fill="currentColor"/></svg>',
    pause: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="6.2" y="5" width="4.3" height="14" rx="1.4" fill="currentColor"/><rect x="13.5" y="5" width="4.3" height="14" rx="1.4" fill="currentColor"/></svg>',
    spinner: '<svg class="icon spin" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none"><circle cx="12" cy="12" r="8.4" stroke="currentColor" stroke-width="2.4" opacity=".25"/><path d="M12 3.6a8.4 8.4 0 0 1 8.4 8.4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    loop: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2.5 21 6.5 17 10.5"/><path d="M3 11.5v-1a4 4 0 0 1 4-4h14"/><path d="M7 21.5 3 17.5 7 13.5"/><path d="M21 12.5v1a4 4 0 0 1-4 4H3"/></svg>',
    timer: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.6"/><path d="M12 7.2v5l3.2 2"/></svg>',
    volume: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6.6 8.8H3.2v6.4h3.4L11 19Z" fill="currentColor" stroke="none"/><path d="M15.2 9.2a4 4 0 0 1 0 5.6"/><path d="M18.2 6.4a8 8 0 0 1 0 11.2"/></svg>',
    mute: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6.6 8.8H3.2v6.4h3.4L11 19Z" fill="currentColor" stroke="none"/><path d="m15.6 9.6 4.8 4.8"/><path d="m20.4 9.6-4.8 4.8"/></svg>',
    check: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m8.2 12.4 2.6 2.6 5-5.4"/></svg>',
    cloudDownload: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M8 17.4 12 21.4 16 17.4"/><path d="M12 11.5v9.6"/><path d="M19.4 17.1A4.6 4.6 0 0 0 17.2 8.3 6.8 6.8 0 1 0 4.6 13.5"/></svg>',
    install: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5v11"/><path d="M7.5 10.5 12 15l4.5-4.5"/><path d="M4 16.5v2.2a1.8 1.8 0 0 0 1.8 1.8h12.4a1.8 1.8 0 0 0 1.8-1.8v-2.2"/></svg>',
    waves: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/><path d="M7.9 7.9a5.8 5.8 0 0 0 0 8.2"/><path d="M16.1 7.9a5.8 5.8 0 0 1 0 8.2"/><path d="M4.9 4.9a10 10 0 0 0 0 14.2"/><path d="M19.1 4.9a10 10 0 0 1 0 14.2"/></svg>',
    update: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
  };

  // ---------------------------------------------------------------------------
  // Kleine Helfer
  // ---------------------------------------------------------------------------
  const clamp01 = (value) => Math.min(1, Math.max(0, value));

  const store = {
    get(key, fallback = null) {
      try {
        const value = localStorage.getItem(key);
        return value === null ? fallback : value;
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, String(value));
      } catch {
        /* Speicher nicht verfügbar – kein Problem */
      }
    },
  };

  function readVolume() {
    const parsed = parseFloat(store.get(LS.volume, ''));
    return Number.isFinite(parsed) ? clamp01(parsed) : DEFAULT_VOLUME;
  }

  function formatClock(ms) {
    const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
    if (bytes < 1048576) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    const mb = bytes / 1048576;
    return `${mb.toFixed(mb >= 100 ? 0 : 1).replace('.', ',')} MB`;
  }

  // ---------------------------------------------------------------------------
  // Zustand
  // ---------------------------------------------------------------------------
  const state = {
    tracks: [],
    byId: new Map(),
    cards: new Map(),

    activeId: null,
    loadedTrackId: null,
    sourceKind: null, // 'blob' | 'network' | null
    activeAttempt: 0,
    status: 'idle', // 'idle' | 'loading' | 'playing' | 'paused'

    volume: readVolume(),
    lastVolume: Math.max(0.05, readVolume()),
    muted: store.get(LS.muted, '0') === '1',
    loop: store.get(LS.loop, '1') === '1',

    timerPreset: 0, // 0 = Aus, sonst 15/30/60
    timerRemainingMs: 0,
    timerEndsAt: null, // Zeitstempel (Date.now()), nur während laufender Wiedergabe gesetzt
    lastTimerLabel: '',

    offline: new Set(), // Track-IDs mit vollständiger MP3-Kopie im Cache
    blobUrls: new Map(), // Track-ID -> objectURL (für synchrone Wiedergabe)
    blobSizes: new Map(), // Track-ID -> Größe in Bytes
    caching: new Map(), // Track-ID -> laufender Cache-Job

    downloading: false,
    downloadDone: 0,
    downloadTotal: 0,

    persist: 'unknown', // 'persisted' | 'best-effort' | 'unsupported' | 'unknown'
  };

  // Wiedergabe-Engine: Web Audio (sample-genaues, lückenloses Looping) auf
  // Android & Desktop. Auf iOS bleibt das <audio>-Element, weil Web Audio dort
  // beim Sperren des Bildschirms pausiert werden kann.
  const IS_IOS =
    /iP(hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const USE_WEBAUDIO = !IS_IOS && !!(window.AudioContext || window.webkitAudioContext);
  const DECODED_CACHE_MAX = 3; // höchstens so viele dekodierte Titel im RAM halten

  // Web-Audio-Zustand (nur aktiv, wenn USE_WEBAUDIO true ist)
  const audioState = {
    ctx: null,
    gain: null,
    source: null,
    buffer: null,
    trackId: null,
    pausedAt: 0, // Position im Puffer (Sekunden), wenn pausiert
    startOffset: 0, // Offset (Sekunden), an dem der aktuelle Source-Node startete
    startCtxTime: 0, // audioState.ctx.currentTime beim Start des Source-Node
    decoded: new Map(), // track.id -> AudioBuffer (LRU)
  };

  // ---------------------------------------------------------------------------
  // DOM-Referenzen
  // ---------------------------------------------------------------------------
  const els = {};
  let audio = null;
  let toastTimer = 0;
  let recovering = false;
  let deferredPrompt = null;

  function cacheElements() {
    const ids = [
      'grid', 'empty', 'emptyTitle', 'emptyText', 'storageUsage', 'storagePersist',
      'toast', 'playToggle', 'nowTitle', 'nowStatus', 'loopBtn', 'loopLabel',
      'muteBtn', 'volume', 'timerBtn', 'timerLabel', 'installBtn', 'installIcon',
      'offlineBtn', 'offlineIcon', 'offlineLabel', 'offlineBadge', 'player',
      'appVersion', 'updateBtn', 'updateVersion',
    ];
    for (const id of ids) els[id] = document.getElementById(id);
    els.vol = els.volume.closest('.vol');
    audio = els.player;
  }

  function trackUrl(track, field) {
    return new URL(track[field], document.baseURI).href;
  }

  function getTrack(id) {
    return id ? state.byId.get(id) || null : null;
  }

  // ---------------------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------------------
  async function init() {
    cacheElements();
    hydrateStaticIcons();
    bindEvents();
    setupMediaSession();
    setupInstall();
    registerServiceWorker();

    audio.loop = state.loop;
    applyVolume();
    updateVolumeUi();
    updateLoopUi();
    updateTimerUi(true);

    try {
      await loadTracks();
      renderGrid();
      restoreLastTrack();
      await scanOffline();
      updateUI();
      warmImageCache();
      refreshStorage();
    } catch (error) {
      console.warn('Shush: Titel konnten nicht geladen werden.', error);
      showEmpty('Klänge konnten nicht geladen werden', 'Bitte prüfe deine Verbindung und lade die Seite neu.');
    }

    setInterval(tick, TICK_MS);
  }

  function hydrateStaticIcons() {
    for (const el of document.querySelectorAll('[data-icon]')) {
      const icon = ICONS[el.dataset.icon];
      if (icon) el.innerHTML = icon;
    }
    setIcon(els.playToggle, 'play');
    setIcon(els.muteBtn, 'volume');
    els.installIcon.innerHTML = ICONS.install;
    els.offlineIcon.innerHTML = ICONS.cloudDownload;
  }

  function setIcon(el, key) {
    if (!el || el.dataset.icon === key) return;
    el.dataset.icon = key;
    el.innerHTML = ICONS[key];
  }

  // ---------------------------------------------------------------------------
  // Ereignisse
  // ---------------------------------------------------------------------------
  function bindEvents() {
    els.playToggle.addEventListener('click', togglePlay);
    els.loopBtn.addEventListener('click', toggleLoop);
    els.timerBtn.addEventListener('click', cycleTimer);
    els.muteBtn.addEventListener('click', toggleMute);
    els.volume.addEventListener('input', onVolumeInput);
    els.offlineBtn.addEventListener('click', onOfflineClick);
    els.installBtn.addEventListener('click', onInstallClick);
    els.updateBtn.addEventListener('click', onUpdateClick);

    audio.addEventListener('playing', onAudioPlaying);
    audio.addEventListener('pause', onAudioPause);
    audio.addEventListener('ended', onAudioEnded);
    audio.addEventListener('error', onAudioError);
    // timeupdate feuert auch im Hintergrund (gesperrter Bildschirm) und hält
    // den Sleep-Timer zusätzlich zu setInterval am Laufen.
    audio.addEventListener('timeupdate', tick);

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      if (state.status === 'playing') acquireWakeLock();
      checkForUpdate();
    });
    window.addEventListener('online', checkForUpdate);
  }

  // ---------------------------------------------------------------------------
  // Titel laden & Karten rendern
  // ---------------------------------------------------------------------------
  async function loadTracks() {
    const response = await fetch('./tracks.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const copy = response.clone();
    const data = await response.json();
    // Auch beim allerersten Besuch (noch kein Service Worker aktiv) eine Kopie
    // ablegen, damit die App beim nächsten Offline-Start die Titelliste hat.
    await storeTracksCopy(copy);
    const tracks = normalizeTracks(data);
    state.tracks = tracks;
    state.byId = new Map(tracks.map((track) => [track.id, track]));
    if (!tracks.length) {
      showEmpty('Noch keine Klänge vorhanden', 'Trage in tracks.json deinen ersten Titel ein.');
    }
  }

  async function storeTracksCopy(response) {
    if (!('caches' in window)) return;
    try {
      const cache = await caches.open(DATA_CACHE);
      const key = new URL('./tracks.json', document.baseURI);
      key.search = '';
      await cache.put(key.href, response);
    } catch {
      /* Ohne Cache Storage bleibt die Titelliste online-only */
    }
  }

  function normalizeTracks(data) {
    const raw = Array.isArray(data) ? data : [];
    const seen = new Set();
    const result = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const id = String(item.id ?? '').trim();
      const title = String(item.title ?? '').trim();
      const file = String(item.file ?? '').trim();
      if (!id || !title || !file || seen.has(id)) continue;
      seen.add(id);
      const accent = /^#[0-9a-f]{3,8}$/i.test(String(item.accent ?? '')) ? item.accent : '#9be3d0';
      const image = typeof item.image === 'string' && item.image.trim() ? item.image.trim() : null;
      result.push({ id, title, file, image, accent });
    }
    return result;
  }

  function showEmpty(title, text) {
    els.emptyTitle.textContent = title;
    els.emptyText.textContent = text;
    els.empty.hidden = false;
    els.grid.hidden = true;
  }

  function renderGrid() {
    els.grid.textContent = '';
    state.cards.clear();
    if (!state.tracks.length) {
      els.grid.hidden = true;
      els.empty.hidden = false;
      return;
    }
    els.empty.hidden = true;
    els.grid.hidden = false;
    const fragment = document.createDocumentFragment();
    for (const track of state.tracks) {
      const card = createCard(track);
      state.cards.set(track.id, card);
      fragment.appendChild(card);
    }
    els.grid.appendChild(fragment);
  }

  function createCard(track) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'card';
    button.dataset.id = track.id;
    button.style.setProperty('--accent', track.accent);
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-label', `${track.title} abspielen`);

    const media = document.createElement('span');
    media.className = 'card__media';
    media.setAttribute('aria-hidden', 'true');

    const fallback = document.createElement('span');
    fallback.className = 'card__fallback';
    fallback.innerHTML = ICONS.waves;
    media.appendChild(fallback);

    if (track.image) {
      const img = document.createElement('img');
      img.className = 'card__img';
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.draggable = false;
      img.src = trackUrl(track, 'image');
      img.addEventListener('error', () => img.remove());
      media.appendChild(img);
    }
    button.appendChild(media);

    const scrim = document.createElement('span');
    scrim.className = 'card__scrim';
    scrim.setAttribute('aria-hidden', 'true');
    button.appendChild(scrim);

    const title = document.createElement('span');
    title.className = 'card__title';
    title.textContent = track.title;
    button.appendChild(title);

    const stateBadge = document.createElement('span');
    stateBadge.className = 'card__state';
    stateBadge.setAttribute('aria-hidden', 'true');
    button.appendChild(stateBadge);

    const offlineBadge = document.createElement('span');
    offlineBadge.className = 'card__offline';
    offlineBadge.title = 'Offline verfügbar';
    offlineBadge.setAttribute('aria-hidden', 'true');
    offlineBadge.innerHTML = ICONS.check;
    button.appendChild(offlineBadge);

    button.addEventListener('click', () => onCardClick(track.id));
    return button;
  }

  function restoreLastTrack() {
    const lastId = store.get(LS.track, null);
    if (lastId && state.byId.has(lastId)) {
      state.activeId = lastId;
      state.status = 'paused'; // ausgewählt, aber bewusst nicht automatisch gestartet
    }
  }

  // ---------------------------------------------------------------------------
  // Offline-Speicher (Cache Storage + Persistenz)
  // ---------------------------------------------------------------------------
  async function scanOffline() {
    if (!('caches' in window) || !state.tracks.length) return;
    try {
      const cache = await caches.open(AUDIO_CACHE);
      const keys = await cache.keys();
      const cachedUrls = new Set(keys.map((request) => request.url));
      for (const track of state.tracks) {
        const url = trackUrl(track, 'file');
        if (!cachedUrls.has(url)) continue;
        try {
          const response = await cache.match(url);
          if (!response) continue;
          const blob = await response.blob();
          if (!blob.size) continue;
          state.offline.add(track.id);
          state.blobSizes.set(track.id, blob.size);
          state.blobUrls.set(track.id, URL.createObjectURL(blob));
        } catch {
          /* beschädigten Eintrag ignorieren */
        }
      }
    } catch {
      /* Cache Storage nicht verfügbar */
    }
  }

  async function makeBlobUrl(track) {
    if (state.blobUrls.has(track.id)) return state.blobUrls.get(track.id);
    if (!('caches' in window)) return null;
    try {
      const cache = await caches.open(AUDIO_CACHE);
      const response = await cache.match(trackUrl(track, 'file'));
      if (!response) return null;
      const blob = await response.blob();
      if (!blob.size) return null;
      const url = URL.createObjectURL(blob);
      state.blobUrls.set(track.id, url);
      state.blobSizes.set(track.id, blob.size);
      return url;
    } catch {
      return null;
    }
  }

  async function markCached(track) {
    try {
      const cache = await caches.open(AUDIO_CACHE);
      const response = await cache.match(trackUrl(track, 'file'));
      if (!response) return false;
      if (!state.blobUrls.has(track.id)) {
        const blob = await response.blob();
        if (!blob.size) return false;
        state.blobUrls.set(track.id, URL.createObjectURL(blob));
        state.blobSizes.set(track.id, blob.size);
      }
      state.offline.add(track.id);
    } catch {
      return false;
    }
    updateUI();
    ensurePersist();
    return true;
  }

  // Lädt die komplette MP3 in den Cache (nicht nur streamen!), damit sie
  // später garantiert offline abspielbar ist.
  async function ensureCached(track) {
    if (state.offline.has(track.id)) return true;
    if (state.caching.has(track.id)) return state.caching.get(track.id);
    if (!('caches' in window)) return false;

    const job = (async () => {
      const url = trackUrl(track, 'file');
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const copy = response.clone();
        await response.arrayBuffer(); // Download vollständig abschließen
        try {
          const cache = await caches.open(AUDIO_CACHE);
          await cache.put(url, copy);
        } catch {
          /* Ohne Cache Storage bleibt nur Streaming */
        }
        return await markCached(track);
      } catch {
        return false;
      } finally {
        state.caching.delete(track.id);
        updateOfflineUi();
      }
    })();

    state.caching.set(track.id, job);
    updateOfflineUi();
    return job;
  }

  async function onOfflineClick() {
    const total = state.tracks.length;
    const missing = state.tracks.filter((track) => !state.offline.has(track.id));
    if (state.downloading) return;
    if (!total) return;
    if (!missing.length) {
      toast('Alle Titel sind bereits offline verfügbar.');
      return;
    }

    state.downloading = true;
    state.downloadDone = 0;
    state.downloadTotal = missing.length;
    updateOfflineUi();

    let failed = 0;
    for (const track of missing) {
      let ok = state.offline.has(track.id);
      if (!ok) ok = await ensureCached(track);
      if (!ok) failed += 1;
      state.downloadDone += 1;
      updateOfflineUi();
    }

    state.downloading = false;
    await ensurePersist();
    await refreshStorage();
    updateUI();

    if (failed) {
      toast(
        navigator.onLine === false
          ? 'Offline – gespeicherte Titel bleiben verfügbar, der Rest braucht Internet.'
          : failed === 1
            ? '1 Titel konnte nicht geladen werden.'
            : `${failed} von ${missing.length} Titeln konnten nicht geladen werden.`
      );
    } else {
      toast('Alle Titel sind jetzt offline verfügbar.');
    }
  }

  async function ensurePersist() {
    if (!navigator.storage || !navigator.storage.persist) {
      state.persist = 'unsupported';
      updateStorageUi();
      return false;
    }
    try {
      if (await navigator.storage.persisted()) {
        state.persist = 'persisted';
        updateStorageUi();
        return true;
      }
      const granted = await navigator.storage.persist();
      state.persist = granted ? 'persisted' : 'best-effort';
    } catch {
      state.persist = 'best-effort';
    }
    updateStorageUi();
    return state.persist === 'persisted';
  }

  async function refreshStorage() {
    if (!navigator.storage || !navigator.storage.persisted) {
      state.persist = 'unsupported';
      updateStorageUi();
      return;
    }
    try {
      state.persist = (await navigator.storage.persisted()) ? 'persisted' : 'best-effort';
    } catch {
      state.persist = 'best-effort';
    }
    updateStorageUi();
  }

  async function warmImageCache() {
    if (!('caches' in window) || !state.tracks.length) return;
    try {
      const cache = await caches.open(IMAGE_CACHE);
      await Promise.all(
        state.tracks
          .filter((track) => track.image)
          .map(async (track) => {
            const url = trackUrl(track, 'image');
            try {
              if (await cache.match(url)) return;
              const response = await fetch(url);
              if (response.ok) await cache.put(url, response.clone());
            } catch {
              /* Bild bleibt dann eben online-only */
            }
          })
      );
    } catch {
      /* Cache Storage nicht verfügbar */
    }
  }

  // ---------------------------------------------------------------------------
  // Wiedergabe
  // ---------------------------------------------------------------------------
  function prepareSource(track) {
    const blobUrl = state.blobUrls.get(track.id);
    if (blobUrl) {
      audio.src = blobUrl;
      state.sourceKind = 'blob';
    } else {
      audio.src = trackUrl(track, 'file');
      state.sourceKind = 'network';
      ensureCached(track); // im Hintergrund vollständig für offline sichern
    }
    audio.loop = state.loop;
    state.loadedTrackId = track.id;
  }

  function onCardClick(id) {
    const track = getTrack(id);
    if (!track) return;
    if (state.activeId === id) {
      togglePlay();
      return;
    }
    selectTrack(track);
  }

  function selectTrack(track) {
    if (state.status === 'playing' || state.status === 'loading') freezeTimerCountdown();
    releaseWakeLock();
    state.activeId = track.id;
    store.set(LS.track, track.id);

    if (USE_WEBAUDIO) {
      webStopSource();
      startWebTrack(track, 0);
      return;
    }

    state.status = 'loading';
    state.activeAttempt = 0;
    audio.pause(); // 'pause'-Handler ignoriert das, weil status !== 'playing'
    prepareSource(track);
    updateUI();
    startPlayback(track);
  }

  function startPlayback(track) {
    const attempt = ++state.activeAttempt;
    resumeTimerCountdown();
    state.status = 'loading';
    updateUI();

    let promise;
    try {
      promise = audio.play();
    } catch (error) {
      handleAttemptError(track, attempt, error);
      return;
    }
    if (promise && typeof promise.catch === 'function') {
      promise.catch((error) => handleAttemptError(track, attempt, error));
    }
  }

  function handleAttemptError(track, attempt, error) {
    if (attempt !== state.activeAttempt) return;
    if (error && error.name === 'AbortError') return;
    if (state.activeId !== track.id) return;
    if (error && error.name === 'NotAllowedError') {
      state.status = 'paused';
      resetTimerState();
      releaseWakeLock();
      updateMediaSession();
      updateUI();
      toast('Wiedergabe wurde blockiert – bitte erneut tippen.');
      return;
    }
    recoverFromLoadFailure(track, attempt);
  }

  async function recoverFromLoadFailure(track, attempt) {
    if (!attempt || attempt !== state.activeAttempt || recovering) return;
    if (state.activeId !== track.id) return;
    recovering = true;
    try {
      // Netzwerk-Stream fehlgeschlagen? Vielleicht liegt die Datei inzwischen
      // (oder noch) als Offline-Kopie im Cache.
      if (attempt === state.activeAttempt && state.sourceKind === 'network') {
        const blobUrl = await makeBlobUrl(track);
        if (blobUrl && attempt === state.activeAttempt && state.activeId === track.id) {
          state.offline.add(track.id);
          audio.src = blobUrl;
          state.sourceKind = 'blob';
          audio.loop = state.loop;
          startPlayback(track);
          return;
        }
      }
      if (attempt !== state.activeAttempt) return;
      state.activeAttempt = 0;
      state.loadedTrackId = null;
      try {
        audio.removeAttribute('src');
        audio.load();
      } catch {
        /* egal */
      }
      state.status = 'paused';
      resetTimerState();
      releaseWakeLock();
      updateMediaSession();
      updateUI();
      toast(
        navigator.onLine === false
          ? 'Offline – dieser Titel ist nicht offline gespeichert.'
          : 'Titel konnte nicht geladen werden.'
      );
    } finally {
      recovering = false;
    }
  }

  function playActive() {
    const track = getTrack(state.activeId);
    if (!track || state.status === 'playing' || state.status === 'loading') return;

    if (USE_WEBAUDIO) {
      ensureAudioGraph();
      const offset = audioState.trackId === track.id ? audioState.pausedAt : 0;
      startWebTrack(track, offset);
      return;
    }

    if (state.loadedTrackId !== track.id) prepareSource(track);
    if (audio.ended) {
      try {
        audio.currentTime = 0;
      } catch {
        /* egal */
      }
    }
    startPlayback(track);
  }

  function pausePlayback() {
    if (!state.activeId) return;

    if (USE_WEBAUDIO) {
      if (state.status === 'playing') audioState.pausedAt = webPosition();
      state.activeAttempt = 0;
      webStopSource();
      state.status = 'paused';
      resetTimerState();
      releaseWakeLock();
      updateMediaSession();
      updateUI();
      return;
    }

    state.status = 'paused';
    state.activeAttempt = 0;
    audio.pause();
    resetTimerState();
    releaseWakeLock();
    updateMediaSession();
    updateUI();
  }

  function togglePlay() {
    if (!state.activeId) return;
    if (USE_WEBAUDIO) ensureAudioGraph();
    if (state.status === 'playing' || state.status === 'loading') {
      pausePlayback();
    } else {
      playActive();
    }
  }

  function onAudioPlaying() {
    if (!state.activeId) return;
    state.status = 'playing';
    resumeTimerCountdown();
    acquireWakeLock();
    updateMediaSession();
    updateUI();
  }

  function onAudioPause() {
    if (state.status !== 'playing') return;
    if (audio.ended) {
      handleEnded();
      return;
    }
    // Pause von außen (Sperrbildschirm, Kopfhörer, Anruf …) = manueller Stopp
    state.status = 'paused';
    state.activeAttempt = 0;
    resetTimerState();
    releaseWakeLock();
    updateMediaSession();
    updateUI();
  }

  function onAudioEnded() {
    if (state.status === 'playing') handleEnded();
  }

  function handleEnded() {
    state.status = 'paused';
    state.activeAttempt = 0;
    try {
      audio.currentTime = 0;
    } catch {
      /* egal */
    }
    resetTimerState();
    releaseWakeLock();
    updateMediaSession();
    updateUI();
    if (!state.loop) toast('Titel beendet – Loop ist aus.');
  }

  function onAudioError() {
    if (!state.activeId) return;
    const track = getTrack(state.activeId);
    if (!track) return;
    if (state.status === 'paused' || state.status === 'idle') return;
    if (state.sourceKind === 'blob' && state.status === 'loading') {
      // Auch die Offline-Kopie ist nicht abspielbar
      const attempt = state.activeAttempt;
      if (!attempt) return;
      state.activeAttempt = 0;
      state.loadedTrackId = null;
      state.status = 'paused';
      resetTimerState();
      releaseWakeLock();
      updateUI();
      toast('Titel konnte nicht abgespielt werden.');
      return;
    }
    recoverFromLoadFailure(track, state.activeAttempt);
  }

  // ---------------------------------------------------------------------------
  // Web-Audio-Wiedergabe: sample-genaues, lückenloses Looping (Android/Desktop)
  //
  // Der MP3-Puffer wird einmal dekodiert und als AudioBufferSourceNode mit
  // loop = true abgespielt. Der Loop-Punkt liegt damit exakt auf Sample-Ebene –
  // anders als beim <audio loop>-Element, das bei MP3 am Dateiende kurz
  // verstummt (Encoder-Padding / Neu-Suche auf Position 0).
  // ---------------------------------------------------------------------------
  function ensureAudioGraph() {
    if (audioState.ctx && audioState.gain) return audioState.ctx;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try {
      const ctx = new Ctx();
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(ctx.destination);
      ctx.addEventListener('statechange', onAudioContextStateChange);
      audioState.ctx = ctx;
      audioState.gain = gain;
      return ctx;
    } catch {
      audioState.ctx = null;
      audioState.gain = null;
      return null;
    }
  }

  function onAudioContextStateChange() {
    const ctx = audioState.ctx;
    if (!ctx) return;
    // Vom System unterbrochen (Anruf, Audio-Fokus verloren): wie manuellen
    // Stopp behandeln, damit UI und Timer nicht auseinanderlaufen.
    if (state.status === 'playing' && ctx.state !== 'running') {
      audioState.pausedAt = webPosition();
      state.activeAttempt = 0;
      webStopSource();
      state.status = 'paused';
      resetTimerState();
      releaseWakeLock();
      updateMediaSession();
      updateUI();
    }
  }

  function webPosition() {
    const { ctx, buffer, source, startOffset, startCtxTime } = audioState;
    if (!ctx || !buffer) return 0;
    const duration = buffer.duration;
    if (!duration) return 0;
    if (state.status === 'playing' && source) {
      const position = startOffset + Math.max(0, ctx.currentTime - startCtxTime);
      return position % duration;
    }
    return ((audioState.pausedAt % duration) + duration) % duration;
  }

  function webStopSource() {
    const source = audioState.source;
    audioState.source = null;
    if (!source) return;
    source.onended = null;
    try {
      source.stop();
    } catch {
      /* Source war nie gestartet oder ist schon beendet */
    }
    try {
      source.disconnect();
    } catch {
      /* egal */
    }
  }

  function webStartSource(offset) {
    const { ctx, gain, buffer } = audioState;
    const duration = buffer.duration;
    let startAt = Number.isFinite(offset) ? offset : 0;
    if (startAt < 0 || startAt >= duration) startAt = 0;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = state.loop; // nahtlos über das Dateiende hinweg
    source.connect(gain);
    source.onended = () => {
      if (audioState.source !== source) return;
      audioState.source = null;
      handleWebEnded();
    };
    audioState.source = source;
    audioState.startOffset = startAt;
    audioState.startCtxTime = ctx.currentTime;
    source.start(0, startAt);
  }

  function handleWebEnded() {
    // Nur erreicht, wenn Loop aus ist und der Puffer zu Ende gelaufen ist.
    audioState.pausedAt = 0;
    state.status = 'paused';
    state.activeAttempt = 0;
    resetTimerState();
    releaseWakeLock();
    updateMediaSession();
    updateUI();
    if (!state.loop) toast('Titel beendet – Loop ist aus.');
  }

  function rememberDecoded(id, buffer) {
    audioState.decoded.delete(id);
    audioState.decoded.set(id, buffer);
    while (audioState.decoded.size > DECODED_CACHE_MAX) {
      audioState.decoded.delete(audioState.decoded.keys().next().value);
    }
  }

  async function readCachedAudio(track) {
    if (!('caches' in window)) return null;
    try {
      const cache = await caches.open(AUDIO_CACHE);
      const response = await cache.match(trackUrl(track, 'file'));
      if (!response) return null;
      return await response.arrayBuffer();
    } catch {
      return null;
    }
  }

  async function fetchAudioData(track) {
    try {
      const response = await fetch(trackUrl(track, 'file'));
      if (!response.ok) return null;
      return await response.arrayBuffer();
    } catch {
      return null;
    }
  }

  function decodeAudio(ctx, arrayBuffer) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const done = (buffer) => {
        if (settled) return;
        settled = true;
        if (buffer && buffer.length) resolve(buffer);
        else reject(new Error('decode'));
      };
      const failed = (error) => {
        if (settled) return;
        settled = true;
        reject(error || new Error('decode'));
      };
      try {
        const maybe = ctx.decodeAudioData(arrayBuffer, done, failed);
        if (maybe && typeof maybe.then === 'function') maybe.then(done, failed);
      } catch (error) {
        failed(error);
      }
    });
  }

  function failWebPlayback(message) {
    webStopSource();
    audioState.trackId = null;
    audioState.buffer = null;
    audioState.pausedAt = 0;
    state.activeAttempt = 0;
    state.status = state.activeId ? 'paused' : 'idle';
    resetTimerState();
    releaseWakeLock();
    updateMediaSession();
    updateUI();
    if (message) toast(message);
  }

  async function startWebTrack(track, offset = 0) {
    const ctx = ensureAudioGraph();
    if (!ctx) {
      failWebPlayback('Audio wird von diesem Browser nicht unterstützt.');
      return;
    }
    const attempt = ++state.activeAttempt;
    state.status = 'loading';
    updateUI();

    // AudioContext ggf. wieder aufnehmen (Autoplay-Policy / System-Pause)
    if (ctx.state !== 'running') {
      try {
        await ctx.resume();
      } catch {
        /* unten wird es noch einmal versucht */
      }
      if (attempt !== state.activeAttempt) return;
    }

    let buffer = audioState.decoded.get(track.id) || null;
    if (buffer) {
      // LRU auffrischen, damit der laufende Titel nicht verdrängt wird
      audioState.decoded.delete(track.id);
      audioState.decoded.set(track.id, buffer);
    } else {
      // Erst die komplette Datei in den Cache holen (offlinefähig), dann dekodieren.
      const cached = await ensureCached(track);
      if (attempt !== state.activeAttempt) return;
      let data = null;
      if (cached) {
        data = await readCachedAudio(track);
      } else if (navigator.onLine !== false) {
        // Kein Cache Storage (z. B. unsicherer LAN-Kontext): direkt laden
        data = await fetchAudioData(track);
      }
      if (attempt !== state.activeAttempt) return;
      if (!data) {
        failWebPlayback(
          navigator.onLine === false
            ? 'Offline – dieser Titel ist nicht offline gespeichert.'
            : 'Titel konnte nicht geladen werden.'
        );
        return;
      }
      try {
        buffer = await decodeAudio(ctx, data);
      } catch {
        failWebPlayback('Titel konnte nicht geladen werden (Audioformat?).');
        return;
      }
      rememberDecoded(track.id, buffer);
    }

    if (attempt !== state.activeAttempt || state.activeId !== track.id) return;
    if (ctx.state !== 'running') {
      try {
        await ctx.resume();
      } catch {
        /* egal */
      }
      if (attempt !== state.activeAttempt) return;
    }

    webStopSource();
    audioState.trackId = track.id;
    audioState.buffer = buffer;
    audioState.pausedAt = offset;
    applyVolumeNow();
    webStartSource(offset);
    state.status = 'playing';
    resumeTimerCountdown();
    acquireWakeLock();
    updateMediaSession();
    updateUI();
  }

  // ---------------------------------------------------------------------------
  // Loop, Lautstärke, Sleep-Timer
  // ---------------------------------------------------------------------------
  function toggleLoop() {
    state.loop = !state.loop;
    if (USE_WEBAUDIO) {
      if (audioState.source) audioState.source.loop = state.loop;
    } else {
      audio.loop = state.loop;
    }
    store.set(LS.loop, state.loop ? '1' : '0');
    updateLoopUi();
    toast(state.loop ? 'Loop an – Titel wiederholt sich endlos.' : 'Loop aus – Titel läuft einmal und stoppt dann.');
  }

  function onVolumeInput(event) {
    const value = clamp01(Number(event.target.value) / 100);
    state.volume = value;
    if (value > 0) {
      state.muted = false;
      state.lastVolume = value;
    }
    store.set(LS.volume, state.volume);
    store.set(LS.muted, state.muted ? '1' : '0');
    applyVolume();
    updateVolumeUi();
  }

  function toggleMute() {
    if (state.muted) {
      state.muted = false;
    } else if (state.volume === 0) {
      state.volume = state.lastVolume > 0 ? state.lastVolume : DEFAULT_VOLUME;
    } else {
      state.lastVolume = state.volume;
      state.muted = true;
    }
    store.set(LS.volume, state.volume);
    store.set(LS.muted, state.muted ? '1' : '0');
    applyVolume();
    updateVolumeUi();
  }

  function sleepFactor() {
    if (state.timerPreset <= 0) return 1;
    const remaining = state.timerEndsAt != null ? state.timerEndsAt - Date.now() : state.timerRemainingMs;
    return clamp01(remaining / FADE_MS);
  }

  function effectiveVolume() {
    return clamp01((state.muted ? 0 : state.volume) * sleepFactor());
  }

  function applyVolume() {
    const effective = effectiveVolume();
    if (USE_WEBAUDIO) {
      const ctx = audioState.ctx;
      const gain = audioState.gain;
      if (!ctx || !gain) return;
      try {
        // kurze Glättung (~20 ms) gegen hörbare Lautstärke-Sprünge
        gain.gain.setTargetAtTime(effective, ctx.currentTime, 0.02);
      } catch {
        try {
          gain.gain.value = effective;
        } catch {
          /* egal */
        }
      }
      return;
    }
    try {
      if (Math.abs(audio.volume - effective) > 0.0005) audio.volume = effective;
    } catch {
      /* Lautstärke nicht setzbar */
    }
  }

  // Sofortiger Sollwert (ohne Einschwingen) – direkt vor dem Start eines Titels
  function applyVolumeNow() {
    const effective = effectiveVolume();
    const ctx = audioState.ctx;
    const gain = audioState.gain;
    if (!ctx || !gain) return;
    try {
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setValueAtTime(effective, ctx.currentTime);
    } catch {
      try {
        gain.gain.value = effective;
      } catch {
        /* egal */
      }
    }
  }

  function currentRemainingMs() {
    return state.timerEndsAt != null ? Math.max(0, state.timerEndsAt - Date.now()) : state.timerRemainingMs;
  }

  function freezeTimerCountdown() {
    if (state.timerEndsAt != null) {
      state.timerRemainingMs = Math.max(0, state.timerEndsAt - Date.now());
      state.timerEndsAt = null;
    }
  }

  function resumeTimerCountdown() {
    if (state.timerPreset > 0 && state.timerEndsAt == null && state.timerRemainingMs > 0) {
      state.timerEndsAt = Date.now() + state.timerRemainingMs;
    }
  }

  function resetTimerState() {
    state.timerPreset = 0;
    state.timerRemainingMs = 0;
    state.timerEndsAt = null;
    applyVolume();
    updateTimerUi(true);
  }

  function setTimerPreset(minutes) {
    state.timerPreset = minutes;
    state.timerRemainingMs = minutes * 60000;
    state.timerEndsAt = null;
    if (minutes > 0 && state.status === 'playing') {
      state.timerEndsAt = Date.now() + state.timerRemainingMs;
    }
    applyVolume();
    updateTimerUi(true);
  }

  function cycleTimer() {
    const index = TIMER_PRESETS.indexOf(state.timerPreset);
    const next = TIMER_PRESETS[(index + 1) % TIMER_PRESETS.length];
    setTimerPreset(next);
    if (next === 0) {
      toast('Sleep-Timer aus.');
    } else if (state.status === 'playing') {
      toast(`Sleep-Timer: ${next} Minuten – blendet zum Schluss sanft aus.`);
    } else {
      toast(`Sleep-Timer: ${next} Minuten – startet mit der Wiedergabe.`);
    }
  }

  function finishTimer() {
    state.status = 'paused';
    state.activeAttempt = 0;
    if (USE_WEBAUDIO) {
      webStopSource();
      audioState.pausedAt = 0;
    } else {
      audio.pause();
      try {
        audio.currentTime = 0;
      } catch {
        /* egal */
      }
    }
    resetTimerState();
    releaseWakeLock();
    updateMediaSession();
    updateUI();
    toast('Sleep-Timer beendet.');
  }

  function tick() {
    if (state.timerPreset > 0 && state.timerEndsAt != null && state.status === 'playing') {
      const remaining = state.timerEndsAt - Date.now();
      state.timerRemainingMs = Math.max(0, remaining);
      applyVolume();
      if (remaining <= 0) {
        finishTimer();
        return;
      }
      updateTimerUi();
    }
  }

  // ---------------------------------------------------------------------------
  // UI aktualisieren
  // ---------------------------------------------------------------------------
  function updateUI() {
    const active = getTrack(state.activeId);
    const playing = state.status === 'playing';
    const loading = state.status === 'loading';

    for (const track of state.tracks) {
      const card = state.cards.get(track.id);
      if (!card) continue;
      const isActive = track.id === state.activeId;
      const isPlaying = isActive && playing;
      const isLoading = isActive && loading;
      card.classList.toggle('is-active', isActive);
      card.classList.toggle('is-playing', isPlaying);
      card.classList.toggle('is-loading', isLoading);
      card.classList.toggle('is-cached', state.offline.has(track.id));
      card.setAttribute('aria-pressed', isPlaying ? 'true' : 'false');
      card.setAttribute('aria-label', isPlaying ? `${track.title} pausieren` : `${track.title} abspielen`);
      const badge = card.querySelector('.card__state');
      setIcon(badge, isPlaying ? 'pause' : isLoading ? 'spinner' : 'play');
    }

    els.playToggle.disabled = !active;
    els.playToggle.classList.toggle('is-playing', playing || loading);
    setIcon(els.playToggle, playing || loading ? 'pause' : 'play');
    els.playToggle.setAttribute('aria-label', playing || loading ? 'Pausieren' : 'Abspielen');

    els.nowTitle.textContent = active ? active.title : 'Titel wählen';
    els.nowStatus.textContent = active ? (playing ? 'Spielt' : loading ? 'Lädt …' : 'Pausiert') : 'Tippe auf einen Klang';

    document.body.dataset.status = state.status;

    updateLoopUi();
    updateTimerUi();
    updateVolumeUi();
    updateOfflineUi();
    updateStorageUi();
  }

  function updateLoopUi() {
    els.loopBtn.setAttribute('aria-pressed', state.loop ? 'true' : 'false');
    els.loopLabel.textContent = state.loop ? 'Loop an' : 'Loop aus';
    els.loopBtn.setAttribute(
      'aria-label',
      state.loop ? 'Endlos-Schleife ist an. Tippen zum Ausschalten.' : 'Endlos-Schleife ist aus. Tippen zum Einschalten.'
    );
  }

  function timerLabel() {
    if (state.timerPreset <= 0) return 'Timer: Aus';
    if (state.timerEndsAt != null) return `Timer: ${formatClock(state.timerRemainingMs)}`;
    return `Timer: ${state.timerPreset} Min`;
  }

  function updateTimerUi(force = false) {
    const label = timerLabel();
    if (force || label !== state.lastTimerLabel) {
      state.lastTimerLabel = label;
      els.timerLabel.textContent = label;
    }
    const isActive = state.timerPreset > 0;
    els.timerBtn.classList.toggle('is-active', isActive);
    els.timerBtn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    const aria = !isActive
      ? 'Sleep-Timer: aus'
      : state.timerEndsAt != null
        ? `Sleep-Timer: ${formatClock(currentRemainingMs())} verbleibend`
        : `Sleep-Timer: ${state.timerPreset} Minuten`;
    els.timerBtn.setAttribute('aria-label', `${aria}. Tippen zum Wechseln.`);
  }

  function updateVolumeUi() {
    const pct = Math.round(state.volume * 100);
    if (els.volume.value !== String(pct)) els.volume.value = String(pct);
    els.volume.style.setProperty('--fill', `${pct}%`);
    const muted = state.muted || state.volume === 0;
    els.vol.classList.toggle('is-muted', muted);
    els.muteBtn.setAttribute('aria-pressed', state.muted ? 'true' : 'false');
    els.muteBtn.setAttribute('aria-label', muted ? 'Ton einschalten' : 'Stummschalten');
    setIcon(els.muteBtn, muted ? 'mute' : 'volume');
    els.volume.setAttribute('aria-valuetext', muted ? 'Stumm' : `${pct} Prozent`);
  }

  function updateOfflineUi() {
    const total = state.tracks.length;
    const cached = state.tracks.filter((track) => state.offline.has(track.id)).length;
    els.offlineBtn.hidden = total === 0;
    els.offlineBtn.disabled = state.downloading;

    let iconKey = 'cloudDownload';
    let badge = `${cached}/${total}`;
    let label = 'Alle offline laden';
    let aria;

    if (state.downloading) {
      iconKey = 'spinner';
      badge = `${state.downloadDone}/${state.downloadTotal}`;
      label = `Lade ${state.downloadDone + 1}/${state.downloadTotal} …`;
      aria = `Titel werden offline gespeichert (${state.downloadDone} von ${state.downloadTotal})`;
      els.offlineBtn.classList.add('is-busy');
    } else if (total > 0 && cached === total) {
      iconKey = 'check';
      label = 'Alle offline';
      aria = 'Alle Titel sind offline verfügbar';
      els.offlineBtn.classList.remove('is-busy');
    } else {
      aria = `Alle Titel für Offline-Nutzung speichern (${cached} von ${total} gespeichert)`;
      els.offlineBtn.classList.remove('is-busy');
    }

    setIcon(els.offlineIcon, iconKey);
    els.offlineBadge.textContent = badge;
    els.offlineLabel.textContent = label;
    els.offlineBtn.setAttribute('aria-label', aria);
    els.offlineBtn.title = aria;
  }

  function updateStorageUi() {
    const total = state.tracks.length;
    const cached = state.tracks.filter((track) => state.offline.has(track.id)).length;
    if (!cached) {
      els.storageUsage.textContent = total ? 'Noch keine Titel offline gespeichert.' : '';
      els.storagePersist.textContent = '';
      els.storagePersist.hidden = true;
      return;
    }
    let bytes = 0;
    for (const track of state.tracks) {
      if (state.offline.has(track.id)) bytes += state.blobSizes.get(track.id) || 0;
    }
    els.storageUsage.textContent = `${cached} von ${total} Titeln offline · ${formatBytes(bytes)}`;

    let persistText = '';
    if (state.persist === 'persisted') persistText = 'Speicher dauerhaft gespeichert';
    else if (state.persist === 'best-effort' || state.persist === 'unsupported')
      persistText = 'Speicher nicht dauerhaft – Browser kann ihn bei Platzmangel leeren';
    els.storagePersist.textContent = persistText;
    els.storagePersist.hidden = !persistText;
    els.storagePersist.dataset.state = state.persist;
  }

  function toast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('is-visible'), 3200);
  }

  // ---------------------------------------------------------------------------
  // Wake Lock (Bildschirm wach halten, solange gespielt wird)
  // ---------------------------------------------------------------------------
  let wakeLock = null;

  async function acquireWakeLock() {
    if (!('wakeLock' in navigator) || wakeLock) return;
    if (document.visibilityState !== 'visible') return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => {
        wakeLock = null;
      });
    } catch {
      wakeLock = null;
    }
  }

  async function releaseWakeLock() {
    if (!wakeLock) return;
    try {
      await wakeLock.release();
    } catch {
      /* egal */
    }
    wakeLock = null;
  }

  // ---------------------------------------------------------------------------
  // Media Session (Sperrbildschirm-/Benachrichtigungs-Steuerung)
  // ---------------------------------------------------------------------------
  function setupMediaSession() {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const safe = (action, handler) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        /* Aktion nicht unterstützt */
      }
    };
    safe('play', () => {
      if (state.activeId && state.status !== 'playing' && state.status !== 'loading') playActive();
    });
    safe('pause', () => {
      if (state.status === 'playing' || state.status === 'loading') pausePlayback();
    });
    safe('stop', () => {
      if (!state.activeId) return;
      if (state.status === 'playing' || state.status === 'loading') pausePlayback();
      if (USE_WEBAUDIO) {
        audioState.pausedAt = 0;
        updateMediaSession();
      } else {
        try {
          audio.currentTime = 0;
        } catch {
          /* egal */
        }
      }
    });
  }

  function updateMediaSession() {
    if (!('mediaSession' in navigator)) return;
    const track = getTrack(state.activeId);
    try {
      if (track && typeof MediaMetadata === 'function') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: track.title,
          artist: 'Shush',
          album: 'Beruhigende Klänge',
          artwork: [
            {
              src: new URL('./icons/icon-512.png', document.baseURI).href,
              sizes: '512x512',
              type: 'image/png',
            },
          ],
        });
      }
      navigator.mediaSession.playbackState = state.status === 'playing' ? 'playing' : 'paused';
      if (USE_WEBAUDIO && audioState.buffer && audioState.trackId === state.activeId) {
        const duration = audioState.buffer.duration;
        if (duration > 0 && typeof navigator.mediaSession.setPositionState === 'function') {
          try {
            navigator.mediaSession.setPositionState({
              duration,
              playbackRate: 1,
              position: Math.min(duration, Math.max(0, webPosition())),
            });
          } catch {
            /* Positionsanzeige ist optional */
          }
        }
      }
    } catch {
      /* Media Session nicht vollständig verfügbar */
    }
  }

  // ---------------------------------------------------------------------------
  // Installation (Android/Desktop-Chromium; iOS regelt das über „Zum Home-Bildschirm“)
  // ---------------------------------------------------------------------------
  function isStandalone() {
    return (
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true
    );
  }

  function setupInstall() {
    if (isStandalone()) {
      els.installBtn.hidden = true;
      return;
    }
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      deferredPrompt = event;
      els.installBtn.hidden = false;
    });
    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      els.installBtn.hidden = true;
      toast('Shush wurde installiert.');
    });
  }

  async function onInstallClick() {
    if (!deferredPrompt) return;
    const promptEvent = deferredPrompt;
    deferredPrompt = null;
    try {
      promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      els.installBtn.hidden = true;
      if (choice && choice.outcome === 'accepted') toast('Shush wurde installiert.');
    } catch {
      els.installBtn.hidden = true;
    }
  }

  // ---------------------------------------------------------------------------
  // Service Worker & Update-Hinweis
  //
  // Ein neuer Service Worker (sw.js mit erhöhtem VERSION) wartet, bis die App
  // ihn freigibt. Die App fragt den wartenden Worker nach seiner Version und
  // zeigt im Header [Update-Symbol + neue Version] an. Ein Tipp darauf sendet
  // SKIP_WAITING, der neue Worker übernimmt und die Seite lädt neu.
  // ---------------------------------------------------------------------------
  const swState = {
    registration: null,
    waiting: null,
    reloading: false,
  };

  function currentAppVersion() {
    return els.appVersion ? els.appVersion.textContent.trim() : '';
  }

  function askSwVersion(worker) {
    return new Promise((resolve) => {
      if (!worker) {
        resolve(null);
        return;
      }
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        resolve(typeof value === 'string' ? value : null);
      };
      try {
        const channel = new MessageChannel();
        channel.port1.onmessage = (event) => {
          const data = event.data || {};
          finish(typeof data.version === 'string' ? data.version : null);
        };
        worker.postMessage({ type: 'GET_VERSION' }, [channel.port2]);
      } catch {
        finish(null);
        return;
      }
      setTimeout(() => finish(null), 1500);
    });
  }

  async function offerUpdate(worker) {
    if (!worker || swState.reloading) return;
    swState.waiting = worker;
    const version = await askSwVersion(worker);
    // In der Zwischenzeit könnte ein anderer Worker/Reload dazwischenkommen
    if (swState.reloading || swState.waiting !== worker) return;
    const current = currentAppVersion();
    const hasNewVersion = Boolean(version && version !== current);
    els.updateVersion.textContent = hasNewVersion ? version : 'Update';
    els.updateBtn.setAttribute('aria-label', hasNewVersion ? `Update ${version}` : 'Update');
    els.updateBtn.hidden = false;
  }

  function hideUpdateIndicator() {
    els.updateBtn.hidden = true;
  }

  function trackInstallingWorker(worker) {
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) {
        // Neuer Worker hat die Shell geladen und wartet auf Freigabe
        offerUpdate(worker);
      } else if (worker.state === 'redundant' && swState.waiting === worker) {
        swState.waiting = null;
        if (!swState.reloading) hideUpdateIndicator();
      }
    });
  }

  function onUpdateClick() {
    const waiting = swState.waiting || (swState.registration && swState.registration.waiting);
    hideUpdateIndicator();
    if (!waiting) {
      window.location.reload();
      return;
    }
    swState.reloading = true;
    toast('Neue Version wird geladen …');
    try {
      waiting.postMessage({ type: 'SKIP_WAITING' });
    } catch {
      /* egal – unten wird notfalls trotzdem neu geladen */
    }
    // Sicherheitsnetz, falls 'controllerchange' ausbleibt
    setTimeout(() => {
      if (swState.reloading) {
        swState.reloading = false;
        window.location.reload();
      }
    }, 3000);
  }

  function checkForUpdate() {
    const registration = swState.registration;
    if (!registration || navigator.onLine === false) return;
    registration.update().catch(() => {});
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then((registration) => {
        swState.registration = registration;

        // Evtl. läuft der Update-Check schon: laufenden Worker mitverfolgen
        if (registration.installing) trackInstallingWorker(registration.installing);
        // Ein bereits wartendes Update (z. B. aus einem früheren Besuch)
        if (registration.waiting && navigator.serviceWorker.controller) {
          offerUpdate(registration.waiting);
        }

        registration.addEventListener('updatefound', () => {
          trackInstallingWorker(registration.installing);
        });

        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (!swState.reloading) return; // erster clients.claim() beim Erststart
          swState.reloading = false;
          window.location.reload();
        });
      })
      .catch((error) => {
        console.warn('Shush: Service Worker konnte nicht registriert werden.', error);
      });
  }

  init();
})();
