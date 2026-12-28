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
- Dauer bis zum Bild (gemessen 28.12.2026): Joyn läuft schon ca. 10 s, Kaltstart knapp 30 s, Fehler spätestens nach ca. 56 s. Der Launcher schickt `ack` erst, wenn der Stream läuft. Das Board wartet nach dem Abholen bis 60 s (`ACK_WAIT_MS` in `src/modules/tv/Playstation.tsx`), zählt am Knopf die Sekunden mit („Sport1 startet … 12 s“) und zeigt danach „Keine Rückmeldung vom Fernseher“.
- Fehler (ok: false): unbekannter Sender → Joyn öffnet den Live-Bereich mit Hinweis „<Sender> auswählen“; anderer Anbieter → „unbekannter Anbieter“; Joyn fehlt → „Joyn nicht installiert“; unbekannter Befehl → „unbekannter Befehl“. Das Board zeigt den Text als „Fernseher: …“.
- Alexa (19.12.2026): „Alexa, sag unserem Haushalt, es ist Zeit für Dart“ (Intent `DartSchauen`) legt denselben Befehl an: `{ provider: 'joyn', channel: 'sport1', title }`, Titel = heutiger Spieltag aus `darts_days` (z. B. „WM · Tag 9“), sonst „Dart“. Alexa antwortet sofort und wartet nicht auf die Rückmeldung.
- PS4 und HDMI-CEC: seit 28.12.2026 im Launcher gelöst und getestet, `watch_live` klappt auch bei eingeschalteter PS4 (Bild nach 36–43 s). Der Hinweis, die PlayStation vorher auszuschalten, ist bei „Jetzt schauen“ entfernt. Auch aus dem Standby getestet, wenn die PS4 an ist oder währenddessen aufwacht: `watch_live` (Sport1) 37 s, `watch_title` (YouTube) 21 s. Drängelt sich die PS4 per HDMI-CEC vor, holt der Launcher die App zurück. Am Board braucht es nirgends mehr einen PlayStation-Hinweis. Etwa 20 s nach dem Ausschalten des Fernsehers geht die PS4 selbst in den Ruhemodus, der Launcher meldet das als `state` mit `playstation: 'off'`.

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
- PS4: seit 28.12.2026 starten auch Filme und Serien bei eingeschalteter PS4 (getestet mit YouTube, ARD, Netflix, Prime), der Hinweis am Board ist weg. Rückmeldung für Titelseite, Suche und „nur App“ nach ca. 16 s, bei Störungen durch die PS4 bis ca. 30 s. Start aus dem Standby siehe oben, ebenfalls erledigt.
- Unbekannter Anbieter mit Link: Philips-Webbrowser (`com.opera.sdk.example`), nicht der „Cast Browser“ (Korrektur 28.12.2026). Moderne Seiten können dort leer bleiben, `playback: 'browser'` heißt nur „Browser ist offen“. Fehlertexte: „<Dienst> ist nicht installiert“, „Unbekannter Anbieter: xyz“, „<Dienst> hat sich nicht geöffnet“.
- Board zeigt nach dem ack: Läuft / OK drücken / Titel wählen / Im Browser, mit Hinweis darunter (`TvPlay.tsx`); Alexa sagt bei Netflix/Prime „dann einmal OK drücken“.

## Sport (Board-Seite 27.12.2026, Launcher 28.12.2026)

Das Modul Sport schickt am Spieltag ab 30 Minuten vor Beginn dieselben zwei Befehle:

| Anbieter | Befehl | Payload |
| --- | --- | --- |
| Das Erste, ZDF, ProSieben, ProSieben Maxx, Sat.1, Sport1 | `watch_live` | `{ provider: 'joyn', channel: 'ard' / 'zdf' / 'prosieben' / 'prosiebenmaxx' / 'sat1' / 'sport1', title }` |
| Prime Video | `watch_title` | `{ provider: 'prime', service, title, kind: 'live', mode: 'play' }` ohne `url` |
| MagentaSport | `watch_title` | `{ provider: 'magentasport', url: 'https://www.magentasport.de', … }` |
| Sporteurope.TV | keiner | kein Fernseher-Knopf, am Handy stattdessen der Link zum Stream („Am Handy“) |

`title` ist die Paarung, z. B. „FC Bayern – Real Betis“, `kind: 'live'` ist neu.

### Stand Launcher Sport (Bericht 28.12.2026, am Fernseher getestet, noch nicht über das Board)

