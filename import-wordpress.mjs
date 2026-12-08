#!/usr/bin/env node
/**
 * Nhập toàn bộ bài viết từ file xuất WordPress (.xml) vào content/posts/,
 * tự động:
 *  - Làm sạch HTML, xóa dòng dấu chấm '.' thừa và vạch '————'
 *  - Gỡ link trung gian l.facebook.com
 *  - Chuyển toàn bộ link nội bộ nhacny.wordpress.com sang #/post/<slug>
 *  - Cập nhật đủ 39 link đồng nhân Harry Potter, Mục lục Sử Thanh, Truyện Edit và bài hot!
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONTENT_DIR = path.join(__dirname, 'content');
const POSTS_DIR = path.join(CONTENT_DIR, 'posts');

const xmlPath = process.argv[2];
if (!xmlPath || !fs.existsSync(xmlPath)) {
  console.error('Cách dùng: node import-wordpress.mjs <file-export-tu-wordpress.xml>');
  process.exit(1);
}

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

function extractTag(block, tag) {
  const re = new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>|([\\s\\S]*?))</${tag}>`, 'i');
  const m = block.match(re);
  return m ? (m[1] ?? m[2] ?? '').trim() : '';
}

function decodeEntities(s) {
  return String(s || '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#8211;|&#8212;/g, '–')
    .replace(/&#8220;/g, '“')
    .replace(/&#8221;/g, '”')
    .replace(/&#8216;|&#8217;|&#039;/g, "'")
    .replace(/&#8230;/g, '…')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

function cleanFacebookRedirects(text) {
  return text.replace(/https?:\/\/l\.facebook\.com\/l\.php\?u=([^&\s"')]+)[^\s"')>]*/gi, (_, encoded) => {
    try {
      return decodeURIComponent(encoded);
    } catch {
      return encoded;
    }
  });
}

const xml = fs.readFileSync(xmlPath, 'utf8');
const rawItems = xml.match(/<item>[\s\S]*?<\/item>/g) || [];

// Pass 1: Collect all published posts and build old-slug -> clean-slug map
const wpPosts = [];
const slugMap = new Map();

for (const item of rawItems) {
  if (extractTag(item, 'wp:post_type') !== 'post') continue;
  if (extractTag(item, 'wp:status') !== 'publish') continue;

  const title = decodeEntities(extractTag(item, 'title'));
  const rawSlug = extractTag(item, 'wp:post_name');
  let decodedRawSlug = rawSlug;
  try {
    decodedRawSlug = decodeURIComponent(rawSlug);
  } catch {}
  const cleanSlug = slugify(decodedRawSlug || title) || `post-${wpPosts.length + 1}`;
  const date = (extractTag(item, 'wp:post_date') || '2020-01-01').slice(0, 10);
  const link = extractTag(item, 'link');
  const contentHtml = extractTag(item, 'content:encoded');
  const cats = [...item.matchAll(/<category domain="category"[^>]*>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([\s\S]*?))<\/category>/gi)]
    .map((m) => decodeEntities((m[1] ?? m[2] ?? '').trim()))
    .filter(Boolean);

  wpPosts.push({ title, rawSlug, decodedRawSlug, cleanSlug, date, link, contentHtml, cats });
  slugMap.set(rawSlug.toLowerCase(), cleanSlug);
  slugMap.set(decodedRawSlug.toLowerCase(), cleanSlug);
  slugMap.set(cleanSlug, cleanSlug);
  if (link) {
    slugMap.set(link.replace(/\/+$/, '').toLowerCase(), cleanSlug);
  }
}

