#!/usr/bin/env node
/**
 * Zero-dependency static site builder for Nhạc Ny Blog.
 * Compiles content/site.json + content/catalog.json + content/posts/*.md -> dist/
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONTENT_DIR = path.join(__dirname, 'content');
const POSTS_DIR = path.join(CONTENT_DIR, 'posts');
const SRC_DIR = path.join(__dirname, 'src');
const DIST_DIR = path.join(__dirname, 'dist');

function slugify(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function parseFrontmatter(raw) {
  const normalized = raw.replace(/\r\n/g, '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) return { data: {}, body: normalized };
  const data = {};
  const lines = match[1].split('\n');
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const idx = line.indexOf(':');
    if (idx === -1 || /^\s/.test(line)) {
      i++;
      continue;
    }
    const key = line.slice(0, idx).trim();
    let val = line.slice(idx + 1).trim();
    if (val === '>-' || val === '>' || val === '|-' || val === '|') {
      const folded = val.startsWith('>');
      const blockLines = [];
      i++;
      while (i < lines.length && (/^\s+/.test(lines[i]) || lines[i].trim() === '')) {
        blockLines.push(lines[i].replace(/^\s{2}/, ''));
        i++;
      }
      data[key] = folded
        ? blockLines.map((l) => l.trim()).filter(Boolean).join(' ').trim()
        : blockLines.join('\n').trim();
      continue;
    }
    if (val.startsWith('"') && val.endsWith('"')) {
      val = val.slice(1, -1).replace(/\\(["\\])/g, '$1');
    } else if (val.startsWith("'") && val.endsWith("'")) {
      val = val.slice(1, -1).replace(/''/g, "'");
    } else if (val === 'true') {
      val = true;
    } else if (val === 'false') {
      val = false;
    }
    data[key] = val;
    i++;
  }
  return { data, body: match[2].trim() };
}

// Strip Facebook redirect wrappers and tracking parameters from a link.
function cleanUrl(raw) {
  let url = String(raw || '').trim();
  for (let i = 0; i < 3; i++) {
    const fb = url.match(/^https?:\/\/(?:l|lm|www)\.facebook\.com\/l\.php\?u=([^&]+)/);
    if (!fb) break;
    try {
      url = decodeURIComponent(fb[1]);
    } catch {
      break;
    }
  }
  url = url.replace(/%3Ffbclid%3D[^&#]*/i, '');
  if (/^https?:\/\//.test(url)) {
    try {
      const u = new URL(url);
      for (const k of [...u.searchParams.keys()]) {
        if (/^(fbclid|__tn__|h|c\[0\]|__cft__.*|utm_.*)$/i.test(k)) u.searchParams.delete(k);
      }
      url = u.toString();
    } catch {
      /* keep as is */
    }
  }
  return url;
}

const IMG_RE = /!\[([^\]]*)\]\(((?:[^\s()]|\([^\s()]*\))+)\)/g;
const LINK_RE = /\[((?:[^\[\]]|\[[^\]]*\])+)\]\(((?:#\/|https?:\/\/|\.\/files\/)(?:[^\s()]|\([^\s()]*\))+)\)/g;

function figure(alt, url) {
  alt = String(alt).replace(/"/g, '&quot;');
  const cap = alt ? '<figcaption>' + alt + '</figcaption>' : '';
  return '<figure class="framed"><img src="' + url + '" alt="' + alt + '" loading="lazy" referrerpolicy="no-referrer" onerror="window.nhacNyImgFallback(this)" />' + cap + '</figure>';
}

function renderInline(text) {
  // Hard line breaks ("  \n" or "\\\n") are passed in as \u0001
  // Backslash escapes ("\*", "\#", "1\.") keep a character literal.
  text = text.replace(/\\([\\*_#>+.)\[\]~`-])/g, (_, c) => '\u0002' + c.charCodeAt(0) + '\u0003');
  let out = escapeHtml(text);
  out = out.replace(IMG_RE, (_, alt, url) => figure(alt, escapeHtml(cleanUrl(url.replace(/&amp;/g, '&')))));
  out = out.replace(LINK_RE, (_, label, url) => {
    const clean = escapeHtml(cleanUrl(url.replace(/&amp;/g, '&')));
    if (clean.startsWith('#/')) return '<a href="' + clean + '">' + label + '</a>';
    return '<a href="' + clean + '" target="_blank" rel="noopener">' + label + '</a>';
  });
  out = out.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*\w])\*(?!\s)([^*]+?)\*(?!\w)/g, '$1<em>$2</em>');
  out = out.replace(/~~(.+?)~~/g, '<s>$1</s>');
  out = out.replace(/\u0001/g, '<br />');
  out = out.replace(/\u0002(\d+)\u0003/g, (_, code) => escapeHtml(String.fromCharCode(Number(code))));
  return out;
}

const LIST_ITEM = /^(\s*)([-*]|\d+[.)])\s+(.*)$/;

function isBlockStart(trimmed) {
  return (
    /^(-{3,}|\*{3,}|—{3,})$/.test(trimmed) ||
    /^#{2,6}\s+.+$/.test(trimmed) ||
    trimmed.startsWith('>') ||
    /^([-*]|\d+[.)])\s+/.test(trimmed) ||
    /^!\[([^\]]*)\]\(([^)\s]+)\)$/.test(trimmed)
  );
}

