"use strict";

/* ============================================================
   Player — player de áudio local
   Lê a biblioteca direto da estrutura de pastas:
   Pasta raiz → Gênero → Artista → Álbum → Músicas
   Nenhum arquivo é enviado para servidor algum.
   ============================================================ */

const AUDIO_EXTS = new Set(["mp3", "wav", "ogg", "oga", "m4a", "aac", "flac", "opus", "webm", "wma", "aiff", "aif"]);
const IMAGE_EXTS = new Set(["jpg", "jpeg", "png", "webp", "gif", "bmp", "avif"]);
const COVER_NAMES = ["cover", "folder", "front", "album", "artwork", "capa", "thumb"];

const $ = (id) => document.getElementById(id);
const els = {
  audio: $("audio"),
  libraryStats: $("libraryStats"),
  search: $("searchInput"),
  openFolder: $("openFolderBtn"),
  reopenFolder: $("reopenFolderBtn"),
  folderInput: $("folderInput"),
  tree: $("tree"),
  playAll: $("playAllBtn"),
  artwork: $("artwork"),
  artworkFallback: $("artworkFallback"),
  artworkInitial: $("artworkInitial"),
  visualizer: $("visualizer"),
  trackGenre: $("trackGenre"),
  trackTitle: $("trackTitle"),
  trackArtist: $("trackArtist"),
  trackAlbum: $("trackAlbum"),
  progress: $("progress"),
  currentTime: $("currentTime"),
  duration: $("duration"),
  markerA: $("markerA"),
  markerB: $("markerB"),
  abRange: $("abRange"),
  abStatus: $("abStatus"),
  shuffle: $("shuffleBtn"),
  prev: $("prevBtn"),
  back: $("backBtn"),
  play: $("playBtn"),
  playIcon: $("playIcon"),
  pauseIcon: $("pauseIcon"),
  forward: $("forwardBtn"),
  next: $("nextBtn"),
  repeat: $("repeatBtn"),
  repeatBadge: $("repeatBadge"),
  repeatLabel: $("repeatLabel"),
  setA: $("setABtn"),
  setB: $("setBBtn"),
  clearAB: $("clearABBtn"),
  sleepSelect: $("sleepSelect"),
  sleepCountdown: $("sleepCountdown"),
  speed: $("speedSelect"),
  mute: $("muteBtn"),
  volume: $("volume"),
  queueList: $("queueList"),
  shuffleQueue: $("shuffleQueueBtn"),
  clearQueue: $("clearQueueBtn"),
  dropOverlay: $("dropOverlay"),
};

const collator = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });

const state = {
  rootName: "",
  tracks: [],            // todas as músicas da biblioteca
  queue: [],             // fila atual (referências para tracks)
  queueIndex: -1,
  current: null,         // música atual
  history: [],           // índices já tocados (para "anterior" no aleatório)
  visited: new Set(),    // ids já tocados no ciclo aleatório
  shuffle: false,
  repeat: "off",         // off | all | one | album
  ab: { a: null, b: null },
  objectUrl: null,
  coverUrl: null,
  seeking: false,
  sleep: { mode: "off", endsAt: null, timer: null },
  baseVolume: 0.8,
  muted: false,
};

/* ---------------- utilidades ---------------- */

function extOf(name) {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i + 1).toLowerCase() : "";
}

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  sec = Math.floor(sec);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  return (h > 0 ? h + ":" : "") + mm + ":" + String(s).padStart(2, "0");
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function hueFromString(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 360;
  return h;
}

/* ---------------- preferências salvas ---------------- */

function saveSettings() {
  try {
    localStorage.setItem("player-settings", JSON.stringify({
      volume: state.baseVolume,
      shuffle: state.shuffle,
      repeat: state.repeat,
      speed: els.audio.playbackRate,
    }));
  } catch (_) { /* armazenamento indisponível: segue sem salvar */ }
}

function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem("player-settings") || "{}");
    if (typeof s.volume === "number") state.baseVolume = Math.min(1, Math.max(0, s.volume));
    if (typeof s.shuffle === "boolean") state.shuffle = s.shuffle;
    if (["off", "all", "one", "album"].includes(s.repeat)) state.repeat = s.repeat;
    if (typeof s.speed === "number") {
      els.audio.playbackRate = s.speed;
      els.speed.value = String(s.speed);
    }
  } catch (_) { /* ignora */ }
  els.volume.value = String(Math.round(state.baseVolume * 100));
  applyVolume();
  updateShuffleUI();
  updateRepeatUI();
}

/* ============================================================
   Leitura da pasta
   ============================================================ */

async function collectFromDirectoryHandle(dirHandle, prefix, out) {
  for await (const entry of dirHandle.values()) {
    const path = prefix ? prefix + "/" + entry.name : entry.name;
    if (entry.kind === "directory") {
      await collectFromDirectoryHandle(entry, path, out);
    } else if (entry.kind === "file") {
      out.push({ getFile: () => entry.getFile(), path });
    }
  }
}

