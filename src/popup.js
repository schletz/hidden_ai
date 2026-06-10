/**
 * Popup script: triggers the background pipeline for the active tab and
 * surfaces status messages to the user.
 */

const DEFAULTS = globalThis.NETACAD_DEFAULTS;

const runButton = document.getElementById("run");
const statusEl = document.getElementById("status");
const optionsLink = document.getElementById("options");
const promptSelect = document.getElementById("prompt");

optionsLink.addEventListener("click", (event) => {
  event.preventDefault();
  chrome.runtime.openOptionsPage();
});

/**
 * Populates the prompt dropdown from stored settings and wires up persistence.
 *
 * @returns {Promise<void>}
 */
async function loadPrompts() {
  const stored = await chrome.storage.local.get({
    prompts: DEFAULTS.prompts,
    activePromptIndex: DEFAULTS.activePromptIndex,
  });

  const prompts =
    Array.isArray(stored.prompts) && stored.prompts.length
      ? stored.prompts
      : DEFAULTS.prompts;
  const activeIndex = Math.min(
    Math.max(Number(stored.activePromptIndex) || 0, 0),
    prompts.length - 1
  );

  promptSelect.textContent = "";
  prompts.forEach((prompt, index) => {
    const option = document.createElement("option");
    option.value = String(index);
    option.textContent = prompt.name || `Prompt ${index + 1}`;
    promptSelect.appendChild(option);
  });
  promptSelect.value = String(activeIndex);

  promptSelect.addEventListener("change", () => {
    chrome.storage.local.set({
      activePromptIndex: Number.parseInt(promptSelect.value, 10) || 0,
    });
  });
}

loadPrompts();

/**
 * Updates the status line in the popup.
 *
 * @param {string} message Text to display.
 * @param {boolean} [isError] Whether to style it as an error.
 */
function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.classList.toggle("error", isError);
}

runButton.addEventListener("click", async () => {
  runButton.disabled = true;
  setStatus("Wird ausgewertet …");

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) {
      setStatus("Kein aktiver Tab gefunden.", true);
      return;
    }

    const response = await chrome.runtime.sendMessage({
      type: "run",
      tabId: tab.id,
    });

    if (response?.ok) {
      setStatus("Antwort wird auf der Seite angezeigt.");
    } else {
      setStatus(response?.error || "Unbekannter Fehler.", true);
    }
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    runButton.disabled = false;
  }
});