function rewriteInternalUrl(url) {
  const cleaned = cleanFacebookRedirects(url).trim();
  const key = cleaned.replace(/\/+$/, '').toLowerCase();
  if (slugMap.has(key)) {
    const targetSlug = slugMap.get(key);
    return targetSlug === 'dong-nhan-harry-potter' ? '#/dong-nhan-hp' : `#/post/${targetSlug}`;
  }
  const wpMatch = cleaned.match(/^https?:\/\/nhacny\.wordpress\.com\/\d{4}\/\d{2}\/\d{2}\/([^/?#]+)/i);
  if (wpMatch) {
    const rawPart = wpMatch[1].toLowerCase();
    let decPart = rawPart;
    try {
      decPart = decodeURIComponent(rawPart);
    } catch {}
    const mapped = slugMap.get(rawPart) || slugMap.get(decPart) || slugMap.get(slugify(decPart));
    if (mapped) {
      return mapped === 'dong-nhan-harry-potter' ? '#/dong-nhan-hp' : `#/post/${mapped}`;
    }
  }
  return cleaned;
}

function htmlToMarkdown(html) {
  let cover = '';
  let coverCaption = '';

  let s = cleanFacebookRedirects(html).replace(/<!--[\s\S]*?-->/g, '');

  // Extract first image as cover if it's an imperial portrait or standalone figure
  const firstImgMatch = s.match(/<figure[^>]*>[\s\S]*?<img[^>]*src="([^"]+)"[^>]*>[\s\S]*?(?:<figcaption[^>]*>([\s\S]*?)<\/figcaption>)?[\s\S]*?<\/figure>/i);
  if (firstImgMatch) {
    cover = firstImgMatch[1].trim();
    coverCaption = decodeEntities((firstImgMatch[2] || '').replace(/<[^>]+>/g, '').trim());
  } else {
    const plainImg = s.match(/<img[^>]*src="([^"]+)"/i);
    if (plainImg) cover = plainImg[1].trim();
  }

  // Convert blockquotes
  s = s.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, inner) => {
    const paras = inner
      .replace(/<\/p>/gi, '\n\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .split(/\n{2,}/)
      .map((p) => decodeEntities(p).trim())
      .filter((p) => p && p !== '.');
    if (!paras.length) return '';
    return `\n\n${paras.map((p) => `> ${p.replace(/\n+/g, '\n> ')}`).join('\n>\n')}\n\n`;
  });

  // Convert headings
  s = s.replace(/<h([1-4])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, lvl, inner) => {
    const text = decodeEntities(inner.replace(/<[^>]+>/g, '').trim());
    if (!text) return '';
    const mdLvl = Number(lvl) <= 2 ? '##' : '###';
    return `\n\n${mdLvl} ${text}\n\n`;
  });

  // Convert figures / images
  s = s.replace(/<figure[^>]*>([\s\S]*?)<\/figure>/gi, (_, inner) => {
    const imgM = inner.match(/<img[^>]*src="([^"]+)"/i);
    if (!imgM) return '';
    const capM = inner.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i);
    const cap = decodeEntities((capM ? capM[1] : '').replace(/<[^>]+>/g, '').trim());
    return `\n\n![${cap}](${imgM[1].trim()})\n\n`;
  });
  s = s.replace(/<img[^>]*src="([^"]+)"[^>]*alt="([^"]*)"[^>]*\/?>/gi, (_, src, alt) => `\n\n![${decodeEntities(alt).trim()}](${src.trim()})\n\n`);
  s = s.replace(/<img[^>]*src="([^"]+)"[^>]*\/?>/gi, (_, src) => `\n\n![](${src.trim()})\n\n`);

  // Convert links
  s = s.replace(/<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_, href, inner) => {
    const label = decodeEntities(inner.replace(/<[^>]+>/g, '').trim());
    if (!label) return '';
    const finalUrl = rewriteInternalUrl(href);
    return `[${label}](${finalUrl})`;
  });

  // Inline emphasis & lists & paragraphs
  s = s
    .replace(/<(?:strong|b)[^>]*>([\s\S]*?)<\/(?:strong|b)>/gi, (_, t) => {
      const clean = t.trim();
      return clean ? `**${clean}**` : '';
    })
    .replace(/<(?:em|i)[^>]*>([\s\S]*?)<\/(?:em|i)>/gi, (_, t) => {
      const clean = t.trim();
      return clean ? `*${clean}*` : '';
    })
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, t) => `- ${t.replace(/<[^>]+>/g, '').trim()}\n`)
    .replace(/<hr\s*\/?>/gi, '\n\n---\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|tr)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '');

  s = decodeEntities(s);

  const lines = s
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '.' && l !== '…' && l !== '·')
    .map((l) => (/^[—\-_=~]{5,}$/.test(l) ? '---' : l));

  let body = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();

  // If cover image is duplicated at the very end or top as single markdown image, keep cover for featured post only
  return { body, cover, coverCaption };
}