async function openFolder() {
  if (window.showDirectoryPicker) {
    try {
      const handle = await window.showDirectoryPicker({ id: "player-biblioteca", mode: "read" });
      await loadFromHandle(handle);
      saveRootHandle(handle);
      return;
    } catch (err) {
      if (err && err.name === "AbortError") return; // usuário cancelou
      // se o seletor moderno falhar, cai para o input de pasta
    }
  }
  els.folderInput.click();
}

async function loadFromHandle(handle) {
  setLoading(handle.name);
  const entries = [];
  await collectFromDirectoryHandle(handle, handle.name, entries);
  const files = [];
  for (const e of entries) {
    const ext = extOf(e.path);
    if (AUDIO_EXTS.has(ext) || IMAGE_EXTS.has(ext)) {
      files.push({ file: await e.getFile(), path: e.path });
    }
  }
  buildLibrary(handle.name, files);
}

function setLoading(rootName) {
  els.libraryStats.textContent = "Lendo a pasta " + rootName + "…";
}

els.openFolder.addEventListener("click", openFolder);

els.folderInput.addEventListener("change", () => {
  const list = Array.from(els.folderInput.files || []);
  if (!list.length) return;
  const firstPath = list[0].webkitRelativePath || list[0].name;
  const rootName = firstPath.split("/")[0] || "Biblioteca";
  setLoading(rootName);
  const files = list
    .filter((f) => AUDIO_EXTS.has(extOf(f.name)) || IMAGE_EXTS.has(extOf(f.name)))
    .map((f) => ({ file: f, path: f.webkitRelativePath || f.name }));
  buildLibrary(rootName, files);
  els.folderInput.value = "";
});

/* arrastar e soltar a pasta */
let dragDepth = 0;
window.addEventListener("dragenter", (e) => {
  e.preventDefault();
  dragDepth++;
  els.dropOverlay.hidden = false;
});
window.addEventListener("dragleave", () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) els.dropOverlay.hidden = true;
});
window.addEventListener("dragover", (e) => e.preventDefault());
window.addEventListener("drop", async (e) => {
  e.preventDefault();
  dragDepth = 0;
  els.dropOverlay.hidden = true;
  const items = Array.from(e.dataTransfer.items || []);
  for (const item of items) {
    if (item.getAsFileSystemHandle) {
      const handle = await item.getAsFileSystemHandle();
      if (handle && handle.kind === "directory") {
        await loadFromHandle(handle);
        saveRootHandle(handle);
        return;
      }
    }
  }
  // alternativa: arquivos soltos
  const list = Array.from(e.dataTransfer.files || []);
  if (list.length) {
    const files = list
      .filter((f) => AUDIO_EXTS.has(extOf(f.name)) || IMAGE_EXTS.has(extOf(f.name)))
      .map((f) => ({ file: f, path: f.webkitRelativePath || f.name }));
    buildLibrary("Arquivos soltos", files);
  }
});

