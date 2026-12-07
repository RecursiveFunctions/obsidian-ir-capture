export interface PageSnapshot {
  url: string;
  title: string;
  selection: string;
  selectionMarkdown: string;
  bodyText: string;
  markdown: string;
  author?: string;
  published?: string;
  mediaCurrentSec?: number;
  mediaDurationSec?: number;
}

function decodeBasicEntities(s: string): string {
  return s
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function resolveHref(href: string, baseUrl?: string): string {
  const trimmed = href.trim();
  if (!trimmed || /^javascript:/i.test(trimmed)) return "";
  if (!baseUrl) return trimmed;
  try {
    return new URL(trimmed, baseUrl).toString();
  } catch {
    return trimmed;
  }
}

/**
 * Pure HTML-to-Markdown converter for article bodies and selections.
 * Preserves headings, paragraphs, code blocks, inline formatting, lists,
 * blockquotes, links, and alt text without external dependencies.
 */
export function htmlFragmentToMarkdown(html: string, baseUrl?: string): string {
  if (!html || !html.trim()) return "";
  let out = html
    .replace(
      /<(script|style|noscript|nav|footer|aside|header|svg|iframe|object|embed|applet|form)\b[^>]*>[\s\S]*?<\/\1>/gi,
      "",
    )
    .replace(/<(?:iframe|object|embed|applet|meta|link|base)\b[^>]*\/?>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");

  out = out.replace(/<pre\b[^>]*>\s*(?:<code\b[^>]*>)?([\s\S]*?)(?:<\/code>\s*)?<\/pre>/gi, (_m, code: string) => {
    const clean = decodeBasicEntities(code.replace(/<[^>]+>/g, "")).trim();
    return `\n\n\`\`\`\n${clean}\n\`\`\`\n\n`;
  });

  for (let level = 1; level <= 6; level += 1) {
    const hashes = "#".repeat(level);
    const re = new RegExp(`<h${level}\\b[^>]*>([\\s\\S]*?)<\\/h${level}>`, "gi");
    out = out.replace(re, (_m, inner: string) => `\n\n${hashes} ${inner.replace(/<[^>]+>/g, "").trim()}\n\n`);
  }

  out = out.replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (_m, inner: string) => {
    const text = inner.replace(/<[^>]+>/g, "").trim();
    const quoted = text
      .split(/\r?\n/)
      .map((l) => `> ${l.trim()}`)
      .join("\n");
    return `\n\n${quoted}\n\n`;
  });

  out = out.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_m, inner: string) => {
    return `\n- ${inner.replace(/<\/?(p|div)\b[^>]*>/gi, " ").trim()}`;
  });

  // Drop remote <img> embeds to plain alt text so clipped notes never carry
  // auto-loading remote tracking pixels into the vault (SR-C1).
  out = out.replace(/<img\b[^>]*>/gi, (tag: string) => {
    const altMatch = /\balt=["']([^"']*)["']/i.exec(tag);
    return (altMatch?.[1] ?? "").replace(/[\[\]]/g, "").trim();
  });

  out = out.replace(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_m, href: string, label: string) => {
    const cleanLabel = label.replace(/<[^>]+>/g, "").trim();
    const resolved = resolveHref(href, baseUrl);
    if (!resolved) return cleanLabel;
    return `[${cleanLabel || resolved}](${resolved})`;
  });

  out = out
    .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, "**$2**")
    .replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, "*$2*")
    .replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, (_m, c: string) => `\`${decodeBasicEntities(c.replace(/<[^>]+>/g, "")).trim()}\``)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|section|article|ul|ol|table|tr)>/gi, "\n\n")
    .replace(/<[^>]+>/g, "");

  return decodeBasicEntities(out)
    .replace(/</g, "&lt;")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 200_000);
}

/**
 * Collects full article Markdown, rich selection Markdown, citation metadata,
 * and active media playback position from the current document. Bundled into
 * `dist/content-inject.js` (IIFE) for `chrome.scripting.executeScript({ files })`.
 */
export function collectPageSnapshot(): PageSnapshot {
  const baseUrl = window.location.href;
  const selObj = window.getSelection();
  const selPlain = selObj?.toString().trim() ?? "";
  let selectionMarkdown = selPlain;
  if (selObj && selObj.rangeCount > 0 && !selObj.isCollapsed) {
    const parts: string[] = [];
    for (let i = 0; i < selObj.rangeCount; i += 1) {
      const container = document.createElement("div");
      container.appendChild(selObj.getRangeAt(i).cloneContents());
      const md = htmlFragmentToMarkdown(container.innerHTML, baseUrl);
      if (md) parts.push(md);
    }
    if (parts.length > 0) selectionMarkdown = parts.join("\n\n");
  }

  const authorMeta =
    document.querySelector<HTMLMetaElement>('meta[name="author"]')?.content ??
    document.querySelector<HTMLMetaElement>('meta[property="article:author"]')?.content ??
    document.querySelector<HTMLElement>('[rel="author"]')?.textContent ??
    undefined;
  const publishedMeta =
    document.querySelector<HTMLMetaElement>('meta[property="article:published_time"]')?.content ??
    document.querySelector<HTMLMetaElement>('meta[name="date"]')?.content ??
    document.querySelector<HTMLTimeElement>("time[datetime]")?.getAttribute("datetime") ??
    undefined;

  const articleEl =
    document.querySelector("article, main, [role='main'], .post-content, .entry-content, #content") ??
    document.body;
  const bodyText = (articleEl?.textContent ?? "").replace(/\n{3,}/g, "\n\n").trim().slice(0, 200_000);
  const markdown = articleEl
    ? htmlFragmentToMarkdown(articleEl.innerHTML, baseUrl) || bodyText
    : bodyText;

  const mediaCandidates = Array.from(document.querySelectorAll<HTMLMediaElement>("video, audio"));
  const mediaEl =
    mediaCandidates.find((m) => !m.paused && Number.isFinite(m.currentTime) && m.currentTime > 0) ??
    mediaCandidates.find((m) => Number.isFinite(m.currentTime) && m.currentTime > 0) ??
    mediaCandidates[0];
  const mediaCurrentSec =
    mediaEl && Number.isFinite(mediaEl.currentTime)
      ? Math.floor(mediaEl.currentTime)
      : undefined;
  const mediaDurationSec =
    mediaEl && Number.isFinite(mediaEl.duration)
      ? Math.floor(mediaEl.duration)
      : undefined;

  return {
    url: baseUrl,
    title: document.title || baseUrl,
    selection: selPlain,
    selectionMarkdown,
    bodyText,
    markdown,
    ...(authorMeta?.trim() ? { author: authorMeta.trim().slice(0, 300) } : {}),
    ...(publishedMeta?.trim() ? { published: publishedMeta.trim().slice(0, 10) } : {}),
    ...(mediaCurrentSec !== undefined ? { mediaCurrentSec } : {}),
    ...(mediaDurationSec !== undefined ? { mediaDurationSec } : {}),
  };
}
