/**
 * Background service worker.
 *
 * Orchestrates the full flow triggered from the popup:
 *   1. Remove any previous answer overlay (so it is not in the screenshot).
 *   2. Capture a screenshot of the visible tab.
 *   3. Send the screenshot to the Claude API (vision) to read and answer it.
 *   4. Inject a renderer into the top frame to show the answer overlay.
 *
 * A screenshot is used instead of DOM scraping because NetAcad renders the
 * actual question inside nested iframes, so reading the page text only yields
 * the course navigation. The flow lives in the background (not the popup) so it
 * keeps running even if the user closes the popup while the request is in flight.
 */

importScripts("defaults.js", "claude-client.js");

const DEFAULT_SETTINGS = {
  apiKey: "",
  model: globalThis.NETACAD_DEFAULTS.model,
  maxTokens: globalThis.NETACAD_DEFAULTS.maxTokens,
  prompts: globalThis.NETACAD_DEFAULTS.prompts,
  activePromptIndex: globalThis.NETACAD_DEFAULTS.activePromptIndex,
};

/**
 * Resolves the currently active system prompt text from settings.
 *
 * @param {{prompts: Array<{name: string, text: string}>, activePromptIndex: number}} settings Extension settings.
 * @returns {string}
 */
function resolveSystemPrompt(settings) {
  const prompts =
    Array.isArray(settings.prompts) && settings.prompts.length
      ? settings.prompts
      : globalThis.NETACAD_DEFAULTS.prompts;
  const index = Math.min(
    Math.max(Number(settings.activePromptIndex) || 0, 0),
    prompts.length - 1
  );
  return (prompts[index] && prompts[index].text) || globalThis.NETACAD_DEFAULTS.prompts[0].text;
}

/**
 * Reads the persisted extension settings, falling back to defaults.
 *
 * @returns {Promise<{apiKey: string, model: string, maxTokens: number}>}
 */
async function getSettings() {
  const stored = await chrome.storage.local.get(DEFAULT_SETTINGS);
  return { ...DEFAULT_SETTINGS, ...stored };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "run") {
    handleRun(message.tabId)
      .then((result) => sendResponse(result))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    // Keep the message channel open for the async response.
    return true;
  }
  return false;
});

/**
 * Runs the screenshot -> ask -> render pipeline for a given tab.
 *
 * @param {number} tabId Id of the tab to operate on.
 * @returns {Promise<{ok: boolean, error?: string}>}
 */
async function handleRun(tabId) {
  const settings = await getSettings();
  if (!settings.apiKey) {
    return {
      ok: false,
      error: "Kein API-Key konfiguriert. Bitte in den Einstellungen eintragen.",
    };
  }

  const topFrame = { tabId };

  // Hide a previous overlay so it does not end up in the screenshot. It is kept
  // (not removed) so its position survives across questions.
  try {
    await chrome.scripting.executeScript({ target: topFrame, func: hideAnswerBox });
  } catch (error) {
    return {
      ok: false,
      error: `Seite ist nicht zugänglich: ${error.message}`,
    };
  }

  // Capture the visible area of the active tab.
  let dataUrl;
  try {
    dataUrl = await chrome.tabs.captureVisibleTab({ format: "png" });
  } catch (error) {
    return { ok: false, error: `Screenshot fehlgeschlagen: ${error.message}` };
  }

  const image = parseDataUrl(dataUrl);
  if (!image) {
    return { ok: false, error: "Screenshot konnte nicht verarbeitet werden." };
  }

  // Show a loading overlay (after the screenshot was taken).
  await renderInFrame(topFrame, "__LOADING__", true);

  const system = resolveSystemPrompt(settings);

  let answer;
  try {
    answer = await askClaude(settings, image, system);
  } catch (error) {
    await renderInFrame(topFrame, `Fehler: ${error.message}`, false);
    return { ok: false, error: error.message };
  }

  await renderInFrame(topFrame, answer, false);
  return { ok: true };
}

/**
 * Splits a data URL into media type and base64 payload.
 *
 * @param {string} dataUrl Data URL like "data:image/png;base64,AAAA".
 * @returns {{mediaType: string, data: string} | null}
 */
function parseDataUrl(dataUrl) {
  const match = /^data:(.+?);base64,(.*)$/s.exec(dataUrl || "");
  if (!match) {
    return null;
  }
  return { mediaType: match[1], data: match[2] };
}

/**
 * Injects the renderer into a frame target.
 *
 * @param {{tabId: number}} target Frame target (defaults to top frame).
 * @param {string} content Answer text, or "__LOADING__" for the spinner.
 * @param {boolean} isLoading Whether to show the loading state.
 * @returns {Promise<void>}
 */
