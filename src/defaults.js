/**
 * Shared default configuration, loaded by both the service worker
 * (via importScripts) and the options/popup pages (via <script>).
 * Single source of truth so default prompts are not duplicated.
 */
globalThis.NETACAD_DEFAULTS = {
  model: "claude-sonnet-4-6",
  maxTokens: 1024,
  activePromptIndex: 0,
  prompts: [
    {
      name: "Cisco NetAcad",
      text:
        "Du erhaeltst einen Screenshot einer Cisco-NetAcad-Kursseite, die eine " +
        "oder mehrere Pruefungsfragen (z. B. 'Check Your Understanding') " +
        "enthaelt. Lies die Frage und die Antwortoptionen aus dem Bild. Gib NUR " +
        "die korrekte Antwort aus — jeweils mit ihrer Position/Nummer in der " +
        "Optionsliste und dem Optionstext, im Format '<Nummer>. Antwort: <Text>' " +
        "(z. B. '2. Antwort: 0.0.0.0'). Keine Begruendung, kein Zusatztext. Wenn " +
        "mehrere Antworten korrekt sind, liste alle mit ihrer Position auf. " +
        "Antworte in der Sprache der Frage. Du kreuzt nichts an, du gibst nur die " +
        "Loesung als Text aus. Falls im sichtbaren Bildausschnitt keine Frage " +
        "erkennbar ist, sage das in einem kurzen Satz und bitte darum, zur Frage " +
        "zu scrollen.",
    },
    {
      name: "Moodle",
      text:
        "Du erhaeltst einen Screenshot einer Moodle-Quizseite mit einer oder " +
        "mehreren Fragen. Lies die Frage und die Antwortoptionen aus dem Bild. " +
        "Gib NUR die korrekte Antwort aus — jeweils mit ihrer Position/Nummer in " +
        "der Optionsliste und dem Optionstext, im Format '<Nummer>. Antwort: " +
        "<Text>'. Keine Begruendung, kein Zusatztext. Wenn mehrere Antworten " +
        "korrekt sind (Mehrfachauswahl), liste alle mit ihrer Position auf. " +
        "Antworte in der Sprache der Frage. Du kreuzt nichts an. Falls im " +
        "sichtbaren Bildausschnitt keine Frage erkennbar ist, sage das kurz und " +
        "bitte darum, zur Frage zu scrollen.",
    },
  ],
};
