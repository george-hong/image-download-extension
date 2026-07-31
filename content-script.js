let lastContextTarget = null;

document.addEventListener(
  "contextmenu",
  (event) => {
    lastContextTarget = event.target instanceof Element ? event.target : null;
  },
  true
);

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "COLLECT_IMAGES") return false;
  sendResponse(collectImages(lastContextTarget, message.parentLevel));
  return false;
});

function collectImages(target, requestedLevel) {
  if (!(target instanceof Element)) {
    return {
      images: [],
      error: "没有找到刚才右键的元素，请在页面元素上重新右键后再试。"
    };
  }

  const parentLevel = clampParentLevel(requestedLevel);
  let container = target;
  for (let level = 0; level < parentLevel; level += 1) {
    if (!container.parentElement) {
      return {
        images: [],
        error: `该元素不足 ${parentLevel} 层父级，请调小“父级层数”后重试。`
      };
    }
    container = container.parentElement;
  }

  const imageElements = [];
  if (container instanceof HTMLImageElement) imageElements.push(container);
  imageElements.push(...container.querySelectorAll("img"));

  const seen = new Set();
  const images = imageElements.map(toImageData).filter((image) => {
    if (!image.url || seen.has(image.url)) return false;
    seen.add(image.url);
    return true;
  });

  return {
    images,
    error: images.length
      ? ""
      : `在第 ${parentLevel} 层父级元素中没有找到图片。`
  };
}

function clampParentLevel(value) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return 1;
  return Math.min(Math.max(parsed, 0), 20);
}

function toImageData(image) {
  const url = image.currentSrc || image.src || "";
  return {
    url,
    alt: image.alt || image.getAttribute("aria-label") || "",
    width: image.naturalWidth || image.width || 0,
    height: image.naturalHeight || image.height || 0,
    mimeType: mimeTypeFromUrl(url)
  };
}

function mimeTypeFromUrl(url) {
  if (url.startsWith("data:")) {
    const end = url.indexOf(";") > -1 ? url.indexOf(";") : url.indexOf(",");
    return url.slice(5, end);
  }

  const extension = url.split(/[?#]/, 1)[0].split(".").pop()?.toLowerCase();
  const mimeTypes = {
    avif: "image/avif",
    gif: "image/gif",
    jpeg: "image/jpeg",
    jpg: "image/jpeg",
    png: "image/png",
    svg: "image/svg+xml",
    webp: "image/webp"
  };
  return mimeTypes[extension] || "";
}