async function renderInFrame(target, content, isLoading) {
  await chrome.scripting.executeScript({
    target,
    func: renderAnswerBox,
    args: [content, isLoading],
  });
}

/**
 * Sends the screenshot to the Claude Messages API and returns the answer text.
 *
 * @param {{apiKey: string, model: string, maxTokens: number}} settings Extension settings.
 * @param {{mediaType: string, data: string}} image Screenshot image.
 * @param {string} system Active system prompt.
 * @returns {Promise<string>}
 */
async function askClaude(settings, image, system) {
  const { endpoint, headers, body } =
    globalThis.NETACAD_CLAUDE_CLIENT.buildClaudeMessagesRequest(settings, image, system);

  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    let detail = "";
    try {
      const errorBody = await response.json();
      detail = errorBody?.error?.message || JSON.stringify(errorBody);
    } catch {
      detail = await response.text();
    }
    throw new Error(`API ${response.status}: ${detail}`);
  }

  const data = await response.json();
  return globalThis.NETACAD_CLAUDE_CLIENT.parseClaudeAnswer(data);
}

/* ------------------------------------------------------------------ */
/* Injected functions — these run in the page context, not the worker. */
/* They must be fully self-contained (no references to worker scope).  */
/* ------------------------------------------------------------------ */

/**
 * Hides the answer overlay if present (kept in the DOM to preserve its
 * dragged position). Runs in the page context.
 */
function hideAnswerBox() {
  const box = document.getElementById("netacad-ai-answer-box");
  if (box) {
    box.style.display = "none";
  }
}

/**
 * Creates or updates the floating answer overlay in the page.
 *
 * @param {string} content Answer text, or "__LOADING__" for the spinner.
 * @param {boolean} isLoading Whether to render the loading state.
 */
function renderAnswerBox(content, isLoading) {
  const BOX_ID = "netacad-ai-answer-box";

  let box = document.getElementById(BOX_ID);
  if (!box) {
    box = document.createElement("div");
    box.id = BOX_ID;
    Object.assign(box.style, {
      position: "fixed",
      top: "16px",
      right: "16px",
      width: "420px",
      maxHeight: "75vh",
      overflow: "auto",
      zIndex: "2147483647",
      background: "#ffffff",
      color: "#1a1a1a",
      border: "1px solid #d0d0d0",
      borderRadius: "10px",
      boxShadow: "0 8px 28px rgba(0,0,0,0.22)",
      font: "14px/1.5 system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
    });
    document.documentElement.appendChild(box);
  }

  // Make sure a previously hidden box becomes visible again.
  box.style.display = "block";
  box.textContent = "";

  // Header with title and a close button.
  const header = document.createElement("div");
  Object.assign(header.style, {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "10px 12px",
    borderBottom: "1px solid #ececec",
    background: "#f6f7f9",
    borderRadius: "10px 10px 0 0",
    fontWeight: "600",
    cursor: "move",
    userSelect: "none",
  });

  const title = document.createElement("span");
  title.textContent = "Claude — Antwortvorschlag";
  header.appendChild(title);

  // Drag handling: pressing the header moves the whole box. Document-level
  // listeners are only attached while dragging and removed on release.
  header.addEventListener("mousedown", (event) => {
    if (event.button !== 0 || event.target === closeButton) {
      return;
    }
    event.preventDefault();
    const rect = box.getBoundingClientRect();
    // Switch from right-anchored to left/top so the box follows the cursor.
    box.style.left = `${rect.left}px`;
    box.style.top = `${rect.top}px`;
    box.style.right = "auto";
    const offsetX = event.clientX - rect.left;
    const offsetY = event.clientY - rect.top;

    const onMove = (moveEvent) => {
      box.style.left = `${moveEvent.clientX - offsetX}px`;
      box.style.top = `${moveEvent.clientY - offsetY}px`;
    };
    const onUp = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  });

  const closeButton = document.createElement("button");
  closeButton.textContent = "×";
  Object.assign(closeButton.style, {
    border: "none",
    background: "transparent",
    fontSize: "20px",
    lineHeight: "1",
    cursor: "pointer",
    color: "#666",
    padding: "0 4px",
  });
  closeButton.addEventListener("click", () => box.remove());
  header.appendChild(closeButton);

  box.appendChild(header);

  // Body.
  const body = document.createElement("div");
  Object.assign(body.style, {
    padding: "14px 16px",
    whiteSpace: "pre-wrap",
    fontSize: "19px",
    lineHeight: "1.45",
    fontWeight: "600",
  });

  if (isLoading) {
    body.textContent = "Frage wird ausgewertet …";
    body.style.color = "#666";
    body.style.fontWeight = "400";
  } else {
    body.textContent = content;
  }

  box.appendChild(body);
}
