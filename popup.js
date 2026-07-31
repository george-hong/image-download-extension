const input = document.querySelector("#parent-level");
const previewToggle = document.querySelector("#preview-before-download");
const status = document.querySelector("#status");
const decreaseButton = document.querySelector("#decrease");
const increaseButton = document.querySelector("#increase");
let statusTimer = null;

initialize();

async function initialize() {
  const {
    parentLevel = 1,
    previewBeforeDownload = true
  } = await chrome.storage.sync.get([
    "parentLevel",
    "previewBeforeDownload"
  ]);
  input.value = clamp(parentLevel);
  previewToggle.checked = previewBeforeDownload;
}

async function saveParentLevel(value) {
  const parentLevel = clamp(value);
  input.value = parentLevel;
  await chrome.storage.sync.set({ parentLevel });
  showSaved(`已保存：从第 ${parentLevel} 层父级查找`);
}

async function savePreviewPreference() {
  const previewBeforeDownload = previewToggle.checked;
  await chrome.storage.sync.set({ previewBeforeDownload });
  showSaved(previewBeforeDownload ? "已开启下载前预览" : "已关闭预览，将直接下载");
}

function showSaved(message) {
  status.textContent = message;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    status.textContent = "设置会自动保存";
  }, 1600);
}

function clamp(value) {
  const parsed = Number.parseInt(value, 10);
  return Math.min(Math.max(Number.isFinite(parsed) ? parsed : 1, 0), 20);
}

input.addEventListener("change", () => saveParentLevel(input.value));
decreaseButton.addEventListener("click", () =>
  saveParentLevel(Number(input.value) - 1)
);
increaseButton.addEventListener("click", () =>
  saveParentLevel(Number(input.value) + 1)
);
previewToggle.addEventListener("change", savePreviewPreference);
