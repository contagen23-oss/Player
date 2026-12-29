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
  reload: $("reloadBtn"),
  directoryName: $("directoryName"),
  directoryForm: $("directoryForm"),
  directoryInput: $("directoryInput"),
  sourceSelect: $("sourceSelect"),
  driveFields: $("driveFields"),
  githubFields: $("githubFields"),
  driveFolderInput: $("driveFolderInput"),
  driveKeyInput: $("driveKeyInput"),
  resetSourceBtn: $("resetSourceBtn"),
  directoryConfig: $("directoryConfig"),
  playerBar: $("playerBar"),
  expand: $("expandBtn"),
  playerExtra: $("playerExtra"),
  tabLibrary: $("tabLibrary"),
  tabQueue: $("tabQueue"),
  libraryPanel: $("libraryPanel"),
  queuePanel: $("queuePanel"),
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
};

const collator = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });

const state = {
  directory: "",
  tracks: [],            // todas as músicas da biblioteca
  queue: [],             // fila atual (referências para tracks)
  queueIndex: -1,
  current: null,         // música atual
  history: [],           // índices já tocados (para "anterior" no aleatório)
  visited: new Set(),    // ids já tocados no ciclo aleatório
  shuffle: false,
  repeat: "off",         // off | all | one | album
  ab: { a: null, b: null },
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
   Diretório da biblioteca
   O player tem o seu diretório configurado (config.js) e
   carrega esse diretório sozinho ao abrir. A lista de
   arquivos vem, nesta ordem:
   1. de um biblioteca.json dentro do diretório, se existir;
   2. da árvore de arquivos do repositório (API do GitHub).
   ============================================================ */

const CONFIG = window.PLAYER_CONFIG || {};

function localOverride() {
  try { return JSON.parse(localStorage.getItem("player-fonte") || "{}"); }
  catch (_) { return {}; }
}

function effectiveConfig() {
  const over = localOverride();
  const driveCfg = CONFIG.drive || {};
  const githubCfg = CONFIG.github || {};
  return {
    fonte: over.fonte || CONFIG.fonte || "drive",
    diretorio: (over.diretorio || githubCfg.diretorio || CONFIG.diretorio || "musicas")
      .replace(/^\/+|\/+$/g, "") || "musicas",
    // Um teste local em branco nunca apaga a configuração oficial do config.js.
    pastaId: over.pastaId ? over.pastaId : (driveCfg.pastaId || ""),
    chaveApi: over.chaveApi ? over.chaveApi : (driveCfg.chaveApi || ""),
  };
}

function repositoryInfo() {
  const githubCfg = CONFIG.github || {};
  const host = window.location.hostname || "";
  if (host.endsWith(".github.io")) {
    const owner = host.replace(/\.github\.io$/, "");
    const repo = window.location.pathname.split("/").filter(Boolean)[0] || "";
    if (owner && repo) return { owner, repo, branch: githubCfg.branch || CONFIG.branch || "main" };
  }
  const parts = String(githubCfg.repositorio || CONFIG.repositorio || "").split("/");
  return { owner: parts[0] || "", repo: parts[1] || "", branch: githubCfg.branch || CONFIG.branch || "main" };
}

function encodePath(p) {
  return p.split("/").map(encodeURIComponent).join("/");
}

function fileUrl(repoPath) {
  const { owner, repo, branch } = repositoryInfo();
  const host = window.location.hostname || "";
  if (host.endsWith(".github.io") && repo) {
    return window.location.origin + "/" + repo + "/" + encodePath(repoPath);
  }
  if (owner && repo) {
    return "https://raw.githubusercontent.com/" + owner + "/" + repo + "/" + branch + "/" + encodePath(repoPath);
  }
  return encodePath(repoPath);
}

async function fetchManifest(directory) {
  try {
    const res = await fetch(encodePath(directory) + "/biblioteca.json", { cache: "no-store" });
    if (!res.ok) return null;
    const data = await res.json();
    const list = Array.isArray(data) ? data : (data.musicas || data.arquivos || []);
    if (!Array.isArray(list) || !list.length) return null;
    return list
      .map((item) => (typeof item === "string" ? item : item && item.path))
      .filter(Boolean)
      .map((p) => {
        const clean = p.replace(/^\/+/, "");
        const repoPath = clean.startsWith(directory + "/") ? clean : directory + "/" + clean;
        return { path: repoPath, url: fileUrl(repoPath) };
      });
  } catch (_) {
    return null;
  }
}

async function fetchDirectoryTree(directory) {
  const { owner, repo, branch } = repositoryInfo();
  if (!owner || !repo) throw new Error("repositório não configurado");
  const api = "https://api.github.com/repos/" + owner + "/" + repo +
    "/git/trees/" + encodeURIComponent(branch) + "?recursive=1";
  const res = await fetch(api, { headers: { Accept: "application/vnd.github+json" } });
  if (!res.ok) throw new Error("GitHub respondeu " + res.status);
  const data = await res.json();
  const prefix = directory + "/";
  return (data.tree || [])
    .filter((node) => node.type === "blob" && node.path.startsWith(prefix))
    .map((node) => ({ path: node.path, url: fileUrl(node.path) }));
}

/* ---- Google Drive (pasta pública + chave de API restrita) ---- */

function extractDriveId(value) {
  const v = String(value || "").trim();
  const folderMatch = v.match(/\/folders\/([\w-]+)/);
  if (folderMatch) return folderMatch[1];
  const idMatch = v.match(/[?&]id=([\w-]+)/);
  if (idMatch) return idMatch[1];
  return v;
}

async function driveListChildren(folderId, chaveApi) {
  const children = [];
  let pageToken = "";
  do {
    const params = new URLSearchParams({
      q: "'" + folderId + "' in parents and trashed = false",
      fields: "nextPageToken,files(id,name,mimeType)",
      pageSize: "1000",
      key: chaveApi,
    });
    if (pageToken) params.set("pageToken", pageToken);
    const res = await fetch("https://www.googleapis.com/drive/v3/files?" + params.toString());
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const detail = data && data.error && data.error.message ? data.error.message : "HTTP " + res.status;
      if (res.status === 400) throw new Error("chave de API inválida ou Drive API não ativada (" + detail + ")");
      if (res.status === 403) throw new Error("acesso negado — confira se a pasta está pública e se a chave está restringida ao endereço do player (" + detail + ")");
      if (res.status === 404) throw new Error("pasta não encontrada — confira o ID/link da pasta (" + detail + ")");
      throw new Error(detail);
    }
    children.push(...(data.files || []));
    pageToken = data.nextPageToken || "";
  } while (pageToken);
  return children;
}