/* lembrar a última pasta (File System Access API) */
function idb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("player-db", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("handles");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveRootHandle(handle) {
  try {
    const db = await idb();
    db.transaction("handles", "readwrite").objectStore("handles").put(handle, "root");
    els.reopenFolder.hidden = false;
  } catch (_) { /* sem suporte: tudo bem */ }
}

async function restoreRootHandleButton() {
  if (!window.showDirectoryPicker) return;
  try {
    const db = await idb();
    const handle = await new Promise((resolve) => {
      const req = db.transaction("handles").objectStore("handles").get("root");
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
    if (handle) {
      els.reopenFolder.hidden = false;
      els.reopenFolder.textContent = "Reabrir pasta " + handle.name;
      els.reopenFolder.onclick = async () => {
        const perm = await handle.requestPermission({ mode: "read" });
        if (perm === "granted") loadFromHandle(handle);
      };
    }
  } catch (_) { /* ignora */ }
}

/* ============================================================
   Montagem da biblioteca: Gênero → Artista → Álbum → Músicas
   ============================================================ */

function parseTrackPath(path) {
  const parts = path.split("/").filter(Boolean);
  const fileName = parts.pop() || path;
  // parts[0] é a pasta raiz quando há estrutura; o resto é gênero/artista/álbum
  const dirs = parts.length > 1 || (parts.length === 1 && state.rootName && parts[0] === state.rootName)
    ? parts.slice(1)
    : parts;

  let genre = "Sem gênero", artist = "Artista desconhecido", album = "Álbum desconhecido";
  if (dirs.length >= 3) {
    genre = dirs[0];
    artist = dirs[1];
    album = dirs.slice(2).join(" / ");
  } else if (dirs.length === 2) {
    artist = dirs[0];
    album = dirs[1];
  } else if (dirs.length === 1) {
    artist = dirs[0];
    album = "Singles";
  }

  const base = fileName.replace(/\.[^.]+$/, "");
  const numMatch = base.match(/^\s*(\d{1,3})\s*[-._)]\s*(.+)$/);
  const trackNo = numMatch ? parseInt(numMatch[1], 10) : null;
  const title = (numMatch ? numMatch[2] : base).trim() || base;

  return { genre, artist, album, title, trackNo, dirPath: parts.join("/") };
}

function buildLibrary(rootName, files) {
  state.rootName = rootName;

  // capas: melhor imagem de cada pasta de álbum
  const covers = new Map();
  for (const { file, path } of files) {
    if (!IMAGE_EXTS.has(extOf(file.name))) continue;
    const dir = path.split("/").slice(0, -1).join("/");
    const name = file.name.replace(/\.[^.]+$/, "").toLowerCase();
    const score = COVER_NAMES.indexOf(name);
    const current = covers.get(dir);
    if (!current || (score >= 0 && (current.score < 0 || score < current.score))) {
      covers.set(dir, { file, score });
    }
  }

  let id = 0;
  state.tracks = files
    .filter(({ file }) => AUDIO_EXTS.has(extOf(file.name)))
    .map(({ file, path }) => {
      const meta = parseTrackPath(path);
      const cover = covers.get(meta.dirPath);
      return {
        id: id++,
        file,
        path,
        genre: meta.genre,
        artist: meta.artist,
        album: meta.album,
        title: meta.title,
        trackNo: meta.trackNo,
        coverFile: cover ? cover.file : null,
      };
    })
    .sort((a, b) =>
      collator.compare(a.genre, b.genre) ||
      collator.compare(a.artist, b.artist) ||
      collator.compare(a.album, b.album) ||
      ((a.trackNo ?? 999) - (b.trackNo ?? 999)) ||
      collator.compare(a.title, b.title));

  state.queue = [];
  state.queueIndex = -1;
  state.current = null;
  state.history = [];
  state.visited.clear();
  stopPlaybackUI();

  const albums = new Set(state.tracks.map((t) => t.genre + "|" + t.artist + "|" + t.album)).size;
  const artists = new Set(state.tracks.map((t) => t.genre + "|" + t.artist)).size;
  const genres = new Set(state.tracks.map((t) => t.genre)).size;

  els.libraryStats.textContent = state.tracks.length
    ? rootName + " · " + state.tracks.length + " músicas · " + albums + " álbuns · " +
      artists + " artistas · " + genres + (genres === 1 ? " gênero" : " gêneros")
    : rootName + " · nenhuma música encontrada nessa pasta";

  els.playAll.disabled = state.tracks.length === 0;
  renderTree();
  renderQueue();
}

/* ---------------- árvore da biblioteca ---------------- */

function groupLibrary(tracks) {
  const genres = new Map();
  for (const t of tracks) {
    if (!genres.has(t.genre)) genres.set(t.genre, new Map());
    const artists = genres.get(t.genre);
    if (!artists.has(t.artist)) artists.set(t.artist, new Map());
    const albums = artists.get(t.artist);
    if (!albums.has(t.album)) albums.set(t.album, []);
    albums.get(t.album).push(t);
  }
  return genres;
}

function playNodeButton(tracks, label) {
  const btn = el("button", "play-node");
  btn.type = "button";
  btn.title = "Tocar " + label;
  btn.setAttribute("aria-label", "Tocar " + label);
  btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7L8 5Z"/></svg>';
  btn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    setQueue(tracks, state.shuffle ? Math.floor(Math.random() * tracks.length) : 0);
  });
  return btn;
}

function nodeSummary(name, count, tracks, nameClass) {
  const summary = el("summary");
  summary.innerHTML = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7V5Z"/></svg>';
  summary.appendChild(el("span", nameClass || "", name));
  summary.appendChild(el("span", "count", String(count)));
  summary.appendChild(playNodeButton(tracks, name));
  return summary;
}