// Join paragraph lines; a line ending in two spaces or a backslash is a hard break.
function joinLines(rawLines) {
  let out = '';
  rawLines.forEach((raw, idx) => {
    const hard = / {2,}$/.test(raw) || /\\$/.test(raw.trimEnd());
    const text = raw.trim().replace(/\\$/, '');
    out += text;
    if (idx < rawLines.length - 1) out += hard ? '\u0001' : ' ';
  });
  return out;
}

// Nested lists: indentation of 2+ spaces opens a child list.
function renderList(lines, start) {
  let i = start;
  const items = [];
  const baseIndent = lines[i].match(LIST_ITEM)[1].replace(/\t/g, '  ').length;
  const ordered = /\d/.test(lines[i].match(LIST_ITEM)[2]);
  while (i < lines.length) {
    const m = lines[i].match(LIST_ITEM);
    if (!m) {
      // continuation line of the previous item (indented text)
      if (items.length && lines[i].trim() && /^\s{2,}/.test(lines[i]) && !LIST_ITEM.test(lines[i])) {
        items[items.length - 1].text.push(lines[i]);
        i++;
        continue;
      }
      break;
    }
    const indent = m[1].replace(/\t/g, '  ').length;
    if (indent < baseIndent) break;
    if (indent > baseIndent && items.length) {
      const sub = renderList(lines, i);
      items[items.length - 1].children.push(sub.html);
      i = sub.next;
      continue;
    }
    if (/\d/.test(m[2]) !== ordered && items.length) break;
    items.push({ text: [m[3] + (/ {2,}$/.test(lines[i]) ? '  ' : '')], children: [] });
    i++;
  }
  const tag = ordered ? 'ol' : 'ul';
  const html = '<' + tag + '>' + items.map((it) => '<li>' + renderInline(joinLines(it.text)) + it.children.join('') + '</li>').join('') + '</' + tag + '>';
  return { html, next: i };
}

function markdownToHtml(md) {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  const toc = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }

    if (/^(-{3,}|\*{3,}|—{3,})$/.test(line)) {
      blocks.push('<hr />');
      i++;
      continue;
    }

    const hMatch = line.match(/^(#{2,6})\s+(.+)$/);
    if (hMatch) {
      const level = Math.min(3, hMatch[1].length);
      const rawText = hMatch[2].trim();
      const id = slugify(rawText.replace(/[*_~]/g, '')) || 'muc-' + (toc.length + 1);
      if (level === 2) toc.push({ id, text: rawText.replace(/[*_~]/g, '') });
      blocks.push('<h' + level + ' id="' + id + '">' + renderInline(rawText) + '</h' + level + '>');
      i++;
      continue;
    }

    // Blockquote (auto-detects Classical Chinese Hán văn)
    if (line.startsWith('>')) {
      const qLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i++;
      }
      const paras = [];
      let cur = [];
      for (const q of qLines) {
        if (!q.trim()) {
          if (cur.length) paras.push(cur);
          cur = [];
        } else cur.push(q);
      }
      if (cur.length) paras.push(cur);
      const hasHanzi = /[\u4e00-\u9fff]{4,}/.test(qLines.join(' '));
      const cls = hasHanzi ? ' class="hanzi-quote"' : '';
      blocks.push('<blockquote' + cls + '>' + paras.map((p) => '<p>' + renderInline(joinLines(p)) + '</p>').join('') + '</blockquote>');
      continue;
    }

    if (LIST_ITEM.test(lines[i])) {
      const list = renderList(lines, i);
      blocks.push(list.html);
      i = list.next;
      continue;
    }

    const imgOnly = line.match(/^!\[([^\]]*)\]\(((?:[^\s()]|\([^\s()]*\))+)\)$/);
    if (imgOnly) {
      blocks.push(figure(escapeHtml(imgOnly[1]), escapeHtml(cleanUrl(imgOnly[2]))));
      i++;
      continue;
    }

    const pLines = [lines[i]];
    i++;
    // after a hard line break ("  " at end) the next line always stays in the paragraph
    while (i < lines.length && lines[i].trim() && (/ {2,}$/.test(lines[i - 1]) || !isBlockStart(lines[i].trim()))) {
      pLines.push(lines[i]);
      i++;
    }
    blocks.push('<p>' + renderInline(joinLines(pLines)) + '</p>');
  }

  return { html: blocks.join('\n'), toc };
}

function estimateReadingMinutes(text) {
  const words = String(text).trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 210));
}