async function fetchDriveTree(pastaId, chaveApi) {
  const rootId = extractDriveId(pastaId);
  if (!rootId) throw new Error("falta o ID/link da pasta do Drive");
  if (!chaveApi) throw new Error("falta a chave de API do Google Cloud");
  const entries = [];
  const visited = new Set();
  let level = [{ id: rootId, path: "" }];
  while (level.length) {
    const nextLevel = [];
    const results = await Promise.all(level.map(async (folder) => {
      if (visited.has(folder.id)) return [];
      visited.add(folder.id);
      const children = await driveListChildren(folder.id, chaveApi);
      return children.map((child) => ({ child, parentPath: folder.path }));
    }));
    for (const item of results.flat()) {
      const relPath = item.parentPath ? item.parentPath + "/" + item.child.name : item.child.name;
      if (item.child.mimeType === "application/vnd.google-apps.folder") {
        nextLevel.push({ id: item.child.id, path: relPath });
      } else {
        entries.push({
          path: relPath,
          url: "https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(item.child.id) +
            "?alt=media&key=" + encodeURIComponent(chaveApi),
        });
      }
    }
    level = nextLevel;
  }
  return entries;
}

function syncConfigUI(cfg) {
  els.sourceSelect.value = cfg.fonte;
  els.directoryInput.value = cfg.diretorio;
  els.driveFolderInput.value = cfg.pastaId || "";
  els.driveKeyInput.value = cfg.chaveApi || "";
  els.driveFields.hidden = cfg.fonte !== "drive";
  els.githubFields.hidden = cfg.fonte !== "github";
  els.directoryName.textContent = cfg.fonte === "drive" ? "Google Drive" : cfg.diretorio;
  const official = CONFIG.drive || {};
  const officialReady = (CONFIG.fonte || "drive") === "drive" && official.pastaId && official.chaveApi;
  const hasLocalTest = Object.keys(localOverride()).length > 0;
  // Depois que a configuração oficial estiver completa, os campos de teste
  // somem da interface. Se houver um teste local, eles continuam visíveis
  // para a pessoa poder voltar à configuração oficial.
  els.directoryConfig.hidden = Boolean(officialReady && !hasLocalTest);
}