function renderTree() {
  const query = els.search.value.trim().toLowerCase();
  const visible = query
    ? state.tracks.filter((t) =>
        (t.title + " " + t.artist + " " + t.album + " " + t.genre).toLowerCase().includes(query))
    : state.tracks;

  els.tree.innerHTML = "";

  if (!state.tracks.length) {
    const empty = el("div", "empty-state");
    empty.appendChild(el("span", "empty-disc"));
    const p1 = el("p"); p1.appendChild(el("strong", "", "Nenhuma música por aqui ainda."));
    empty.appendChild(p1);
    empty.appendChild(el("p", "", "Abra a pasta raiz da sua biblioteca. O Player espera: Gênero → Artista → Álbum → Músicas."));
    els.tree.appendChild(empty);
    return;
  }
  if (!visible.length) {
    const empty = el("div", "empty-state");
    empty.appendChild(el("p", "", "Nada encontrado para “" + els.search.value.trim() + "”."));
    els.tree.appendChild(empty);
    return;
  }

  const genres = groupLibrary(visible);
  for (const [genre, artists] of genres) {
    const genreTracks = visible.filter((t) => t.genre === genre);
    const genreNode = el("details", "genre");
    genreNode.open = true;
    genreNode.appendChild(nodeSummary(genre, genreTracks.length, genreTracks));

    for (const [artist, albums] of artists) {
      const artistTracks = genreTracks.filter((t) => t.artist === artist);
      const artistNode = el("details", "artist");
      artistNode.open = Boolean(query);
      artistNode.appendChild(nodeSummary(artist, artistTracks.length, artistTracks));

      for (const [album, albumTracks] of albums) {
        const albumNode = el("details", "album");
        albumNode.open = Boolean(query);
        albumNode.appendChild(nodeSummary(album, albumTracks.length, albumTracks, "album-name"));

        const list = el("ul", "track-list");
        albumTracks.forEach((track, i) => {
          const li = el("li");
          const btn = el("button", "track-item" + (state.current && state.current.id === track.id ? " playing" : ""));
          btn.type = "button";
          btn.dataset.trackId = String(track.id);
          btn.appendChild(el("span", "track-no", track.trackNo != null ? String(track.trackNo) : String(i + 1)));
          btn.appendChild(el("span", "track-name", track.title));
          btn.title = track.title + " — " + track.artist;
          btn.addEventListener("click", () => setQueue(albumTracks, i));
          li.appendChild(btn);
          list.appendChild(li);
        });
        albumNode.appendChild(list);
        artistNode.appendChild(albumNode);
      }
      genreNode.appendChild(artistNode);
    }
    els.tree.appendChild(genreNode);
  }
}

let searchTimer = null;
els.search.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(renderTree, 150);
});

els.playAll.addEventListener("click", () => {
  if (state.tracks.length) {
    setQueue(state.tracks, state.shuffle ? Math.floor(Math.random() * state.tracks.length) : 0);
  }
});

/* ---------------- fila ---------------- */

function setQueue(tracks, startIndex) {
  state.queue = tracks.slice();
  state.history = [];
  state.visited.clear();
  playAt(startIndex, { pushHistory: false });
}

function renderQueue() {
  els.queueList.innerHTML = "";
  if (!state.queue.length) {
    els.queueList.appendChild(el("li", "queue-empty",
      "Nada na fila ainda. Clique numa música, num álbum, num artista ou num gênero para montar a fila."));
    return;
  }
  state.queue.forEach((track, i) => {
    const li = el("li", "queue-item" + (i === state.queueIndex ? " playing" : ""));
    li.appendChild(el("span", "q-pos", i === state.queueIndex ? "♪" : String(i + 1)));

    const main = el("button", "q-main");
    main.type = "button";
    main.appendChild(el("span", "q-title", track.title));
    main.appendChild(el("span", "q-sub", track.artist + " · " + track.album + " · " + track.genre));
    main.addEventListener("click", () => playAt(i));
    li.appendChild(main);

    const remove = el("button", "q-remove", "✕");
    remove.type = "button";
    remove.title = "Remover da fila";
    remove.setAttribute("aria-label", "Remover " + track.title + " da fila");
    remove.addEventListener("click", () => {
      state.queue.splice(i, 1);
      if (i < state.queueIndex) state.queueIndex--;
      else if (i === state.queueIndex) {
        // removeu a que está tocando: para e limpa a seleção
        state.queueIndex = -1;
        state.current = null;
        els.audio.pause();
        els.audio.removeAttribute("src");
        stopPlaybackUI();
      }
      renderQueue();
      renderTreePlaying();
    });
    li.appendChild(remove);
    els.queueList.appendChild(li);
  });

  const playing = els.queueList.querySelector(".queue-item.playing");
  if (playing) playing.scrollIntoView({ block: "nearest" });
}

els.shuffleQueue.addEventListener("click", () => {
  if (state.queue.length < 2) return;
  const current = state.current;
  for (let i = state.queue.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [state.queue[i], state.queue[j]] = [state.queue[j], state.queue[i]];
  }
  state.queueIndex = current ? state.queue.indexOf(current) : -1;
  renderQueue();
});

els.clearQueue.addEventListener("click", () => {
  if (state.current) {
    state.queue = [state.current];
    state.queueIndex = 0;
  } else {
    state.queue = [];
    state.queueIndex = -1;
  }
  state.history = [];
  renderQueue();
});

/* ============================================================
   Reprodução
   ============================================================ */

