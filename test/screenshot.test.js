/**
 * Verifies that the extension can send a screenshot to the Claude LLM.
 *
 * The test reuses the extension's own request-building logic
 * (src/claude-client.js) so it exercises the real code path instead of a copy.
 * It loads the API key from .env (via `node --env-file=.env`), encodes the
 * bundled question screenshot exactly like the service worker does after a
 * captureVisibleTab(), and performs a real Messages API call.
 */

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const client = require("../src/claude-client.js");
const defaults = loadDefaults();

const REPO_ROOT = path.resolve(__dirname, "..");
const SCREENSHOT_PATH = path.join(__dirname, "test_question.png");

/**
 * Loads src/defaults.js, which assigns to globalThis instead of exporting.
 *
 * @returns {{model: string, maxTokens: number, prompts: Array<{name: string, text: string}>}}
 */
function loadDefaults() {
  require("../src/defaults.js");
  return globalThis.NETACAD_DEFAULTS;
}

/**
 * Reads the bundled screenshot and shapes it like background.js parseDataUrl().
 *
 * @returns {{mediaType: string, data: string}}
 */
function loadScreenshotImage() {
  const bytes = fs.readFileSync(SCREENSHOT_PATH);
  return { mediaType: "image/png", data: bytes.toString("base64") };
}

// background.js cannot be required here (it relies on importScripts and the
// chrome.* APIs), so its functions are never executed by these tests. A syntax
// error in it would otherwise slip through. `node --check` parses each file
// without running it, catching syntax errors across the whole extension.
test("all extension source files are free of syntax errors", () => {
  const srcDir = path.join(REPO_ROOT, "src");
  const sources = fs.readdirSync(srcDir).filter((name) => name.endsWith(".js"));
  assert.ok(sources.length > 0, "expected at least one source file");

  for (const name of sources) {
    const file = path.join(srcDir, name);
    const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
    assert.equal(result.status, 0, `${name} has a syntax error:\n${result.stderr}`);
  }
});

test("the screenshot is bundled and base64-encodable", () => {
  assert.ok(fs.existsSync(SCREENSHOT_PATH), "test_question.png must exist");
  const image = loadScreenshotImage();
  assert.equal(image.mediaType, "image/png");
  assert.ok(image.data.length > 0, "encoded screenshot must not be empty");
});

test("the request carries the screenshot as a base64 image block", () => {
  const image = loadScreenshotImage();
  const settings = { apiKey: "test-key", model: defaults.model, maxTokens: defaults.maxTokens };
  const { endpoint, headers, body } = client.buildClaudeMessagesRequest(
    settings,
    image,
    defaults.prompts[0].text
  );

  assert.equal(endpoint, "https://api.anthropic.com/v1/messages");
  assert.equal(headers["x-api-key"], "test-key");
  assert.equal(headers["anthropic-version"], "2023-06-01");

  const imageBlock = body.messages[0].content.find((block) => block.type === "image");
  assert.ok(imageBlock, "request must contain an image block");
  assert.equal(imageBlock.source.type, "base64");
  assert.equal(imageBlock.source.media_type, "image/png");
  assert.equal(imageBlock.source.data, image.data);
});

test(
  "the extension can send the screenshot to Claude and receive an answer",
  { timeout: 60_000 },
  async () => {
    const apiKey = process.env.CLAUDE_API_KEY;
    assert.ok(
      apiKey,
      "CLAUDE_API_KEY is missing — run via `npm test` so .env is loaded"
    );

    const image = loadScreenshotImage();
    const settings = { apiKey, model: defaults.model, maxTokens: defaults.maxTokens };
    const { endpoint, headers, body } = client.buildClaudeMessagesRequest(
      settings,
      image,
      defaults.prompts[0].text
    );

    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });

    // Read the body exactly once; it is reused for both the error message and parsing.
    const raw = await response.text();
    assert.ok(response.ok, `Claude API call failed: ${response.status} ${raw}`);

    const data = JSON.parse(raw);
    const answer = client.parseClaudeAnswer(data);

    assert.notEqual(answer, "(Keine Antwort erhalten)", "Claude returned no text");
    assert.ok(answer.length > 0, "answer must not be empty");

    // Surface the actual answer so a human can sanity-check the vision result.
    console.log("Claude answer:\n" + answer);
  }
);