async function loadLibrary() {
  const cfg = effectiveConfig();
  state.source = cfg.fonte;
  state.directory = cfg.fonte === "drive" ? "Google Drive" : cfg.diretorio;
  syncConfigUI(cfg);
  els.libraryStats.textContent = "Carregando a biblioteca…";
  els.tree.innerHTML = "";
  const loading = el("div", "empty-state");
  loading.appendChild(el("span", "empty-disc"));
  const p = el("p");
  p.appendChild(el("strong", "", "Carregando sua biblioteca…"));
  loading.appendChild(p);
  loading.appendChild(el("p", "", cfg.fonte === "drive"
    ? "Lendo a pasta do Google Drive e montando gêneros, artistas e álbuns."
    : "Lendo o diretório " + cfg.diretorio + " e montando gêneros, artistas e álbuns."));
  els.tree.appendChild(loading);

  try {
    let entries;
    if (cfg.fonte === "drive") {
      entries = await fetchDriveTree(cfg.pastaId, cfg.chaveApi);
      buildLibrary("", entries);
    } else {
      entries = await fetchManifest(cfg.diretorio);
      if (!entries) entries = await fetchDirectoryTree(cfg.diretorio);
      buildLibrary(cfg.diretorio, entries);
    }
  } catch (err) {
    els.directoryConfig.hidden = false;
    els.libraryStats.textContent = "Não consegui carregar a biblioteca";
    els.tree.innerHTML = "";
    const empty = el("div", "empty-state");
    empty.appendChild(el("span", "empty-disc"));
    const p1 = el("p");
    p1.appendChild(el("strong", "", cfg.fonte === "drive"
      ? "Falta configurar o Google Drive."
      : "Não consegui ler o diretório " + cfg.diretorio + "."));
    empty.appendChild(p1);
    empty.appendChild(el("p", "", cfg.fonte === "drive"
      ? "Compartilhe a pasta de músicas como pública no Drive, crie a chave de API restrita no Google Cloud e preencha os dois campos em “Fonte da biblioteca” acima — ou deixe os dois no config.js para o player abrir funcionando em qualquer aparelho. Detalhe: " +
        (err && err.message ? err.message : err)
      : "Confira se a pasta existe no repositório e se o nome está certo na configuração. Detalhe: " +
        (err && err.message ? err.message : err)));
    const retry = el("button", "btn btn-small btn-primary", "Tentar de novo");
    retry.type = "button";
    retry.addEventListener("click", loadLibrary);
    empty.appendChild(retry);
    els.tree.appendChild(empty);
  }
}

els.reload.addEventListener("click", loadLibrary);

els.sourceSelect.addEventListener("change", () => {
  els.driveFields.hidden = els.sourceSelect.value !== "drive";
  els.githubFields.hidden = els.sourceSelect.value !== "github";
});

els.directoryForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const override = {
    fonte: els.sourceSelect.value,
    diretorio: els.directoryInput.value.trim().replace(/^\/+|\/+$/g, "") || "musicas",
    pastaId: els.driveFolderInput.value.trim(),
    chaveApi: els.driveKeyInput.value.trim(),
  };
  try { localStorage.setItem("player-fonte", JSON.stringify(override)); } catch (_) { /* ignora */ }
  loadLibrary();
});

els.resetSourceBtn.addEventListener("click", () => {
  try { localStorage.removeItem("player-fonte"); } catch (_) { /* ignora */ }
  loadLibrary();
});

/* ============================================================
   Montagem da biblioteca: Gênero → Artista → Álbum → Músicas
   ============================================================ */

function parseTrackPath(relativePath) {
  const parts = relativePath.split("/").filter(Boolean);
  const fileName = parts.pop() || relativePath;
  const dirs = parts; // gênero / artista / álbum (dentro do diretório)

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

  return { genre, artist, album, title, trackNo, dirPath: dirs.join("/") };
}