function playAt(index, options = {}) {
  if (index < 0 || index >= state.queue.length) return;
  if (options.pushHistory !== false && state.queueIndex >= 0 && state.queueIndex !== index) {
    state.history.push(state.queueIndex);
  }
  state.queueIndex = index;
  const track = state.queue[index];
  state.current = track;
  state.visited.add(track.id);
  clearAB(false);

  if (state.objectUrl) URL.revokeObjectURL(state.objectUrl);
  state.objectUrl = URL.createObjectURL(track.file);
  els.audio.src = state.objectUrl;
  els.audio.playbackRate = parseFloat(els.speed.value) || 1;
  applyVolume();

  updateNowPlaying(track);
  renderQueue();
  renderTreePlaying();
  ensureVisualizer();

  els.audio.play().catch(() => {
    els.abStatus.textContent = "Não consegui tocar “" + track.title + "”. Toque no play para tentar de novo.";
  });
}

function updateNowPlaying(track) {
  els.trackGenre.textContent = track.genre;
  els.trackTitle.textContent = track.title;
  els.trackArtist.textContent = track.artist;
  els.trackAlbum.textContent = track.album;
  document.title = "♪ " + track.title + " — " + track.artist + " · Player";

  if (state.coverUrl) { URL.revokeObjectURL(state.coverUrl); state.coverUrl = null; }
  if (track.coverFile) {
    state.coverUrl = URL.createObjectURL(track.coverFile);
    els.artwork.src = state.coverUrl;
    els.artwork.hidden = false;
    els.artworkFallback.hidden = true;
  } else {
    els.artwork.hidden = true;
    els.artwork.removeAttribute("src");
    els.artworkFallback.hidden = false;
    const hue = hueFromString(track.artist + track.album);
    els.artworkFallback.style.background =
      "radial-gradient(circle at 30% 25%, rgba(255,255,255,0.25), transparent 45%)," +
      "linear-gradient(140deg, hsl(" + hue + " 75% 45%), hsl(" + ((hue + 70) % 360) + " 80% 55%))";
    els.artworkInitial.textContent = (track.artist || "♪").trim().charAt(0).toUpperCase() || "♪";
  }

  if ("mediaSession" in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist,
      album: track.album,
      artwork: state.coverUrl ? [{ src: state.coverUrl }] : [],
    });
  }
}

function stopPlaybackUI() {
  els.trackGenre.textContent = "Pronto para tocar";
  els.trackTitle.textContent = "Nenhuma música selecionada";
  els.trackArtist.textContent = state.tracks.length
    ? "Escolha uma música na biblioteca"
    : "Abra sua pasta de músicas para começar";
  els.trackAlbum.textContent = "";
  document.title = "Player — seu player de áudio";
  els.progress.value = "0";
  els.progress.style.setProperty("--fill", "0%");
  els.currentTime.textContent = "0:00";
  els.duration.textContent = "0:00";
  clearAB(false);
  updatePlayIcon();
}

function renderTreePlaying() {
  els.tree.querySelectorAll(".track-item").forEach((btn) => {
    btn.classList.toggle("playing",
      Boolean(state.current) && Number(btn.dataset.trackId) === state.current.id);
  });
}

function updatePlayIcon() {
  const playing = !els.audio.paused && !els.audio.ended && Boolean(state.current);
  els.playIcon.hidden = playing;
  els.pauseIcon.hidden = !playing;
  document.body.classList.toggle("playing", playing);
}

els.audio.addEventListener("play", updatePlayIcon);
els.audio.addEventListener("pause", updatePlayIcon);

els.play.addEventListener("click", togglePlay);
function togglePlay() {
  if (!state.current) {
    if (state.queue.length) playAt(0);
    else if (state.tracks.length) setQueue(state.tracks, 0);
    else openFolder();
    return;
  }
  if (els.audio.paused) {
    ensureVisualizer();
    els.audio.play().catch(() => {});
  } else {
    els.audio.pause();
  }
}

els.back.addEventListener("click", () => seekBy(-10));
els.forward.addEventListener("click", () => seekBy(10));
function seekBy(delta) {
  if (!state.current) return;
  els.audio.currentTime = Math.min(
    Math.max(0, els.audio.currentTime + delta),
    Number.isFinite(els.audio.duration) ? els.audio.duration : Infinity);
}

els.next.addEventListener("click", () => nextTrack(true));
els.prev.addEventListener("click", prevTrack);

function prevTrack() {
  if (!state.current) return;
  if (els.audio.currentTime > 3) {
    els.audio.currentTime = 0;
    return;
  }
  if (state.history.length) {
    playAt(state.history.pop(), { pushHistory: false });
    return;
  }
  let idx = state.queueIndex - 1;
  if (idx < 0) idx = state.repeat === "all" ? state.queue.length - 1 : 0;
  if (idx !== state.queueIndex) playAt(idx, { pushHistory: false });
  else els.audio.currentTime = 0;
}

function albumQueueIndexes() {
  if (!state.current) return [];
  const indexes = [];
  state.queue.forEach((t, i) => {
    if (t.genre === state.current.genre && t.artist === state.current.artist && t.album === state.current.album) {
      indexes.push(i);
    }
  });
  return indexes;
}

