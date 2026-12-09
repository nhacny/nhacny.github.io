/* ==========================================================================
   NHẠC NY — Interactive Editorial Blog Engine
   ========================================================================== */

(function () {
  const DATA = window.__NHAC_NY_DATA__;
  if (!DATA) return;

  const appEl = document.getElementById('app');
  const progressEl = document.getElementById('readingProgress');
  const searchModal = document.getElementById('searchModal');
  const globalSearchInput = document.getElementById('globalSearchInput');
  const globalSearchResults = document.getElementById('globalSearchResults');
  const mobileNav = document.getElementById('mobileNav');
  const toastEl = document.getElementById('toast');

  const state = {
    homeCategory: 'Tất cả',
    homeShowAll: false,
    suThanhVolume: 'all',
    suThanhQuery: '',
    hpPairing: 'all',
    hpQuery: '',
    readerSize: Number(localStorage.getItem('nhacny_font_size')) || 18,
    theme: localStorage.getItem('nhacny_theme') || 'paper',
  };

  /* ---------- Utilities ---------- */

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normalizeVi(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase();
  }

  function formatDateVi(isoDate) {
    if (!isoDate) return '';
    const [y, m, d] = String(isoDate).split('-');
    if (!y || !m || !d) return isoDate;
    return `${Number(d)} Tháng ${Number(m)}, ${y}`;
  }

  function domainLabel(url) {
    try {
      const host = new URL(url).hostname.replace(/^www\./, '');
      if (host.includes('wattpad')) return 'Wattpad';
      if (host.includes('wordpress')) return host.split('.')[0];
      return host;
    } catch {
      return 'Liên kết';
    }
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  // Graceful handcrafted artistic SVG fallback if external image cannot load
  const FALLBACK_SVG =
    'data:image/svg+xml;charset=UTF-8,' +
    encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500">
        <defs>
          <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#f2e9d8"/>
            <stop offset="100%" stop-color="#e4d4b9"/>
          </linearGradient>
        </defs>
        <rect width="400" height="500" fill="url(#g)"/>
        <circle cx="290" cy="110" r="52" fill="#8f2d2d" opacity="0.14"/>
        <path d="M50 420 Q170 300 350 220" stroke="#5e5348" stroke-width="2.2" fill="none" opacity="0.45"/>
        <path d="M180 315 Q210 265 265 245" stroke="#5e5348" stroke-width="1.6" fill="none" opacity="0.4"/>
        <circle cx="218" cy="285" r="7" fill="#8f2d2d" opacity="0.72"/>
        <circle cx="252" cy="252" r="5" fill="#8f2d2d" opacity="0.6"/>
        <circle cx="296" cy="232" r="6" fill="#a67c3b" opacity="0.65"/>
        <rect x="164" y="180" width="72" height="72" rx="8" fill="#8f2d2d"/>
        <rect x="170" y="186" width="60" height="60" rx="5" fill="none" stroke="#fffaf2" stroke-opacity="0.55" stroke-width="1.5"/>
        <text x="200" y="229" text-anchor="middle" fill="#fffaf2" font-size="36" font-family="serif">樂</text>
        <text x="200" y="378" text-anchor="middle" fill="#5e5348" font-size="16" font-family="Georgia, serif" letter-spacing="4">NHẠC NY</text>
      </svg>
    `);

  window.nhacNyImgFallback = function (img) {
    if (img.dataset.fallbackApplied) return;
    img.dataset.fallbackApplied = '1';
    img.src = FALLBACK_SVG;
  };

  /* ---------- Theme & Font Size ---------- */

  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('nhacny_theme', theme);
    document.querySelectorAll('[data-set-theme]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.setTheme === theme);
    });
  }

  function applyReaderSize(size) {
    const clamped = Math.max(15, Math.min(23, size));
    state.readerSize = clamped;
    document.documentElement.style.setProperty('--reader-size', `${clamped}px`);
    localStorage.setItem('nhacny_font_size', String(clamped));
  }

  /* ---------- Counts ---------- */

  const totalSuThanh = DATA.catalog.suThanh.reduce((sum, v) => sum + v.items.length, 0);
  const totalHpFics = DATA.catalog.hpFanfics.reduce((sum, g) => sum + g.items.length, 0);

  /* ---------- View Renderers ---------- */

  function renderHome() {
    const featured = DATA.posts.find((p) => p.featured) || DATA.posts[0];
    const categories = ['Tất cả', ...Array.from(new Set(DATA.posts.map((p) => p.category)))];
    const filteredPosts =
      state.homeCategory === 'Tất cả'
        ? DATA.posts
        : DATA.posts.filter((p) => p.category === state.homeCategory);
    const visiblePosts = state.homeShowAll ? filteredPosts : filteredPosts.slice(0, 10);

    return `
      <div class="view-fade">
        <section class="hero">
          <div class="container hero-grid">
            <div>
              <div class="eyebrow">${escapeHtml(DATA.site.subtitle)}</div>
              <div class="hero-title-row">
                <h1 class="hero-title">${escapeHtml(DATA.site.title)}</h1>
                <span class="hero-seal-pill" title="Ấn triện Nhạc Ny">樂尼</span>
              </div>
              <p class="hero-lead">${escapeHtml(DATA.site.tagline)}</p>
              <div class="hero-actions">
                <a href="#/su-thanh" class="btn btn-primary">Khám phá Sử Thanh →</a>
                <a href="#/dong-nhan-hp" class="btn btn-secondary">Kho Đồng nhân HP</a>
                <a href="#/truyen-edit" class="btn btn-ghost">Truyện Edit</a>
              </div>
              <div class="hero-stats">
                <div class="stat-item">
                  <span class="stat-num">${totalSuThanh}+</span>
                  <span class="stat-label">Bài viết Sử Thanh</span>
                </div>
                <div class="stat-item">
                  <span class="stat-num">${totalHpFics}</span>
                  <span class="stat-label">Bộ đồng nhân Harry Potter</span>
                </div>
                <div class="stat-item">
                  <span class="stat-num">100%</span>
                  <span class="stat-label">Truyện sủng, không ngược</span>
                </div>
              </div>
            </div>

            <aside class="hero-art-card">
              <div class="hero-art-frame">
                <img
                  src="${escapeHtml(DATA.site.author.avatar)}"
                  alt="Hình minh họa thư phòng Nhạc Ny"
                  referrerpolicy="no-referrer"
                  onerror="window.nhacNyImgFallback(this)"
                />
              </div>
              <div class="hero-art-caption">${escapeHtml(DATA.site.author.caption)}</div>
            </aside>
          </div>
        </section>

        ${
          featured
            ? `
        <section class="section-block">
          <div class="container">
            <div class="section-header">
              <div>
                <div class="section-kicker">Bài tiêu điểm</div>
                <h2 class="section-title">Tuyển chọn từ Thanh Cung Sử</h2>
              </div>
              <a href="#/su-thanh" class="section-link">Xem toàn bộ mục lục (${totalSuThanh}) →</a>
            </div>

            <article class="featured-card" data-open-post="${escapeHtml(featured.slug)}">
              <div class="featured-media">
                <img
                  src="${escapeHtml(featured.cover || '')}"
                  alt="${escapeHtml(featured.title)}"
                  referrerpolicy="no-referrer"
                  onerror="window.nhacNyImgFallback(this)"
                />
              </div>
              <div class="featured-body">
                <div class="badge-row">
                  <span class="cat-badge">${escapeHtml(featured.category)}</span>
                  <span class="meta-text">${formatDateVi(featured.date)} · ${featured.readingMinutes} phút đọc</span>
                </div>
                <h3 class="featured-title">${escapeHtml(featured.title)}</h3>
                <p class="featured-excerpt">${escapeHtml(featured.excerpt)}</p>
                <span class="read-more-inline">Đọc bài viết →</span>
              </div>
            </article>
          </div>
        </section>
        `
            : ''
        }

        <section class="section-block">
          <div class="container editorial-layout">
            <div>
              <div class="section-header">
                <div>
                  <div class="section-kicker">Mới ra lò</div>
                  <h2 class="section-title">Các bài viết gần đây</h2>
                </div>
              </div>

              <div class="filter-bar" role="tablist" aria-label="Lọc theo chuyên mục">
                ${categories
                  .map(
                    (cat) => `
                  <button
                    type="button"
                    class="filter-chip ${state.homeCategory === cat ? 'active' : ''}"
                    data-home-cat="${escapeHtml(cat)}"
                  >${escapeHtml(cat)}</button>`
                  )
                  .join('')}
              </div>

              <div class="post-list">
                ${visiblePosts
                  .map(
                    (post) => `
                  <article class="post-card" data-open-post="${escapeHtml(post.slug)}">
                    <div class="badge-row">
                      <span class="cat-badge ${post.section === 'truyen-edit' ? 'gold' : ''}">${escapeHtml(post.category)}</span>
                      <span class="meta-text">${formatDateVi(post.date)}</span>
                    </div>
                    <h3 class="post-card-title">${escapeHtml(post.title)}</h3>
                    <p class="post-card-excerpt">${escapeHtml(post.excerpt)}</p>
                    <div class="post-card-footer">
                      <span>${post.readingMinutes} phút đọc · Tác giả: ${escapeHtml(DATA.site.author.name)}</span>
                      <span class="read-more-inline">Đọc tiếp →</span>
                    </div>
                  </article>
                `
                  )
                  .join('')}
              </div>

              ${
                filteredPosts.length > 10 && !state.homeShowAll
                  ? `<div style="margin-top:22px;text-align:center;">
                       <button type="button" class="btn btn-secondary" id="showAllPostsBtn">
                         Xem thêm (${filteredPosts.length - 10} bài viết nữa)
                       </button>
                     </div>`
                  : ''
              }
            </div>

            <aside class="sidebar">
              <div class="side-panel">
                <h3 class="side-panel-title">
                  <span>Thanh cung có gì hot</span>
                  <small>Đọc nhiều</small>
                </h3>
                <ol class="hot-list">
                  ${DATA.site.hotQingPosts
                    .map((item, i) => {
                      const isExt = !String(item.url || '').startsWith('#/');
                      return `
                    <li class="hot-item">
                      <span class="hot-num">0${i + 1}</span>
                      <div>
                        <a href="${escapeHtml(item.url)}" ${isExt ? 'target="_blank" rel="noopener"' : ''} class="hot-link">
                          ${escapeHtml(item.title)}${isExt ? ' ↗' : ''}
                        </a>
                        <span class="hot-meta">${escapeHtml(item.category)} · ${escapeHtml(item.date)}</span>
                      </div>
                    </li>
                  `;
                    })
                    .join('')}
                </ol>
              </div>

              <div class="side-panel">
                <h3 class="side-panel-title">
                  <span>Về Nhạc Ny</span>
                  <small>Lời tựa</small>
                </h3>
                <p class="side-note">
                  Blog cá nhân lưu giữ sử liệu Thanh triều, edit 100% truyện sủng ngọt và tổng hợp đồng nhân Harry Potter (SevHar, VolHar, SalHar).
                </p>
                <a href="#/gioi-thieu" class="section-link">Đọc đầy đủ lời tựa →</a>
              </div>

              <div class="side-panel">
                <h3 class="side-panel-title">
                  <span>Nhận bài mới</span>
                  <small>Miễn phí</small>
                </h3>
                <p class="side-note">
                  Để lại email để nhận thông báo mỗi khi Nhạc Ny lên bài Sử Thanh hoặc chương truyện edit mới.
                </p>
                <form class="subscribe-form" id="subscribeForm">
                  <input type="email" class="text-input" placeholder="Email của bạn..." required />
                  <button type="submit" class="btn btn-primary" style="justify-content:center;">Đăng ký theo dõi</button>
                </form>
              </div>
            </aside>
          </div>
        </section>
      </div>
    `;
  }

  function renderSuThanhList() {
    const q = normalizeVi(state.suThanhQuery);
    const volumes = DATA.catalog.suThanh
      .filter((v) => state.suThanhVolume === 'all' || v.id === state.suThanhVolume)
      .map((v) => ({
        ...v,
        items: v.items.filter((it) => !q || normalizeVi(it.title).includes(q)),
      }))
      .filter((v) => v.items.length > 0);

    if (!volumes.length) {
      return `<div class="search-empty">Không tìm thấy bài viết nào khớp với "${escapeHtml(state.suThanhQuery)}".</div>`;
    }

    return volumes
      .map(
        (vol) => `
      <section class="archive-volume">
        <div class="volume-head">
          <div class="volume-title-wrap">
            <span class="volume-roman">${vol.roman}.</span>
            <h2 class="volume-title">${escapeHtml(vol.name)}</h2>
          </div>
          <span class="volume-count">${vol.items.length} bài viết</span>
        </div>
        <p class="volume-desc">${escapeHtml(vol.description)}</p>
        <div class="index-grid">
          ${vol.items
            .map((item, idx) => {
              const hasLocal = item.slug && DATA.posts.some((p) => p.slug === item.slug);
              const href = hasLocal ? `#/post/${item.slug}` : item.url;
              const attrs = hasLocal ? '' : 'target="_blank" rel="noopener"';
              return `
                <a href="${escapeHtml(href)}" ${attrs} class="index-row">
                  <span class="index-row-left">
                    <span class="index-num">${String(idx + 1).padStart(2, '0')}</span>
                    <span class="index-title">${escapeHtml(item.title)}</span>
                  </span>
                  <span class="index-tag ${hasLocal ? 'local' : 'ext'}">
                    ${hasLocal ? 'Đọc tại đây' : 'Bản lưu cũ ↗'}
                  </span>
                </a>
              `;
            })
            .join('')}
        </div>
      </section>
    `
      )
      .join('');
  }

  function renderSuThanh() {
    return `
      <div class="view-fade">
        <section class="page-hero">
          <div class="container">
            <div class="eyebrow">Mục lục tổng hợp</div>
            <h1 class="page-hero-title">Thanh Cung Sử</h1>
            <p class="page-hero-desc">
              Toàn bộ ${totalSuThanh} bài viết về lịch sử nhà Thanh được sắp xếp gọn gàng theo ${DATA.catalog.suThanh.length} quyển mục lục thay cho menu thả xuống dài dòng: <em>Hậu cung</em>, <em>Tông thất</em>, <em>Kỳ nhân Bát kỳ</em> và <em>Lăng tẩm · Tản ký</em>.
            </p>
          </div>
        </section>

        <div class="container">
          <div class="toolbar-row">
            <div class="filter-bar" style="margin-bottom:0;">
              <button type="button" class="filter-chip ${state.suThanhVolume === 'all' ? 'active' : ''}" data-st-vol="all">
                Tất cả (${totalSuThanh})
              </button>
              ${DATA.catalog.suThanh
                .map(
                  (v) => `
                <button type="button" class="filter-chip ${state.suThanhVolume === v.id ? 'active' : ''}" data-st-vol="${v.id}">
                  ${v.roman}. ${escapeHtml(v.name)} (${v.items.length})
                </button>`
                )
                .join('')}
            </div>

            <div class="search-inline">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
              <input type="search" class="text-input" id="suThanhSearch" value="${escapeHtml(state.suThanhQuery)}" placeholder="Lọc theo tên bài, Hoàng hậu, Bát kỳ..." />
            </div>
          </div>

          <div class="archive-sections" id="suThanhList">
            ${renderSuThanhList()}
          </div>
        </div>
      </div>
    `;
  }

  function renderTruyenEdit() {
    return `
      <div class="view-fade">
        <section class="page-hero">
          <div class="container">
            <div class="eyebrow">Tủ sách cá nhân · 100% Truyện Sủng</div>
            <h1 class="page-hero-title">Truyện Edit</h1>
            <p class="page-hero-desc">
              Những bộ truyện được chủ nhà tự tay edit vì đam mê: không sủng ngọt thì cũng tuyệt đối không ngược. Mỗi bộ đều có mục lục chương tách biệt, rõ ràng để tiện theo dõi.
            </p>
          </div>
        </section>

        <div class="container">
          <div class="bookshelf-grid">
            ${DATA.catalog.truyenEdit
              .map(
                (book) => `
              <article class="book-card">
                <div class="badge-row">
                  <span class="cat-badge gold">${escapeHtml(book.status)}</span>
                  ${book.tags.map((t) => `<span class="meta-text">· ${escapeHtml(t)}</span>`).join('')}
                </div>
                <h2 class="book-title">${escapeHtml(book.title)}</h2>
                <div class="book-sub">${escapeHtml(book.subtitle)}</div>
                <p class="book-desc">${escapeHtml(book.description)}</p>
                <div class="chapter-list ${book.chapters.length > 8 ? 'scrollable' : ''}">
                  <div class="chapter-list-count">Mục lục · ${book.chapters.length} phần</div>
                  ${book.chapters
                    .map((ch) => {
                      const isExt = !String(ch.url || '').startsWith('#/');
                      return `
                    <a href="${escapeHtml(ch.url)}" ${isExt ? 'target="_blank" rel="noopener"' : ''} class="chapter-link">
                      <span>${escapeHtml(ch.label)}</span>
                      <span>${isExt ? 'Mở chương ↗' : 'Đọc ngay →'}</span>
                    </a>
                  `;
                    })
                    .join('')}
                </div>
              </article>
            `
              )
              .join('')}
          </div>
        </div>
      </div>
    `;
  }

  function renderHpList() {
    const q = normalizeVi(state.hpQuery);
    const groups = DATA.catalog.hpFanfics
      .filter((g) => state.hpPairing === 'all' || g.pairingId === state.hpPairing)
      .map((g) => ({
        ...g,
        items: g.items.filter((it) => !q || normalizeVi(it.title).includes(q) || normalizeVi(g.pairing).includes(q)),
      }))
      .filter((g) => g.items.length > 0);

    if (!groups.length) {
      return `<div class="search-empty">Không tìm thấy bộ đồng nhân nào khớp với "${escapeHtml(state.hpQuery)}".</div>`;
    }

    return groups
      .map(
        (g) => `
      <section class="hp-group">
        <div class="hp-group-head">
          <h2 class="hp-group-title">
            <span>${escapeHtml(g.pairing)}</span>
            <span class="cat-badge jade">${escapeHtml(g.shortTag)}</span>
          </h2>
          <span class="volume-count">${g.items.length} bộ</span>
        </div>
        <div class="hp-grid">
          ${g.items
            .map(
              (it, idx) => `
            <a href="${escapeHtml(it.url)}" target="_blank" rel="noopener" class="hp-card">
              <span class="hp-card-left">
                <span class="hp-idx">${String(idx + 1).padStart(2, '0')}</span>
                <span class="hp-title">
                  ${escapeHtml(it.title)}
                  ${it.note ? `<span class="hp-note">(${escapeHtml(it.note)})</span>` : ''}
                </span>
              </span>
              <span class="hp-domain">${escapeHtml(domainLabel(it.url))} ↗</span>
            </a>
          `
            )
            .join('')}
        </div>
      </section>
    `
      )
      .join('');
  }

  function renderDongNhanHP() {
    return `
      <div class="view-fade">
        <section class="page-hero">
          <div class="container">
            <div class="eyebrow" style="color:var(--jade);">Thư viện Đồng nhân · ${totalHpFics} bộ chọn lọc</div>
            <h1 class="page-hero-title">List đồng nhân Harry Potter</h1>
            <p class="page-hero-desc">
              Tập hợp các bộ đồng nhân Harry Potter được chủ nhà sưu tầm và phân loại theo từng CP yêu thích (chỉ cần tiểu Har làm thụ và nhận mọi sủng ái trên thế gian).
            </p>
          </div>
        </section>

        <div class="container">
          <div class="toolbar-row">
            <div class="filter-bar" style="margin-bottom:0;">
              <button type="button" class="filter-chip ${state.hpPairing === 'all' ? 'active' : ''}" data-hp-cp="all">
                Tất cả (${totalHpFics})
              </button>
              ${DATA.catalog.hpFanfics
                .map(
                  (g) => `
                <button type="button" class="filter-chip ${state.hpPairing === g.pairingId ? 'active' : ''}" data-hp-cp="${g.pairingId}">
                  ${escapeHtml(g.pairing)} (${g.items.length})
                </button>`
                )
                .join('')}
            </div>

            <div class="search-inline">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
              <input type="search" class="text-input" id="hpSearch" value="${escapeHtml(state.hpQuery)}" placeholder="Tìm tên truyện đồng nhân HP..." />
            </div>
          </div>

          <div id="hpList">${renderHpList()}</div>
        </div>
      </div>
    `;
  }

  function renderAbout() {
    return `
      <div class="view-fade">
        <section class="page-hero">
          <div class="container">
            <div class="eyebrow">Lời tựa thư phòng</div>
            <h1 class="page-hero-title">Đôi lời từ chủ nhà Nhạc Ny</h1>
            <p class="page-hero-desc">
              Góc nhỏ cá nhân — nơi lưu giữ niềm yêu thích lịch sử Thanh triều và những câu chuyện ngọt ngào.
            </p>
          </div>
        </section>

        <div class="container about-grid">
          <aside class="hero-art-card">
            <div class="hero-art-frame">
              <img
                src="${escapeHtml(DATA.site.author.avatar)}"
                alt="Minh họa Nhạc Ny"
                referrerpolicy="no-referrer"
                onerror="window.nhacNyImgFallback(this)"
              />
            </div>
            <div class="hero-art-caption">${escapeHtml(DATA.site.author.caption)}</div>
          </aside>

          <div class="preface-card">
            ${DATA.site.author.bioParagraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}

            <div class="taste-grid">
              <div class="taste-box">
                <div class="taste-label">Khẩu vị truyện</div>
                <div class="taste-val">100% Sủng ngọt</div>
              </div>
              <div class="taste-box">
                <div class="taste-label">CP chân ái</div>
                <div class="taste-val">SevHar · VolHar · SalHar</div>
              </div>
              <div class="taste-box">
                <div class="taste-label">Mảng lịch sử</div>
                <div class="taste-val">Sử Thanh · Hậu cung</div>
              </div>
            </div>

            <div class="hero-actions" style="margin-top:28px;margin-bottom:0;">
              <a href="${escapeHtml(DATA.site.links.wordpressArchive)}" target="_blank" rel="noopener" class="btn btn-primary">
                Ghé nhà cũ trên WordPress ↗
              </a>
              <a href="${escapeHtml(DATA.site.links.email)}" class="btn btn-secondary">
                Liên hệ qua Email
              </a>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderPost(slug) {
    const idx = DATA.posts.findIndex((p) => p.slug === slug);
    const post = DATA.posts[idx];
    if (!post) {
      return `
        <div class="container reader-shell view-fade">
          <h1 class="article-title">Không tìm thấy bài viết</h1>
          <p>Bài viết bạn tìm không tồn tại hoặc chưa được chuyển vào kho mới.</p>
          <a href="#/" class="btn btn-primary">Quay về trang chủ</a>
        </div>
      `;
    }

    // Smart book-chapter navigation if this post belongs to a book in Truyện Edit
    let prevLink = null;
    let nextLink = null;
    let prevLabel = '← Bài trước';
    let nextLabel = 'Bài mới hơn →';
    let parentBook = null;

    for (const book of DATA.catalog.truyenEdit || []) {
      const chIdx = (book.chapters || []).findIndex((c) => c.url === `#/post/${slug}`);
      if (chIdx !== -1) {
        parentBook = book;
        prevLabel = '← Chương trước';
        nextLabel = 'Chương sau →';
        if (chIdx > 0) {
          prevLink = { href: book.chapters[chIdx - 1].url, title: book.chapters[chIdx - 1].label };
        }
        if (chIdx < book.chapters.length - 1) {
          nextLink = { href: book.chapters[chIdx + 1].url, title: book.chapters[chIdx + 1].label };
        }
        break;
      }
    }

    if (!parentBook) {
      const prevPost = idx < DATA.posts.length - 1 ? DATA.posts[idx + 1] : null;
      const nextPost = idx > 0 ? DATA.posts[idx - 1] : null;
      if (prevPost) prevLink = { href: `#/post/${prevPost.slug}`, title: prevPost.title };
      if (nextPost) nextLink = { href: `#/post/${nextPost.slug}`, title: nextPost.title };
    }

    const sectionLink = post.section === 'truyen-edit' ? '#/truyen-edit' : '#/su-thanh';
    const sectionLabel = post.section === 'truyen-edit' ? 'Truyện Edit' : 'Sử Thanh';

    return `
      <article class="container reader-shell view-fade">
        <nav class="breadcrumb" aria-label="Đường dẫn">
          <a href="#/">Trang chủ</a>
          <span>/</span>
          <a href="${sectionLink}">${sectionLabel}</a>
          <span>/</span>
          <span>${escapeHtml(post.category)}</span>
        </nav>

        <header class="article-header">
          <span class="cat-badge ${post.section === 'truyen-edit' ? 'gold' : ''}">${escapeHtml(post.category)}</span>
          <h1 class="article-title">${escapeHtml(post.title)}</h1>
          <div class="article-meta-bar">
            <div class="article-meta-left">
              <strong>${escapeHtml(DATA.site.author.name)}</strong>
              <span>·</span>
              <span>${formatDateVi(post.date)}</span>
              <span>·</span>
              <span>${post.readingMinutes} phút đọc</span>
            </div>

            <div class="reader-controls" aria-label="Tùy chỉnh đọc bài">
              <button type="button" class="ctrl-btn" id="fontDecBtn" title="Thu nhỏ cỡ chữ">A−</button>
              <button type="button" class="ctrl-btn" id="fontIncBtn" title="Phóng to cỡ chữ">A+</button>
              <span style="color:var(--border-strong);">|</span>
              <button type="button" class="ctrl-btn" data-set-theme="paper">Giấy</button>
              <button type="button" class="ctrl-btn" data-set-theme="sepia">Cổ thư</button>
              <button type="button" class="ctrl-btn" data-set-theme="night">Đêm</button>
            </div>
          </div>
        </header>

        ${
          post.cover && !post.hideCoverInReader
            ? `
          <figure class="article-cover">
            <img
              src="${escapeHtml(post.cover)}"
              alt="${escapeHtml(post.coverCaption || post.title)}"
              referrerpolicy="no-referrer"
              onerror="window.nhacNyImgFallback(this)"
            />
            ${post.coverCaption ? `<figcaption>${escapeHtml(post.coverCaption)}</figcaption>` : ''}
          </figure>
        `
            : ''
        }

        ${
          post.toc && post.toc.length >= 2
            ? `
          <nav class="toc-card" aria-label="Mục lục bài viết">
            <h2 class="toc-title">Mục lục trong bài</h2>
            <ul class="toc-list">
              ${post.toc
                .map((h) => `<li><a href="javascript:void(0)" data-scroll-to="${escapeHtml(h.id)}">${escapeHtml(h.text)}</a></li>`)
                .join('')}
            </ul>
          </nav>
        `
            : ''
        }

        <div class="prose">${post.html}</div>

        <section class="author-box">
          <img
            class="author-avatar"
            src="${escapeHtml(DATA.site.author.avatar)}"
            alt="${escapeHtml(DATA.site.author.name)}"
            referrerpolicy="no-referrer"
            onerror="window.nhacNyImgFallback(this)"
          />
          <div>
            <h3 class="author-name">${escapeHtml(DATA.site.author.name)}</h3>
            <p class="author-bio-short">
              ${escapeHtml(DATA.site.author.caption)}
              ${
                post.sourceUrl
                  ? ` · <a href="${escapeHtml(post.sourceUrl)}" target="_blank" rel="noopener" style="color:var(--accent);text-decoration:underline;">Xem bản lưu trên WordPress ↗</a>`
                  : ''
              }
            </p>
          </div>
        </section>

        <nav class="post-nav-grid" aria-label="Chuyển bài viết">
          ${
            prevLink
              ? `<a href="${escapeHtml(prevLink.href)}" class="post-nav-card">
                   <span class="post-nav-dir">${prevLabel}</span>
                   <span class="post-nav-title">${escapeHtml(prevLink.title)}</span>
                 </a>`
              : `<div></div>`
          }
          ${
            nextLink
              ? `<a href="${escapeHtml(nextLink.href)}" class="post-nav-card next">
                   <span class="post-nav-dir">${nextLabel}</span>
                   <span class="post-nav-title">${escapeHtml(nextLink.title)}</span>
                 </a>`
              : `<div></div>`
          }
        </nav>
      </article>
    `;
  }

  /* ---------- Global Search Index ---------- */

  const searchIndex = [];
  DATA.posts.forEach((p) => {
    searchIndex.push({
      title: p.title,
      group: p.category,
      href: `#/post/${p.slug}`,
      external: false,
      norm: normalizeVi(`${p.title} ${p.category} ${p.excerpt}`),
    });
  });
  DATA.catalog.suThanh.forEach((vol) => {
    vol.items.forEach((it) => {
      if (it.slug && DATA.posts.some((p) => p.slug === it.slug)) return;
      searchIndex.push({
        title: it.title,
        group: `Sử Thanh · ${vol.name}`,
        href: it.url,
        external: true,
        norm: normalizeVi(`${it.title} ${vol.name} su thanh`),
      });
    });
  });
  DATA.catalog.hpFanfics.forEach((g) => {
    g.items.forEach((it) => {
      searchIndex.push({
        title: it.title,
        group: `Đồng nhân HP · ${g.shortTag}`,
        href: it.url,
        external: true,
        norm: normalizeVi(`${it.title} ${g.pairing} ${g.shortTag} harry potter`),
      });
    });
  });

  function renderSearchResults(query) {
    const q = normalizeVi(query.trim());
    const matches = q ? searchIndex.filter((it) => it.norm.includes(q)).slice(0, 18) : searchIndex.slice(0, 8);

    if (!matches.length) {
      globalSearchResults.innerHTML = `<div class="search-empty">Không có kết quả nào cho "${escapeHtml(query)}".</div>`;
      return;
    }

    globalSearchResults.innerHTML = matches
      .map(
        (m) => `
      <a href="${escapeHtml(m.href)}" ${m.external ? 'target="_blank" rel="noopener"' : ''} class="search-item" data-close-search>
        <span class="search-item-title">${escapeHtml(m.title)} ${m.external ? '↗' : ''}</span>
        <span class="index-tag ${m.external ? 'ext' : 'local'}">${escapeHtml(m.group)}</span>
      </a>
    `
      )
      .join('');
  }

  function openSearch() {
    searchModal.classList.add('open');
    globalSearchInput.value = '';
    renderSearchResults('');
    setTimeout(() => globalSearchInput.focus(), 30);
  }

  function closeSearch() {
    searchModal.classList.remove('open');
  }

  /* ---------- Router ---------- */

  function setActiveNav(key) {
    document.querySelectorAll('.nav-link').forEach((a) => {
      a.classList.toggle('active', a.dataset.nav === key);
    });
  }

  function renderRoute(keepScroll) {
    const hash = window.location.hash || '#/';
    const clean = hash.replace(/^#\/?/, '');
    mobileNav.classList.remove('open');

    if (!clean || clean === '/') {
      setActiveNav('home');
      document.title = `${DATA.site.title} — ${DATA.site.subtitle}`;
      appEl.innerHTML = renderHome();
    } else if (clean === 'su-thanh') {
      setActiveNav('su-thanh');
      document.title = `Mục lục Sử Thanh — ${DATA.site.title}`;
      appEl.innerHTML = renderSuThanh();
    } else if (clean === 'truyen-edit') {
      setActiveNav('truyen-edit');
      document.title = `Truyện Edit — ${DATA.site.title}`;
      appEl.innerHTML = renderTruyenEdit();
    } else if (clean === 'dong-nhan-hp') {
      setActiveNav('dong-nhan-hp');
      document.title = `List đồng nhân Harry Potter — ${DATA.site.title}`;
      appEl.innerHTML = renderDongNhanHP();
    } else if (clean === 'gioi-thieu') {
      setActiveNav('gioi-thieu');
      document.title = `Lời tựa — ${DATA.site.title}`;
      appEl.innerHTML = renderAbout();
    } else if (clean.startsWith('post/')) {
      const slug = decodeURIComponent(clean.slice(5));
      const post = DATA.posts.find((p) => p.slug === slug);
      setActiveNav(post && post.section === 'truyen-edit' ? 'truyen-edit' : 'su-thanh');
      document.title = post ? `${post.title} — ${DATA.site.title}` : `Bài viết — ${DATA.site.title}`;
      appEl.innerHTML = renderPost(slug);
    } else {
      setActiveNav('home');
      appEl.innerHTML = renderHome();
    }

    if (!keepScroll) window.scrollTo({ top: 0, behavior: 'instant' });
    updateProgress();
    bindViewEvents();
  }

  function bindViewEvents() {
    // Open post cards
    appEl.querySelectorAll('[data-open-post]').forEach((el) => {
      el.addEventListener('click', () => {
        window.location.hash = `#/post/${el.dataset.openPost}`;
      });
    });

    // Home category filters
    appEl.querySelectorAll('[data-home-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.homeCategory = btn.dataset.homeCat;
        state.homeShowAll = false;
        renderRoute(true);
      });
    });

    const showAllBtn = document.getElementById('showAllPostsBtn');
    if (showAllBtn) {
      showAllBtn.addEventListener('click', () => {
        state.homeShowAll = true;
        renderRoute(true);
      });
    }

    // Sử Thanh volume filters & search (update list in place — no flicker)
    appEl.querySelectorAll('[data-st-vol]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.suThanhVolume = btn.dataset.stVol;
        appEl.querySelectorAll('[data-st-vol]').forEach((b) =>
          b.classList.toggle('active', b.dataset.stVol === state.suThanhVolume)
        );
        const listEl = document.getElementById('suThanhList');
        if (listEl) listEl.innerHTML = renderSuThanhList();
      });
    });
    const stSearch = document.getElementById('suThanhSearch');
    if (stSearch) {
      stSearch.addEventListener('input', (e) => {
        state.suThanhQuery = e.target.value;
        const listEl = document.getElementById('suThanhList');
        if (listEl) listEl.innerHTML = renderSuThanhList();
      });
    }

    // HP pairing filters & search (update list in place — no flicker)
    appEl.querySelectorAll('[data-hp-cp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.hpPairing = btn.dataset.hpCp;
        appEl.querySelectorAll('[data-hp-cp]').forEach((b) =>
          b.classList.toggle('active', b.dataset.hpCp === state.hpPairing)
        );
        const listEl = document.getElementById('hpList');
        if (listEl) listEl.innerHTML = renderHpList();
      });
    });
    const hpSearch = document.getElementById('hpSearch');
    if (hpSearch) {
      hpSearch.addEventListener('input', (e) => {
        state.hpQuery = e.target.value;
        const listEl = document.getElementById('hpList');
        if (listEl) listEl.innerHTML = renderHpList();
      });
    }

    // Reader controls
    const decBtn = document.getElementById('fontDecBtn');
    const incBtn = document.getElementById('fontIncBtn');
    if (decBtn) decBtn.addEventListener('click', () => { applyReaderSize(state.readerSize - 1); showToast(`Cỡ chữ: ${state.readerSize}px`); });
    if (incBtn) incBtn.addEventListener('click', () => { applyReaderSize(state.readerSize + 1); showToast(`Cỡ chữ: ${state.readerSize}px`); });

    appEl.querySelectorAll('[data-set-theme]').forEach((btn) => {
      btn.addEventListener('click', () => applyTheme(btn.dataset.setTheme));
    });

    appEl.querySelectorAll('[data-scroll-to]').forEach((link) => {
      link.addEventListener('click', () => {
        const target = document.getElementById(link.dataset.scrollTo);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    // Subscribe demo feedback
    const subForm = document.getElementById('subscribeForm');
    if (subForm) {
      subForm.addEventListener('submit', (e) => {
        e.preventDefault();
        subForm.reset();
        showToast('Đã ghi nhận email theo dõi! (Có thể gắn Follow.it / Buttondown miễn phí)');
      });
    }
  }

  /* ---------- Reading Progress ---------- */

  function updateProgress() {
    const isPost = (window.location.hash || '').startsWith('#/post/');
    if (!isPost) {
      progressEl.style.width = '0%';
      return;
    }
    const scrollTop = window.scrollY;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const pct = docHeight > 0 ? Math.min(100, (scrollTop / docHeight) * 100) : 0;
    progressEl.style.width = `${pct}%`;
  }

  /* ---------- Global Bindings ---------- */

  document.querySelectorAll('.theme-pills [data-set-theme]').forEach((btn) => {
    btn.addEventListener('click', () => applyTheme(btn.dataset.setTheme));
  });

  document.getElementById('openSearchBtn').addEventListener('click', openSearch);
  document.getElementById('closeSearchBtn').addEventListener('click', closeSearch);
  searchModal.addEventListener('click', (e) => {
    if (e.target === searchModal || e.target.closest('[data-close-search]')) closeSearch();
  });
  globalSearchInput.addEventListener('input', (e) => renderSearchResults(e.target.value));

  document.getElementById('mobileMenuBtn').addEventListener('click', () => {
    mobileNav.classList.toggle('open');
  });

  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openSearch();
    } else if (e.key === 'Escape' && searchModal.classList.contains('open')) {
      closeSearch();
    }
  });

  window.addEventListener('hashchange', () => {
    state.suThanhQuery = '';
    state.hpQuery = '';
    renderRoute(false);
  });
  window.addEventListener('scroll', updateProgress, { passive: true });

  // Boot
  applyTheme(state.theme);
  applyReaderSize(state.readerSize);
  renderRoute(false);
})();