- `watch_live` über Joyn: sport1, ard, zdf laufen ohne Konto. prosieben, prosiebenmaxx und sat1 brauchen eine kostenlose Joyn-Anmeldung am Fernseher, sonst `ok: false`, „Bitte am Fernseher bei Joyn anmelden (kostenlos)“.
- Dauer: Kaltstart knapp 30 s, läuft Joyn schon ca. 10 s. Fehler kommen spätestens nach ca. 56 s, die 60 s Wartezeit (`ACK_WAIT_MS`) also nicht verkürzen.
- Prime mit `kind: 'live'` ohne `url`: öffnet nach der Profilauswahl die Suche mit `title`, `playback: 'search'`. Hinweis am Board: „Profil und Spiel am Fernseher wählen.“
- `magentasport`: öffnet die App, `playback: 'app_only'`. Hinweis: „Spiel am Fernseher wählen.“
- `sporteurope`: geht auf diesem Fernseher nicht, `ok: false`, „Sporteurope.TV geht am Fernseher nicht, bitte am Handy öffnen“. Das Board schickt den Befehl darum nicht mehr.
- Das Board zeigt Hinweise und Fehlertexte seit 28.12.2026 lesbar unter dem Knopf (`WatchPill.tsx`), 15 s lang.
- RTL: nicht in Joyn, das Board zeigt den Sender ohne Knopf.

## Kinomodus, Hinweise und Startseite (28.12.2026, Board und Launcher fertig)

Alles über den vorhandenen Token (`Authorization: Bearer nfc_…`). Ohne Änderung am Launcher bleibt alles wie bisher.

Stand Launcher (Abschlussbericht 28.12.2026): alle vier Teile und die Animationen fertig, `supports` = watch, notice, notice_wake.

- `watch`: YouTube und ARD melden Stand und Länge, Netflix und Prime nur den Stand, Joyn live nichts, ZDF live keine Länge. ZDF-Filme und Disney+ noch nicht geprüft.
- `state`: `screen` kommt bei jedem Ein- und Ausschalten, auch wenn ein Timer weckt.
- `notice`: `ack` direkt nach dem Einblenden, Karte sichtbar über Netflix, Prime, YouTube, Joyn, ZDF und PS4 (HDMI 4); Fernseher aus und `wake: false` → `ok: false` „Fernseher ist aus“.
- `notice_wake`: mit dem echten Wäsche-Timer getestet (an 15:57:04, aus 16:00:08). Aus geht er bis zu 15 s später als `off_after_s`, bis zu 1 Min, wenn sich die PS4 vordrängelt; Timer haben die PS4 in den Tests nicht geweckt.
- `tv-home`: einmal pro Minute, solange die Startseite vorn ist; Timer, Serie und Termin mit echten Daten geprüft; OK auf der Serie schickt `movies` `play` mit `current`, bisher nur mit Testdaten geprüft.
- Timer kommen bis zu 1 Min nach ihrem Ende an: `finished_at` setzt der Cron `finish-timers` einmal pro Minute. Bleibt so (Entscheidung Jonathan 28.12.2026).

### Was gerade läuft: `tv` `{ action: 'watch', watch }`

`watch` = `{ status: 'opened' | 'playing' | 'paused' | 'stopped', app, tmdb_id?, kind?: 'movie' | 'show', position_s?, duration_s? }`. Senden bei jedem Wechsel und alle 5 Minuten, solange die App vorn ist. Unbekannte Werte weglassen. Gespeichert in `tv_state.watch`, Rechnung in `_shared/tvWatch.ts` (Tests `src/modules/tv/cinema.test.ts`).

- Endzeit: Länge minus Stand aus der App. Fehlt eins davon (Netflix, Prime, Joyn), gibt es keine Endzeit, es wird nie geschätzt: Kino-Bildschirm ohne „Fertig um“ und Balken, Filmabend-Karte „Filmabend läuft“. Unglaubwürdige Längen (Werbung, Trailer) zählen nicht. Die Endzeit des laufenden Filmabends (`movie_watched.ends_at`) wird angepasst.
- Ohne diese Meldungen: Kinomodus ab dem `ack` von `watch_title` für eine Folge- bzw. Filmlänge plus 15 Minuten, oder während eines Filmabends bis zu dessen Ende.
- `state.screen = 'off'` beendet den Kinomodus.

### Hinweise: Befehl `notice`