function nextTrack(manual) {
  if (!state.queue.length) return;

  // repetir o álbum: circula só dentro do álbum atual
  if (state.repeat === "album" && state.current) {
    const indexes = albumQueueIndexes();
    if (indexes.length) {
      const pos = indexes.indexOf(state.queueIndex);
      const nextPos = pos + 1;
      if (nextPos < indexes.length) { playAt(indexes[nextPos]); return; }
      playAt(indexes[0]); // volta ao início do álbum
      return;
    }
  }

  if (state.shuffle && state.queue.length > 1) {
    const unvisited = state.queue
      .map((t, i) => i)
      .filter((i) => i !== state.queueIndex && !state.visited.has(state.queue[i].id));
    if (unvisited.length) {
      playAt(unvisited[Math.floor(Math.random() * unvisited.length)]);
      return;
    }
    if (state.repeat === "all" || manual) {
      state.visited.clear();
      if (state.current) state.visited.add(state.current.id);
      let idx = state.queueIndex;
      while (idx === state.queueIndex) idx = Math.floor(Math.random() * state.queue.length);
      playAt(idx);
      return;
    }
    stopAtEnd();
    return;
  }

  const idx = state.queueIndex + 1;
  if (idx < state.queue.length) { playAt(idx); return; }
  if (state.repeat === "all" || manual) { playAt(0); return; }
  stopAtEnd();
}

function stopAtEnd() {
  els.audio.pause();
  els.audio.currentTime = 0;
  updatePlayIcon();
}

els.audio.addEventListener("ended", () => {
  // timer de desligamento tem prioridade sobre qualquer repetição
  if (state.sleep.mode === "end-of-track") { finishSleep(); return; }
  if (state.sleep.mode === "end-of-album" && isLastOfAlbumInQueue()) { finishSleep(); return; }

  if (state.repeat === "one") {
    els.audio.currentTime = 0;
    els.audio.play().catch(() => {});
    return;
  }
  nextTrack(false);
});

function isLastOfAlbumInQueue() {
  const indexes = albumQueueIndexes();
  return indexes.length > 0 && state.queueIndex === indexes[indexes.length - 1];
}

els.audio.addEventListener("error", () => {
  if (!state.current) return;
  els.abStatus.textContent = "Erro ao ler “" + state.current.title + "” — pulando para a próxima.";
  setTimeout(() => nextTrack(false), 600);
});

/* ---------------- progresso ---------------- */

function updateProgressUI() {
  const dur = els.audio.duration;
  const cur = els.audio.currentTime;
  els.currentTime.textContent = formatTime(cur);
  els.duration.textContent = formatTime(dur);
  if (!state.seeking && Number.isFinite(dur) && dur > 0) {
    const pct = (cur / dur) * 100;
    els.progress.value = String(Math.round((cur / dur) * 1000));
    els.progress.style.setProperty("--fill", pct + "%");
  }
  updateABMarkers();
}

els.audio.addEventListener("timeupdate", () => {
  // repetição A–B
  const { a, b } = state.ab;
  if (a != null && b != null && els.audio.currentTime >= b) {
    els.audio.currentTime = a;
  }
  updateProgressUI();
});
els.audio.addEventListener("loadedmetadata", updateProgressUI);
els.audio.addEventListener("durationchange", updateProgressUI);

els.progress.addEventListener("input", () => {
  state.seeking = true;
  const dur = els.audio.duration;
  if (Number.isFinite(dur) && dur > 0) {
    const target = (Number(els.progress.value) / 1000) * dur;
    els.currentTime.textContent = formatTime(target);
    els.progress.style.setProperty("--fill", (Number(els.progress.value) / 10) + "%");
  }
});
els.progress.addEventListener("change", () => {
  const dur = els.audio.duration;
  if (state.current && Number.isFinite(dur) && dur > 0) {
    els.audio.currentTime = (Number(els.progress.value) / 1000) * dur;
  }
  state.seeking = false;
  updateProgressUI();
});

/* ---------------- aleatório e repetição ---------------- */

function updateShuffleUI() {
  els.shuffle.classList.toggle("active", state.shuffle);
  els.shuffle.setAttribute("aria-pressed", String(state.shuffle));
}

els.shuffle.addEventListener("click", () => {
  state.shuffle = !state.shuffle;
  if (state.shuffle) {
    state.visited.clear();
    if (state.current) state.visited.add(state.current.id);
  }
  updateShuffleUI();
  saveSettings();
});

const REPEAT_MODES = [
  { mode: "off", label: "Repetir: desligado", badge: "" },
  { mode: "all", label: "Repetir: tudo", badge: "TUDO" },
  { mode: "one", label: "Repetir: esta faixa", badge: "1" },
  { mode: "album", label: "Repetir: álbum", badge: "ÁLBUM" },
];

