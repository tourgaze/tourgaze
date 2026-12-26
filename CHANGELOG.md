# Changelog

All notable changes to TourGaze are documented here. Format loosely follows
[Keep a Changelog](https://keepachangelog.com/); versions follow SemVer.

## [Unreleased]

## [1.7.0] — 2026-12-26

### Added
- **German and Kurdish interface** — TourGaze now follows the language of your browser: English, German or Kurdish (Kurmancî); pick another one in Settings → Language ([#4](https://github.com/tourgaze/tourgaze/issues/4)). Numbers, dates, weather, the built-in sports and event types and the map buttons follow it too. Not translated yet: messages from the server and the names of the built-in base maps. The language of place names stays a setting of its own.
- **Kurdish and German are first drafts** — no native speaker has checked the Kurdish texts yet. Corrections are welcome on [Weblate](https://hosted.weblate.org/projects/tourgaze/app/), without any programming.
- **Your language** — every language is one text file, without any programming; see [Translations](CONTRIBUTING.md#translations).
- **User guide** — [importing, searching, tags, replay, statistics, backup and self-hosting](doc/README.md), with examples ([#3](https://github.com/tourgaze/tourgaze/issues/3)). The new **?** in the search field opens the page with all filters.

### Fixed
- **No ride opened after a big import (1.6.1 only)** — "Loading track…" for minutes, and much longer if a firewall blocks the map servers. Preloading map tiles used up all background threads, and tracks needed one of them. Tracks now have their own threads, and so does the preloading, which gives up quickly when a map server doesn't answer.
- **Search understood only the last filter** — typing `sport:cycling year:2020` and pressing Enter found nothing, because only `year:2020` became a filter. Now everything you type counts, names in quotes work (`gear:"Race Bike"`, with suggestions while typing), and `event:` also finds events by the name shown in the app.
- **Wrong numbers in the Stats tab** — every recorded point counted as one second, but most devices record only every few seconds. A ride of 2:50 h showed 46 minutes and 60 km/h. Moving time, average speed, heart-rate zones, training load, estimated power and best efforts now use the recorded time and leave pauses out. Climb was close to 0 m and VAM mostly missing; both are right now, and the steepest grade is measured over 100 m instead of a single noisy step. Nothing to do on your side: the numbers are worked out anew when you open a ride.
- **Ghost race was unfair** — a ride recorded less often looked faster. All riders now run on the same riding time.
- **Climb of KMZ/KML rides** — on import only a part was counted, for example 71 m instead of 249 m. Rides you already imported keep their old value.
- **Skipped breaks** — while replaying, the note about a skipped break showed a wrong length. It now shows how long you really stood still.
- **Watched folder ignored in Docker** — files in a folder mounted read-only (`:ro`), or belonging to another user, never reached the inbox, and there was no message. They are now imported.
- **Profile lost when rebuilding from the ride files** — starting with a new, empty database overwrote `library.metadata.json`, so the rider profile and unused gear were gone before you could rebuild. An empty database no longer touches that file.
- **Helm: ingress refused** — with only `ingress.hosts[0].host` set, as the README shows, Kubernetes refused the ingress because it had no path. The path is now `/` if you don't give one.
- **Library export broke off** — if a ride existed as both `.fit` and `.gpx` under the same name, "Export" (Settings → Storage) stopped at the second one and left a damaged ZIP. Both now get their own name.

### Changed
- **Library updates** — Vue 3.5.48, Vite 8.4, maplibre-gl 6.23, VueUse 15, Tailwind 4.3.5; Garmin FIT SDK 21.223, metadata-extractor 2.22 (photo EXIF), jpx 4.0.2 (GPX), MapStruct 1.7. Importing, tracks and the API give the same results as before. `npm audit` reports nothing (Vite 8.3 had a critical advisory; it only concerned the development server, not the app).
- **Icons** — `lucide-vue-next` was discontinued, now `@lucide/vue`, with many new icons to choose from. Brand logos (GitHub, YouTube, Facebook, …) are no longer part of the set; a tag that used one shows the standard tag icon.
- **Building from source** needs Node 22.12 or newer (was 20). CI and releases use Node 24.

## [1.6.1] — 2026-12-26

### Fixed
- **Lost changes after a crash (1.6.0 only) — please update** — the H2 version in 1.6.0 (2.5.252) fixes the silent rollback on close, but has a bug of its own (H2 [#4446](https://github.com/h2database/h2database/issues/4446)): when TourGaze was killed (power loss, task manager, `docker kill`), the last changes could be missing although they had been written to disk. 1.6.0 often noticed this at the next start and refused to run ("The database is older than the last time TourGaze ran"). TourGaze now uses H2 2.4.240, which has the rollback fix but not this bug. Quitting normally was never affected.
  **If 1.6.0 already refuses to start**, updating alone doesn't help, because the changes are missing from the file. Update, delete `tourgaze.generation` in the `db` folder, start, and check your newest rides and edits. Usually only the last few changes are gone. If much more is missing, restore a backup instead (see "Restoring a database backup" in the README).
- **TourGaze could stop responding (1.6.0)** — on machines with one or very few CPUs, such as a small NAS or a Docker container or Helm chart limited to 1 CPU, everything could hang until a restart, most likely right after an import. Spring Boot 4 loads classes in a way that can block all of Java's virtual threads at once; TourGaze now uses ordinary threads.

## [1.6.0] — 2026-12-26

### Fixed
- **Silent database rollback (H2 [#4247](https://github.com/h2database/h2database/issues/4247))** — the H2 version used so far could cut off the database file while compacting it on close, and the next start then silently opened an older state, in the worst case months old. Seen twice in the sister project matrosdms, which uses the same database. TourGaze now ships H2 2.5.252, which contains the fix, and closes the database only after everything else has shut down.

### Added
- **TourGaze refuses to start on a database that fell back** — it records a save point at every start, every 5 minutes and on quit, and compares it at the next start. If the database is older than that, TourGaze stops before anything is written, names the backup to restore, and keeps the file as it was (`tourgaze-db-incident-…zip`). See "Restoring a database backup" in the README.

### Changed
- **Database backups** — the startup backup is now copied *before* H2 opens the file, so it holds the state before any crash repair and before an update migrates the database. Backups are kept by date (everything from the last 3 days, then one per day for 90 days, at least 10 of each kind) instead of only the newest 5, which a few restarts could use up. Configurable under `app.backup`.
- **Spring Boot 4.2** — Spring 7.1, Hibernate 7.4, Flyway 12, Tomcat 11, with springdoc 3.3 and Bouncy Castle 1.87. The API is unchanged.
- **Going back to 1.5.0 or older** needs a backup from before the update: the database gains a small table, and older versions refuse a newer database. The first start of this version makes that backup.

## [1.5.0] — 2026-10-11

### Security
- **Map library XSS (maplibre-gl, GHSA-jrc7-96c5-q579, critical)** — maplibre-gl ≤ 6.4.0 can be tricked past its HTML sanitizer (used e.g. for map attribution text). Upgraded to maplibre-gl 6; there is no fixed 5.x.
- **All other npm advisories cleared** — Vue 3.5.43 (`@vue/server-renderer`, high), postcss, nanoid, js-yaml, brace-expansion, source-map-js and others; `npm audit` now reports none.
- **Bouncy Castle 1.86** — the crypto library behind at-rest encryption of the store.

### Changed
- **Spring Boot 3.5** (3.4 is out of open-source support) — Spring 6.2, Hibernate 6.6, Flyway 11, Tomcat 10.1.55. The database format is unchanged (H2 2.3.232); existing libraries open as before.
- **maplibre-gl 6** — the map now needs WebGL 2, which every current browser has. Tracks, pins, replay and terrain look as before.
- **Library updates** — Garmin FIT SDK 21.218, jpx 4 (GPX), metadata-extractor 2.21 (photo EXIF), springdoc 2.8.17.

### Fixed
- **"Center tour" map button never showed** — its visibility followed a variable Vue doesn't track, so the button only appeared if something else happened to redraw the map; it now shows as soon as a track has loaded.

## [1.4.3] — 2026-10-11

### Fixed
- **Desktop app stuck on "Starting…"** — when it couldn't start, most often because port 8085 was taken or *reserved by Windows* (WSL, Docker and Hyper-V reserve blocks of ports around 8000), the splash stayed up forever and the reason was only in the log. It now closes the splash, shows a dialog saying what went wrong and how to move TourGaze to another port (`server.port` in `~/.config/tourgaze/tourgaze.yaml`), and exits. Starting it a second time honours that port too and opens the running app.
- **Docker image crashing ~4 s after start (1.4.2)** — the image shipped a JDK AOT cache trained on the CI machine at build time; with the newer Temurin 25.0.4.1 base image, CPUs lacking that machine's instruction set (e.g. a 12th-gen Intel Core i7) hit `SIGILL` and the container exited (code 127) instead of the cache being ignored. The image no longer ships a cache — cold start goes from ~3 s to ~4.3 s, irrelevant for a long-running server. Desktop and headless-JAR downloads were not affected.

### Changed
- **Development ports** — the dev backend (`mvn spring-boot:run`) now runs on 18085 and the spec build on 18089 (the Vite proxy and e2e tests follow), clear of the port blocks Windows reserves around 8000. The packaged app keeps 8085.

## [1.4.2] — 2026-10-11

### Fixed
- **Saving behind a reverse proxy** ([#10](https://github.com/tourgaze/tourgaze/issues/10), reported and first fix by [@GermanDZ](https://github.com/GermanDZ)) — allowed origins were hardcoded to the two Vite dev-server ports, so a reverse-proxied deployment (e.g. `https://tourgaze.example.com`) got a 403 "Invalid CORS request" on every save, upload and delete: the app only saw its own `http://localhost:8085` and took the browser's same-origin requests for a foreign site. **Upgrading a proxied install under your own domain? Set your public address via the new `TOURGAZE_ALLOWED_ORIGINS` (comma-separated)** — without it the new host check below refuses every request (with a page saying exactly that). The Helm chart fills it from the ingress hosts. The Docker image now also trusts the proxy's `X-Forwarded-Proto`/`-Host`, so it sees the `https://…` address it is served under.

### Security
- **Other websites can no longer reach your library** — TourGaze has no login, so its only defence against a page you visit calling it through your browser was a side effect of the CORS config. That is now an explicit, tested guard: requests from foreign origins are refused, and so are requests addressed to unknown host names, which closes **DNS rebinding** (a site re-pointing its own domain at `127.0.0.1` or your NAS to pass as same-origin). `localhost`, IP addresses and LAN names (`nas`, `nas.local`, `*.internal`, `*.home.arpa`) work out of the box; any other domain goes in `TOURGAZE_ALLOWED_ORIGINS`. Wildcards there are refused at startup.
- **Desktop app listens on this computer only** — it used to listen on every network interface, so anyone on the same (café, hotel, office) Wi-Fi could open the library. Opt back in for a trusted home network with `server.address: 0.0.0.0` in `~/.config/tourgaze/tourgaze.yaml`. The headless JAR and Docker image still listen on the network.
- **Dev-server ports no longer trusted in releases** — `localhost:5173/5174` were allowed origins in every build, so any other Vite project running on those ports could call TourGaze. The dev proxy now keeps the browser's `Host`, which makes dev requests same-origin; no origin is trusted by default.

## [1.4.1] — 2026-08-09

### Fixed
- **Starting TourGaze twice now opens the running app** — double-clicking the launcher while TourGaze was already running booted a second instance that died on the port bind, leaving its splash stuck on "Starting…" with no explanation. The app now probes its port before starting: if a running TourGaze answers there, the browser opens at it and the second process exits cleanly. An unrelated program on the port still fails with the normal bind error instead of being silently "opened".
- **Weather for fresh rides** — the inbox weather lookup (and the on-import weather fetch) always queried Open-Meteo's *archive* endpoint, whose reanalysis data lags real time by ~5 days — so a just-recorded ride, the normal inbox case, got an empty weather section and imported with no weather stored. Rides from the last 7 days now use the forecast endpoint (which covers the recent past in the same format); older rides keep using the archive. Also covers rain-event detection along the route.

## [1.4.0] — 2026-07-14

### Added
- **Desktop app: system tray & no console window** — the portable app-image now launches as a proper windowed app instead of a console: a brief startup splash, the browser opens automatically, and it lives in the system tray with **Open TourGaze**, **Show Logs** (a live tail-follow log viewer — the console replacement) and **Quit** (a clean, graceful shutdown). The TourGaze goat now brands the tray, splash, window and taskbar/exe icon. Best-effort on Linux (shown on KDE / XFCE / MATE / Cinnamon; on GNOME or headless it self-disables and the app runs on). Toggle with `app.system-tray`.

### Changed
- **Java 25 runtime** — the backend now builds and runs on Java 25 (LTS). The portable app-images bundle it; the headless JAR now needs a Java 25 JRE.
- **~3× faster cold start (~10 s → ~3 s)** — three fixes: dropped H2's `AUTO_SERVER` mode, which stalled the first DB connection ~5 s on Windows (an external tool can still open the file DB when the app is stopped); deferred the Hibernate bootstrap so it initialises in parallel with the rest of startup; and bundled a JDK AOT class-data cache in the Docker image and the jpackage app-image so classes are memory-mapped instead of re-loaded. A plain `java -jar` starts in ~4 s.

### Security
- **js-yaml DoS (GHSA-h67p-54hq-rp68, moderate)** — forced the transitive `js-yaml` up to 4.3.0. It entered only through the build-time OpenAPI type generator (not shipped to users), but the fix clears the advisory.

## [1.3.0] — 2026-07-06

### Added
- **Year totals in the Tours list** — the grouped results now end with a running summary row (total distance + ride count) pinned under the last group, so the library's totals stay in view while you scroll.

### Fixed
- **GPX elevation gain** — long rides from dense GPX (points a few metres apart) reported near-zero or no total ascent: climb was gated per point at 1 m, so a genuine but gradual sub-metre-per-point ascent was discarded entirely as GPS noise. Ascent/descent are now measured against a moving anchor with a cumulative hysteresis band, so steady climbs accumulate in full (FIT was unaffected — it uses the device's own recorded total). Existing GPX rides were recomputed.

## [1.2.0] — 2026-07-02

### Changed
- **Faster track loading** — per-activity JSON track/chart caches are now stored gzip-compressed on disk and streamed to the browser with `Content-Encoding: gzip` (compressed once when the cache is built, not re-compressed per request), and tagged with a strong `ETag` + long-lived private `Cache-Control` so a revisited ride re-fetches nothing (304 Not Modified). Cache building takes a per-activity lock instead of a single global monitor, so opening two different rides builds them concurrently rather than serialising behind one mutex.

### Fixed
- **Ride times are stored in UTC** — imports previously persisted timestamps shifted by the server's local offset: Hibernate binds `java.time.Instant` to the DB's `timestamp with time zone` columns using the JVM default zone, so on e.g. Europe/Berlin every imported FIT/GPX ride landed 1–2 h early (`hibernate.jdbc.time_zone` does not cover this path). The app now pins the JVM to UTC at startup, so an import persists the exact GPS instant; the frontend still renders each time in the viewer's own local zone.
- **Tour switches no longer flood the browser with tile requests** — opening a ride pre-warmed its route tiles by firing every fetch at once (~1500 tiles × up to two providers), tripping `net::ERR_INSUFFICIENT_RESOURCES` and stalling the map for several seconds on every switch — and, because the flood never let the browser's immutable tile cache serve, switching back to a region got no faster. The prefetch now drains through a small bounded pool (only a handful of fetches in flight at once), and selecting a new ride abandons the previous ride's in-flight warm instead of stacking on top of it. A brief loading spinner now covers the map while the newly-selected ride's track loads.
- **Near-instant tour switching** — switching rides was blocked for seconds by Vue reactivity, not by real work: the replay-camera bearing precompute looped over the whole track reading `point.lat`/`point.lon` through reactive proxies, so millions of property reads each paid the proxy get-trap tax (~8 s in a trace, while the actual distance maths was ~200 ms). Track point arrays are now kept out of deep reactivity (`markRaw`), the hot bearing/hold-hint/direction loops read from plain `Float64Array`s, and the whole-track replay-camera simulation is deferred to the first scrub/Play instead of running on every switch. Combined with a snappy 350 ms camera ease, switching is now instant.

## [1.1.0] — 2026-06-30

### Added
- **Replay "Free" mode keeps the rider findable** — when the camera is parked and the replay marker rides off the visible map, a red arrow pins to the nearest edge pointing at it; click to recenter without leaving Free mode (mirrors the compare-rider off-screen indicators).
- **Viewer zoom/angle persists while Following** — your own zoom / pitch / rotate gestures during a cinematic follow are kept as a persistent offset on the camera path instead of being snapped back on the next frame.
- **Periodic database flush** — H2 is checkpointed to disk on a fixed interval (`tourgaze.db.checkpoint-ms`, default 60 s), plus a final flush on shutdown, so a hard kill (force-closed console window, power loss) can't drop the last few seconds of just-saved metadata. A normal Ctrl-C was already safe via graceful shutdown.

### Changed
- **Refuse to start against a newer database** — if the local DB was already migrated by a newer build, the app now fails fast with a plain-language "application failed to start" message (and keeps the console window open so it can be read) rather than running against a schema it was never built for.

### Fixed
- **GPS pre-lock clock garbage** — tracks whose first standstill samples carry a sentinel clock (~1999, or the firmware epoch) before the GPS fix locks — which made the parse report a start decades before the end and a multi-year "duration" — are now repaired centrally on parse, so import, the track cache and export all agree. Clean files, including continuous multi-day tours, are left untouched.

## [1.0.0] — 2026-06-26

First public release.

### Import & inbox
- FIT and GPX import (provider-pattern parsers) with inbox staging + Garmin auto-scan.
- **Consistent inbox model** — every ride file ends up in the repository; identity is the exact content hash (instant, no parse); a file already in the library shows as an "already imported" card. Two terminal actions only: **Import** (copy into the library, delete the device source only after the copy succeeds) and **Dismiss** (never re-stage). Works the same for watch-folders and browser drag-drop/upload (the only path in Docker/LAN).
- **`event:` Tours facet** — filter rides by ride-event type/label (e.g. `event:puncture`), with autocomplete from the event-type masterdata + events on loaded rides.
- **Photos tab upload** — drag-and-drop or pick photos/videos straight onto a ride (no longer have to open the Edit panel).

### Ride data & analysis
- **Per-point raw data page** (`/tour/:id/raw`, reachable from a quiet "Raw" link in the Tours viewer): per-channel line charts, a virtualised table of every sample, and a summary strip of ride aggregates (distance, moving/total time, elevation ↑/↓, calories, work, avg+max HR/power/speed/cadence).
- **Raw data API** (`GET /api/activities/{id}/raw`) — columnar per-point channels served from the reduced ride sidecar (the primary source) or, on demand, the full-resolution track; `channels=` selects which columns.
- **Typed sensor channels** per ride (`SensorType`: heart-rate, cadence, power, speed, altitude, temperature, barometer, radar, GPS) — detected on import, surfaced as a published OpenAPI enum and as sensor chips on the raw page.
- **Calorie estimation** — mechanical work for power-equipped cycling, otherwise the Keytel (2005) heart-rate regression; computed on import and backfillable for existing rides. Gear weight (kg) is added to the rider's body weight as the system mass in the power-based estimate.
- **Rider FTP (W)** added to the profile, alongside elevation-loss capture for new imports.
- Faceted Tours search (JIRA-style): `sport:`, `year:` (incl. `2014+`, `2014-`, `2014..2018`), `tag:`, `gear:`, `loc:`, `country:`, numeric `dist:`/`elev:`/`hr:`/`speed:`, free text; named saved presets.
- Hierarchical tags (recursive matching), reusable tree widget for browse + filter; per-tag Lucide icons with a searchable icon window.
- Gear management (bikes/shoes/…), assign on import/edit, bulk-assign across filtered rides, per-gear dashboard stats, `gear:` filter.
- Cinematic replay cameras (chase / drone / hollywood / helicopter / follow / top-down).
- Dashboard: distance/elevation/time by year, sport and gear.
- Compare (ghost-chase) with per-candidate GPS-overlap %.

### Maps, layout & shell
- User-managed custom map providers (raster XYZ + vector style), merged into the basemap picker.
- Two foldable areas in the Tours pane (Filter & grouping / Results), persisted layout, auto-open + preview-first on filter change.
- About page (FOSS + credits); goat brand mark & favicon.

### Backup & recovery
- Per-ride `*.metadata.json` sidecars written on change (after-commit, async); `RideMetadata` API + ZIP export that recreates the original dropped files.
- **Disaster recovery from sidecars** — rebuild the whole DB from the store alone (`POST /api/admin/recover`): re-parses each ride's track for the recomputable fields and reapplies the sidecar metadata (gear/tags/rider by name, events, weight). Dedups byte-identical duplicate folders and is idempotent.
- **Library sidecar** (`store/library.metadata.json`) — rider profiles + the full gear list, so recovery restores users and gear not attached to any ride.
- **Settings → Storage**: "Back up metadata now" (on-demand full sidecar export) and "Remove orphan folders" (reclaim leftover `store/<id>/` dirs).

### Platform
- Single JPA-generated Flyway baseline (the V1 baseline includes `elevation_loss_m`, `calories`, `ftp_w` so fresh installs need no day-2 migration).
- Single-container deployment (SPA bundled into the Spring Boot jar); H2 (file) for local, PostgreSQL for production; Docker image + Helm chart.

### Known limitations
- Garmin Varia radar ("cars passed") is modelled in the sensor enum but not yet parsed from FIT — needs device/developer-field support.
- Rides imported before elevation-loss capture store `elevation_loss_m = 0`; the raw page derives a gain/loss pair from the altitude samples for display.
