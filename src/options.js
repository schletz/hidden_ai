/**
 * Options page: loads and persists extension settings in chrome.storage.local,
 * including a list of named system prompts and which one is active.
 */

const DEFAULTS = globalThis.NETACAD_DEFAULTS;

const apiKeyInput = document.getElementById("apiKey");
const modelSelect = document.getElementById("model");
const maxTokensInput = document.getElementById("maxTokens");
const promptsContainer = document.getElementById("prompts");
const addPromptButton = document.getElementById("addPrompt");
const saveButton = document.getElementById("save");
const statusEl = document.getElementById("status");

/** @type {Array<{name: string, text: string}>} In-memory working copy. */
let prompts = [];
/** @type {number} Index of the active prompt. */
let activeIndex = 0;

/**
 * Loads stored settings into the form.
 *
 * @returns {Promise<void>}
 */
async function loadSettings() {
  const stored = await chrome.storage.local.get({
    apiKey: "",
    model: DEFAULTS.model,
    maxTokens: DEFAULTS.maxTokens,
    prompts: DEFAULTS.prompts,
    activePromptIndex: DEFAULTS.activePromptIndex,
  });

  apiKeyInput.value = stored.apiKey || "";
  modelSelect.value = stored.model || DEFAULTS.model;
  maxTokensInput.value = stored.maxTokens || DEFAULTS.maxTokens;

  prompts =
    Array.isArray(stored.prompts) && stored.prompts.length
      ? stored.prompts.map((p) => ({ name: p.name || "", text: p.text || "" }))
      : DEFAULTS.prompts.map((p) => ({ ...p }));
  activeIndex = Math.min(
    Math.max(Number(stored.activePromptIndex) || 0, 0),
    prompts.length - 1
  );

  renderPrompts();
}

/**
 * Renders the prompt cards from the in-memory state.
 */
function renderPrompts() {
  promptsContainer.textContent = "";

  prompts.forEach((prompt, index) => {
    const card = document.createElement("div");
    card.className = "prompt-card";

    // Active selector.
    const activeRow = document.createElement("label");
    activeRow.className = "row-active";
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "activePrompt";
    radio.checked = index === activeIndex;
    radio.addEventListener("change", () => {
      activeIndex = index;
    });
    activeRow.appendChild(radio);
    activeRow.appendChild(document.createTextNode("Aktiv"));
    card.appendChild(activeRow);

    // Name + delete.
    const head = document.createElement("div");
    head.className = "prompt-head";
    const nameLabel = document.createElement("label");
    nameLabel.textContent = "Name:";
    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.value = prompt.name;
    nameInput.addEventListener("input", () => {
      prompts[index].name = nameInput.value;
    });
    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "delete";
    deleteButton.textContent = "Löschen";
    deleteButton.addEventListener("click", () => deletePrompt(index));
    head.appendChild(nameLabel);
    head.appendChild(nameInput);
    head.appendChild(deleteButton);
    card.appendChild(head);

    // Prompt text.
    const textarea = document.createElement("textarea");
    textarea.value = prompt.text;
    textarea.addEventListener("input", () => {
      prompts[index].text = textarea.value;
    });
    card.appendChild(textarea);

    promptsContainer.appendChild(card);
  });
}

/**
 * Removes a prompt (at least one must remain) and re-renders.
 *
 * @param {number} index Index to remove.
 */
function deletePrompt(index) {
  if (prompts.length <= 1) {
    return;
  }
  prompts.splice(index, 1);
  if (activeIndex >= prompts.length) {
    activeIndex = prompts.length - 1;
  } else if (index < activeIndex) {
    activeIndex -= 1;
  }
  renderPrompts();
}

addPromptButton.addEventListener("click", () => {
  prompts.push({ name: "Neuer Prompt", text: "" });
  activeIndex = prompts.length - 1;
  renderPrompts();
});

/**
 * Validates the form and persists all settings.
 *
 * @returns {Promise<void>}
 */
async function saveSettings() {
  const cleaned = prompts
    .map((p) => ({ name: p.name.trim() || "Unbenannt", text: p.text.trim() }))
    .filter((p) => p.text.length > 0);

  if (!cleaned.length) {
    statusEl.style.color = "#c0392b";
    statusEl.textContent = "Mindestens ein Prompt mit Text wird benötigt.";
    return;
  }

  const maxTokens = Number.parseInt(maxTokensInput.value, 10);
  const settings = {
    apiKey: apiKeyInput.value.trim(),
    model: modelSelect.value,
    maxTokens: Number.isFinite(maxTokens) ? maxTokens : DEFAULTS.maxTokens,
    prompts: cleaned,
    activePromptIndex: Math.min(activeIndex, cleaned.length - 1),
  };

  await chrome.storage.local.set(settings);

  // Reflect any cleanup back into the form.
  prompts = cleaned;
  activeIndex = settings.activePromptIndex;
  renderPrompts();

  statusEl.style.color = "#2e7d32";
  statusEl.textContent = "Gespeichert.";
  setTimeout(() => {
    statusEl.textContent = "";
  }, 2000);
}

saveButton.addEventListener("click", saveSettings);
loadSettings();