function updateRepeatUI() {
  const info = REPEAT_MODES.find((r) => r.mode === state.repeat) || REPEAT_MODES[0];
  els.repeatLabel.textContent = info.label;
  els.repeatBadge.textContent = info.badge;
  els.repeatBadge.hidden = !info.badge;
  els.repeat.classList.toggle("active", state.repeat !== "off");
  els.repeat.setAttribute("aria-pressed", String(state.repeat !== "off"));
}

els.repeat.addEventListener("click", () => {
  const i = REPEAT_MODES.findIndex((r) => r.mode === state.repeat);
  state.repeat = REPEAT_MODES[(i + 1) % REPEAT_MODES.length].mode;
  updateRepeatUI();
  saveSettings();
});

/* ---------------- repetição A–B ---------------- */

function updateABMarkers() {
  const dur = els.audio.duration;
  const { a, b } = state.ab;
  const hasDur = Number.isFinite(dur) && dur > 0;

  els.markerA.hidden = !(hasDur && a != null);
  els.markerB.hidden = !(hasDur && b != null);
  els.abRange.hidden = !(hasDur && a != null && b != null);
  if (hasDur && a != null) els.markerA.style.left = (a / dur) * 100 + "%";
  if (hasDur && b != null) els.markerB.style.left = (b / dur) * 100 + "%";
  if (hasDur && a != null && b != null) {
    els.abRange.style.left = (a / dur) * 100 + "%";
    els.abRange.style.width = ((b - a) / dur) * 100 + "%";
  }
  els.setA.classList.toggle("active", a != null);
  els.setB.classList.toggle("active", b != null);
}

function updateABStatus() {
  const { a, b } = state.ab;
  if (a != null && b != null) {
    els.abStatus.textContent = "Repetindo o trecho de " + formatTime(a) + " até " + formatTime(b) + " (A–B)";
  } else if (a != null) {
    els.abStatus.textContent = "Ponto A marcado em " + formatTime(a) + " — agora marque o ponto B.";
  } else {
    els.abStatus.textContent = "";
  }
  updateABMarkers();
}

function clearAB(announce = true) {
  state.ab = { a: null, b: null };
  if (announce) updateABStatus();
  else { els.abStatus.textContent = ""; updateABMarkers(); }
}

els.setA.addEventListener("click", () => {
  if (!state.current) { els.abStatus.textContent = "Toque uma música primeiro para marcar o ponto A."; return; }
  state.ab.a = els.audio.currentTime;
  if (state.ab.b != null && state.ab.b <= state.ab.a) state.ab.b = null;
  updateABStatus();
});

els.setB.addEventListener("click", () => {
  if (!state.current) { els.abStatus.textContent = "Toque uma música primeiro para marcar o ponto B."; return; }
  if (state.ab.a == null) state.ab.a = 0;
  if (els.audio.currentTime <= state.ab.a + 0.2) {
    els.abStatus.textContent = "O ponto B precisa ficar depois do ponto A (" + formatTime(state.ab.a) + "). Avance um pouco e marque de novo.";
    return;
  }
  state.ab.b = els.audio.currentTime;
  updateABStatus();
});

els.clearAB.addEventListener("click", () => clearAB(true));

/* ---------------- timer de desligamento automático ---------------- */

function clearSleep() {
  if (state.sleep.timer) clearInterval(state.sleep.timer);
  state.sleep = { mode: "off", endsAt: null, timer: null };
  els.sleepCountdown.textContent = "";
  applyVolume(); // restaura o volume caso estivesse no fade-out
}

function finishSleep() {
  els.audio.pause();
  clearSleep();
  els.sleepSelect.value = "off";
  els.abStatus.textContent = "Timer de desligamento: reprodução encerrada. Boa noite! 🌙";
  updatePlayIcon();
}

function startSleepMinutes(minutes) {
  clearSleep();
  state.sleep.mode = "timer";
  state.sleep.endsAt = Date.now() + minutes * 60 * 1000;
  state.sleep.timer = setInterval(tickSleep, 250);
  tickSleep();
}

function tickSleep() {
  if (state.sleep.mode !== "timer" || !state.sleep.endsAt) return;
  const remaining = state.sleep.endsAt - Date.now();
  if (remaining <= 0) { finishSleep(); return; }
  els.sleepCountdown.textContent = "⏰ " + formatTime(remaining / 1000);
  // fade-out suave nos últimos 15 segundos
  if (remaining < 15000 && !state.muted) {
    els.audio.volume = state.baseVolume * (remaining / 15000);
  }
}