function classifyPost(post) {
  const joined = post.cats.join(' ').toLowerCase();
  let primaryCat = post.cats.find((c) => c.toLowerCase() !== 'non classé') || 'Tản ký';
  let section = 'su-thanh';

  if (joined.includes('truyện edit') || joined.includes('trọng sinh') || post.cleanSlug.includes('thu-nu-thanh-the') || post.cleanSlug.includes('truong-thai')) {
    section = 'truyen-edit';
    primaryCat = 'Truyện edit';
  } else if (post.cleanSlug === 'dong-nhan-harry-potter') {
    section = 'dong-nhan-hp';
    primaryCat = 'Đồng nhân HP';
  }
  return { primaryCat, section };
}

// Clear old posts in content/posts/ before full clean migration
fs.mkdirSync(POSTS_DIR, { recursive: true });
for (const old of fs.readdirSync(POSTS_DIR)) {
  if (old.endsWith('.md')) fs.unlinkSync(path.join(POSTS_DIR, old));
}

let written = 0;
for (const p of wpPosts) {
  // Skip HP directory post from regular posts feed because it has its dedicated interactive view #/dong-nhan-hp
  if (p.cleanSlug === 'dong-nhan-harry-potter') continue;

  const { primaryCat, section } = classifyPost(p);
  const { body, cover, coverCaption } = htmlToMarkdown(p.contentHtml);
  const isFeatured = p.cleanSlug === 'hieu-y-nhan-hoang-hau';

  const plainExcerpt = body
    .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#+\s+/gm, '')
    .replace(/[>*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const excerpt = plainExcerpt.length > 185 ? plainExcerpt.slice(0, 182).trim() + '…' : plainExcerpt;

  const fm = [
    '---',
    `title: ${JSON.stringify(p.title)}`,
    `slug: ${p.cleanSlug}`,
    `date: ${p.date}`,
    `category: ${primaryCat}`,
    `section: ${section}`,
    `featured: ${isFeatured ? 'true' : 'false'}`,
  ];
  if (cover) fm.push(`cover: ${JSON.stringify(cover)}`);
  if (coverCaption) fm.push(`coverCaption: ${JSON.stringify(coverCaption)}`);
  fm.push(`excerpt: ${JSON.stringify(excerpt)}`);
  if (p.link) fm.push(`sourceUrl: ${p.link}`);
  fm.push('---', '', body, '');

  const filename = `${p.date}-${p.cleanSlug}.md`;
  fs.writeFileSync(path.join(POSTS_DIR, filename), fm.join('\n'), 'utf8');
  written++;
}

// Pass 2: Update content/site.json hotQingPosts & content/catalog.json with exact internal slugs and all 39 HP URLs
const sitePath = path.join(CONTENT_DIR, 'site.json');
const site = JSON.parse(fs.readFileSync(sitePath, 'utf8'));
site.hotQingPosts = site.hotQingPosts.map((it) => ({
  ...it,
  url: rewriteInternalUrl(it.url),
}));
fs.writeFileSync(sitePath, JSON.stringify(site, null, 2) + '\n', 'utf8');

const catalogPath = path.join(CONTENT_DIR, 'catalog.json');
const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));

