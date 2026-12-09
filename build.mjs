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
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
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

function renderInline(text) {
  let out = escapeHtml(text);
  // Images ![alt](url)
  out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, url) => {
    const caption = alt ? `<figcaption>${alt}</figcaption>` : '';
    return `<figure class="article-cover"><img src="${url}" alt="${alt}" referrerpolicy="no-referrer" onerror="window.nhacNyImgFallback(this)" />${caption}</figure>`;
  });
  // Links [label](url) — supports both internal #/ routes and external http(s) URLs
  out = out.replace(/\[([^\]]+)\]\((#\/[^\s)]+|https?:\/\/[^\s)]+)\)/g, (_, label, url) => {
    if (url.startsWith('#/')) return `<a href="${url}">${label}</a>`;
    return `<a href="${url}" target="_blank" rel="noopener">${label}</a>`;
  });
  // Bold **text**
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  // Italic *text*
  out = out.replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
  return out;
}

function isBlockStart(trimmed) {
  return (
    /^(-{3,}|\*{3,}|—{3,})$/.test(trimmed) ||
    /^#{2,3}\s+.+$/.test(trimmed) ||
    trimmed.startsWith('>') ||
    /^[-*]\s+/.test(trimmed) ||
    /^!\[([^\]]*)\]\(([^)\s]+)\)$/.test(trimmed)
  );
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

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|—{3,})$/.test(line)) {
      blocks.push('<hr />');
      i++;
      continue;
    }

    // Headings ## / ###
    const hMatch = line.match(/^(#{2,3})\s+(.+)$/);
    if (hMatch) {
      const level = hMatch[1].length;
      const rawText = hMatch[2].trim();
      const id = slugify(rawText);
      if (level === 2) toc.push({ id, text: rawText });
      blocks.push(`<h${level} id="${id}">${renderInline(rawText)}</h${level}>`);
      i++;
      continue;
    }

    // Blockquote (supports multi-paragraph & auto-detects Classical Chinese Hán văn)
    if (line.startsWith('>')) {
      const qLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      const qParagraphs = qLines
        .join('\n')
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean);
      const hasHanzi = /[\u4e00-\u9fff]{4,}/.test(qParagraphs.join(' '));
      const cls = hasHanzi ? ' class="hanzi-quote"' : '';
      blocks.push(`<blockquote${cls}>${qParagraphs.map((p) => `<p>${renderInline(p)}</p>`).join('')}</blockquote>`);
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInline(lines[i].trim().replace(/^[-*]\s+/, ''))}</li>`);
        i++;
      }
      blocks.push(`<ul>${items.join('')}</ul>`);
      continue;
    }

    // Standalone image line ![alt](url)
    const imgOnly = line.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (imgOnly) {
      const alt = escapeHtml(imgOnly[1]);
      const url = escapeHtml(imgOnly[2]);
      const cap = alt ? `<figcaption>${alt}</figcaption>` : '';
      blocks.push(`<figure class="article-cover"><img src="${url}" alt="${alt}" referrerpolicy="no-referrer" onerror="window.nhacNyImgFallback(this)" />${cap}</figure>`);
      i++;
      continue;
    }

    // Paragraph (guaranteed to consume at least 1 line)
    const pLines = [line];
    i++;
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i].trim())) {
      pLines.push(lines[i].trim());
      i++;
    }
    blocks.push(`<p>${renderInline(pLines.join(' '))}</p>`);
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
  const payload = JSON.stringify({ site, catalog, posts }).replace(/<\/script>/gi, '<\\/script>');
  const finalHtml = template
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

  console.log(`Built Nhạc Ny blog (${posts.length} posts) -> ${DIST_DIR}`);
}

build();
