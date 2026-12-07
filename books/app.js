(() => {
  const STORE = "bookshelf.v1";
  const COLOR_VERSION = 2; // bump to re-extract spine colors after tweaking the algorithm
  const SHELVES = [
    { id: "read", title: "Read", kicker: "finished" },
    { id: "reading", title: "Currently reading", kicker: "on the nightstand" },
    { id: "tbr", title: "Want to read", kicker: "the pile" },
  ];
  const PALETTE = ["#1f3a5f", "#c4452d", "#e8b84a", "#2f5d50", "#6d4b8c", "#d9d2c3", "#161616",
    "#ece6da", "#3d6fb6", "#b5651d", "#6b8f71", "#f08a5d", "#8a1c2b", "#f2c6c2", "#9fb8c8"];

  // ── mode: Supabase (shared, owner edits) or local (this browser only) ──
  const CFG = window.BOOKSHELF_CONFIG || {};
  const remote = !!(CFG.supabaseUrl && CFG.supabaseAnonKey);
  const sb = remote && window.supabase ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey) : null;
  let session = null;
  let canEdit = !remote;
  let loading = remote;

  // ── state ───────────────────────────────────────────
  let books = remote ? [] : load();
  let filter = "all";
  let sort = "genre";
  let openId = null;

  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function uid() { return Math.random().toString(36).slice(2, 10); }
  function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE));
      if (Array.isArray(saved)) return saved;
    } catch {}
    return (window.DEFAULT_BOOKS || []).map((b) => ({ id: uid(), ...b }));
  }
  function save() {
    if (remote) return;
    try { localStorage.setItem(STORE, JSON.stringify(books)); } catch {}
  }

  // JS field ↔ database column
  const COLS = { title: "title", author: "author", genre: "genre", shelf: "shelf", rating: "rating",
    progress: "progress", note: "note", isbn: "isbn", cover: "cover", coverId: "cover_id", pages: "pages",
    year: "year", color: "color", colorAuto: "color_auto", colorV: "color_v", lookedUp: "looked_up" };
  function toRow(b) {
    const row = {};
    for (const [k, c] of Object.entries(COLS)) if (b[k] !== undefined) row[c] = b[k];
    return row;
  }
  function fromRow(r) {
    const b = { id: r.id };
    for (const [k, c] of Object.entries(COLS)) if (r[c] !== null && r[c] !== undefined) b[k] = r[c];
    return b;
  }

  function notice(html) {
    const n = $("#notice");
    n.innerHTML = html || "";
    n.hidden = !html;
  }

  async function loadRemote() {
    if (!sb) { notice("Couldn't load the Supabase library — check your connection."); return; }
    const { data, error } = await sb.from("books").select("*").order("created_at");
    if (error) { notice(`Couldn't load books: ${esc(error.message)}`); return; }
    books = data.map(fromRow);
  }

  // Save a change. Local: whole list to localStorage. Remote: debounced row update (owner only).
  const pending = {}, timers = {};
  function persist(id, patch) {
    if (!remote) return save();
    if (!canEdit) return; // visitors keep derived data (covers/colors) in memory only
    pending[id] = { ...pending[id], ...patch };
    clearTimeout(timers[id]);
    timers[id] = setTimeout(async () => {
      const p = pending[id]; delete pending[id];
      const { error } = await sb.from("books").update(toRow(p)).eq("id", id);
      if (error) notice(`Couldn't save: ${esc(error.message)}`);
    }, 500);
  }
  async function createBooks(list) {
    if (!remote) {
      const made = list.map((b) => ({ ...b, id: uid() }));
      books.push(...made); save(); return made;
    }
    const { data, error } = await sb.from("books").insert(list.map(toRow)).select();
    if (error) { alert(`Couldn't add: ${error.message}`); return []; }
    const made = data.map(fromRow);
    books.push(...made);
    return made;
  }
  async function removeBook(id) {
    if (remote) {
      const { error } = await sb.from("books").delete().eq("id", id);
      if (error) { alert(`Couldn't remove: ${error.message}`); return; }
    }
    books = books.filter((x) => x.id !== id);
    save();
  }

  // ── book geometry & color ───────────────────────────
  function dims(b) {
    const pages = b.pages || 280 + (hash(b.title) % 160);
    const w = Math.round(Math.max(26, Math.min(60, 16 + pages / 14)));
    const h = 214 + (hash(b.title + b.author) % 46);
    const d = Math.round(h * 0.67);
    return { w, h, d };
  }
  function spineColor(b) {
    return b.color || PALETTE[hash(b.title) % PALETTE.length];
  }
  function inkFor(hex) {
    const n = parseInt(hex.slice(1), 16);
    const [r, g, bl] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl > 0.4 ? "#1b1a17" : "#f6f3ee";
  }
  function coverUrl(b, size = "L") {
    if (b.cover) return b.cover;
    if (b.coverId) return `https://covers.openlibrary.org/b/id/${b.coverId}-${size}.jpg`;
    if (b.isbn) return `https://covers.openlibrary.org/b/isbn/${b.isbn}-${size}.jpg?default=false`;
    return null;
  }

  // Genres are specific on purpose: "Non-fiction" alone is too broad to be useful.
  // Order matters: the first rule that matches wins.
  const GENRE_RULES = [
    // fiction
    [/science fiction|sci-fi|dystopia|space opera|time travel|cyberpunk/, "Sci-Fi"],
    [/fantasy|magic|dragons|fairy tales/, "Fantasy"],
    [/thriller|mystery|mysteries|detective|crime|suspense/, "Thriller"],
    [/romance|love stories/, "Romance"],
    [/horror|ghost stories/, "Horror"],
    [/historical fiction/, "Historical fiction"],
    [/classics|classic literature/, "Classics"],
    [/poetry/, "Poetry"],
    [/\bfiction|novels?\b|short stories/, "Literary fiction"],
    // non-fiction
    [/artificial intelligence|machine learning|neural networks|computers|computer science|internet|software/, "AI"],
    [/memoir|autobiograph|biograph/, "Memoir"],
    [/psycholog|neuroscien|brain|behavio|health|medicine|wellness|mind & body|mind and body|mindfulness/, "Mind and body"],
    [/business|economics|finance|money|investing|management|entrepreneur|leadership/, "Business and money"],
    [/creativ|\bart\b|arts|design|music|writing/, "Creativity"],
    [/philosophy|religion|spirituality|ethics|buddhism|stoic/, "Philosophy"],
    [/history|historical/, "History"],
    [/physics|science|mathematics|astronomy|biology|chemistry|nature|evolution|climate/, "Science"],
    [/politics|society|sociology|social|anthropology|future|civilization|culture/, "Society"],
    [/self-help|self help|success|habits?\b|productivity|personal growth/, "Self-help"],
  ];
  // Suggested in the genre boxes, alongside any genres already on the shelf.
  const BASE_GENRES = [...new Set(GENRE_RULES.map(([, g]) => g))];

  // ── rendering ───────────────────────────────────────
  const genres = () => [...new Set(books.map((b) => b.genre || "Other"))].sort();
  const genreOptions = () => [...new Set([...genres(), ...BASE_GENRES])].filter((g) => g !== "Other").sort();

  function sorted(list) {
    const by = {
      genre: (a, b) => (a.genre || "").localeCompare(b.genre || "") || a.title.localeCompare(b.title),
      title: (a, b) => a.title.localeCompare(b.title),
      author: (a, b) => lastName(a.author).localeCompare(lastName(b.author)),
      color: (a, b) => hue(spineColor(a)) - hue(spineColor(b)),
    }[sort];
    return [...list].sort(by);
  }
  const lastName = (n = "") => n.trim().split(/\s+/).pop();
  function hue(hex) {
    const n = parseInt(hex.slice(1), 16);
    const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    if (d < 0.08) return 400 + (1 - max) * 100; // greys/whites/blacks at the end
    let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  }

  function bookHTML(b) {
    const { w, h, d } = dims(b);
    const color = spineColor(b);
    const url = coverUrl(b);
    const cover = url
      ? `<img src="${esc(url)}" alt="" loading="lazy" draggable="false" onerror="this.remove()">`
      : "";
    return `
      <button class="book${b.id === openId ? " open" : ""}${b.shelf === "reading" ? " reading" : ""}" data-id="${b.id}" type="button"
        style="--w:${w}px;--h:${h}px;--d:${d}px;--spine:${color};--spine-ink:${inkFor(color)}"
        aria-label="${esc(b.title)} by ${esc(b.author)}" aria-expanded="${b.id === openId}">
        <div class="book-3d">
          <div class="face spine">
            <span class="spine-title">${esc(b.title)}</span>
            <span class="spine-author">${esc(lastName(b.author))}</span>
          </div>
          <div class="face cover">
            <div class="cover-fallback" style="position:absolute;inset:0">
              <b>${esc(b.title)}</b><i>${esc(b.author)}</i>
            </div>
            ${cover}
          </div>
        </div>
      </button>`;
  }

  // One bookcase: read + reading books grouped by genre between bookends,
  // then everything on the "want to read" pile as its own group at the end.
  function render() {
    const byTitle = (a, b) => a.title.localeCompare(b.title);
    const bookend = (label, n, cls = "") => `
      <div class="bookend ${cls}" aria-hidden="true">
        <div class="post"><span class="bookend-n">${n}</span><span class="bookend-label">${esc(label)}</span></div>
      </div>`;
    const groups = new Map();
    for (const b of books.filter((x) => x.shelf !== "tbr")) {
      const g = b.genre || "Other";
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(b);
    }
    let html = "";
    for (const g of [...groups.keys()].sort((a, b) => a.localeCompare(b))) {
      const list = groups.get(g).sort(byTitle);
      html += bookend(g, list.length) + list.map(bookHTML).join("");
    }
    const tbr = books.filter((b) => b.shelf === "tbr").sort(byTitle);
    if (tbr.length) html += bookend("Want to read", tbr.length, "tbr") + tbr.map(bookHTML).join("");
    if (!books.length) html = `<p class="empty">${loading ? "loading…" : "nothing on the shelf yet"}</p>`;

    $("#shelves").innerHTML = `
      <div class="bookcase"><div class="case-inner">${html}</div></div>
      <div class="detail" id="detail"><div class="inner"></div></div>`;
    $("#genreList").innerHTML = genreOptions().map((g) => `<option value="${esc(g)}">`).join("");
    renderStats();
    if (openId) showDetail(openId, false);
  }

  function renderStats() {
    if (loading) { $("#stats").textContent = "pulling books off the shelf…"; return; }
    const c = (id) => books.filter((b) => b.shelf === id).length;
    const pages = books.filter((b) => b.shelf === "read").reduce((n, b) => n + (b.pages || 0), 0);
    const parts = [`${c("read")} ${c("read") === 1 ? "book" : "books"} read`];
    if (pages) parts.push(`about ${(Math.round(pages / 100) * 100).toLocaleString("en-GB")} pages`);
    parts.push(`${c("reading")} reading`, `${c("tbr")} to read`);
    $("#stats").textContent = parts.join(" · ");
  }

  // ── open / detail ───────────────────────────────────
  function setOpen(id) {
    openId = openId === id ? null : id;
    document.querySelectorAll(".book").forEach((el) => {
      const on = el.dataset.id === openId;
      el.classList.toggle("open", on);
      el.setAttribute("aria-expanded", on);
    });
    document.querySelectorAll(".detail").forEach((d) => d.classList.remove("show"));
    if (openId) {
      showDetail(openId, true);
      const el = document.querySelector(`.book[data-id="${openId}"]`);
      if (el) setTimeout(() => el.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" }), 120);
    }
  }

  function showDetail(id, animate) {
    const b = books.find((x) => x.id === id);
    if (!b) { openId = null; return; }
    const detail = $("#detail");
    if (!detail) return;
    const tags = [b.genre, b.year, b.pages && `${b.pages} pages`].filter(Boolean);
    const stars = [1, 2, 3, 4, 5].map((n) =>
      `<button type="button" data-rate="${n}" class="${(b.rating || 0) >= n ? "on" : ""}" aria-label="${n} star${n > 1 ? "s" : ""}">★</button>`).join("");
    const progress = b.progress ?? 0;

    if (!canEdit) {
      const staticStars = [1, 2, 3, 4, 5].map((n) => `<span class="${(b.rating || 0) >= n ? "on" : ""}">★</span>`).join("");
      $(".inner", detail).innerHTML = `
        <div class="detail-card" data-id="${b.id}">
          <div>
            <h3>${esc(b.title)}</h3>
            <p class="by">by ${esc(b.author)}</p>
            <div class="meta">${tags.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>
            ${b.shelf === "read" && b.rating ? `<div class="stars static" aria-label="${b.rating} out of 5">${staticStars}</div>` : ""}
            ${b.shelf === "reading" ? `<div class="progress">${progress}% through <div class="progress-bar"><i style="width:${progress}%"></i></div></div>` : ""}
            ${b.note ? `<p class="note-read">${esc(b.note)}</p>` : ""}
          </div>
          <div class="side"><button type="button" class="btn" data-close>close</button></div>
        </div>`;
    } else $(".inner", detail).innerHTML = `
      <div class="detail-card" data-id="${b.id}">
        <div>
          <h3>${esc(b.title)}</h3>
          <p class="by">by ${esc(b.author)}</p>
          <div class="meta">${tags.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>
          ${b.shelf === "read" ? `<div class="stars" role="group" aria-label="Rating">${stars}</div>` : ""}
          ${b.shelf === "reading" ? `<label class="progress">progress <input type="range" min="0" max="100" value="${progress}" data-progress> <span data-progress-label>${progress}%</span></label>` : ""}
          <textarea class="note" data-note placeholder="${b.shelf === "tbr" ? "why it's on the list…" : "a few thoughts…"}">${esc(b.note || "")}</textarea>
        </div>
        <div class="side">
          <label class="label" for="genreEdit">genre</label>
          <input id="genreEdit" class="genre-edit" data-genre-edit list="genreList" value="${esc(b.genre || "")}" autocomplete="off" placeholder="e.g. Fiction">
          <span class="label">move to</span>
          <div class="seg">${SHELVES.map((s) => `<button type="button" data-move="${s.id}" aria-pressed="${b.shelf === s.id}">${s.title}</button>`).join("")}</div>
          <button type="button" class="btn" data-close>close</button>
          <button type="button" class="link" data-remove>remove from library</button>
        </div>
      </div>`;
    if (animate) requestAnimationFrame(() => detail.classList.add("show"));
    else detail.classList.add("show");
  }

  function update(id, patch, rerender = false) {
    const b = books.find((x) => x.id === id);
    if (!b) return;
    Object.assign(b, patch);
    persist(id, patch);
    if (rerender) render();
  }

  // ── book search: Open Library first, Apple Books as backup ──
  async function fetchJSON(url, ms = 7000) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctl.signal });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } finally { clearTimeout(t); }
  }
  async function searchOpenLibrary(params, limit) {
    const p = new URLSearchParams({ ...params, limit: String(limit),
      fields: "title,author_name,cover_i,first_publish_year,number_of_pages_median,subject" });
    const data = await fetchJSON(`https://openlibrary.org/search.json?${p}`);
    return (data.docs || []).map((d) => ({
      title: d.title, author: (d.author_name || ["Unknown"])[0], authors: d.author_name || [],
      year: d.first_publish_year, pages: d.number_of_pages_median, subjects: d.subject || [],
      coverId: d.cover_i,
      thumb: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-S.jpg` : null,
      medium: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : null,
    }));
  }
  async function searchApple(term, limit) {
    const p = new URLSearchParams({ term, entity: "ebook", limit: String(limit) });
    const data = await fetchJSON(`https://itunes.apple.com/search?${p}`);
    const size = (url, wh) => url && url.replace(/\/\d+x\d+bb\./, `/${wh}bb.`);
    return (data.results || []).map((r) => ({
      title: r.trackName, author: r.artistName || "Unknown", authors: [r.artistName].filter(Boolean),
      year: r.releaseDate ? +r.releaseDate.slice(0, 4) : undefined, subjects: r.genres || [],
      cover: size(r.artworkUrl100, "600x900"),
      thumb: r.artworkUrl100 || null,
      medium: size(r.artworkUrl100, "200x300"),
    }));
  }
  // `structured` lets cover lookups search Open Library by exact title/author/isbn.
  async function findBooks(term, limit = 10, structured = null) {
    try {
      const r = await searchOpenLibrary(structured || { q: term }, limit);
      if (r.length) return r;
    } catch { /* Open Library down or slow — fall through */ }
    return searchApple(term, limit);
  }

  // ── cover lookup ────────────────────────────────────
  const inflight = new Set();
  async function resolveCovers() {
    const todo = books.filter((b) => !b.cover && !b.coverId && !b.lookedUp && !inflight.has(b.id));
    const queue = [...todo];
    const worker = async () => {
      while (queue.length) {
        const b = queue.shift();
        inflight.add(b.id);
        try {
          const structured = b.isbn ? { isbn: b.isbn } : { title: b.title, author: b.author || "" };
          const [doc] = await findBooks(`${b.title} ${b.author || ""}`.trim(), 1, structured);
          if (doc) {
            if (doc.coverId) b.coverId = b.coverId || doc.coverId;
            else if (doc.cover) b.cover = b.cover || doc.cover;
            b.pages = b.pages || doc.pages;
            b.year = b.year || doc.year;
          }
          b.lookedUp = true;
          persist(b.id, { coverId: b.coverId, cover: b.cover, pages: b.pages, year: b.year, lookedUp: true });
          refreshBook(b);
        } catch { /* offline: try again next visit */ }
        inflight.delete(b.id);
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
  }

  // Pick a spine color from the cover (most common saturated-ish color).
  function extractColor(b) {
    const url = coverUrl(b, "S");
    if (!url) return;
    if (b.color && !(b.colorAuto && b.colorV !== COLOR_VERSION)) return; // keep hand-picked colors
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = 24; c.height = 36;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, 24, 36);
        const data = ctx.getImageData(0, 0, 24, 36).data;
        const bins = new Map();
        for (let i = 0; i < data.length; i += 4) {
          const [r, g, bl] = [data[i], data[i + 1], data[i + 2]];
          const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (bl >> 4);
          const sat = Math.max(r, g, bl) - Math.min(r, g, bl);
          const e = bins.get(key) || { score: 0, count: 0, r: 0, g: 0, b: 0 };
          e.score += 1 + (sat / 45) ** 2; e.count++; e.r += r; e.g += g; e.b += bl;
          bins.set(key, e);
        }
        let best = null;
        for (const e of bins.values()) if (!best || e.score > best.score) best = e;
        if (!best) return;
        const avg = [best.r, best.g, best.b].map((v) => Math.round(v / best.count));
        b.color = "#" + avg.map((v) => v.toString(16).padStart(2, "0")).join("");
        b.colorAuto = true; b.colorV = COLOR_VERSION;
        persist(b.id, { color: b.color, colorAuto: true, colorV: COLOR_VERSION });
        refreshBook(b, true);
      } catch { /* CORS-tainted canvas: keep the palette color */ }
    };
    img.src = url;
  }

  function refreshBook(b, colorOnly = false) {
    const el = document.querySelector(`.book[data-id="${b.id}"]`);
    if (!el) return;
    if (colorOnly) {
      const color = spineColor(b);
      el.style.setProperty("--spine", color);
      el.style.setProperty("--spine-ink", inkFor(color));
      return;
    }
    const tmp = document.createElement("div");
    tmp.innerHTML = bookHTML(b).trim();
    el.replaceWith(tmp.firstChild);
    extractColor(b);
    if (openId === b.id) showDetail(b.id, false);
  }

  // ── events ──────────────────────────────────────────
  document.addEventListener("click", (e) => {
    const book = e.target.closest(".book");
    if (book) return setOpen(book.dataset.id);

    const chip = e.target.closest(".chip");
    if (chip) { filter = chip.dataset.genre; openId = null; return render(); }

    const card = e.target.closest(".detail-card");
    if (card) {
      const id = card.dataset.id;
      const t = e.target;
      if (t.closest("[data-close]")) return setOpen(id);
      if (!canEdit) return;
      if (t.closest("[data-rate]")) {
        const n = +t.closest("[data-rate]").dataset.rate;
        const b = books.find((x) => x.id === id);
        update(id, { rating: b.rating === n ? 0 : n });
        return showDetail(id, false);
      }
      if (t.closest("[data-move]")) {
        const shelf = t.closest("[data-move]").dataset.move;
        const patch = { shelf };
        if (shelf === "reading") patch.progress = books.find((x) => x.id === id).progress || 0;
        return update(id, patch, true);
      }
      if (t.closest("[data-remove]")) {
        const b = books.find((x) => x.id === id);
        if (confirm(`Remove “${b.title}” from your library?`)) {
          openId = null;
          removeBook(id).then(render);
        }
      }
      return;
    }
    // click on empty space closes the open book
    if (openId && !e.target.closest("dialog, .toolbar")) setOpen(openId);
  });

  document.addEventListener("input", (e) => {
    const card = e.target.closest(".detail-card");
    if (!card || !canEdit) return;
    if (e.target.matches("[data-progress]")) {
      $("[data-progress-label]", card).textContent = e.target.value + "%";
      update(card.dataset.id, { progress: +e.target.value });
    }
    if (e.target.matches("[data-note]")) update(card.dataset.id, { note: e.target.value });
  });

  // Genre box: saves when you press Enter, pick a suggestion or click away.
  document.addEventListener("change", (e) => {
    if (!e.target.matches("[data-genre-edit]") || !canEdit) return;
    const card = e.target.closest(".detail-card");
    const genre = e.target.value.trim();
    const b = books.find((x) => x.id === card.dataset.id);
    if (!b || !genre || genre === b.genre) { e.target.value = b?.genre || ""; return; }
    update(b.id, { genre }, true); // re-render moves the book to its new bookend group
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.matches("[data-genre-edit]")) e.target.blur();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && openId && !$("#addDialog").open) setOpen(openId);
  });


  $("#exportBtn").addEventListener("click", () => {
    const clean = books.map(({ id, lookedUp, colorAuto, colorV, ...b }) => (colorAuto ? (({ color, ...r }) => r)(b) : b));
    const text = "// Backup exported " + new Date().toISOString().slice(0, 10) + "\nwindow.DEFAULT_BOOKS = " + JSON.stringify(clean, null, 2) + ";\n";
    const blob = new Blob([text], { type: "text/javascript" });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "books.js" });
    a.click(); URL.revokeObjectURL(a.href);
  });
  $("#resetBtn").addEventListener("click", () => {
    if (!confirm("Replace your library with the sample books from books.js?")) return;
    localStorage.removeItem(STORE);
    books = load(); openId = null; filter = "all"; save(); render(); boot();
  });

  // ── add-a-book dialog ───────────────────────────────
  const dialog = $("#addDialog");
  const input = $("#searchInput");
  const results = $("#results");
  const form = $("#addForm");
  let picked = null;
  let timer;
  let lastResults = [];

  $("#addBtn").addEventListener("click", () => {
    resetDialog();
    dialog.showModal();
    input.focus();
  });
  function resetDialog() {
    picked = null; input.value = ""; form.hidden = true; input.hidden = false;
    results.hidden = false;
    results.innerHTML = `<li class="msg">Search by title or author — results show real covers.</li>`;
  }
  input.addEventListener("input", () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (q.length < 2) return;
    results.innerHTML = `<li class="msg">searching…</li>`;
    timer = setTimeout(() => search(q), 350);
  });
  async function search(q) {
    try {
      const found = await findBooks(q, 10);
      if (input.value.trim() !== q) return;
      lastResults = found;
      results.innerHTML = found.length
        ? found.map((d, i) => `
            <li tabindex="0" data-i="${i}">
              ${d.thumb ? `<img src="${esc(d.thumb)}" alt="">` : `<div class="ph"></div>`}
              <div><div class="t">${esc(d.title)}</div>
              <div class="a">${esc(d.authors.join(", ") || "Unknown")}${d.year ? " · " + d.year : ""}</div></div>
            </li>`).join("")
        : `<li class="msg">No matches. Try the author's name too.</li>`;
    } catch {
      if (input.value.trim() !== q) return;
      results.innerHTML = `<li class="msg">Book search isn't responding right now. Try again in a minute.</li>`;
    }
  }
  function pick(i) {
    const d = lastResults[i];
    if (!d) return;
    picked = d;
    input.hidden = true; results.hidden = true; form.hidden = false;
    $("#picked").innerHTML = `
      ${d.medium ? `<img src="${esc(d.medium)}" alt="">` : `<div class="ph"></div>`}
      <div><div class="t">${esc(d.title)}</div><div class="a">${esc(d.author)}</div></div>`;
    $("#genreInput").value = guessGenre(d.subjects);
  }
  results.addEventListener("click", (e) => { const li = e.target.closest("li[data-i]"); if (li) pick(+li.dataset.i); });
  results.addEventListener("keydown", (e) => { if (e.key === "Enter") { const li = e.target.closest("li[data-i]"); if (li) pick(+li.dataset.i); } });
  $("#backBtn").addEventListener("click", () => { form.hidden = true; input.hidden = false; results.hidden = false; input.focus(); });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!picked) return;
    const shelf = $("#shelfInput").value;
    const b = {
      title: picked.title,
      author: picked.author,
      genre: $("#genreInput").value.trim() || "Other",
      shelf,
      coverId: picked.coverId,
      cover: picked.coverId ? undefined : picked.cover,
      pages: picked.pages,
      year: picked.year,
      lookedUp: true,
      ...(shelf === "reading" ? { progress: 0 } : {}),
    };
    const btn = form.querySelector("[type=submit]");
    btn.disabled = true;
    createBooks([b]).then(([made]) => {
      btn.disabled = false;
      if (!made) return;
      dialog.close();
      notice("");
      filter = "all";
      openId = made.id;
      render();
      extractColor(made);
      scrollToBook(made.id);
    });
  });
  function scrollToBook(id) {
    const el = document.querySelector(`.book[data-id="${id}"]`);
    if (el) setTimeout(() => el.scrollIntoView({ behavior: "smooth", inline: "center", block: "center" }), 150);
  }

  function guessGenre(subjects) {
    // "non-fiction" contains "fiction", so take it out before matching
    const s = subjects.join(" | ").toLowerCase().replace(/non-?fiction/g, " ");
    for (const [re, g] of GENRE_RULES) if (re.test(s)) return g;
    return "";
  }

  // ── sign in (Supabase magic link) ───────────────────
  function setEditMode() {
    canEdit = !remote || !!session;
    document.body.classList.toggle("can-edit", canEdit);
    document.body.classList.toggle("remote", remote);
    const area = $("#authArea");
    area.innerHTML = session
      ? `signed in · <button class="link" id="signOutBtn" type="button">sign out</button>`
      : `<button class="link" id="signInBtn" type="button">sign in</button>`;
  }
  document.addEventListener("click", async (e) => {
    if (e.target.id === "signInBtn") {
      $("#signinMsg").textContent = "";
      $("#signinDialog").showModal();
      $("#emailInput").focus();
    }
    if (e.target.id === "signOutBtn") await sb.auth.signOut();
  });
  $("#signinForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = $("#signinMsg");
    msg.textContent = "sending…";
    const { error } = await sb.auth.signInWithOtp({
      email: $("#emailInput").value.trim(),
      options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname },
    });
    msg.textContent = error ? (/signups? not allowed|not found/i.test(error.message)
      ? "That email isn't the owner's account." : error.message) : "Check your inbox for the link ✉︎";
  });

  // Signed in to an empty online shelf? Offer to bring books over.
  function maybeOfferImport() {
    if (!remote || !canEdit || loading || books.length) {
      if ($("#importBtn")) notice(""); // only clear our own offer, not error messages
      return;
    }
    const local = load();
    notice(`Your online shelf is empty. Add books with “+ add a book”, or
      <button class="btn" id="importBtn" type="button">import ${local.length} books from this browser / books.js</button>`);
    $("#importBtn").onclick = async () => {
      $("#importBtn").disabled = true;
      const clean = local.map(({ id, ...b }) => b);
      const made = await createBooks(clean);
      if (made.length) { notice(""); render(); boot(); }
    };
  }

  // ── boot ────────────────────────────────────────────
  function boot() {
    resolveCovers();
    books.forEach(extractColor);
  }
  async function start() {
    setEditMode();
    render();
    if (remote && sb) {
      const { data } = await sb.auth.getSession();
      session = data.session;
      setEditMode();
      sb.auth.onAuthStateChange((_event, s) => {
        const changed = !!s !== !!session;
        session = s;
        if (!changed) return;
        setEditMode(); render(); maybeOfferImport(); boot();
      });
      await loadRemote();
    } else if (remote) {
      notice("Couldn't load the Supabase library — check your connection.");
    }
    loading = false;
    render();
    maybeOfferImport();
    boot();
  }
  start();
})();
