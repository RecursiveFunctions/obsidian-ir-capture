export interface PageSnapshot {
  url: string;
  title: string;
  selection: string;
  bodyText: string;
  author?: string;
  mediaCurrentSec?: number;
  mediaDurationSec?: number;
}

export function collectPageSnapshot(): PageSnapshot {
  const sel = window.getSelection()?.toString().trim() ?? "";
  const authorMeta =
    document.querySelector<HTMLMetaElement>('meta[name="author"]')?.content ??
    document.querySelector<HTMLMetaElement>('meta[property="article:author"]')?.content;
  const articleEl = document.querySelector("article, main, [role='main']") ?? document.body;
  const bodyText = (articleEl?.textContent ?? "").replace(/\n{3,}/g, "\n\n").trim().slice(0, 200_000);

  const mediaEl = document.querySelector<HTMLMediaElement>("video, audio");
  const mediaCurrentSec =
    mediaEl && Number.isFinite(mediaEl.currentTime)
      ? Math.floor(mediaEl.currentTime)
      : undefined;
  const mediaDurationSec =
    mediaEl && Number.isFinite(mediaEl.duration)
      ? Math.floor(mediaEl.duration)
      : undefined;

  return {
    url: window.location.href,
    title: document.title || window.location.href,
    selection: sel,
    bodyText,
    ...(authorMeta?.trim() ? { author: authorMeta.trim() } : {}),
    ...(mediaCurrentSec !== undefined ? { mediaCurrentSec } : {}),
    ...(mediaDurationSec !== undefined ? { mediaDurationSec } : {}),
  };
}
