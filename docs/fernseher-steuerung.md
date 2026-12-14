# Fernseher per Alexa steuern („Zeit für Playstation“) – Vorbereitung

Stand 14.12.2026, Wunsch Jonathan. Noch nicht gebaut: erst klären, was der Fernseh-Launcher (eigenes Repo) kann.

## Ziel

- „Alexa, sag unserem Haushalt, es ist Zeit für Playstation“ → Fernseher geht an und schaltet auf den HDMI-Eingang der PS4.
- Solange Playstation läuft, zeigen Wand und Handy unten in einer Ecke einen kleinen Hinweis (wie der Ast), z. B. ein Controller mit „Playstation“.
- Dazu im Launcher (unabhängig vom Board): Ist die PS4 per HDMI aktiv, springt der Fernseher auf diesen Eingang. Beim Einschalten läuft wieder, was vor dem Ausschalten lief (App oder HDMI-Eingang).

## Knackpunkt: Fernseher einschalten

Ein ausgeschalteter (Standby-)Fernseher führt meist keine App aus, der Launcher kann sich also nicht selbst wecken. Möglich sind, je nach Gerät:

1. **PS4 weckt den Fernseher selbst (HDMI-CEC):** Mit „HDMI-Gerätelink aktivieren“ in den PS4-Einstellungen schaltet die PS4 beim Einschalten den Fernseher an und auf ihren Eingang. Dann muss nur die PS4 angehen (z. B. Controller-Taste).
2. **Fernseher hat eine Alexa-Anbindung** (Smart-Home-Skill des Herstellers oder Fire TV): Eine Alexa-Routine „Zeit für Playstation“ schaltet den Fernseher ein und sagt danach „sag unserem Haushalt Playstation ist an“. So läuft es heute schon beim Ast.
3. **Netzwerk-Standby / Wake-on-LAN:** Manche Android-TVs lassen sich im Standby übers Netz wecken. Dann könnte der Launcher bzw. ein Dienst auf dem Fernseher den Befehl empfangen.

## Geplante Board-Seite (nach Antwort aus dem Launcher-Projekt)

- Modul `fernseher` (Alle Funktionen, an/aus), Zustand in `modules.config` {mode: 'playstation' | null, at}.
- Alexa-Intent `FernseherModus` („es ist Zeit für Playstation“, „Playstation ist an/aus“, „wir spielen Playstation“): setzt den Zustand und legt einen Befehl für den Fernseher ab.
- Befehlskanal für den Launcher: Tabelle `tv_commands` (id, command, created_at, done_at, result), Edge Function `tv` mit Token `nfc_…`: `GET next` (offene Befehle holen) und `POST done`. Alternativ Supabase Realtime, wenn der Launcher eine Dauerverbindung halten kann. Je nachdem, was der Launcher kann.
- Ecke an Wand und Handy (`PlaystationCorner`, wie `AstCorner`), blendet sich nach einigen Stunden oder bei „Playstation aus“ aus. Meldet der Launcher den aktiven Eingang zurück, geht der Hinweis auch von selbst aus, wenn der Fernseher aus ist oder auf etwas anderes umschaltet.
