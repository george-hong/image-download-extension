const MENU_ID = "image-picker";
const DEFAULT_PARENT_LEVEL = 1;
const DEFAULT_PREVIEW_BEFORE_DOWNLOAD = true;

function createContextMenu() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: "拾取图片",
      contexts: ["all"]
    });
  });
}

chrome.runtime.onInstalled.addListener(async () => {
  const settings = await chrome.storage.sync.get([
    "parentLevel",
    "previewBeforeDownload"
  ]);
  const defaults = {};

  if (!Number.isInteger(settings.parentLevel)) {
    defaults.parentLevel = DEFAULT_PARENT_LEVEL;
  }
  if (typeof settings.previewBeforeDownload !== "boolean") {
    defaults.previewBeforeDownload = DEFAULT_PREVIEW_BEFORE_DOWNLOAD;
  }
  if (Object.keys(defaults).length) {
    await chrome.storage.sync.set(defaults);
  }

  createContextMenu();
});

chrome.runtime.onStartup.addListener(createContextMenu);

async function openPreview(payload) {
  const requestId = crypto.randomUUID();
  await chrome.storage.session.set({
    [`preview:${requestId}`]: { ...payload, createdAt: Date.now() }
  });
  await chrome.tabs.create({
    url: chrome.runtime.getURL(`preview.html?id=${encodeURIComponent(requestId)}`)
  });
}

async function collectImagesFromContext(info, tabId, parentLevel) {
  const options = Number.isInteger(info.frameId)
    ? { frameId: info.frameId }
    : undefined;
  return chrome.tabs.sendMessage(
    tabId,
    { type: "COLLECT_IMAGES", parentLevel },
    options
  );
}

async function downloadImages(images) {
  const results = [];
  for (const [index, image] of images.entries()) {
    try {
      const downloadId = await chrome.downloads.download({
        url: image.url,
        filename: buildFilename(image, index),
        conflictAction: "uniquify",
        saveAs: false
      });
      results.push({ ok: true, downloadId, url: image.url });
    } catch (error) {
      results.push({
        ok: false,
        url: image.url,
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }
  return results;
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU_ID || !tab?.id) return;

  const {
    parentLevel = DEFAULT_PARENT_LEVEL,
    previewBeforeDownload = DEFAULT_PREVIEW_BEFORE_DOWNLOAD
  } = await chrome.storage.sync.get([
    "parentLevel",
    "previewBeforeDownload"
  ]);

  try {
    const response = await collectImagesFromContext(
      info,
      tab.id,
      parentLevel
    );
    const images = response?.images || [];

    if (!previewBeforeDownload) {
      if (images.length) {
        await downloadImages(images);
      }
      return;
    }

    await openPreview({
      pageTitle: tab.title || "未命名页面",
      pageUrl: tab.url || "",
      parentLevel,
      images,
      error: response?.error || ""
    });
  } catch {
    if (!previewBeforeDownload) return;

    await openPreview({
      pageTitle: tab.title || "未命名页面",
      pageUrl: tab.url || "",
      parentLevel,
      images: [],
      error:
        "无法读取此页面。Chrome 内置页面、扩展商店等受保护页面不允许扩展访问；普通网页请刷新后重试。"
    });
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "DOWNLOAD_IMAGES") return false;

  downloadImages(message.images).then((results) => {
    sendResponse({ results });
  });

  return true;
});

function buildFilename(image, index) {
  const number = String(index + 1).padStart(3, "0");
  const sourceName = getSourceFilename(image.url);
  const altName = sanitizeFilename(image.alt || "");
  const fallbackExtension = extensionFromMime(image.mimeType) || "jpg";

  if (sourceName) {
    return `图片拾取下载/${number}-${sourceName}`;
  }
  const baseName = altName || `image-${number}`;
  return `图片拾取下载/${number}-${baseName}.${fallbackExtension}`;
}

function getSourceFilename(url) {
  if (!/^https?:/i.test(url)) return "";
  try {
    const pathname = new URL(url).pathname;
    const rawName = decodeURIComponent(pathname.split("/").pop() || "");
    if (!rawName || !/\.[a-z0-9]{2,5}$/i.test(rawName)) return "";
    return sanitizeFilename(rawName);
  } catch {
    return "";
  }
}

function sanitizeFilename(value) {
  return value
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
    .replace(/\s+/g, " ")
    .replace(/[.\s]+$/g, "")
    .trim()
    .slice(0, 100);
}

function extensionFromMime(mimeType = "") {
  const extensions = {
    "image/avif": "avif",
    "image/gif": "gif",
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/svg+xml": "svg",
    "image/webp": "webp"
  };
  return extensions[mimeType] || "";
}