function buildLibrary(directory, entries) {
  if (directory) state.directory = directory;
  const prefix = directory ? directory + "/" : "";
  const relative = (p) => (prefix && p.startsWith(prefix) ? p.slice(prefix.length) : p);

  // capas: melhor imagem de cada pasta de álbum
  const covers = new Map();
  for (const entry of entries) {
    const name = entry.path.split("/").pop() || "";
    if (!IMAGE_EXTS.has(extOf(name))) continue;
    const rel = relative(entry.path);
    const dir = rel.split("/").slice(0, -1).join("/");
    const baseName = name.replace(/\.[^.]+$/, "").toLowerCase();
    const score = COVER_NAMES.indexOf(baseName);
    const current = covers.get(dir);
    if (!current || (score >= 0 && (current.score < 0 || score < current.score))) {
      covers.set(dir, { url: entry.url, score });
    }
  }

  let id = 0;
  state.tracks = entries
    .filter((entry) => AUDIO_EXTS.has(extOf(entry.path)))
    .map((entry) => {
      const meta = parseTrackPath(relative(entry.path));
      const cover = covers.get(meta.dirPath);
      return {
        id: id++,
        url: entry.url,
        path: entry.path,
        genre: meta.genre,
        artist: meta.artist,
        album: meta.album,
        title: meta.title,
        trackNo: meta.trackNo,
        coverUrl: cover ? cover.url : null,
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
  els.audio.pause();
  els.audio.removeAttribute("src");
  stopPlaybackUI();

  const albums = new Set(state.tracks.map((t) => t.genre + "|" + t.artist + "|" + t.album)).size;
  const artists = new Set(state.tracks.map((t) => t.genre + "|" + t.artist)).size;
  const genres = new Set(state.tracks.map((t) => t.genre)).size;

  els.libraryStats.textContent = state.tracks.length
    ? state.tracks.length + " músicas · " + albums + " álbuns · " +
      artists + " artistas · " + genres + (genres === 1 ? " gênero" : " gêneros")
    : (state.source === "drive" ? "Pasta do Drive ainda sem músicas" : "Diretório " + directory + " ainda sem músicas");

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
    const p1 = el("p"); p1.appendChild(el("strong", "", state.source === "drive" ? "A pasta do Drive ainda não tem músicas." : "O diretório " + state.directory + " ainda não tem músicas."));
    empty.appendChild(p1);
    const hint = el("p");
    if (state.source === "drive") {
      hint.appendChild(document.createTextNode("Coloque suas músicas na pasta pública do Drive, nesta estrutura: "));
      hint.appendChild(el("code", "", "Gênero/Artista/Álbum/01 - Música.mp3"));
    } else {
      hint.appendChild(document.createTextNode("Envie suas músicas para o diretório "));
      hint.appendChild(el("code", "", state.directory));
      hint.appendChild(document.createTextNode(" do repositório, nesta estrutura: "));
      hint.appendChild(el("code", "", state.directory + "/Gênero/Artista/Álbum/01 - Música.mp3"));
    }
    hint.appendChild(document.createTextNode(". Ao recarregar, o player monta a biblioteca sozinho."));
    empty.appendChild(hint);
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

  els.audio.src = track.url;
  els.audio.playbackRate = parseFloat(els.speed.value) || 1;
  applyVolume();

  updateNowPlaying(track);
  renderQueue();
  renderTreePlaying();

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

  if (track.coverUrl) {
    els.artwork.src = track.coverUrl;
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
      artwork: track.coverUrl ? [{ src: track.coverUrl }] : [],
    });
  }
}

function stopPlaybackUI() {
  els.trackGenre.textContent = "Pronto para tocar";
  els.trackTitle.textContent = "Nenhuma música selecionada";
  els.trackArtist.textContent = "Escolha uma música na biblioteca";
  els.trackAlbum.textContent = "";
  document.title = "Player — seu player de áudio";
  els.progress.value = "0";
  els.progress.style.setProperty("--fill", "0%");
  els.currentTime.textContent = "0:00";
  els.duration.textContent = "0:00";
  clearAB(false);
  if ("mediaSession" in navigator) {
    navigator.mediaSession.metadata = null;
    navigator.mediaSession.playbackState = "none";
    if ("setPositionState" in navigator.mediaSession) {
      try { navigator.mediaSession.setPositionState(); } catch (_) {}
    }
  }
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
  if ("mediaSession" in navigator) {
    navigator.mediaSession.playbackState = state.current
      ? (playing ? "playing" : "paused")
      : "none";
  }
  updateMediaPositionState();
  if (playing) startVisualizer();
  else stopVisualizer();
}

function updateMediaPositionState() {
  if (!("mediaSession" in navigator) || !("setPositionState" in navigator.mediaSession)) return;
  const duration = els.audio.duration;
  if (!state.current || !Number.isFinite(duration) || duration <= 0) return;
  try {
    navigator.mediaSession.setPositionState({
      duration,
      playbackRate: els.audio.playbackRate || 1,
      position: Math.min(Math.max(els.audio.currentTime || 0, 0), duration),
    });
  } catch (_) { /* alguns navegadores recusam estados parciais */ }
}

els.audio.addEventListener("play", updatePlayIcon);
els.audio.addEventListener("playing", updatePlayIcon);
els.audio.addEventListener("pause", updatePlayIcon);
els.audio.addEventListener("ratechange", updateMediaPositionState);
els.audio.addEventListener("seeked", updateMediaPositionState);

els.play.addEventListener("click", togglePlay);
function togglePlay() {
  if (!state.current) {
    if (state.queue.length) playAt(0);
    else if (state.tracks.length) setQueue(state.tracks, 0);
    else loadLibrary();
    return;
  }
  if (els.audio.paused) {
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
  updateMediaPositionState();
});
els.audio.addEventListener("loadedmetadata", () => {
  updateProgressUI();
  updateMediaPositionState();
});
els.audio.addEventListener("durationchange", () => {
  updateProgressUI();
  updateMediaPositionState();
});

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

/* ---------------- visualizador ----------------
   As barrinhas são só enfeite e NÃO leem o áudio de verdade.
   Antes elas usavam a Web Audio API (createMediaElementSource), que
   desvia o som do elemento <audio> para um AudioContext. Com a tela
   bloqueada o Android suspende esse contexto e a música parava — e o
   Chrome nem mostra notificação de mídia para som da Web Audio API.
   Tocando direto no elemento <audio>, o Player continua em segundo
   plano e aparece nos controles de mídia, como um player normal. */

let visualizerFrame = null;

function startVisualizer() {
  if (visualizerFrame != null) return;
  if (els.audio.paused || document.hidden || els.playerExtra.hidden) return;
  const canvas = els.visualizer;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const bars = 36;

  function frame(now) {
    visualizerFrame = null;
    if (els.audio.paused || document.hidden || els.playerExtra.hidden) return;
    const { width, height } = canvas;
    ctx.clearRect(0, 0, width, height);
    const barW = width / bars;
    const gradient = ctx.createLinearGradient(0, height, 0, 0);
    gradient.addColorStop(0, "rgba(255,92,122,0.85)");
    gradient.addColorStop(1, "rgba(255,179,92,0.9)");
    ctx.fillStyle = gradient;
    const t = now / 1000;
    for (let i = 0; i < bars; i++) {
      const wave =
        0.45 +
        0.28 * Math.sin(t * 2.7 + i * 0.55) +
        0.18 * Math.sin(t * 5.1 + i * 1.35) +
        0.09 * Math.sin(t * 9.3 + i * 2.6);
      const v = Math.min(1, Math.max(0.06, wave));
      const h = Math.max(3, v * height);
      const x = i * barW + barW * 0.18;
      const w = barW * 0.64;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, height - h, w, h, 4);
      else ctx.rect(x, height - h, w, h);
      ctx.fill();
    }
    visualizerFrame = requestAnimationFrame(frame);
  }
  visualizerFrame = requestAnimationFrame(frame);
}

