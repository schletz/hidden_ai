# Hidden AI

Liest eine Seite per Screenshot ein, schickt sie an die Claude API und
blendet die vorgeschlagene Antwort als Overlay auf der Seite ein.

## Installation (Entwicklermodus)

1. `chrome://extensions` öffnen.
2. **Entwicklermodus** oben rechts aktivieren.
3. **Entpackte Erweiterung laden** klicken und den Projektordner
   (`hidden_ai`) auswählen.

## Einrichtung

1. In Claude einen API-Key erstellen. Auf https://platform.claude.com/settings/keys kannst du einen Key erstellen.
2. In der Extension auf **Einstellungen** klicken (oder Rechtsklick auf das
   Icon → Optionen).
3. API-Key eintragen, Modell wählen (Standard: Claude Sonnet 4.6) und speichern.

### System-Prompts

In den Optionen lassen sich mehrere benannte System-Prompts hinterlegen
(z. B. „Cisco NetAcad", „Moodle"). Der aktive Prompt wird per Radio-Button
gewählt; im Popup gibt es zusätzlich ein Dropdown zum schnellen Umschalten.
Die Default-Prompts stehen in `src/defaults.js`.

Der API-Key wird ausschließlich lokal in `chrome.storage.local` gespeichert
und nur an `api.anthropic.com` gesendet.
