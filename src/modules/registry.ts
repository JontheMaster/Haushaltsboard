import {
  Gamepad2,
  Crown,
  CupSoda,
  HandHeart,
  TreeDeciduous,
  Clapperboard,
  Target,
  TrendingUp,
  Wallet,
  Bell,
  BellRing,
  CalendarDays,
  CalendarRange,
  Clock,
  CloudSun,
  Coins,
  Heart,
  Image,
  ListChecks,
  Mic,
  Moon,
  Music,
  Nfc,
  Quote,
  ShoppingCart,
  Smartphone,
  Sofa,
  Sparkles,
  Sunrise,
  TrainFront,
  Trophy,
  UtensilsCrossed,
  Wifi,
  Zap,
  Tv,
  Volleyball,
} from 'lucide-react'
import { RememberHeader } from './remember/RememberHeader'
import { RememberSettings } from './remember/RememberSettings'
import { WidgetSettings } from './widget/WidgetSettings'
import { FilmHeader } from './movies/FilmHeader'
import { AstSettings } from './ast/Ast'
import { MassagesTile } from './massages/MassagesTile'
import { SportSettings } from './sport/SportSettings'
import { SportDartTile, SportPhoneTile, SportWallTile, useSportShow } from './sport/SportTile'
import { TvSettings } from './tv/Playstation'
import { DominionHeader, DominionSettings, DominionTile } from './dominion/DominionTile'
import { FilmSettings } from './movies/FilmSettings'
import { SeriesTile } from './movies/Series'
import { FilmsTile } from './movies/FilmsTile'
import { FinanceSettings } from './finance/FinanceSettings'
import { DepotTile } from './finance/DepotCharts'
import { GoalsTile } from './finance/Goals'
import { BudgetTile, MonthTile } from './finance/Analysis'
import { WeatherSettings } from './clock-weather/WeatherSettings'
import { FinanceHeader } from './finance/ReviewHeader'
import { NfcSettings } from './nfc/NfcSettings'
import { NfcHeader } from './nfc/NfcHeader'
import { DriveTile, useDriveShow } from './nfc/DriveHeader'
import { JubileeHeader, JubileeSettings } from './jubilee/Jubilee'
import { RecapHeader } from './recap/RecapHeader'
import { RecapSettings } from './recap/RecapSettings'
import { WifiSettings } from './wlan/Wifi'
import { BriefingSettings } from './briefing/BriefingSettings'
import { MealHeader } from './meals/MealHeader'
import { MealSettings } from './meals/MealSettings'
import { DeparturesTile, useMorningBoard } from './transit/DeparturesBoard'
import { TransitSettings } from './transit/TransitSettings'
import { TransitHeader } from './transit/TripCard'
import { ReminderSettings } from './reminders/ReminderSettings'
import { AlexaHelp } from './alexa/AlexaHelp'
import { CalendarSettings } from './calendar/CalendarSettings'
import { PutzplanPage } from './chores/Putzplan'
import { NightSettings } from './night/NightSettings'
import { PhotoLibrary } from './photos/PhotoLibrary'
import { SpotifyPage } from './spotify/SpotifyPage'
import { CalendarTile } from './calendar/CalendarTile'
import { ClockWeatherTile } from './clock-weather/ClockWeatherTile'
import { ShoppingTile } from './shopping/ShoppingTile'
import { MusicTile } from './spotify/MusicTile'
import { NowPlayingHeader, NowPlayingTile } from './spotify/NowPlaying'
import { TodosTile } from './todos/TodosTile'
import { WeatherCurveTile } from './clock-weather/WeatherCurveTile'
import { WeekCompactTile } from './week/WeekCompactTile'
import { QuickActionsTile } from './todos/QuickActionsTile'
import { ChoresWeekTile } from './chores/ChoresWeekTile'
import { MealsWeekTile } from './meals/MealsWeekTile'
import { DeparturesBoardTile } from './transit/DeparturesBoardTile'
import { PhotoOfDayTile } from './photos/PhotoOfDayTile'
import { SayingTile } from './briefing/SayingTile'
import type { LayoutTile, ModuleDef, PhoneTile } from './types'