Kommt nur, wenn `next` mit `supports: ['notice', 'notice_wake', 'watch']` gefragt hat. Payload: `{ kind: 'timer' | 'leave' | 'drive', title, text, icon, seconds, wake, off_after_s }`. Angelegt von `private.tv_notice` (Trigger auf `timers`, `transit_notified`, `drives`; Kochtimer über die RPC `tv_timer_done`).

- Aufwecken (`wake: true`) nur bei Timern, nie nachts (`settings.night_*`), abschaltbar. Danach geht der Fernseher nach `off_after_s` wieder aus, aber nur, wenn der Hinweis ihn geweckt hat und niemand eine Taste gedrückt hat.
- Bei Besuch nur Timer. „Losgehen“ nur für Personen mit eingeschalteter Mitteilung „Losgehen“, ohne Termintitel.

### Startseite: Function `tv-home`

`POST {}` → `{ ok, event: { title, who, start, end, time, day: 'heute' | 'morgen', now } | null, timers: [{ label, started_at, ends_at, end }], series: { title, tmdb_id, poster, backdrop, logo } | null }`. Der Filmabend kommt weiter über `movies` `tonight`. Serie starten: `movies` `{ action: 'play', current: true }`. Aktion `logos` (App-Anmeldung) holt fehlende Schriftzüge von TMDB (`movies.logo_path`).

### Neue YouTube-Videos: Function `tv-videos` (28.12.2026, Launcher fertig)

Kanäle in `tv_channels` (in der App unter Alle Funktionen → Fernseher, Start: Simplicissimus und HandOfBlood), Videos in `tv_videos`. Mit dem Token des Launchers:

- `POST {}` → `{ ok, videos: [{ id, channel, title, url, thumb, thumb_large, published_at, until }] }`: pro Kanal höchstens das neueste Video, bis 4 Tage nach dem Erscheinen (`SHOW_DAYS` in `_shared/youtube.ts`), neueste zuerst.
- `POST { action: 'opened', id }` → über die Karte gestartet, kommt nicht wieder (ein älteres rückt nicht nach).
- Quelle: YouTube-Feeds ohne Schlüssel. Die Liste ohne Shorts (`playlist_id=UULF…`) ist nicht dokumentiert; fehlt sie, nimmt die Function die normale Kanalliste und lässt Links mit `/shorts/` weg. Nachgesehen wird bei der Abfrage, pro Kanal höchstens alle 30 Min, kein Cron.
- Launcher: beide Videos starten direkt, nicht angenommenes `opened` wird nachgemeldet. Platz: mit Filmabend, Timer und Serie bleibt für Videos und Termin keiner; ohne Filmabend und Timer passen Serie, 2 Videos und Termin.

### Symbol unten links: was läuft am Fernseher? (28.12.2026, Launcher fertig)

Popcorn = Film, kleiner Fernseher = Serie und alles andere, Dartscheibe = Dart, Controller = PlayStation. Rechnung in `_shared/tvFront.ts` (`tvFront`, Tests `src/modules/tv/tvFront.test.ts`), Vorschau `?tv=dart|tv|ps`.

- `tv_state.live` = über das Board gestartete Live-Sendung {kind dart|sport, title, app, since}, gesetzt beim erfolgreichen ack von `watch_live`. Dart erkennt die Function an `payload.topic = 'dart'` (Dart-Kachel) oder am Titel (Alexa).
- Nennt der Launcher `foreground` in `supports`, schickt er bei jedem Wechsel der App im Vordergrund und alle 10 Min `{ action: 'state', state: { screen, playstation, foreground } }`. Dann zählt nur, was wirklich vorn ist (Startseite, Einstellungen und Spotify = kein Symbol; Dart weg, sobald Joyn verlassen wird; Controller nur am HDMI-Eingang). Nach 25 Min ohne Meldung kein Symbol.
- Ohne `foreground`: nur was über das Board gestartet wurde (Dart höchstens 6 Std) und die PlayStation, das zuletzt Gestartete gewinnt.
- Der Fernseher verrät nicht, welcher HDMI-Eingang gezeigt wird: PS4-Bild und (vermutlich) normales Fernsehen melden beide `org.droidtv.playtv`, `input:hdmi4` steht nur im ack von `playstation`. Ist die PS4 an, während Wii oder normales Fernsehen im Bild ist, zeigt das Board darum den Controller.
- Noch nicht mit echtem Start geprüft: Dartscheibe, Popcorn, 30 Min dieselbe App.