function stopVisualizer() {
  if (visualizerFrame != null) cancelAnimationFrame(visualizerFrame);
  visualizerFrame = null;
}

document.addEventListener("visibilitychange", () => {
  // Só a animação pausa com a tela bloqueada; o áudio segue tocando.
  if (document.hidden) stopVisualizer();
  else startVisualizer();
});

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
  const setMediaHandler = (action, handler) => {
    try { navigator.mediaSession.setActionHandler(action, handler); } catch (_) {}
  };
  setMediaHandler("play", () => els.audio.play().catch(() => {}));
  setMediaHandler("pause", () => els.audio.pause());
  setMediaHandler("stop", () => stopAtEnd());
  setMediaHandler("nexttrack", () => nextTrack(true));
  setMediaHandler("previoustrack", prevTrack);
  setMediaHandler("seekbackward", (details) => seekBy(-(details.seekOffset || 10)));
  setMediaHandler("seekforward", (details) => seekBy(details.seekOffset || 10));
  setMediaHandler("seekto", (details) => {
    if (!state.current || details.seekTime == null) return;
    if (details.fastSeek && "fastSeek" in els.audio) els.audio.fastSeek(details.seekTime);
    else els.audio.currentTime = details.seekTime;
    updateMediaPositionState();
  });
}

/* ---------------- início ---------------- */

function showTab(which) {
  const library = which === "library";
  els.tabLibrary.classList.toggle("active", library);
  els.tabQueue.classList.toggle("active", !library);
  els.libraryPanel.classList.toggle("active", library);
  els.queuePanel.classList.toggle("active", !library);
}
els.tabLibrary.addEventListener("click", () => showTab("library"));
els.tabQueue.addEventListener("click", () => showTab("queue"));

els.expand.addEventListener("click", () => {
  const expanded = els.playerBar.classList.toggle("expanded");
  els.playerExtra.hidden = !expanded;
  els.expand.setAttribute("aria-expanded", String(expanded));
  if (expanded) startVisualizer();
  else stopVisualizer();
});

if ("serviceWorker" in navigator && window.isSecureContext) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}

loadSettings();
updatePlayIcon();
loadLibrary();