// Alle Module. Ein neues Modul = ein neuer Eintrag hier, sonst nichts.
export const MODULES: ModuleDef[] = [
  {
    id: 'uhr-wetter',
    title: 'Uhr und Wetter',
    description: 'Uhrzeit, Datum und Wetter für Nürnberg',
    icon: Clock,
    phase: 1,
    sizes: ['s', 'm'],
    Tile: ClockWeatherTile,
    Settings: WeatherSettings,
    phoneTiles: [
      { id: 'kurve', title: 'Wetter mit Tageskurve', description: 'Jetzt, Regen und Temperatur bis Mitternacht', icon: CloudSun, Tile: WeatherCurveTile },
    ],
  },
  {
    id: 'kalender',
    title: 'Kalender',
    description: 'Termine heute und morgen, Farben, Besuchsmodus',
    icon: CalendarDays,
    phase: 2,
    sizes: ['s', 'm', 'l'],
    Tile: CalendarTile,
    Settings: CalendarSettings,
    phoneTiles: [
      { id: 'woche', title: 'Die nächsten Tage', description: 'Heute bis übermorgen: Termine, Essen, Todos', icon: CalendarRange, Tile: WeekCompactTile },
    ],
  },
  {
    id: 'todos',
    title: 'Todos',
    description: 'Aufgaben für heute, die Woche und ohne Tag',
    icon: ListChecks,
    phase: 1,
    sizes: ['s', 'm', 'l'],
    Tile: TodosTile,
    phoneTiles: [{ id: 'schnell', title: 'Schnellaktionen', description: 'Todo, Einkauf, Was koche ich?, Münze werfen', icon: Zap, Tile: QuickActionsTile }],
  },
  {
    id: 'putzplan',
    title: 'Putzplan',
    description: 'Wiederkehrende Aufgaben, laufen bei den Todos mit',
    icon: Sparkles,
    phase: 2,
    sizes: [],
    Settings: PutzplanPage,
    phoneTiles: [{ id: 'woche', title: 'Putzplan diese Woche', description: 'Was noch ansteht und wer dran ist', icon: Sparkles, Tile: ChoresWeekTile }],
  },
  {
    id: 'erinnerungen',
    title: 'Erinnerungen',
    description: 'Mitteilung aufs Handy, wenn ein Todo eine Uhrzeit hat',
    icon: Bell,
    phase: 5,
    sizes: [],
    Settings: ReminderSettings,
  },
  // Essensplan: Reiter „Essen“ am Handy, Ansicht „Essen“ an der Wand, Essen erscheinen im Kalender,
  // das Essen von heute steht in der Wand-Kopfzeile (antippen = Kochmodus)
  {
    id: 'essensplan',
    title: 'Essensplan',
    description: 'Rezepte, Essen in die Woche ziehen, Kochmodus',
    icon: UtensilsCrossed,
    phase: 4,
    sizes: [],
    Header: MealHeader,
    Settings: MealSettings,
    phoneTiles: [
      { id: 'woche', title: 'Essen diese Woche', description: 'Was in den nächsten 7 Tagen gekocht wird', icon: UtensilsCrossed, Tile: MealsWeekTile },
    ],
  },
  // Smoothies (28.12.2026): kleine Bibliothek hinter dem Glas-Symbol neben „Rezepte“ (Reiter „Essen“), nur am Handy, keine Kachel
  { id: 'smoothies', title: 'Smoothies', description: 'Rezepte zum Durchblättern, bei „Essen“ hinter dem Glas-Symbol (Handy und Wand)', icon: CupSoda, phase: 7, sizes: [] },
  { id: 'einkauf', title: 'Einkauf', description: 'Eure Bring!-Liste „Zuhause“', icon: ShoppingCart, phase: 1, sizes: ['s', 'm', 'l'], Tile: ShoppingTile },
  // Anschaffungen (28.12.2026): zweite Seite im Reiter „Einkauf“ (purchases/ShoppingTab.tsx), nur am Handy, keine Kachel
  { id: 'anschaffungen', title: 'Anschaffungen', description: 'Was ihr euch irgendwann kaufen wollt, im Reiter Einkauf, nur am Handy', icon: Sofa, phase: 7, sizes: [] },
  // Abfahrten: Weg pro Person in der Kopfzeile (nur kurz vor dem Losgehen), morgens die Tafel über dem Einkauf
  {
    id: 'abfahrten',
    title: 'Abfahrten',
    description: 'Wann ihr los müsst, mit Echtzeit von VAG und VGN',
    icon: TrainFront,
    phase: 5,
    sizes: ['s'],
    Tile: DeparturesTile,
    Header: TransitHeader,
    Settings: TransitSettings,
    stackOn: 'einkauf',
    useShow: useMorningBoard,
    phoneTiles: [{ id: 'tafel', title: 'Abfahrten-Tafel', description: 'Abfahrten ab zuhause, immer', icon: TrainFront, Tile: DeparturesBoardTile }],
  },
  // Spotify: „Läuft gerade“ in der Kopfzeile nur, solange etwas läuft; dazu die Kachel „Musik“ (Playlists auf dem Echo starten),
  // an der Wand im Stapel auf dem Wetter
  {
    id: 'spotify',
    title: 'Musik',
    description: 'Was auf Spotify läuft, und eure Playlists auf dem Echo starten',
    icon: Music,
    phase: 5,
    sizes: ['m'],
    Tile: NowPlayingTile,
    Header: NowPlayingHeader,
    Settings: SpotifyPage,
    phoneTiles: [{ id: 'playlists', title: 'Musik', description: 'Eure Playlists auf dem Echo starten, Pause und weiter', icon: Music, Tile: MusicTile }],
  },
  // Wochenrückblick: sonntags ab Nachmittag als Karte oben (wie Essen), Antippen öffnet den Rückblick; Push pro Person
  {
    id: 'wochenrueckblick',
    title: 'Wochenrückblick',
    description: 'Sonntags: was ihr in der Woche geschafft habt',
    icon: Trophy,
    phase: 5,
    sizes: [],
    Header: RecapHeader,
    Settings: RecapSettings,
  },
  // WLAN für Gäste: Knopf in der Kopfzeile nur im Besuchsmodus (WifiButton), Einstellungen hier
  {
    id: 'wlan',
    title: 'WLAN für Gäste',
    description: 'QR-Code fürs WLAN, wenn der Besuchsmodus an ist',
    icon: Wifi,
    phase: 5,
    sizes: [],
    Settings: WifiSettings,
  },
  // Jubiläen: nur an besonderen Tagen eine Karte oben (Jahre, Monate, runde Tage, Schnapszahlen)
  {
    id: 'jubilaeum',
    title: 'Jubiläen',
    description: 'Besondere Tage, seit ihr zusammen seid',
    icon: Heart,
    phase: 5,
    sizes: [],
    Header: JubileeHeader,
    Settings: JubileeSettings,
  },
  // Münzwurf: Knopf an der Wand in der Kopfzeile, am Handy unten auf Start (CoinButton)
  { id: 'muenzwurf', title: 'Münzwurf', description: 'J oder L: wer ist dran mit Müll, Abwasch …', icon: Coins, phase: 5, sizes: [] },
  // NFC-Tags: Sticker lösen per iPhone-Kurzbefehl Aktionen aus (Edge Function `nfc`); Verwaltung nur am Handy.
  // Kachel nur zeitweise: Heimweg mit dem Auto liegt an der Wand vorn im Stapel auf dem Wetter (wischen = Wetter)
  {
    id: 'nfc',
    title: 'NFC-Tags',
    description: 'Sticker antippen: Todo anlegen, abhaken, einkaufen und mehr',
    icon: Nfc,
    phase: 5,
    sizes: ['s'],
    Tile: DriveTile,
    Settings: NfcSettings,
    Header: NfcHeader,
    stackOn: 'uhr-wetter.kurve',
    useShow: useDriveShow,
  },
  // Finanzen (docs/finanzen-modul.md): jede Person schaltet es in den Einstellungen für sich ein, dann Reiter am Handy.
  // Keine Kachel; an der Wand nie einzelne Buchungen, im Besuchsmodus ganz weg
  {
    id: 'finanzen',
    title: 'Finanzen',
    description: 'Ausgaben aus dem ING-Export, eigene privat, Haushalt gemeinsam',
    icon: Wallet,
    phase: 5,
    sizes: [],
    Settings: FinanceSettings,
    Header: FinanceHeader,
    phoneTiles: [
      { id: 'depot', title: 'Depot', description: 'Depotwert, seit gestern, Linie 30 Tage', icon: TrendingUp, Tile: DepotTile },
      { id: 'ziele', title: 'Sparziele', description: 'Ziel-Ringe, z. B. Urlaub 2027: 64 %', icon: Target, Tile: GoalsTile },
      { id: 'monat', title: 'Haushalt diesen Monat', description: 'Ausgaben im Vergleich zum Schnitt', icon: CalendarRange, Tile: MonthTile },
      { id: 'budget', title: 'Budget', description: 'Ringe der Haushaltsbudgets', icon: Target, Tile: BudgetTile },
    ],
  },
  // Filme (docs/filme-modul.md): Wand = Ansicht „Filme“ (Knopf), Handy = Seite (Kachel, Alle Funktionen); oben Filmabend und Bewerten
  {
    id: 'filme',
    title: 'Filme',
    description: 'Gemeinsame Merkliste, Serien, Zufall für den Filmabend, Sterne danach',
    icon: Clapperboard,
    phase: 7,
    sizes: [],
    Header: FilmHeader,
    Settings: FilmSettings,
    phoneTiles: [
      { id: 'merkliste', title: 'Filme & Serien', description: 'Eure Serie, zuletzt gesehen und neu auf der Merkliste', icon: Clapperboard, Tile: FilmsTile },
      { id: 'serie', title: 'Unsere Serie', description: 'Die Serie, die ihr gerade schaut, mit „Nächste Folge“ am Fernseher', icon: Tv, Tile: SeriesTile },
    ],
  },
  // Ast im Wohnzimmer (Tapo, Zustand per Alexa-Routine): kleiner Zweig unten links an Wand und Handy (AstCorner), solange er an ist
  // Fernseher (14.12.2026, docs/fernseher-steuerung.md): PlayStation-Modus über den Fernseh-Launcher, Hinweis unten rechts (PlaystationCorner)
  {
    id: 'fernseher',
    title: 'Fernseher',
    description: 'PlayStation per Alexa oder Knopf: Fernseher an und auf die PS4, Hinweis solange sie läuft',
    icon: Gamepad2,
    phase: 8,
    sizes: [],
    Settings: TvSettings,
  },
  // Sport (27.12.2026, vorher „Dart“): Spiele eurer Teams (Tabelle sport_games) und der Dart-Spielplan (src/modules/darts);
  // an der Wand am Spieltag vorn auf dem Stapel Todos/Einkauf, am Handy zwei Kacheln
  {
    id: 'sport',
    title: 'Sport',
    description: 'Spiele eurer Teams live mit Ergebnis und Sender, dazu Dart; am Spieltag auch an der Wand',
    icon: Volleyball,
    phase: 7,
    sizes: ['s'],
    Tile: SportWallTile,
    stackOn: 'todos',
    useShow: useSportShow,
    Settings: SportSettings,
    phoneTiles: [
      { id: 'spiele', title: 'Sport', description: 'Heute, als Nächstes und zuletzt: Spiele eurer Teams', icon: Volleyball, Tile: SportPhoneTile },
      { id: 'dart', title: 'Dart', description: 'Laufende oder nächste Session mit allen Paarungen', icon: Target, Tile: SportDartTile },
    ],
  },
  // „Nicht vergessen“ (27.12.2026): Lebensmittel mit Haltbarkeit per NFC-Sticker und Gewohnheiten („Mal wieder“), nur Karten oben und im Briefing
  {
    id: 'nichtvergessen',
    title: 'Nicht vergessen',
    description: 'Was noch da ist und bald weg muss, und was du mal wieder machen willst',
    icon: BellRing,
    phase: 7,
    sizes: [],
    Header: RememberHeader,
    Settings: RememberSettings,
  },
  {
    id: 'massagen',
    title: 'Massagen',
    description: 'Wer bei Wetten gewonnen hat und noch Massagen gut hat, nur am Handy',
    icon: HandHeart,
    phase: 7,
    sizes: [],
    phoneTiles: [{ id: 'konto', title: 'Massagen', description: 'Wer wie viele Massagen gut hat, gewinnen und einlösen', icon: HandHeart, Tile: MassagesTile }],
  },
  // Dominion (docs/dominion-modul.md, Stufe 1): Set-Generator nur am Handy, Kachel über „Startseite anpassen“, öffnet im Vollbild
  {
    id: 'dominion',
    title: 'Dominion',
    description: 'Stimmige Königreiche aus euren Erweiterungen, nur am Handy',
    icon: Crown,
    phase: 7,
    sizes: [],
    Settings: DominionSettings,
    // nur Handy: „Wie war euer Dominion-Set?“ und Öffnen aus der Mitteilung
    Header: DominionHeader,
    phoneTiles: [{ id: 'set', title: 'Dominion', description: 'Neues Set erstellen, zuletzt gespielt', icon: Crown, Tile: DominionTile }],
  },
  {
    id: 'ast',
    title: 'Ast',
    description: 'Kleiner Ast in der Ecke, solange der Ast im Wohnzimmer leuchtet',
    icon: TreeDeciduous,
    phase: 8,
    sizes: [],
    Settings: AstSettings,
  },
  // Handy-Widget (Scriptable am iPhone, KWGT an Android): nur Einrichtung, kein Schalter; Daten über Edge Function `widget`
  {
    id: 'widget',
    title: 'Handy-Widget',
    description: 'Termine, Todos und Essen auf dem Home-Bildschirm',
    icon: Smartphone,
    phase: 5,
    sizes: [],
    Settings: WidgetSettings,
    toggle: false,
  },
  {
    id: 'bildschirmschoner',
    title: 'Bildschirmschoner',
    description: 'Eure Fotos, wenn niemand das Board benutzt',
    icon: Image,
    phase: 6,
    sizes: [],
    Settings: PhotoLibrary,
    phoneTiles: [{ id: 'foto', title: 'Foto des Tages', description: 'Jeden Tag ein Bild aus eurer Fotobibliothek', icon: Image, Tile: PhotoOfDayTile }],
  },
  // Morgen-Briefing: zu festen Uhrzeiten an der Wand (nur Board-Konto), Wetter, Termine, Spruch
  {
    id: 'morgen',
    title: 'Morgen-Briefing',
    description: 'Morgens an der Wand: Wetter, Termine, Dringendes und ein Spruch',
    icon: Sunrise,
    phase: 5,
    sizes: [],
    Settings: BriefingSettings,
    phoneTiles: [{ id: 'spruch', title: 'Spruch des Tages', description: 'Bibelvers oder Zitat, wie im Morgen-Briefing', icon: Quote, Tile: SayingTile }],
  },
  { id: 'nachtmodus', title: 'Nachtmodus', description: 'Nachts nur eine gedimmte Uhr an der Wand', icon: Moon, phase: 2, sizes: [], Settings: NightSettings },
  {
    id: 'alexa',
    title: 'Alexa',
    description: 'Todos per Sprache eintragen und vorlesen lassen',
    icon: Mic,
    phase: 3,
    sizes: [],
    Settings: AlexaHelp,
    toggle: false,
  },
]

