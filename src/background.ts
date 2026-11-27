import {
  buildInboxEnvelope,
  buildObsidianCaptureUri,
  normalizeCaptureUrl,
} from "./protocol";

chrome.commands.onCommand.addListener(async (command) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url) return;
  const cleanUrl = normalizeCaptureUrl(tab.url);
  if (!cleanUrl) return;

  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => {
      const selection = window.getSelection()?.toString().trim() ?? "";
      const media = document.querySelector<HTMLMediaElement>("video, audio");
      const currentSec =
        media && Number.isFinite(media.currentTime) ? Math.floor(media.currentTime) : null;
      return {
        title: document.title || window.location.href,
        selection,
        currentSec,
      };
    },
  });

  if (!result) return;
  const stored = await chrome.storage.local.get(["vaultName"]);
  const vaultName = typeof stored.vaultName === "string" ? stored.vaultName : "";

  if (command === "capture-extract" && result.selection) {
    const env = buildInboxEnvelope([
      {
        kind: "extract",
        parentUrl: cleanUrl,
        parentTitle: result.title,
        selectionMarkdown: result.selection,
        reference: { title: result.title, link: cleanUrl },
      },
    ]);
    const uri = buildObsidianCaptureUri(vaultName, env);
    if (uri) await chrome.tabs.update(tab.id, { url: uri });
  } else if (command === "capture-timestamp" && result.currentSec !== null) {
    const startSec = Math.max(0, result.currentSec - 15);
    const stopSec = result.currentSec + 15;
    const env = buildInboxEnvelope([
      {
        kind: "media-clip",
        url: cleanUrl,
        title: result.title,
        startSec,
        stopSec,
        ...(result.selection ? { transcript: result.selection } : {}),
        reference: { title: result.title, link: cleanUrl },
      },
    ]);
    const uri = buildObsidianCaptureUri(vaultName, env);
    if (uri) await chrome.tabs.update(tab.id, { url: uri });
  }
});
