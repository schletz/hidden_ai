/**
 * Shared Claude Messages API client logic.
 *
 * Isomorphic on purpose: the service worker loads it via importScripts (which
 * assigns to globalThis), while the Node test suite loads it via require. This
 * keeps the request shape and answer parsing in a single place so the extension
 * and its tests cannot drift apart.
 */
(function (root) {
  const ANTHROPIC_ENDPOINT = "https://api.anthropic.com/v1/messages";
  const ANTHROPIC_VERSION = "2023-06-01";

  /**
   * Builds the request used to send a screenshot to the Claude Messages API.
   *
   * @param {{apiKey: string, model: string, maxTokens: number}} settings Extension settings.
   * @param {{mediaType: string, data: string}} image Screenshot image (base64 payload).
   * @param {string} system Active system prompt.
   * @returns {{endpoint: string, headers: Record<string, string>, body: object}}
   */
  function buildClaudeMessagesRequest(settings, image, system) {
    return {
      endpoint: ANTHROPIC_ENDPOINT,
      headers: {
        "content-type": "application/json",
        "x-api-key": settings.apiKey,
        "anthropic-version": ANTHROPIC_VERSION,
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: {
        model: settings.model,
        max_tokens: settings.maxTokens,
        system,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image",
                source: {
                  type: "base64",
                  media_type: image.mediaType,
                  data: image.data,
                },
              },
              {
                type: "text",
                text: "Beantworte die Frage(n) auf diesem Screenshot.",
              },
            ],
          },
        ],
      },
    };
  }

  /**
   * Extracts the answer text from a Claude Messages API response body.
   *
   * @param {{content?: Array<{type: string, text?: string}>}} data Parsed API response body.
   * @returns {string}
   */
  function parseClaudeAnswer(data) {
    const text = (data.content || [])
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("\n")
      .trim();

    return text || "(Keine Antwort erhalten)";
  }

  root.NETACAD_CLAUDE_CLIENT = {
    ANTHROPIC_ENDPOINT,
    ANTHROPIC_VERSION,
    buildClaudeMessagesRequest,
    parseClaudeAnswer,
  };

  // Allow CommonJS consumers (the Node test suite) to require the same logic.
  if (typeof module !== "undefined" && module.exports) {
    module.exports = root.NETACAD_CLAUDE_CLIENT;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