export const MODULE_BY_ID = new Map(MODULES.map((m) => [m.id, m]))

// Standard-Layout an der Wand (Phase 1 fest, Bearbeiten-Modus kommt in Phase 2).
// Uhr und Wetter steht an der Wand immer als Kopfzeile, nicht im Raster.
// Termine am größten (links), daneben Todos und Einkauf als Stapel (wischen), rechts das Wetter über den Tag
// (Entscheidung Jonathan 8.10.2026; vorher Todos und Einkauf nebeneinander), darunter im Stapel die Musik (27.12.2026)
export const DEFAULT_WALL_LAYOUT: LayoutTile[] = [
  { module: 'kalender', size: 'l' },
  { module: 'todos', size: 's', stack: ['einkauf'] },
  { module: 'uhr-wetter.kurve', size: 's', stack: ['spotify.playlists'] },
]

// Standard am Handy, pro Person änderbar („Startseite anpassen“). Kacheln stehen untereinander.
export const DEFAULT_PHONE_LAYOUT: LayoutTile[] = [
  { module: 'kalender', size: 'm' },
  { module: 'todos', size: 'm' },
  { module: 'einkauf', size: 'm' },
]

// Was am Handy als Kachel auf die Startseite darf: Module mit Kachel, außer zeitweisen (stackOn)
// und solchen, die schon oben auf der Startseite stehen (Header, z. B. Läuft gerade)
export const PHONE_TILE_MODULES = MODULES.filter((m) => m.Tile && m.sizes.length && !m.stackOn && !m.Header)

/** Alle Kacheln, die man am Handy auf die Startseite holen kann: Hauptkacheln, dann die Zusatzkacheln der Module */
export const PHONE_TILES: PhoneTile[] = [
  ...PHONE_TILE_MODULES.map((m) => ({ key: m.id, moduleId: m.id, id: m.id, title: m.title, description: m.description, icon: m.icon, Tile: m.Tile! })),
  ...MODULES.flatMap((m) => (m.phoneTiles ?? []).map((t) => ({ ...t, key: `${m.id}.${t.id}`, moduleId: m.id }))),
]
export const PHONE_TILE_BY_KEY = new Map(PHONE_TILES.map((t) => [t.key, t]))
