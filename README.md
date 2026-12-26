# 🐐 TourGaze

**Local-first ride viewer — import, browse, tag, replay, compare and analyse your tours.**
TourGaze turns the FIT / GPX / TCX / KMZ files from your bike computer, watch or
phone into a searchable, taggable library of rides — with a cinematic map
replay, advanced per-ride analytics, a ghost-chase compare mode, geo-matched
photos, and a JIRA-style faceted search across everything. It all runs on your
machine; your data never leaves it.

**🌐 Overview, video & screenshots: [tourgaze.github.io](https://tourgaze.github.io)**

<a href="https://tourgaze.github.io/#video">
  <img src="doc/demo-video.jpg" width="100%" alt="Watch the TourGaze demo video (77 seconds, with sound): find a ride, replay it in 3D and race it against your former self.">
</a>

<a href="doc/app-screenshot.jpg" target="_blank" rel="noopener noreferrer">
  <img src="doc/app-screenshot.jpg" width="100%" alt="TourGaze main view — a year-grouped, faceted tour library beside a 3D OpenStreetMap replay of a Mallorca ride, with helicopter-cam replay controls and synced elevation + speed charts. Click to open full size in a new tab.">
</a>

<sub>_The library, the map and the cinematic replay — one screen. Click any shot to open it full size._</sub>

<a href="doc/chase-example.jpg" target="_blank" rel="noopener noreferrer">
  <img src="doc/chase-example.jpg" width="100%" alt="TourGaze ghost-chase compare — racing a ride against your past self on the same route, with a live gap (metres + HR) and a Mario-Kart off-screen arrow when the ghost leaves the viewport. Click to open full size in a new tab.">
</a>

> License: **AGPL-3.0** · No account, no cloud, no telemetry.

---

## Features

- **Import** FIT, GPX, TCX and **KMZ/KML** (OpenTracks) — drop into the inbox, or
  let the Garmin device auto-scan pick up new `.fit` files. Import pre-fills a
  sensible activity type and **guesses the gear** from your past similar rides.
- **Browse & filter** with a faceted mini-language:
  `sport:cycling year:2014..2018 gear:"Race Bike" tag:alpine dist:>50`
  — [all filters](doc/search.md).
- **English, German and Kurdish** interface, and more languages if you
  [help translate](CONTRIBUTING.md#translations).
- **Hierarchical tags** (a parent matches all descendants), drag-to-apply, recursive filtering
  — [how tags work](doc/tags.md).
- **Gear** (bikes / shoes / …) with per-gear stats.
- **Cinematic replay** — drone / helicopter / follow / top-down cameras
  (precomputed, buttery-smooth path; the drone steers by your general direction),
  with a rider marker, HR/slope-coloured track, photo fades — and a little
  **rain animation** when you ride through a detected shower.
- **Ride events** — typed moments pinned on the replay map: **rain showers are
  auto-detected on import** from the weather along your track, and you add your
  own (drink break, puncture, viewpoint, …) by clicking the map. Event kinds are
  user-managed masterdata (name + icon + colour) in Settings.
- **Custom attributes** — annotate any ride with free-form key/values (stored as
  JSON), editable in an Events tab on the ride.
- **Elite stats** — best efforts, climbing & VAM, gradient distribution, HR zones,
  training load (TRIMP), aerobic decoupling, estimated cycling power (NP / VI) and
  **calorie burn** (mechanical work when power is present, otherwise a Keytel
  heart-rate estimate).
- **Raw data view** — every channel a ride recorded (elevation, HR, speed,
  cadence, power) as per-channel charts and a **virtualised table of all
  samples**, with the ride's summary totals; the per-ride sensor set is detected
  on import. Reached from the **Raw** link in the viewer.
- **Compare (ghost-chase)** — finds rides on the *same route* (GPS overlap, of a
  comparable length) and races them: a live HUD (distance / time / HR gap) and a
  Mario-Kart off-screen arrow when a ghost leaves the viewport.
- **Markers** — global points of interest (food, viewpoint, peak, …) with
  categories and an editable description, shown on the map and a filterable
  list with click-to-jump (a ride only shows the markers near its route).
- **Photos & video** — drop your own (geo-matched by EXIF, shown as map pins, faded
  in during replay, in a gallery), or **auto-discover** Creative-Commons photos
  along the route from Wikimedia Commons. Public vs personal are clearly labelled;
  big uploads are downscaled (EXIF preserved).
- **Dashboard** — distance / elevation / time by year, sport and gear, with
  motor-assisted (e-bike) rides kept separate from your human-powered totals.
- **Custom basemaps** — raster XYZ or vector styles, managed in Settings.
- **Backup & recovery** — everything is local; per-ride `*.metadata.json` sidecars
  are written on every change, and a one-click ZIP export recreates the original
  dropped files.

## User guide

Short pages with examples, for users rather than developers:

| Page | Answers |
|---|---|
| [Importing rides](doc/import.md) | How do rides get in? How does TourGaze guess my bike? |
| [Searching your tours](doc/search.md) | All filters |
| [Tags](doc/tags.md) | How do parent tags work? |
| [Replay and ghost race](doc/replay.md) | Which camera for what? How do I race my former self? |
| [Statistics](doc/statistics.md) | What do TRIMP, VAM or NP mean, and what is only an estimate? |
| [Backup and encryption](doc/backup.md) | What do I have to back up, and how do I get it back? |
| [Self-hosting](doc/self-hosting.md) | Docker, Helm, updates, a login in front, all settings |

## Download & run

Grab a build from the **[latest release](https://github.com/tourgaze/tourgaze/releases/latest)** —
no build tools required:

- **Windows / Linux portable** (`*-windows-portable.zip`, `*-linux.tar.gz`) — a
  self-contained app image with its **own bundled Java runtime** (**no Java, no
  Node needed**). Unpack and launch **`TourGaze`** (`TourGaze.exe` on Windows). It
  starts in the background — **no console window** — shows a brief splash, opens
  your browser at **http://localhost:8085**, and puts a **goat icon in your system
  tray**:
  - **Open TourGaze** — reopen the app in your browser
  - **Show Logs** — live log viewer (handy now that there's no console)
  - **Quit TourGaze** — shut it down cleanly

  It listens on **this computer only**. To open it from your phone or another PC
  on a trusted home network, set `server.address: 0.0.0.0` in
  `~/.config/tourgaze/tourgaze.yaml` (or the env var `SERVER_ADDRESS=0.0.0.0`).

  > **System tray:** Windows & macOS. On Linux it's best-effort — shown on KDE /
  > XFCE / MATE / Cinnamon; on GNOME (which dropped the legacy tray) the app still
  > runs fine, just use the browser tab. All data lives under `~/.tourgaze/`.

- **Headless JAR** (`*-headless.jar`) — for a server / NAS, or if you prefer a
  terminal. Needs only a **Java 25 runtime (JRE)**; runs in the foreground
  (**Ctrl-C** to stop), no tray, and listens on your network:

  ```bash
  java -jar TourGaze-*-headless.jar      # → http://localhost:8085
  ```

Or run it [with Docker](#run-with-docker) (below).

Open the app, complete the first-run setup to create your rider profile, then
drop a `.fit` / `.gpx` / `.tcx` / `.kmz` into `~/.tourgaze/inbox/` (or upload from
the Inbox view) and click **Import**.

## Run from source (development)

**Prerequisites (source build only):** JDK 25+, Node 22.12+.

```bash
# Backend  → http://localhost:18085
cd server && mvn spring-boot:run

# Frontend → http://localhost:5173  (dev server, proxies /api → 18085)
cd frontend && npm install && npm run dev
```

Open <http://localhost:5173> and complete the first-run setup as above.

## Run with Docker

TourGaze ships as a **single container** — the API and the web UI are served
together on port `8085`. State (H2 DB, media, cache, tiles) lives under a
`/data` volume.

Pull the published **`mschwehl/tourgaze`** image and run it:

```bash
docker pull mschwehl/tourgaze
docker run -d --name tourgaze -p 8085:8085 -v tourgaze-data:/data mschwehl/tourgaze
# → open http://localhost:8085
```

That mounts a named `tourgaze-data` volume (swap for a bind mount
`-v "$PWD/data:/data"` to keep the library host-visible; on Linux that folder must
belong to user `100`, group `101`). Updates, backup and a login in front are explained in
[Self-hosting](doc/self-hosting.md).

To encrypt ride files and photos, add
`-e TOURGAZE_STORE_CRYPTOR=AES-GCM -e TOURGAZE_STORE_PASSWORD=… -e TOURGAZE_STORE_SALT=…`;
**lose the password or salt and the data is unrecoverable.** Titles, places and the
database backups stay readable, see [what encryption covers](doc/backup.md#encryption).

**Behind a reverse proxy under your own domain**, tell TourGaze its public
address with `-e TOURGAZE_ALLOWED_ORIGINS=https://tourgaze.example.com`
(comma-separate several). It refuses requests addressed to names it doesn't
know, so other websites can't reach your library through your browser.
`localhost`, IP addresses and LAN names (`nas`, `nas.local`) work without it, and
the Helm chart sets it from the ingress hosts automatically.

Or build the image from source (for development):

```bash
# from the project root: build the SPA + jar, then the image
cd frontend && npm ci && npm run build && cd ..
mvn -f server/pom.xml clean package -DskipTests
docker compose -f infra/docker-compose.yml up --build   # → http://localhost:8085
```

## Deploy with Helm

A production chart lives in `helm/tourgaze/` (Deployment + Service + Ingress +
persistent volume):

```bash
helm install tourgaze ./helm/tourgaze \
  --set ingress.hosts[0].host=tourgaze.example.com \
  --set persistence.storageClass=<your-storage-class>
```

Single replica only — the H2 file DB isn't horizontally scalable. The default
ingress allows 100 MB uploads (FIT/GPX/KMZ + photos). A complete example is in
[Self-hosting](doc/self-hosting.md#kubernetes-with-helm).

## Data & privacy

Everything lives under `~/.tourgaze/` (override with `TOURGAZE_DATA_DIR`):

```
~/.tourgaze/
  repository/   the precious, cloud-syncable library — the only folder worth backing up
    store/      one folder per ride: original file, media/ (photos), .metadata.json
    db-backup/  H2 snapshot zips, one per start + nightly (90 days, see below)
  db/      H2 database (ride metadata, gear, tags, markers, settings — copied to db-backup/)
  cache/   derived track / chart JSON (regenerable)
  tiles/   cached map tiles (re-downloadable)
```

Point `repository/` at a cloud-synced folder to back it up off-machine — set
`TOURGAZE_REPOSITORY_DIR` (e.g. a Dropbox / Google Drive path); everything else
stays local. [Backup and encryption](doc/backup.md) explains how to get it all back,
and what a cloud provider could read.

No accounts, no cloud, no telemetry. Map tiles are fetched once and cached locally.

### Restoring a database backup

TourGaze zips a snapshot of its database into `repository/db-backup/` at every
start (`tourgaze-db-startup-…zip`, the state *before* that start) and every night
(`tourgaze-db-daily-…zip`). It keeps everything from the last 3 days, then the
newest of each day for 90 days, and never fewer than 10 of each kind.

It also checks at every start that the database is not older than the last time it
ran. That can happen after a crash or power loss, when H2 silently falls back to an
older state, or when an old copy was put in its place. TourGaze then refuses to
start, so nothing is saved on top of the old state, and says which backup to
restore:

1. Quit TourGaze.
2. Move `tourgaze.mv.db` and `tourgaze.generation` out of `~/.tourgaze/db/` into
   another folder. Keep them until everything works again.
3. Unzip the newest `startup` or `daily` backup into `~/.tourgaze/db/`. It contains
   one file, `tourgaze.mv.db`.
4. Start TourGaze.

With Docker, do steps 2 and 3 in the volume while the container is stopped. The
image has no `unzip`, so borrow `busybox`, and keep the `--user`: a database file
owned by `root` opens read-only, and TourGaze then can't save anything.
(Started with the compose file? Then the volume is `infra_tourgaze-data`.)

```bash
docker run --rm --user 100:101 -v tourgaze-data:/data busybox sh -c '
  mkdir -p /data/db-old && cd /data/db &&
  mv tourgaze.mv.db tourgaze.generation /data/db-old/ &&
  unzip /data/repository/db-backup/tourgaze-db-startup-<date>.zip'
```

A `tourgaze-db-incident-…zip` is the database file exactly as a refused start found
it. Don't restore it, but keep it: it may still hold newer data. If you put an older
database in place on purpose, delete `tourgaze.generation` and start again.

> **⚠️ No authentication.** TourGaze is a single-user, local-first app — it has
> no login. Run it on `localhost` or a trusted LAN. **Do not expose it directly
> to the internet**; if you must, put it behind a reverse proxy that adds
> authentication (and TLS), and set `TOURGAZE_ALLOWED_ORIGINS` to your public URL
> (see the Docker section). TourGaze refuses requests from other websites —
> including DNS-rebinding tricks — so a page you visit can't read or change your
> library through your browser. A working example with a login:
> [Self-hosting](doc/self-hosting.md#a-login-in-front).

## Tech stack

Vue 3 + Vite + TypeScript · Spring Boot 4 (Java 25) · H2 · MapLibre GL · ECharts ·
TanStack Query · Tailwind · Garmin FIT SDK · jpx (GPX) · GeographicLib (distance) ·
metadata-extractor + commons-imaging (EXIF) · MapStruct · Lucide.

## Attribution

Map data © OpenStreetMap contributors; basemap styles © CARTO / Esri / OpenFreeMap;
discovered photos © their authors via Wikimedia Commons (CC); weather from
Open-Meteo; reverse geocoding from Nominatim. Full credits on the in-app **About** page.

## Contributing

Developer guide: **[README-dev.md](README-dev.md)**. See also
[CONTRIBUTING.md](CONTRIBUTING.md) and [CHANGELOG.md](CHANGELOG.md).

**A file won't import or looks wrong?** Drop a copy in
**[tourgaze/tourgaze-testdata](https://github.com/tourgaze/tourgaze-testdata)** so
we can reproduce and fix it.

## License

[GNU AGPL-3.0](LICENSE) © TourGaze contributors. If you run a modified version as a
network service, you must offer your users the corresponding source.

### Additional permission (AGPL v3 §7) — Garmin FIT SDK

The Garmin FIT SDK that TourGaze uses to read `.fit` files is distributed under
Garmin's own proprietary *FIT Protocol License*, which is not GPL-compatible. To
remove any doubt about combining it with AGPL-licensed code:

> As a special exception, the copyright holders of TourGaze grant you, under
> section 7 of the GNU Affero General Public License version 3, additional
> permission to combine or link TourGaze with the **Garmin FIT SDK** (the
> "FIT SDK") and to convey the resulting work. The GNU AGPL v3 continues to
> govern the TourGaze portions; the FIT SDK remains governed by its own license.
> This permission applies only to the combination with the FIT SDK and does not
> otherwise limit the AGPL.

If you fork TourGaze, keep this exception (or replace the FIT SDK) so the
combined work stays distributable.
