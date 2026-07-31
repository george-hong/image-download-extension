const requestId = new URLSearchParams(location.search).get("id");
const storageKey = requestId ? `preview:${requestId}` : "";
const grid = document.querySelector("#grid");
const empty = document.querySelector("#empty");
const count = document.querySelector("#count");
const source = document.querySelector("#source");
const notice = document.querySelector("#notice");
const removeAllButton = document.querySelector("#remove-all");
const downloadButton = document.querySelector("#download");
const template = document.querySelector("#image-card-template");
let images = [];

initialize();

async function initialize() {
  if (!storageKey) {
    showNotice("预览请求无效，请返回网页重新选择图片。");
    render();
    return;
  }

  const stored = await chrome.storage.session.get(storageKey);
  const payload = stored[storageKey];
  if (!payload) {
    showNotice("预览内容已过期，请返回网页重新选择图片。");
    render();
    return;
  }

  images = Array.isArray(payload.images) ? payload.images : [];
  source.textContent = `${payload.pageTitle} · 第 ${payload.parentLevel} 层父级`;
  source.title = payload.pageUrl || "";
  if (payload.error) showNotice(payload.error);
  render();
  await chrome.storage.session.remove(storageKey);
}

function render() {
  grid.replaceChildren();
  images.forEach((image, index) => {
    const fragment = template.content.cloneNode(true);
    const card = fragment.querySelector(".card");
    const img = fragment.querySelector("img");
    const alt = fragment.querySelector(".alt");
    const dimensions = fragment.querySelector(".dimensions");
    const removeButton = fragment.querySelector(".remove");

    img.src = image.url;
    img.alt = image.alt || `第 ${index + 1} 张图片`;
    alt.textContent = image.alt || filenameFromUrl(image.url) || "未命名图片";
    alt.title = image.url;
    dimensions.textContent =
      image.width && image.height
        ? `${image.width} × ${image.height} px`
        : "尺寸未知";
    img.addEventListener("error", () => {
      card.classList.add("load-error");
      dimensions.textContent = "预览加载失败，仍可尝试下载";
    });
    removeButton.addEventListener("click", () => {
      images.splice(index, 1);
      render();
    });
    grid.append(fragment);
  });

  const hasImages = images.length > 0;
  count.textContent = String(images.length);
  grid.hidden = !hasImages;
  empty.hidden = hasImages;
  downloadButton.disabled = !hasImages;
  removeAllButton.disabled = !hasImages;
  downloadButton.textContent = hasImages
    ? `下载全部图片（${images.length}）`
    : "下载全部图片";
}

function showNotice(message, success = false) {
  notice.textContent = message;
  notice.hidden = false;
  notice.classList.toggle("success", success);
}

function filenameFromUrl(url) {
  if (!/^https?:/i.test(url)) return "";
  try {
    return decodeURIComponent(new URL(url).pathname.split("/").pop() || "");
  } catch {
    return "";
  }
}

removeAllButton.addEventListener("click", () => {
  images = [];
  render();
});

downloadButton.addEventListener("click", async () => {
  downloadButton.disabled = true;
  downloadButton.textContent = "正在创建下载任务…";
  try {
    const response = await chrome.runtime.sendMessage({
      type: "DOWNLOAD_IMAGES",
      images
    });
    const failed = response?.results?.filter((result) => !result.ok) || [];
    const succeeded = images.length - failed.length;
    if (failed.length) {
      showNotice(`已开始下载 ${succeeded} 张，另有 ${failed.length} 张下载失败。`);
    } else {
      showNotice(`已开始下载 ${succeeded} 张图片。`, true);
    }
  } catch {
    showNotice("创建下载任务失败，请稍后重试。");
  } finally {
    downloadButton.disabled = false;
    downloadButton.textContent = `再次下载（${images.length}）`;
  }
});
