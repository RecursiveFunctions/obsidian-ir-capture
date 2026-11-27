export interface CaptureReference {
  title?: string;
  author?: string;
  date?: string;
  source?: string;
  link: string;
}

export interface TabBatchCandidate {
  url: string;
  title: string;
  markdown?: string;
  author?: string;
  published?: string;
}

export interface CapturedTopicItem {
  kind: "topic";
  url: string;
  title: string;
  markdown: string;
  priority: number;
  concept?: string;
  targetFolder?: string;
  reference: CaptureReference;
}

export interface CapturedExtractItem {
  kind: "extract" | "cloze";
  parentUrl: string;
  parentTitle: string;
  selectionMarkdown: string;
  clozeHint?: string;
  priority?: number;
  concept?: string;
  reference: CaptureReference;
}

export interface CapturedMediaClipItem {
  kind: "media-clip";
  url: string;
  title: string;
  startSec: number;
  stopSec: number;
  transcript?: string;
  priority?: number;
  concept?: string;
  reference: CaptureReference;
}

export type IrInboxItem =
  | CapturedTopicItem
  | CapturedExtractItem
  | CapturedMediaClipItem;

export interface IrInboxEnvelopeV1 {
  schemaVersion: 1;
  id: string;
  createdAt: number;
  items: IrInboxItem[];
}

export function clampPriority(p: number): number {
  if (!Number.isFinite(p)) return 33;
  return Math.round(Math.min(100, Math.max(0, p)) * 100) / 100;
}

export function normalizeCaptureUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";
  try {
    const u = new URL(trimmed);
    if (u.protocol !== "http:" && u.protocol !== "https:") return "";
    u.hash = "";
    for (const param of [
      "utm_source",
      "utm_medium",
      "utm_campaign",
      "utm_term",
      "utm_content",
      "fbclid",
      "gclid",
    ]) {
      u.searchParams.delete(param);
    }
    return u.toString();
  } catch {
    return "";
  }
}

/**
 * Evenly distributes priorities across a batch of open tabs (SuperMemo TBrImp style)
 * so importing 20 tabs does not dump all 20 at the exact same queue position.
 */
export function spreadTabBatchPriorities(
  tabs: readonly TabBatchCandidate[],
  options: {
    minPriority: number;
    maxPriority: number;
    concept?: string;
    targetFolder?: string;
  },
): CapturedTopicItem[] {
  const valid = tabs
    .map((t) => ({ ...t, cleanUrl: normalizeCaptureUrl(t.url) }))
    .filter((t) => t.cleanUrl.length > 0);
  if (valid.length === 0) return [];

  const lo = clampPriority(Math.min(options.minPriority, options.maxPriority));
  const hi = clampPriority(Math.max(options.minPriority, options.maxPriority));
  const count = valid.length;

  return valid.map((tab, idx) => {
    const priority =
      count === 1
        ? lo
        : clampPriority(lo + ((hi - lo) * idx) / (count - 1));
    const title = tab.title.trim() || tab.cleanUrl;
    const body = (tab.markdown?.trim() || `[${title}](${tab.cleanUrl})`).replace(/\0/g, "");
    return {
      kind: "topic",
      url: tab.cleanUrl,
      title,
      markdown: body,
      priority,
      ...(options.concept?.trim() ? { concept: options.concept.trim() } : {}),
      ...(options.targetFolder?.trim() ? { targetFolder: options.targetFolder.trim() } : {}),
      reference: {
        title,
        ...(tab.author?.trim() ? { author: tab.author.trim() } : {}),
        ...(tab.published?.trim() ? { date: tab.published.trim() } : {}),
        link: tab.cleanUrl,
      },
    };
  });
}

export function buildInboxEnvelope(
  items: readonly IrInboxItem[],
  nowMs = Date.now(),
): IrInboxEnvelopeV1 {
  const rand = Math.random().toString(36).slice(2, 10);
  return {
    schemaVersion: 1,
    id: `cap_${nowMs}_${rand}`,
    createdAt: nowMs,
    items: [...items],
  };
}

export function inboxFilename(envelope: IrInboxEnvelopeV1): string {
  return `${envelope.id}.json`;
}

/**
 * Fallback URI encoder for lightweight single-selection or timestamp clips on browsers
 * without File System Access API support (Firefox/Safari). Refuses payloads that would
 * exceed OS custom-URI limits (~32 KB).
 */
export function buildObsidianCaptureUri(
  vaultName: string,
  envelope: IrInboxEnvelopeV1,
  maxUriChars = 30_000,
): string | null {
  const encodedPayload = encodeURIComponent(JSON.stringify(envelope));
  const vaultParam = vaultName.trim()
    ? `vault=${encodeURIComponent(vaultName.trim())}&`
    : "";
  const uri = `obsidian://ir-capture?${vaultParam}payload=${encodedPayload}`;
  return uri.length <= maxUriChars ? uri : null;
}
