import { escapeHtml } from '../shared/html.js';
import { absolutePublicUrl, validatePublicSiteOrigin } from '../shared/public-site-origin.js';

const RAW_TEXT_TAGS = new Set(['script', 'style']);

function tagEnd(html, start) {
  let quote = '';
  for (let index = start + 1; index < html.length; index += 1) {
    const character = html[index];
    if (quote) {
      if (character === quote) quote = '';
    } else if (character === '"' || character === "'") {
      quote = character;
    } else if (character === '>') {
      return index + 1;
    }
  }
  return html.length;
}

function scanTags(html, start = 0, stopAtHeadEnd = false) {
  const tags = [];
  let headStart = -1;
  let headEnd = -1;
  for (let index = start; index < html.length;) {
    if (html.startsWith('<!--', index)) {
      const end = html.indexOf('-->', index + 4);
      index = end < 0 ? html.length : end + 3;
      continue;
    }
    if (html[index] !== '<') {
      index += 1;
      continue;
    }

    const end = tagEnd(html, index);
    const source = html.slice(index, end);
    const parsed = source.match(/^<\s*(\/?)\s*([a-z][a-z0-9:-]*)\b/i);
    if (!parsed) {
      index = end;
      continue;
    }

    const closing = Boolean(parsed[1]);
    const name = parsed[2].toLowerCase();
    if (!closing && name === 'head' && headStart < 0) headStart = end;
    if (closing && name === 'head' && stopAtHeadEnd) {
      headEnd = index;
      return { tags, headStart, headEnd, headCloseEnd: end };
    }
    tags.push({ start: index, end, name, closing, source });

    if (!closing && RAW_TEXT_TAGS.has(name)) {
      const closePattern = new RegExp(`</${name}(?=[\\t\\n\\f\\r >])`, 'ig');
      closePattern.lastIndex = end;
      const closeMatch = closePattern.exec(html);
      if (!closeMatch) return { tags, headStart, headEnd: -1, headCloseEnd: -1 };
      index = tagEnd(html, closeMatch.index);
    } else {
      index = end;
    }
  }
  return { tags, headStart, headEnd, headCloseEnd: -1 };
}

function attribute(tag, name) {
  const tagNameEnd = tag.search(/[\s/>]/);
  let rest = tagNameEnd < 0 ? '' : tag.slice(tagNameEnd, -1);
  while (rest) {
    rest = rest.replace(/^\s+|^\/+/, '');
    if (!rest) break;
    const nameMatch = rest.match(/^([^\s=/>]+)/);
    if (!nameMatch) break;
    const attributeName = nameMatch[1].toLowerCase();
    rest = rest.slice(nameMatch[0].length).replace(/^\s+/, '');
    if (!rest.startsWith('=')) continue;
    rest = rest.slice(1).replace(/^\s+/, '');
    let value;
    if (rest.startsWith('"') || rest.startsWith("'")) {
      const quote = rest[0];
      const close = rest.indexOf(quote, 1);
      if (close < 0) return null;
      value = rest.slice(1, close);
      rest = rest.slice(close + 1);
    } else {
      const valueMatch = rest.match(/^([^\s>]+)/);
      value = valueMatch?.[1] ?? '';
      rest = valueMatch ? rest.slice(valueMatch[0].length) : '';
    }
    if (attributeName === name.toLowerCase()) return value;
  }
  return null;
}

function isMetadataTag(tag, type) {
  if (type === 'canonical')
    return !tag.closing && tag.name === 'link' && attribute(tag.source, 'rel')?.toLowerCase() === 'canonical';
  return (
    !tag.closing && tag.name === 'meta' && attribute(tag.source, 'property')?.toLowerCase() === `og:${type}`
  );
}

function removeRanges(html, ranges) {
  let output = html;
  for (const { start, end } of [...ranges].sort((left, right) => right.start - left.start)) {
    output = output.slice(0, start) + output.slice(end);
  }
  return output;
}

function absoluteImage(value, origin) {
  if (typeof value !== 'string' || !value.trim()) return '';
  const image = value.trim();
  if (image.startsWith('/') && !image.startsWith('//')) {
    return origin ? absolutePublicUrl(image, origin) : image;
  }
  try {
    const url = new URL(image);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

/** @param {string} html @param {{origin?: string|null, path?: string, image?: string|null}} options */
export function injectPublicPageSeo(html, { origin: rawOrigin, path, image } = {}) {
  const origin = validatePublicSiteOrigin(rawOrigin);
  const bounds = scanTags(html, 0, true);
  if (bounds.headStart < 0 || bounds.headEnd < 0) return html;

  const tags = scanTags(html.slice(bounds.headStart, bounds.headEnd)).tags.map(tag => ({
    ...tag,
    start: tag.start + bounds.headStart,
    end: tag.end + bounds.headStart,
  }));
  const remove = [...tags.filter(tag => isMetadataTag(tag, 'canonical') || isMetadataTag(tag, 'url'))];
  const images = tags.filter(tag => isMetadataTag(tag, 'image'));
  if (image !== undefined) remove.push(...images);
  else remove.push(...images.slice(1));

  let output = removeRanges(html, remove);
  const insertions = [];
  if (origin && typeof path === 'string') {
    const url = escapeHtml(absolutePublicUrl(path, origin));
    insertions.push(`<link rel="canonical" href="${url}">`, `<meta property="og:url" content="${url}">`);
  }

  if (image !== undefined) {
    const imageUrl = absoluteImage(image, origin);
    if (imageUrl) insertions.push(`<meta property="og:image" content="${escapeHtml(imageUrl)}">`);
  }
  if (!insertions.length && image === undefined) return output;

  const afterRemoval = scanTags(output, 0, true);
  if (afterRemoval.headEnd < 0) return html;
  if (insertions.length)
    output = `${output.slice(0, afterRemoval.headEnd)}\n${insertions.join('\n')}\n${output.slice(afterRemoval.headEnd)}`;
  return output;
}