els.sleepSelect.addEventListener("change", () => {
  const value = els.sleepSelect.value;
  if (value === "off") { clearSleep(); return; }
  if (value === "end-of-track" || value === "end-of-album") {
    clearSleep();
    state.sleep.mode = value;
    els.sleepCountdown.textContent = value === "end-of-track"
      ? "⏰ para no fim da faixa"
      : "⏰ para no fim do álbum";
    return;
  }
  if (value === "custom") {
    const answer = window.prompt("Desligar daqui a quantos minutos?", "20");
    const minutes = parseFloat(String(answer || "").replace(",", "."));
    if (!Number.isFinite(minutes) || minutes <= 0) {
      els.sleepSelect.value = state.sleep.mode === "timer" ? "custom" : "off";
      if (state.sleep.mode !== "timer") clearSleep();
      return;
    }
    startSleepMinutes(minutes);
    return;
  }
  startSleepMinutes(parseInt(value, 10));
});

/* ---------------- volume e velocidade ---------------- */

function applyVolume() {
  els.audio.volume = state.muted ? 0 : state.baseVolume;
  els.volume.style.setProperty("--fill", (state.muted ? 0 : state.baseVolume * 100) + "%");
}

els.volume.addEventListener("input", () => {
  state.baseVolume = Number(els.volume.value) / 100;
  state.muted = state.baseVolume === 0;
  applyVolume();
  saveSettings();
});

els.mute.addEventListener("click", () => {
  state.muted = !state.muted;
  if (!state.muted && state.baseVolume === 0) {
    state.baseVolume = 0.8;
    els.volume.value = "80";
  }
  applyVolume();
});

els.speed.addEventListener("change", () => {
  els.audio.playbackRate = parseFloat(els.speed.value) || 1;
  saveSettings();
});

/* ---------------- visualizador ---------------- */

let audioCtx = null;
let analyser = null;

function ensureVisualizer() {
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioCtx = new Ctx();
      const source = audioCtx.createMediaElementSource(els.audio);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      source.connect(analyser);
      analyser.connect(audioCtx.destination);
      drawVisualizer();
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
  } catch (_) { /* visualizador é enfeite: se falhar, a música continua */ }
}

function drawVisualizer() {
  const canvas = els.visualizer;
  const ctx = canvas.getContext("2d");
  const data = new Uint8Array(analyser.frequencyBinCount);
  const bars = 36;

  function frame() {
    requestAnimationFrame(frame);
    const { width, height } = canvas;
    ctx.clearRect(0, 0, width, height);
    if (els.audio.paused) return;
    analyser.getByteFrequencyData(data);
    const barW = width / bars;
    const gradient = ctx.createLinearGradient(0, height, 0, 0);
    gradient.addColorStop(0, "rgba(255,92,122,0.85)");
    gradient.addColorStop(1, "rgba(255,179,92,0.9)");
    ctx.fillStyle = gradient;
    for (let i = 0; i < bars; i++) {
      const v = data[Math.floor((i / bars) * data.length * 0.75)] / 255;
      const h = Math.max(3, v * height);
      const x = i * barW + barW * 0.18;
      const w = barW * 0.64;
      ctx.beginPath();
      ctx.roundRect(x, height - h, w, h, 4);
      ctx.fill();
    }
  }
  frame();
}

/* ---------------- teclado e mídia do sistema ---------------- */

window.addEventListener("keydown", (e) => {
  const tag = (e.target && e.target.tagName) || "";
  if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
  switch (e.key) {
    case " ":
      e.preventDefault();
      togglePlay();
      break;
    case "ArrowLeft": seekBy(-10); break;
    case "ArrowRight": seekBy(10); break;
    case "ArrowUp":
      e.preventDefault();
      state.baseVolume = Math.min(1, state.baseVolume + 0.05);
      state.muted = false;
      els.volume.value = String(Math.round(state.baseVolume * 100));
      applyVolume(); saveSettings();
      break;
    case "ArrowDown":
      e.preventDefault();
      state.baseVolume = Math.max(0, state.baseVolume - 0.05);
      els.volume.value = String(Math.round(state.baseVolume * 100));
      applyVolume(); saveSettings();
      break;
    case "n": case "N": nextTrack(true); break;
    case "p": case "P": prevTrack(); break;
    case "s": case "S": els.shuffle.click(); break;
    case "r": case "R": els.repeat.click(); break;
    case "m": case "M": els.mute.click(); break;
  }
});

if ("mediaSession" in navigator) {
  navigator.mediaSession.setActionHandler("play", () => els.audio.play().catch(() => {}));
  navigator.mediaSession.setActionHandler("pause", () => els.audio.pause());
  navigator.mediaSession.setActionHandler("nexttrack", () => nextTrack(true));
  navigator.mediaSession.setActionHandler("previoustrack", prevTrack);
  navigator.mediaSession.setActionHandler("seekbackward", () => seekBy(-10));
  navigator.mediaSession.setActionHandler("seekforward", () => seekBy(10));
}

/* ---------------- início ---------------- */

loadSettings();
restoreRootHandleButton();
updatePlayIcon();