// Map existing Sử Thanh items to their local clean slugs
const catalogedSlugs = new Set();
for (const vol of catalog.suThanh) {
  vol.items = vol.items.map((it) => {
    const rewritten = rewriteInternalUrl(it.url);
    if (rewritten.startsWith('#/post/')) {
      const sl = rewritten.slice(7);
      catalogedSlugs.add(sl);
      return { ...it, slug: sl, url: rewritten };
    }
    if (it.slug) catalogedSlugs.add(it.slug);
    return it;
  });
}

// Add remaining migrated Sử Thanh / Lăng tẩm / Hình ảnh / Tản ký posts into Volume IV so NOTHING is hidden
const extraSuThanh = wpPosts
  .filter((p) => {
    const { section } = classifyPost(p);
    return section === 'su-thanh' && !catalogedSlugs.has(p.cleanSlug);
  })
  .sort((a, b) => b.date.localeCompare(a.date))
  .map((p) => {
    const [y, m, d] = p.date.split('-');
    return {
      title: p.title,
      date: `${d}/${m}/${y}`,
      slug: p.cleanSlug,
      url: `#/post/${p.cleanSlug}`,
    };
  });

const existingVol4 = catalog.suThanh.find((v) => v.id === 'lang-tam-tan-ky');
if (extraSuThanh.length) {
  if (existingVol4) {
    existingVol4.items = extraSuThanh;
  } else {
    catalog.suThanh.push({
      id: 'lang-tam-tan-ky',
      roman: 'IV',
      name: 'Lăng tẩm, Chuyên đề & Tản ký',
      description: 'Các chuyên đề Công chúa theo phần, ghi chép lăng tẩm, bi văn, ảnh Bắc Kinh và tản ký lịch sử.',
      items: extraSuThanh,
    });
  }
}

// Update Truyện Edit chapter links to internal reader routes
for (const book of catalog.truyenEdit) {
  if (book.slug && slugMap.has(book.slug)) {
    book.slug = slugMap.get(book.slug);
  }
  book.chapters = book.chapters.map((ch) => ({
    ...ch,
    url: rewriteInternalUrl(ch.url),
  }));
  // Ensure Trường Thái Tức points to real slug
  if (book.title === 'Trường Thái Tức') {
    book.slug = 'dong-nhan-thanh-trieu-truong-thai-xu';
    book.chapters = [
      { label: 'Mục lục & Giới thiệu', url: '#/post/dong-nhan-thanh-trieu-truong-thai-xu' },
      { label: '[Phổ cập kiến thức] Trường Thái Tức', url: '#/post/pho-cap-kien-thuc-truong-thai-tuc' },
      { label: '[TTT] Chương 1: Sinh tử', url: '#/post/ttt-chuong-1' },
    ];
  } else if (book.title === 'Thứ nữ thành thê') {
    book.slug = 'trong-sinh-thu-nu-thanh-the';
    book.chapters = [
      { label: 'Giới thiệu bộ truyện', url: '#/post/trong-sinh-thu-nu-thanh-the' },
      { label: 'Chương 124', url: '#/post/thu-nu-thanh-the-chuong-124' },
      { label: 'Chương 125', url: '#/post/thu-nu-thanh-the-chuong-125' },
    ];
  }
}

// Extract ALL 39 real HP fanfic URLs from the XML HP post
const hpPost = wpPosts.find((p) => p.cleanSlug === 'dong-nhan-harry-potter');
if (hpPost) {
  const realHpLinks = new Map();
  for (const m of hpPost.contentHtml.matchAll(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const label = decodeEntities(m[2].replace(/<[^>]+>/g, '').trim()).toLowerCase();
    if (label) realHpLinks.set(label, cleanFacebookRedirects(m[1]).trim());
  }
  for (const group of catalog.hpFanfics) {
    group.items = group.items.map((it) => {
      const exact = realHpLinks.get(it.title.toLowerCase());
      return exact ? { ...it, url: exact } : it;
    });
  }
}

fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + '\n', 'utf8');

console.log(`Đã nhập thành công ${written} bài viết thật từ WordPress + cập nhật mục lục & 39 link HP!`);
