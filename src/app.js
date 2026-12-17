/* Nhạc Ny — client renderer (hash routes, no dependencies) */

(function () {
  const DATA = window.__NHAC_NY_DATA__;
  if (!DATA) return;

  const appEl = document.getElementById('app');
  const progressEl = document.getElementById('readingProgress');
  const searchLayer = document.getElementById('searchModal');
  const searchInput = document.getElementById('globalSearchInput');
  const searchResults = document.getElementById('globalSearchResults');
  const themeBtn = document.getElementById('themeBtn');

  const THEMES = [
    { id: 'paper', label: 'Giấy' },
    { id: 'sepia', label: 'Cổ thư' },
    { id: 'night', label: 'Đêm' },
  ];

  const HAN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

  const state = {
    suThanhVolume: 'all',
    suThanhQuery: '',
    hpPairing: 'all',
    hpQuery: '',
    readerSize: Number(localStorage.getItem('nhacny_font_size')) || 19,
    theme: localStorage.getItem('nhacny_theme') || 'paper',
  };

  /* ---------- Utilities ---------- */

  // One stroke family for every UI icon: 16px grid, 1.4 stroke, square caps (matches the 回 fret).
  const ICONS = {
    left: 'M14 8H3M7 4 3 8l4 4',
    right: 'M2 8h11M9 4l4 4-4 4',
    up: 'M8 14V3M4 7l4-4 4 4',
    ext: 'M5 11l6.5-6.5M6 4.5h5.5V10',
  };
  function icon(name) {
    return `<svg class="ico" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="${ICONS[name]}" /></svg>`;
  }
  const EXT = ` <span class="ext">${icon('ext')}<span class="sr">(liên kết ngoài)</span></span>`;

  const reduceMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const scrollMode = () => (reduceMotion.matches ? 'auto' : 'smooth');

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function norm(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase();
  }

  function fmtDate(iso) {
    const [y, m, d] = String(iso || '').split('-');
    if (!y || !m || !d) return iso || '';
    return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`;
  }

  function hanNum(n) {
    if (n <= 10) return HAN_NUM[n - 1];
    if (n < 20) return '十' + HAN_NUM[n - 11];
    return String(n);
  }

  function domainLabel(url) {
    try {
      const host = new URL(url).hostname.replace(/^www\./, '');
      if (host.endsWith('wordpress.com')) return host.split('.')[0];
      if (host.includes('wattpad')) return 'wattpad';
      return host;
    } catch {
      return '';
    }
  }

  function isLocal(url) {
    return String(url || '').startsWith('#/');
  }

  function linkAttrs(url) {
    return isLocal(url) ? '' : ' target="_blank" rel="noopener"';
  }

  function seal(text, cls) {
    return `<span class="seal ${cls || ''}" lang="zh" aria-hidden="true">${esc(text)}</span>`;
  }

  function sectionHead(han, title, right) {
    return `
      <div class="section-head">
        <h2><span class="han-label" lang="zh">${han}</span>${esc(title)}</h2>
        ${right || ''}
      </div>`;
  }

  // Broken images: drop the figure instead of showing a placeholder.
  window.nhacNyImgFallback = function (img) {
    const fig = img.closest('figure');
    if (fig) fig.remove();
    else img.remove();
  };

  /* ---------- Derived data ---------- */

  const posts = DATA.posts;
  const books = DATA.catalog.truyenEdit || [];
  const volumes = DATA.catalog.suThanh || [];
  const hpGroups = DATA.catalog.hpFanfics || [];
  const postBySlug = new Map(posts.map((p) => [p.slug, p]));

  // Post bodies are separate files (dist/p/*.json), fetched on first open.
  const bodyRequests = new Map();
  function loadPostBody(post) {
    if (!bodyRequests.has(post.slug)) {
      const req = fetch(`./p/${encodeURIComponent(post.body)}.json?v=${DATA.buildVer || ''}`)
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        })
        .then((b) => {
          post.html = b.html;
          post.toc = b.toc || [];
        });
      req.catch(() => bodyRequests.delete(post.slug));
      bodyRequests.set(post.slug, req);
    }
    return bodyRequests.get(post.slug);
  }

  const chapterIndex = new Map(); // slug -> { book, idx }
  books.forEach((book) => {
    (book.chapters || []).forEach((ch, idx) => {
      if (isLocal(ch.url)) chapterIndex.set(ch.url.replace(/^#\/post\//, ''), { book, idx });
    });
  });

  const totalSuThanh = volumes.reduce((s, v) => s + v.items.length, 0);
  const totalHp = hpGroups.reduce((s, g) => s + g.items.length, 0);

  function chapterCount(book) {
    return (book.chapters || []).filter((c) => /^chương/i.test(c.label)).length;
  }

  /* ---------- Theme & size ---------- */

  function applyTheme(id) {
    const t = THEMES.find((x) => x.id === id) || THEMES[0];
    state.theme = t.id;
    document.documentElement.setAttribute('data-theme', t.id);
    localStorage.setItem('nhacny_theme', t.id);
    themeBtn.textContent = t.label;
    themeBtn.setAttribute('aria-label', `Màu nền: ${t.label}. Bấm để đổi`);
  }

  function cycleTheme() {
    const i = THEMES.findIndex((t) => t.id === state.theme);
    applyTheme(THEMES[(i + 1) % THEMES.length].id);
  }

  function applyReaderSize(size) {
    state.readerSize = Math.max(15, Math.min(24, size));
    document.documentElement.style.setProperty('--reader-size', `${state.readerSize}px`);
    localStorage.setItem('nhacny_font_size', String(state.readerSize));
  }

  /* ---------- Visual helpers ---------- */

  const CATEGORY_HAN = {
    'Hậu cung': '宮',
    'Hậu Phi Phúc tấn': '后',
    'Tông thất': '宗',
    'Kỳ nhân': '旗',
    'Sử Thanh': '史',
    'Lăng tẩm': '陵',
    'Tản ký': '記',
    'Hình ảnh': '圖',
    'Truyện edit': '譯',
    'Đồng nhân HP': '同',
  };
  const VOLUME_HAN = { 'hau-cung': '宮', 'tong-that': '宗', 'ky-nhan': '旗', 'lang-tam-tan-ky': '陵' };
  const TONES = ['dai', 'zhe', 'zhu', 'qing', 'xiang'];

  function toneFor(key) {
    let h = 0;
    for (const ch of String(key)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return TONES[h % TONES.length];
  }

  // Thumbnail: the post's cover if it loads, otherwise a lettered tile.
  function thumb(post, size) {
    const han = (post && post.han) || CATEGORY_HAN[post && post.category] || '清';
    const tone = toneFor(post ? post.category : 'x');
    const img =
      post && post.cover
        ? `<img src="${esc(post.cover)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="window.nhacNyThumbFail(this)" />`
        : '';
    return `<span class="thumb tone-${tone} ${size || ''} ${img ? '' : 'is-tile'}" data-han="${han}" aria-hidden="true">${img}</span>`;
  }

  window.nhacNyThumbFail = function (img) {
    const box = img.parentNode;
    img.remove();
    if (box) box.classList.add('is-tile');
  };

  // 線裝書 thread-bound book cover drawn in CSS.
  function bookCover(book, i) {
    return `
      <span class="bookcover tone-${['dai', 'zhu', 'qing', 'zhe'][i % 4]}" aria-hidden="true">
        <span class="bookcover-slip">${esc(book.title)}</span>
        <span class="bookcover-thread"></span>
      </span>`;
  }

  function bookLinks(book, small) {
    const sz = small ? ' btn-sm' : '';
    const first = book.chapters[0];
    const last = book.chapters[book.chapters.length - 1];
    const firstCh = book.chapters.find((c) => /^chương/i.test(c.label)) || first;
    return `
      <div class="btn-row">
        ${firstCh ? `<a class="btn btn-primary${sz}" href="${esc(firstCh.url)}"${linkAttrs(firstCh.url)}>Đọc từ đầu</a>` : ''}
        ${last && last !== firstCh ? `<a class="btn${sz}" href="${esc(last.url)}"${linkAttrs(last.url)}>Chương mới nhất</a>` : ''}
        ${!small && first && first !== firstCh ? `<a class="btn btn-quiet" href="${esc(first.url)}"${linkAttrs(first.url)}>Giới thiệu</a>` : ''}
      </div>`;
  }

  /* ---------- Shared pieces ---------- */

  function hotList() {
    const hot = DATA.site.hotQingPosts || [];
    if (!hot.length) return '';
    return `
      <aside class="aside-note panel">
        <span class="aside-label">Hay được đọc</span>
        <ul>${hot.map((h) => `<li><a href="${esc(h.url)}"${linkAttrs(h.url)}>${esc(h.title)}</a></li>`).join('')}</ul>
      </aside>`;
  }

  function hangingScroll(src, cls) {
    if (!src) return '';
    return `
      <figure class="scroll ${cls || ''}" aria-hidden="true">
        <span class="scroll-string"></span>
        <span class="scroll-mount"><img src="${esc(src)}" alt="" onerror="window.nhacNyImgFallback(this)" /></span>
        <span class="scroll-rod"></span>
      </figure>`;
  }

  function postRow(p) {
    return `
      <a class="post-row" href="#/post/${esc(p.slug)}">
        ${thumb(p)}
        <span class="post-row-body">
          <span class="post-row-title">${esc(p.title)}</span>
          <span class="small">${esc(p.category)} · ${fmtDate(p.date)}</span>
        </span>
      </a>`;
  }

  function volumeTiles() {
    return `
      <div class="tiles tiles-4">
        ${volumes
          .map(
            (v, vi) => `
          <a class="tile panel" href="#/su-thanh/${esc(v.id)}">
            <span class="vol-han" lang="zh" aria-hidden="true">${VOLUME_HAN[v.id] || '史'}</span>
            <span class="juan" lang="zh">卷${hanNum(vi + 1)}</span>
            <span class="tile-name">${esc(v.name)}</span>
            <span class="small">${v.items.length} bài</span>
          </a>`
          )
          .join('')}
      </div>`;
  }

  /* ---------- Home ---------- */

  function renderHome() {
    const pinned = posts.find((p) => p.featured);
    const recent = posts.filter((p) => p.section !== 'truyen-edit' && p !== pinned).slice(0, 5);
    const lead = recent[0];
    const rest = recent.slice(1);

    return `
      <div class="home">
        <section class="wrap hero">
          <div class="title-slip" lang="zh" aria-hidden="true">樂尼書房</div>
          <div class="hero-text">
            <p class="hero-kicker">Sử Thanh <span>·</span> Truyện edit <span>·</span> Đồng nhân HP</p>
            <p class="intro">${esc(DATA.site.tagline)}</p>
            <p class="frontis-sign">— ${esc(DATA.site.author.caption)}</p>
            <div class="btn-row">
              <a href="#/su-thanh" class="btn btn-primary">Đọc Sử Thanh</a>
              <a href="#/truyen-edit" class="btn">Truyện edit</a>
              <a href="#/dong-nhan-hp" class="btn">Đồng nhân HP</a>
            </div>
          </div>
          ${hangingScroll(DATA.site.author.avatar, 'hero-scroll')}
        </section>

        <section class="band">
          <div class="wrap">
            ${sectionHead('譯文', 'Truyện đang edit', `<a href="#/truyen-edit">Cả tủ truyện ${icon('right')}</a>`)}
            <div class="shelf">
              ${books
                .map((book, i) => {
                  const n = chapterCount(book);
                  const state = /cập nhật/i.test(book.status) ? 'đang ra' : /trọn|hoàn/i.test(book.status) ? 'đã xong' : '';
                  return `
                <article class="shelf-item">
                  ${bookCover(book, i)}
                  <div class="shelf-info">
                    <h3>${esc(book.title)}</h3>
                    <p>${esc(book.subtitle)}</p>
                    <p>${n ? `${n} chương` : `${book.chapters.length} phần`}${state ? ` · ${state}` : ''}</p>
                    ${bookLinks(book, true)}
                  </div>
                </article>`;
                })
                .join('')}
            </div>
            <div class="plank" aria-hidden="true"></div>
          </div>
        </section>

        <div class="wrap split">
          <div class="main-col">
            ${sectionHead('清史', 'Sử Thanh', `<a href="#/su-thanh">Mục lục đầy đủ (${totalSuThanh}) ${icon('right')}</a>`)}
            ${volumeTiles()}

            <h3 class="subhead">Bài mới đăng</h3>
            ${
              lead
                ? `<a class="lead-post" href="#/post/${esc(lead.slug)}">
                     ${thumb(lead, 'thumb-wide')}
                     <span class="lead-body">
                       <span class="small">${esc(lead.category)} · ${fmtDate(lead.date)} · ${lead.readingMinutes} phút đọc</span>
                       <span class="lead-title">${esc(lead.title)}</span>
                       <span class="lead-excerpt">${esc(lead.excerpt)}</span>
                     </span>
                   </a>`
                : ''
            }
            <div class="post-rows">${rest.map(postRow).join('')}</div>
            <div class="btn-row">
              <a href="#/su-thanh" class="btn">Xem cả ${totalSuThanh} bài Sử Thanh ${icon('right')}</a>
            </div>
          </div>

          <aside class="side-col">
            ${
              pinned
                ? `<section>
                     ${sectionHead('薦', 'Bài nên đọc')}
                     <a class="leaf leaf-stack panel" href="#/post/${esc(pinned.slug)}">
                       <span class="leaf-img">${thumb(pinned, 'thumb-lg')}</span>
                       <span class="leaf-body">
                         <span class="small">${esc(pinned.category)} · ${pinned.readingMinutes} phút đọc</span>
                         <span class="leaf-title">${esc(pinned.title)}</span>
                         <span class="btn btn-primary btn-sm">Đọc bài</span>
                       </span>
                     </a>
                   </section>`
                : ''
            }

            <section>
              ${sectionHead('同人', 'Đồng nhân HP', `<a href="#/dong-nhan-hp">${totalHp} bộ ${icon('right')}</a>`)}
              <div class="cp-list">
                ${hpGroups
                  .map(
                    (g, i) => `
                  <a class="cp-item" href="#/dong-nhan-hp/${esc(g.pairingId)}">
                    <span class="tile-tag tone-text-${['zhu', 'dai', 'qing'][i % 3]}">${esc(g.shortTag)}</span>
                    <span class="cp-name">${esc(g.pairing)}</span>
                    <span class="small">${g.items.length} bộ</span>
                  </a>`
                  )
                  .join('')}
              </div>
            </section>

          </aside>
        </div>
      </div>
    `;
  }

  /* ---------- Sử Thanh ---------- */

  function renderSuThanhList() {
    const q = norm(state.suThanhQuery);
    const vols = volumes
      .map((v, vi) => ({
        ...v,
        vi,
        items: v.items.filter((it) => !q || norm(it.title).includes(q)),
      }))
      .filter((v) => state.suThanhVolume === 'all' || v.id === state.suThanhVolume)
      .filter((v) => v.items.length);

    if (!vols.length) return `<p class="empty">Không có bài nào khớp “${esc(state.suThanhQuery)}”.</p>`;

    return vols
      .map(
        (vol) => `
      <section class="volume">
        <h2><span class="juan" lang="zh">卷${hanNum(vol.vi + 1)}</span>${esc(vol.name)}</h2>
        <p class="desc">${esc(vol.description)}</p>
        <div class="post-rows">
          ${vol.items
            .map((item) => {
              const post = item.slug && postBySlug.get(item.slug);
              const href = post ? `#/post/${item.slug}` : item.url;
              return `
              <a class="post-row" href="${esc(href)}"${linkAttrs(href)}>
                ${thumb(post || { category: vol.name, han: VOLUME_HAN[vol.id] })}
                <span class="post-row-body">
                  <span class="post-row-title">${esc(item.title)}${post ? '' : EXT}</span>
                  <span class="small">${esc(item.date || '')}${post ? ` · ${post.readingMinutes} phút đọc` : ' · liên kết ngoài'}</span>
                </span>
              </a>`;
            })
            .join('')}
        </div>
      </section>`
      )
      .join('');
  }

  function renderSuThanh() {
    return `
      <div class="wrap page with-rail">
        <aside class="rail">
          <header class="page-head">
            <span class="page-han" lang="zh" aria-hidden="true">清史</span>
            <div>
              <h1 class="page-title">Sử Thanh</h1>
              <p class="lede">${totalSuThanh} bài về hậu cung, tông thất, Bát kỳ và lăng tẩm nhà Thanh.</p>
            </div>
          </header>
          <nav class="rail-nav" aria-label="Các quyển">
            <a href="#/su-thanh" class="${state.suThanhVolume === 'all' ? 'active' : ''}">
              <span class="juan" lang="zh">全</span><span>Tất cả</span><span class="c">${totalSuThanh}</span>
            </a>
            ${volumes
              .map(
                (v, vi) => `
              <a href="#/su-thanh/${esc(v.id)}" class="${state.suThanhVolume === v.id ? 'active' : ''}">
                <span class="juan" lang="zh">卷${hanNum(vi + 1)}</span><span>${esc(v.name)}</span><span class="c">${v.items.length}</span>
              </a>`
              )
              .join('')}
          </nav>
          <input type="search" class="field" id="suThanhSearch" value="${esc(state.suThanhQuery)}" placeholder="Lọc theo tên bài…" />
          ${hotList()}
        </aside>
        <div class="rail-main" id="suThanhList">${renderSuThanhList()}</div>
      </div>
    `;
  }

  /* ---------- Truyện edit ---------- */

  function renderTruyenEdit() {
    return `
      <div class="wrap page">
        <header class="page-head">
          <span class="page-han" lang="zh" aria-hidden="true">譯文</span>
          <div>
            <h1 class="page-title">Truyện edit</h1>
            <p class="lede">Truyện chủ nhà tự edit để đọc. Toàn truyện sủng, không có ngược.</p>
          </div>
        </header>

        ${books
          .map(
            (book, bi) => `
          <section class="book panel">
            <div class="book-side">${bookCover(book, bi)}</div>
            <div class="book-main">
              <h2><span class="juan" lang="zh">卷${hanNum(bi + 1)}</span>${esc(book.title)}</h2>
              <p class="small">${esc(book.subtitle)} · ${esc(book.status)}</p>
              ${book.description ? `<p class="desc">${esc(book.description)}</p>` : ''}
              ${bookLinks(book)}
              <ol class="chapters">
                ${book.chapters
                  .map((ch) => `<li><a href="${esc(ch.url)}"${linkAttrs(ch.url)}>${esc(ch.label)}</a>${isLocal(ch.url) ? '' : EXT}</li>`)
                  .join('')}
              </ol>
            </div>
          </section>`
          )
          .join('')}
      </div>
    `;
  }

  /* ---------- Đồng nhân HP ---------- */

  function renderHpList() {
    const q = norm(state.hpQuery);
    const groups = hpGroups
      .filter((g) => state.hpPairing === 'all' || g.pairingId === state.hpPairing)
      .map((g) => ({
        ...g,
        items: g.items.filter((it) => !q || norm(it.title).includes(q) || norm(it.note).includes(q)),
      }))
      .filter((g) => g.items.length);

    if (!groups.length) return `<p class="empty">Không có bộ nào khớp “${esc(state.hpQuery)}”.</p>`;

    return groups
      .map(
        (g) => `
      <section class="volume">
        <h2>${esc(g.pairing)} <span class="small">${g.items.length} bộ</span></h2>
        <ol class="toc toc-cols">
          ${g.items
            .map(
              (it, i) => `
            <li>
              <span class="n">${i + 1}</span>
              <span class="t"><a href="${esc(it.url)}" target="_blank" rel="noopener">${esc(it.title)}</a>${
                it.note ? ` <span class="note">${esc(it.note)}</span>` : ''
              }</span>
              <span class="lead"></span>
              <span class="r optional">${esc(domainLabel(it.url))}</span>
            </li>`
            )
            .join('')}
        </ol>
      </section>`
      )
      .join('');
  }

  function renderDongNhanHP() {
    return `
      <div class="wrap page with-rail">
        <aside class="rail">
          <header class="page-head">
            <span class="page-han" lang="zh" aria-hidden="true">同人</span>
            <div>
              <h1 class="page-title">Đồng nhân Harry Potter</h1>
              <p class="lede">${totalHp} bộ chủ nhà đã đọc và giữ lại. Bấm tên truyện để sang nhà editor.</p>
            </div>
          </header>
          <nav class="rail-nav" aria-label="Lọc theo CP">
            <button type="button" class="${state.hpPairing === 'all' ? 'active' : ''}" data-hp-cp="all">
              <span>Tất cả CP</span><span class="c">${totalHp}</span>
            </button>
            ${hpGroups
              .map(
                (g, i) => `
              <button type="button" class="${state.hpPairing === g.pairingId ? 'active' : ''}" data-hp-cp="${esc(g.pairingId)}">
                <span><em class="tone-text-${['zhu', 'dai', 'qing'][i % 3]}">${esc(g.shortTag)}</em> ${esc(g.pairing)}</span><span class="c">${g.items.length}</span>
              </button>`
              )
              .join('')}
          </nav>
          <input type="search" class="field" id="hpSearch" value="${esc(state.hpQuery)}" placeholder="Tìm tên truyện…" />
        </aside>
        <div class="rail-main" id="hpList">${renderHpList()}</div>
      </div>
    `;
  }

  /* ---------- Giới thiệu ---------- */

  function renderAbout() {
    const links = DATA.site.links || {};
    const contact = [];
    if (links.facebook && !/facebook\.com\/?$/.test(links.facebook)) contact.push(`<a class="btn btn-sm" href="${esc(links.facebook)}" target="_blank" rel="noopener">Facebook ${icon('ext')}</a>`);
    if (links.email && !/example\.com/.test(links.email)) contact.push(`<a class="btn btn-sm" href="${esc(links.email)}">Thư cho chủ nhà</a>`);

    return `
      <div class="wrap page about">
        ${hangingScroll(DATA.site.author.avatar, 'about-scroll')}
        <div class="about-text">
          <header class="page-head">
            <span class="page-han" lang="zh" aria-hidden="true">序</span>
            <div><h1 class="page-title">Lời tựa</h1></div>
          </header>
          <div class="prose">
            ${DATA.site.author.bioParagraphs.map((p) => `<p>${esc(p)}</p>`).join('')}
          </div>
          ${contact.length ? `<div class="btn-row">${contact.join('')}</div>` : ''}
          <p class="signoff">${seal('樂尼', 'seal-sm')}<span>${esc(DATA.site.author.name)}</span></p>
        </div>
      </div>
    `;
  }

  /* ---------- Post ---------- */

  function sizeControl() {
    return `
      <span class="size-ctrl" role="group" aria-label="Cỡ chữ">
        <button type="button" data-font="-1" title="Chữ nhỏ lại" aria-label="Chữ nhỏ lại">A−</button>
        <button type="button" data-font="1" title="Chữ to lên" aria-label="Chữ to lên">A+</button>
      </span>`;
  }

  function renderPost(slug) {
    const post = postBySlug.get(slug);
    if (!post) {
      return `
        <div class="wrap page">
          <h1 class="page-title">Không tìm thấy bài</h1>
          <p>Bài này không có hoặc chưa chuyển sang nhà mới. <a href="#/">Về trang đầu</a>.</p>
        </div>`;
    }

    const chap = chapterIndex.get(slug);
    let title = post.title;
    let html = post.html;
    let toc = post.toc || [];
    let kicker;
    let prev = null;
    let next = null;
    let tocLink = null;
    let margin;

    if (chap) {
      const { book, idx } = chap;
      title = title.replace(/^\[[^\]]*\]\s*/, '');
      // Chapter files start with "## Chương N: …" — drop it when it repeats the title.
      const m = html.match(/^<h2 id="[^"]*">([\s\S]*?)<\/h2>\s*/);
      if (m && norm(m[1].replace(/<[^>]+>/g, '')).trim() === norm(title).trim()) {
        html = html.slice(m[0].length);
        toc = toc.slice(1);
      }
      const first = book.chapters[0];
      tocLink = first && first.url !== `#/post/${slug}` ? first.url : '#/truyen-edit';
      kicker = `<a href="${esc(tocLink)}">${esc(book.title)}</a>`;
      if (idx > 0) prev = { href: book.chapters[idx - 1].url, label: book.chapters[idx - 1].label };
      if (idx < book.chapters.length - 1) next = { href: book.chapters[idx + 1].url, label: book.chapters[idx + 1].label };
      margin = `
        ${bookCover(book, books.indexOf(book))}
        <p class="margin-title"><a href="${esc(tocLink)}">${esc(book.title)}</a></p>
        <p class="small">Phần ${idx + 1} / ${book.chapters.length}</p>
        <div class="margin-nav">
          ${prev ? `<a class="btn btn-sm" href="${esc(prev.href)}" title="${esc(prev.label)}">${icon('left')} Chương trước</a>` : ''}
          ${next ? `<a class="btn btn-primary btn-sm" href="${esc(next.href)}" title="${esc(next.label)}">Chương sau ${icon('right')}</a>` : ''}
          <a class="btn btn-quiet btn-sm" href="${esc(tocLink)}">Mục lục truyện</a>
        </div>
        <p class="small margin-hint">Phím ← → để chuyển chương</p>`;
    } else {
      const sectionHref = post.section === 'truyen-edit' ? '#/truyen-edit' : post.section === 'dong-nhan-hp' ? '#/dong-nhan-hp' : '#/su-thanh';
      const sectionName = post.section === 'truyen-edit' ? 'Truyện edit' : post.section === 'dong-nhan-hp' ? 'Đồng nhân HP' : 'Sử Thanh';
      kicker = `<a href="${sectionHref}">${sectionName}</a> · ${esc(post.category)}`;
      margin = `
        ${thumb(post, 'thumb-margin')}
        <p class="margin-title"><a href="${sectionHref}">${sectionName}</a></p>
        <p class="small">${esc(post.category)}<br />${fmtDate(post.date)} · ${post.readingMinutes} phút đọc</p>
        ${
          toc.length >= 2
            ? `<nav class="margin-toc" aria-label="Trong bài này">
                 <span class="aside-label">Trong bài này</span>
                 <ol>${toc.map((h) => `<li><a href="javascript:void(0)" data-scroll-to="${esc(h.id)}">${esc(h.text)}</a></li>`).join('')}</ol>
               </nav>`
            : ''
        }`;
    }

    const chapterNav = (where) =>
      chap
        ? `<nav class="chapter-nav ${where}" aria-label="Chuyển chương">
             ${prev ? `<a href="${esc(prev.href)}" data-nav-prev title="${esc(prev.label)}">${icon('left')} Chương trước</a>` : `<span class="off">${icon('left')} Chương trước</span>`}
             <a href="${esc(tocLink)}">Mục lục</a>
             ${next ? `<a href="${esc(next.href)}" data-nav-next title="${esc(next.label)}">Chương sau ${icon('right')}</a>` : '<span class="off">Hết</span>'}
           </nav>`
        : '';

    return `
      <div class="wrap reader">
        <aside class="margin-note">
          ${margin}
          <p class="small margin-size">Cỡ chữ ${sizeControl()}</p>
        </aside>

        <article class="article">
          <p class="kicker">${kicker}</p>
          <h1 class="article-title">${esc(title)}</h1>
          <div class="byline">
            <span>${fmtDate(post.date)} · ${post.readingMinutes} phút đọc</span>
            ${sizeControl()}
          </div>
          <div class="ornament" aria-hidden="true"></div>

          ${chapterNav('top')}

          ${
            post.cover && !post.hideCoverInReader
              ? `<figure class="framed">
                   <img src="${esc(post.cover)}" alt="${esc(post.coverCaption || '')}" referrerpolicy="no-referrer" onerror="window.nhacNyImgFallback(this)" />
                   ${post.coverCaption ? `<figcaption>${esc(post.coverCaption)}</figcaption>` : ''}
                 </figure>`
              : ''
          }

          ${
            toc.length >= 3
              ? `<details class="contents">
                   <summary>Trong bài này</summary>
                   <ol>${toc.map((h) => `<li><a href="javascript:void(0)" data-scroll-to="${esc(h.id)}">${esc(h.text)}</a></li>`).join('')}</ol>
                 </details>`
              : ''
          }

          <div class="prose">${html}</div>

          <div class="endmark">${seal('樂尼', 'seal-sm')}</div>

          ${chapterNav('bottom')}
        </article>
      </div>
    `;
  }

  /* ---------- Search ---------- */

  const searchIndex = [];
  posts.forEach((p) => {
    const chap = chapterIndex.get(p.slug);
    searchIndex.push({
      title: chap ? p.title.replace(/^\[[^\]]*\]\s*/, '') : p.title,
      group: chap ? chap.book.title : p.category,
      href: `#/post/${p.slug}`,
      external: false,
      norm: norm(`${p.title} ${p.category} ${p.excerpt} ${chap ? chap.book.title : ''}`),
    });
  });
  volumes.forEach((vol) => {
    vol.items.forEach((it) => {
      if (it.slug && postBySlug.has(it.slug)) return;
      searchIndex.push({ title: it.title, group: `Sử Thanh · ${vol.name}`, href: it.url, external: true, norm: norm(`${it.title} ${vol.name}`) });
    });
  });
  hpGroups.forEach((g) => {
    g.items.forEach((it) => {
      searchIndex.push({
        title: it.title,
        group: `Đồng nhân HP · ${g.shortTag}`,
        href: it.url,
        external: true,
        norm: norm(`${it.title} ${it.note || ''} ${g.pairing} ${g.shortTag} harry potter`),
      });
    });
  });

  function renderSearch(query) {
    const q = norm(query.trim());
    if (!q) {
      searchResults.innerHTML = '';
      return;
    }
    const hits = searchIndex.filter((it) => it.norm.includes(q)).slice(0, 20);
    searchResults.innerHTML = hits.length
      ? hits
          .map(
            (h) => `
        <a href="${esc(h.href)}"${h.external ? ' target="_blank" rel="noopener"' : ''} class="search-hit" data-close-search>
          ${esc(h.title)}${h.external ? EXT : ''}
          <span class="g">${esc(h.group)}</span>
        </a>`
          )
          .join('')
      : `<p class="empty">Không thấy gì cho “${esc(query)}”.</p>`;
  }

  let searchReturnFocus = null;

  function openSearch() {
    if (searchLayer.classList.contains('open')) return;
    searchReturnFocus = document.activeElement;
    searchLayer.classList.add('open');
    searchInput.value = '';
    renderSearch('');
    setTimeout(() => searchInput.focus(), 20);
  }

  function closeSearch(restoreFocus) {
    if (!searchLayer.classList.contains('open')) return;
    searchLayer.classList.remove('open');
    if (restoreFocus !== false && searchReturnFocus && document.contains(searchReturnFocus)) searchReturnFocus.focus();
    searchReturnFocus = null;
  }

  // Keep Tab inside the open search box.
  searchLayer.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const items = [searchInput, ...searchResults.querySelectorAll('a[href]')];
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  /* ---------- Router ---------- */

  function setActiveNav(key) {
    document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.nav === key));
  }

  function renderRoute(keepScroll) {
    const clean = (window.location.hash || '#/').replace(/^#\/?/, '');
    const [route, param] = clean.split('/');
    const title = DATA.site.title;

    if (!route) {
      setActiveNav('');
      document.title = `${title} · ${DATA.site.subtitle}`;
      appEl.innerHTML = renderHome();
    } else if (route === 'su-thanh') {
      state.suThanhVolume = param && volumes.some((v) => v.id === param) ? param : 'all';
      setActiveNav('su-thanh');
      document.title = `Sử Thanh · ${title}`;
      appEl.innerHTML = renderSuThanh();
    } else if (route === 'truyen-edit') {
      setActiveNav('truyen-edit');
      document.title = `Truyện edit · ${title}`;
      appEl.innerHTML = renderTruyenEdit();
    } else if (route === 'dong-nhan-hp') {
      if (param && hpGroups.some((g) => g.pairingId === param)) state.hpPairing = param;
      setActiveNav('dong-nhan-hp');
      document.title = `Đồng nhân Harry Potter · ${title}`;
      appEl.innerHTML = renderDongNhanHP();
    } else if (route === 'gioi-thieu') {
      setActiveNav('gioi-thieu');
      document.title = `Lời tựa · ${title}`;
      appEl.innerHTML = renderAbout();
    } else if (route === 'post') {
      const slug = decodeURIComponent(clean.slice(5));
      const post = postBySlug.get(slug);
      setActiveNav(post && post.section === 'truyen-edit' ? 'truyen-edit' : post && post.section === 'dong-nhan-hp' ? 'dong-nhan-hp' : 'su-thanh');
      document.title = post ? `${post.title} · ${title}` : title;
      if (post && post.html === undefined) {
        appEl.innerHTML = `<div class="wrap page"><p class="small">Đang mở bài…</p></div>`;
        const hash = window.location.hash;
        loadPostBody(post).then(
          () => {
            if (window.location.hash === hash) renderRoute(keepScroll);
          },
          () => {
            if (window.location.hash !== hash) return;
            appEl.innerHTML = `
              <div class="wrap page">
                <h1 class="page-title">Chưa mở được bài</h1>
                <p>Mạng đang trục trặc. <a href="${esc(hash)}" onclick="location.reload();return false;">Thử lại</a> hoặc <a href="#/">về trang đầu</a>.</p>
              </div>`;
          }
        );
        return;
      }
      appEl.innerHTML = renderPost(slug);
    } else {
      setActiveNav('');
      appEl.innerHTML = renderHome();
    }

    if (!keepScroll) window.scrollTo(0, 0);
    updateProgress();
    bindView();
  }

  function bindView() {
    const st = document.getElementById('suThanhSearch');
    if (st)
      st.addEventListener('input', (e) => {
        state.suThanhQuery = e.target.value;
        document.getElementById('suThanhList').innerHTML = renderSuThanhList();
      });

    appEl.querySelectorAll('[data-hp-cp]').forEach((btn) =>
      btn.addEventListener('click', () => {
        state.hpPairing = btn.dataset.hpCp;
        appEl.querySelectorAll('[data-hp-cp]').forEach((b) => b.classList.toggle('active', b === btn));
        document.getElementById('hpList').innerHTML = renderHpList();
      })
    );
    const hp = document.getElementById('hpSearch');
    if (hp)
      hp.addEventListener('input', (e) => {
        state.hpQuery = e.target.value;
        document.getElementById('hpList').innerHTML = renderHpList();
      });

    appEl.querySelectorAll("[data-font]").forEach((b) =>
      b.addEventListener("click", () => applyReaderSize(state.readerSize + Number(b.dataset.font)))
    );

    appEl.querySelectorAll('[data-scroll-to]').forEach((a) =>
      a.addEventListener('click', () => {
        const el = document.getElementById(a.dataset.scrollTo);
        if (el) el.scrollIntoView({ behavior: scrollMode(), block: 'start' });
      })
    );
  }

  function updateProgress() {
    if (!(window.location.hash || '').startsWith('#/post/')) {
      progressEl.style.width = '0';
      return;
    }
    const max = document.documentElement.scrollHeight - window.innerHeight;
    progressEl.style.width = `${max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0}%`;
  }

  /* ---------- Global events ---------- */

  themeBtn.addEventListener('click', cycleTheme);
  document.getElementById('toTopBtn').addEventListener('click', () => window.scrollTo({ top: 0, behavior: scrollMode() }));
  document.getElementById('openSearchBtn').addEventListener('click', openSearch);
  searchLayer.addEventListener('click', (e) => {
    if (e.target === searchLayer) closeSearch();
    else if (e.target.closest('[data-close-search]')) closeSearch(false);
  });
  searchInput.addEventListener('input', (e) => renderSearch(e.target.value));
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const first = searchResults.querySelector('a');
      if (first) first.click();
    }
  });

  window.addEventListener('keydown', (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openSearch();
    } else if (e.key === 'Escape' && searchLayer.classList.contains('open')) {
      closeSearch();
    } else if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.key === '/') {
        e.preventDefault();
        openSearch();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const link = appEl.querySelector(e.key === 'ArrowLeft' ? '[data-nav-prev]' : '[data-nav-next]');
        if (link) window.location.hash = link.getAttribute('href');
      }
    }
  });

  window.addEventListener('hashchange', () => {
    state.suThanhQuery = '';
    state.hpQuery = '';
    state.hpPairing = 'all';
    renderRoute(false);
    // Move focus to the new page so keyboard and screen-reader users start at its content.
    if (!searchLayer.classList.contains('open')) appEl.focus({ preventScroll: true });
  });

  document.getElementById('skipLink').addEventListener('click', (e) => {
    e.preventDefault();
    appEl.focus();
    appEl.scrollIntoView();
  });
  // Locked header: compact once the page scrolls; keep sticky columns below it.
  const masthead = document.querySelector('.masthead');
  function onScroll() {
    updateProgress();
    const root = document.documentElement;
    if (window.scrollY > 60) root.classList.add('is-stuck');
    else if (window.scrollY < 8) root.classList.remove('is-stuck');
  }
  function syncHeadHeight() {
    document.documentElement.style.setProperty('--head-h', `${masthead.offsetHeight}px`);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  if (window.ResizeObserver) new ResizeObserver(syncHeadHeight).observe(masthead);
  syncHeadHeight();

  applyTheme(state.theme);
  applyReaderSize(state.readerSize);
  renderRoute(false);
})();
