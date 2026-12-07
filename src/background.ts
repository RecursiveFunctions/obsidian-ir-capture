import type { PageSnapshot } from "./content";
import {
  buildInboxEnvelope,
  buildObsidianCaptureUri,
  normalizeCaptureUrl,
  type IrInboxEnvelopeV1,
} from "./protocol";
import {
  ensureReadWritePermission,
  launchObsidianUri,
  loadVaultDirectoryHandle,
  writeEnvelopeToVaultHandle,
} from "./storage";

async function flashActionBadge(tabId: number, text: string, color: string): Promise<void> {
  try {
    await chrome.action.setBadgeBackgroundColor({ tabId, color });
    await chrome.action.setBadgeText({ tabId, text });
    setTimeout(() => {
      void chrome.action.setBadgeText({ tabId, text: "" }).catch(() => {});
    }, 2500);
  } catch {
    // Badge updates are best-effort on tabs closing mid-action.
  }
}

async function deliverFromBackground(
  env: IrInboxEnvelopeV1,
  vaultName: string,
  tabId: number,
): Promise<void> {
  try {
    const savedHandle = await loadVaultDirectoryHandle();
    if (savedHandle && (await ensureReadWritePermission(savedHandle, false))) {
      await writeEnvelopeToVaultHandle(savedHandle, env);
      await flashActionBadge(tabId, "OK", "#16a34a");
      return;
    }
  } catch {
    // Fall through to obsidian:// URI fallback.
  }

  const uri = buildObsidianCaptureUri(vaultName, env);
  if (!uri) {
    await flashActionBadge(tabId, "!", "#dc2626");
    return;
  }
  await launchObsidianUri(uri, tabId);
}

chrome.commands.onCommand.addListener(async (command) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url) return;
  const cleanUrl = normalizeCaptureUrl(tab.url);
  if (!cleanUrl) return;

  let result: PageSnapshot | undefined;
  try {
    const injected = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content-inject.js"],
    });
    result = injected[0]?.result as PageSnapshot | undefined;
  } catch {
    return;
  }

  if (!result) return;
  const stored = await chrome.storage.local.get(["vaultName", "concept"]);
  const vaultName = typeof stored.vaultName === "string" ? stored.vaultName : "";
  const concept = typeof stored.concept === "string" && stored.concept.trim() ? stored.concept.trim() : undefined;
  const selectionMd = result.selectionMarkdown || result.selection;

  if (command === "capture-extract" && selectionMd) {
    const env = buildInboxEnvelope([
      {
        kind: "extract",
        parentUrl: cleanUrl,
        parentTitle: result.title,
        selectionMarkdown: selectionMd,
        ...(concept ? { concept } : {}),
        reference: {
          title: result.title,
          ...(result.author ? { author: result.author } : {}),
          ...(result.published ? { date: result.published } : {}),
          link: cleanUrl,
        },
      },
    ]);
    await deliverFromBackground(env, vaultName, tab.id);
  } else if (command === "capture-timestamp" && result.mediaCurrentSec !== undefined) {
    const startSec = Math.max(0, result.mediaCurrentSec - 15);
    const stopSec = result.mediaCurrentSec + 15;
    const env = buildInboxEnvelope([
      {
        kind: "media-clip",
        url: cleanUrl,
        title: result.title,
        startSec,
        stopSec,
        ...(selectionMd ? { transcript: selectionMd } : {}),
        ...(concept ? { concept } : {}),
        reference: {
          title: result.title,
          ...(result.author ? { author: result.author } : {}),
          ...(result.published ? { date: result.published } : {}),
          link: cleanUrl,
        },
      },
    ]);
    await deliverFromBackground(env, vaultName, tab.id);
  }
});