function build() {
  const site = JSON.parse(fs.readFileSync(path.join(CONTENT_DIR, 'site.json'), 'utf8'));
  const catalog = JSON.parse(fs.readFileSync(path.join(CONTENT_DIR, 'catalog.json'), 'utf8'));

  const postFiles = fs
    .readdirSync(POSTS_DIR)
    .filter((f) => f.endsWith('.md'))
    .sort()
    .reverse();

  const posts = postFiles
    .map((file) => {
      const raw = fs.readFileSync(path.join(POSTS_DIR, file), 'utf8');
      const { data, body } = parseFrontmatter(raw);
      if (data.draft === true) return null;
      const { html, toc } = markdownToHtml(body);
      const cover = data.cover || '';
      const hideCoverInReader = Boolean(cover && body.includes(cover));
      return {
        title: data.title || file.replace(/\.md$/, ''),
        slug: data.slug || slugify(data.title || file.replace(/\.md$/, '')),
        date: data.date || '',
        category: data.category || 'Sử Thanh',
        section: data.section || 'su-thanh',
        featured: Boolean(data.featured),
        cover,
        hideCoverInReader,
        coverCaption: data.coverCaption || '',
        excerpt: data.excerpt || body.replace(/[#>*_`]/g, '').slice(0, 170) + '…',
        sourceUrl: data.sourceUrl || '',
        readingMinutes: estimateReadingMinutes(body),
        toc,
        html,
      };
    })
    .filter(Boolean)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));

  fs.mkdirSync(DIST_DIR, { recursive: true });

  const template = fs.readFileSync(path.join(SRC_DIR, 'template.html'), 'utf8');
  const buildVer = Date.now().toString(36);

  // Post bodies live in dist/p/<file>.json and are fetched when a post is opened,
  // so index.html only carries the metadata needed for lists and search.
  const bodyDir = path.join(DIST_DIR, 'p');
  fs.rmSync(bodyDir, { recursive: true, force: true });
  fs.mkdirSync(bodyDir, { recursive: true });
  const usedFiles = new Set();
  const meta = posts.map((p) => {
    let file = /^[a-z0-9-]+$/.test(p.slug) ? p.slug : slugify(p.slug) || 'post';
    while (usedFiles.has(file)) file += '-x';
    usedFiles.add(file);
    fs.writeFileSync(path.join(bodyDir, `${file}.json`), JSON.stringify({ html: p.html, toc: p.toc }), 'utf8');
    const { html, toc, ...rest } = p;
    return { ...rest, body: file };
  });
  const payload = JSON.stringify({ site, catalog, posts: meta, buildVer }).replace(/<\/script>/gi, '<\\/script>');
  // Han webfonts are subset to the characters the chrome actually renders.
  const hanSources = [path.join(SRC_DIR, 'app.js'), path.join(SRC_DIR, 'template.html'), path.join(SRC_DIR, 'styles.css')]
    .map((f) => fs.readFileSync(f, 'utf8'))
    .join('') + JSON.stringify(site) + JSON.stringify(catalog);
  const hanText = [...new Set(hanSources.match(/[\u3400-\u9fff\uf900-\ufaff]/g) || [])].sort().join('');
  const finalHtml = template
    .replace('__HAN_TEXT__', encodeURIComponent(hanText))
    .replace('./styles.css', `./styles.css?v=${buildVer}`)
    .replace('./app.js', `./app.js?v=${buildVer}`)
    .replace('/* __NHAC_NY_DATA__ */', `window.__NHAC_NY_DATA__ = ${payload};`);

  fs.writeFileSync(path.join(DIST_DIR, 'index.html'), finalHtml, 'utf8');
  fs.copyFileSync(path.join(SRC_DIR, 'styles.css'), path.join(DIST_DIR, 'styles.css'));
  fs.copyFileSync(path.join(SRC_DIR, 'app.js'), path.join(DIST_DIR, 'app.js'));
  fs.writeFileSync(path.join(DIST_DIR, '.nojekyll'), '', 'utf8');

  // Copy uploaded media from content/images -> dist/images
  const imagesSrc = path.join(CONTENT_DIR, 'images');
  const imagesDist = path.join(DIST_DIR, 'images');
  if (fs.existsSync(imagesSrc)) {
    fs.mkdirSync(imagesDist, { recursive: true });
    for (const f of fs.readdirSync(imagesSrc)) {
      if (f === '.gitkeep') continue;
      const srcFile = path.join(imagesSrc, f);
      if (fs.statSync(srcFile).isFile()) {
        fs.copyFileSync(srcFile, path.join(imagesDist, f));
      }
    }
  }

  // Copy downloadable files (ebooks, …) from content/files -> dist/files
  const filesSrc = path.join(CONTENT_DIR, 'files');
  if (fs.existsSync(filesSrc)) {
    fs.cpSync(filesSrc, path.join(DIST_DIR, 'files'), { recursive: true });
  }

  console.log(`Built Nhạc Ny blog (${posts.length} posts) -> ${DIST_DIR}`);
}

build();
