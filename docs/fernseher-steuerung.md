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
- Ecke an Wand und Handy (`PlaystationCorner`, gezeichneter PS4-Controller unten links an der Stelle des Asts, ohne Text; die PlayStation geht vor, der Ast ist solange ausgeblendet), blendet sich nach einigen Stunden oder bei „Playstation aus“ aus. Meldet der Launcher den aktiven Eingang zurück, geht der Hinweis auch von selbst aus, wenn der Fernseher aus ist oder auf etwas anderes umschaltet.

## Live schauen (`watch_live`), Stand Launcher 14.12.2026

Angaben vom Fernseh-Launcher (eigenes Repo), damit das Board richtig wartet:

- Payload `{ provider, channel, title }`. Sport1 öffnet `https://www.joyn.de/play/live-tv?channel_id=115` gezielt in der Joyn-App (`de.prosiebensat1digital.seventv`) und landet direkt im Livestream, ohne Login.
- Bekannte Sender bei `provider: 'joyn'`: sport1, eurosport1, prosieben, sat1, kabeleins, sixx, prosiebenmaxx, sat1gold, kabeleinsdoku, dmax, tlc, welt, zdf, zdfinfo, zdfneo, ard/daserste, tagesschau24, arte, 3sat, redbulltv, nflnetwork, tennischannel (Groß/klein, Leerzeichen und Punkte egal).
- Dauer bis zum Bild: Joyn läuft schon ca. 5 s, Joyn geschlossen (Normalfall) ca. 37 s. Der Launcher schickt `ack` erst, wenn der Stream läuft. Das Board wartet nach dem Abholen bis 60 s (`ACK_WAIT_MS` in `src/modules/tv/Playstation.tsx`), zählt am Knopf die Sekunden mit („Sport1 startet … 12 s“) und zeigt danach „Keine Rückmeldung vom Fernseher“.
- Fehler (ok: false): unbekannter Sender → Joyn öffnet den Live-Bereich mit Hinweis „<Sender> auswählen“; anderer Anbieter → „unbekannter Anbieter“; Joyn fehlt → „Joyn nicht installiert“; unbekannter Befehl → „unbekannter Befehl“. Das Board zeigt den Text als „Fernseher: …“.
- Alexa (19.12.2026): „Alexa, sag unserem Haushalt, es ist Zeit für Dart“ (Intent `DartSchauen`) legt denselben Befehl an: `{ provider: 'joyn', channel: 'sport1', title }`, Titel = heutiger Spieltag aus `darts_days` (z. B. „WM · Tag 9“), sonst „Dart“. Alexa antwortet sofort und wartet nicht auf die Rückmeldung.
- Offen: Ist die PS4 an, holt sie sich per HDMI-CEC den Bildschirm zurück, sobald Joyn startet. Im Launcher noch nicht gelöst. Das Board zeigt unter „Jetzt schauen“ den Hinweis, die PlayStation vorher auszuschalten.

## Titel öffnen (`watch_title`), Board-Seite 20.12.2026

Film oder Serie aus dem Modul Filme in der App des Streaming-Dienstes öffnen. Ausgelöst vom Knopf „Am Fernseher starten“ / „Nächste Folge“ (App, `movies` Aktion `play`) oder per Alexa („es ist Zeit für unsere Serie“, Intent `SerieSchauen`, nimmt die Serie „Schauen wir gerade“).

Payload (über `next`, Feld `payload`):

```json
{
  "provider": "netflix | prime | disney | joyn | ard | zdf | youtube | …",
  "service": "Netflix",
  "url": "https://www.netflix.com/title/81738469",
  "title": "Contra",
  "kind": "movie | show",
  "tmdb_id": 664698,
  "mode": "play | next_episode"
}
```

- `url` ist der direkte Anbieter-Link von JustWatch (ohne Tracking), Prime immer als `https://app.primevideo.com/detail?gti=…`. Kann `null` sein (JustWatch nicht erreichbar) → App öffnen, möglichst mit Suche nach `title`.
- Es kommen nur Abo-Angebote (kein Leihen/Kaufen).
- `mode: next_episode` = Serie, die App soll dort weitermachen, wo wir aufgehört haben („Fortsetzen“). `play` = Film starten.
- `ack` erst, wenn das Video läuft (oder mit Fehlertext). Das Board wartet bis 60 s und zählt mit.

### Stand Launcher (Bericht 20.12.2026, getestet per ADB)

- YouTube, ARD: Link spielt direkt (ARD beim allerersten Start einmal Anmelde-Hinweis).
- Netflix: Titelseite zuverlässig, angefangene Titel laufen teils direkt weiter; `/watch/` hängt. Nach App-Neustart Profilauswahl, der Link geht dabei verloren. Unbekannter Titel = still die Startseite.
- Prime: nur Titelseite nach Profilauswahl. Der Launcher drückt nie etwas (Kauf-/Abo-Falle).
- ZDF: viele JustWatch-Links gehen nicht, dann Suche nach dem Titel. Joyn, Disney+: Links angenommen, mit echten Titeln noch ungetestet.
- `play` und `next_episode` verhalten sich gleich. ack nach 10–15 s, `state.playback` = playing | title_page | search | app_only | browser (title_page auch, wenn eigentlich die Profilauswahl offen ist).
- PS4 holt sich den Bildschirm: App wird bis zu zweimal neu geöffnet (auch bei watch_live), noch ungetestet.
- Unbekannter Anbieter mit Link: „Cast Browser“. Fehlertexte: „<Dienst> ist nicht installiert“, „Unbekannter Anbieter: xyz“, „<Dienst> hat sich nicht geöffnet“.
- Board zeigt nach dem ack: Läuft / OK drücken / Titel wählen / Im Browser, mit Hinweis darunter (`TvPlay.tsx`); Alexa sagt bei Netflix/Prime „dann einmal OK drücken“.

## Sport (Board-Seite 27.12.2026): was der Launcher dafür können sollte

Das Modul Sport schickt am Spieltag ab 30 Minuten vor Beginn dieselben zwei Befehle:

| Anbieter | Befehl | Payload |
| --- | --- | --- |
| Das Erste, ZDF, ProSieben, ProSieben Maxx, Sat.1, Sport1 | `watch_live` | `{ provider: 'joyn', channel: 'ard' / 'zdf' / 'prosieben' / 'prosiebenmaxx' / 'sat1' / 'sport1', title }` |
| Prime Video | `watch_title` | `{ provider: 'prime', service, title, kind: 'live', mode: 'play' }` ohne `url` |
| MagentaSport | `watch_title` | `{ provider: 'magentasport', url: 'https://www.magentasport.de', … }` |
| Sporteurope.TV | `watch_title` | `{ provider: 'sporteurope', url: 'https://sporteurope.tv/<verein>', … }` |

`title` ist die Paarung, z. B. „FC Bayern – Real Betis“, `kind: 'live'` ist neu.

Offen im Launcher-Projekt:

1. `kind: 'live'` ohne `url` bei Prime: App öffnen, möglichst mit Suche nach `title`, `playback: 'search'` oder `'app_only'` melden. Nie selbst OK drücken.
2. `magentasport` und `sporteurope` als bekannte Anbieter: installierte App öffnen, sonst den Link im Browser (`playback: 'browser'`).
3. RTL: nicht in Joyn. Nur nötig, falls es RTL+ am Fernseher gibt; bis dahin zeigt das Board den Sender ohne Knopf.
