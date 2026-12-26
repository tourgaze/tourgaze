# Self-hosting

TourGaze can run on a small server or NAS, and you open it from any computer or phone at home.

> **TourGaze has no login.** Everyone who can open the address sees all rides and can delete them.
> At home that's usually fine. To reach it from the internet, put
> [a login in front](#a-login-in-front).

## Docker

```bash
docker run -d --name tourgaze -p 8085:8085 \
  -v tourgaze-data:/data -e TZ=Europe/Berlin \
  --restart unless-stopped mschwehl/tourgaze
```

Then open `http://<name or IP of the server>:8085`. Everything TourGaze stores is in the volume
`tourgaze-data`. `TZ` is your time zone; without it the nightly backup runs at 3:00 UTC.

### Update

```bash
docker pull mschwehl/tourgaze
docker stop tourgaze
docker rm tourgaze
```

Then use the same `docker run` command as above. Your rides stay, because they are in the volume
and not in the container. TourGaze makes a copy of the database at every start, so also before it
changes anything for the new version.

To stay on one version, write it behind the name: `mschwehl/tourgaze:1.7.0`.

### Backup

Stop TourGaze, pack the volume into one file, start it again:

```bash
docker stop tourgaze
docker run --rm -v tourgaze-data:/data:ro -v "$PWD":/backup busybox \
  tar czf /backup/tourgaze-backup.tar.gz --exclude ./tiles --exclude ./cache -C /data .
docker start tourgaze
```

The file `tourgaze-backup.tar.gz` is now in the current folder. Keep it on another computer or disk.

**Restoring** it on a new server, before the first start of TourGaze:

```bash
docker volume create tourgaze-data
docker run --rm -v tourgaze-data:/data -v "$PWD":/backup busybox \
  tar xzf /backup/tourgaze-backup.tar.gz -C /data
```

Then start TourGaze as usual. If only the database is damaged, see
[Restoring a database backup](../README.md#restoring-a-database-backup).

### Using your own folder instead of a volume

This is useful if your server already backs up a certain folder. The container runs as user `100`
in group `101`, and the folder has to belong to them. Otherwise TourGaze stops right after the
start.

```bash
sudo mkdir -p /srv/tourgaze
sudo chown 100:101 /srv/tourgaze
```

Then write `-v /srv/tourgaze:/data` instead of `-v tourgaze-data:/data`. With
`-v tourgaze-data:/data -v /srv/tourgaze:/data/repository` only the part
[worth backing up](backup.md#where-your-data-is) is in your folder.

### Watching a folder

A container sees only the folders you give it. If your rides arrive in `/srv/rides` on the server:

1. Add `-v /srv/rides:/import:ro` to the `docker run` command. `ro` means read-only, so TourGaze
   can't change anything there.
2. In TourGaze open **Settings → Inbox** and add the folder `/import`. Leave **keep on device**
   ticked.

The files must be readable for everyone (`chmod a+r`). Version 1.6.1 and older skip files they
can't write to, without a message.

## A login in front

A reverse proxy asks for name and password and encrypts the connection. This example uses
[Caddy](https://caddyserver.com), which also gets the certificate by itself. You need a domain
that points to your server, and ports 80 and 443 must be reachable.

**1.** Turn your password into a hash. The command asks for the password:

```bash
docker run --rm -it caddy:2 caddy hash-password
```

**2.** Save this as `Caddyfile`, with your address, a user name and the hash:

```text
tourgaze.example.com {
    basic_auth {
        rider <the hash from step 1>
    }
    reverse_proxy tourgaze:8085
}
```

**3.** Save this next to it as `docker-compose.yml`:

```yaml
services:
  tourgaze:
    image: mschwehl/tourgaze
    environment:
      - TOURGAZE_ALLOWED_ORIGINS=https://tourgaze.example.com
      - TZ=Europe/Berlin
    volumes:
      - tourgaze-data:/data
    restart: unless-stopped

  caddy:
    image: caddy:2
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy-data:/data
    restart: unless-stopped

volumes:
  tourgaze-data:
    name: tourgaze-data
  caddy-data:
```

**4.** Start both with `docker compose up -d`. To update later:
`docker compose pull && docker compose up -d`. The [backup](#backup) works the same way, only with
`docker compose stop tourgaze` and `docker compose start tourgaze`.

Two details matter here:

- `TOURGAZE_ALLOWED_ORIGINS` is the address you type into the browser. Without it TourGaze refuses
  every request under your own domain (error 403).
- The `tourgaze` part has no `ports`. That way nobody gets past the login.

You already have a proxy, for example nginx or Traefik? Then switch on its login, pass requests on to
port 8085 and allow uploads of up to 200 MB.

## Kubernetes with Helm

The chart is in this repository, so get that first:

```bash
git clone https://github.com/tourgaze/tourgaze.git
cd tourgaze
```

Save your settings as `my-values.yaml`:

```yaml
image:
  tag: "1.7.0"

ingress:
  annotations:
    # only with Traefik: serve the address over HTTPS
    traefik.ingress.kubernetes.io/router.entrypoints: websecure
  hosts:
    - host: tourgaze.example.com
  tls:
    - secretName: tourgaze-tls
      hosts: [tourgaze.example.com]

persistence:
  size: 20Gi

env:
  TZ: Europe/Berlin
```

```bash
helm upgrade --install tourgaze ./helm/tourgaze -f my-values.yaml
```

- **Update:** change `tag` and run the same command again. Always enter a version. With `latest`
  Kubernetes keeps the image it already has.
- **Login:** the chart has none. Switch it on in your ingress controller **before** the address is
  reachable from the internet.
- **`TOURGAZE_ALLOWED_ORIGINS`** is filled in from `ingress.hosts`.
- **Only one copy:** leave `replicaCount` at 1. Two copies can't share the database.
- **Uninstalling deletes your rides:** `helm uninstall` also removes the volume. Make a backup
  first.

All values are in [`values.yaml`](../helm/tourgaze/values.yaml).

## All settings

With Docker use `-e NAME=value`, with Helm `env:`. On your own computer you can also write them into
`.config/tourgaze/tourgaze.yaml` in your home folder. An environment variable wins over the file.

| Environment variable | In the file | Default | What it does |
|---|---|---|---|
| `TOURGAZE_DATA_DIR` | `tourgaze.data-dir` | `~/.tourgaze`, Docker: `/data` | where everything is stored |
| `TOURGAZE_REPOSITORY_DIR` | `tourgaze.repository-dir` | `repository` in the data folder | ride files, photos and database backups |
| `TOURGAZE_ALLOWED_ORIGINS` | `tourgaze.allowed-origins` | empty | your own address behind a proxy, several separated by commas |
| `TOURGAZE_STORE_CRYPTOR`, `…_PASSWORD`, `…_SALT` | `tourgaze.store.cryptor`, `.password`, `.salt` | off | [encryption](backup.md#encryption) |
| `SERVER_PORT` | `server.port` | `8085` | port |
| `SERVER_ADDRESS` | `server.address` | desktop app: only this computer, otherwise the whole network | `0.0.0.0` opens the desktop app to your home network |
| `APP_BACKUP_ON_STARTUP` | `app.backup.on-startup` | `true` | copy the database at every start |
| `APP_BACKUP_KEEP_ALL_DAYS` | `app.backup.keep-all-days` | `3` | keep every copy for this many days |
| `APP_BACKUP_RETENTION_DAYS` | `app.backup.retention-days` | `90` | after that keep one copy a day, up to this age in days |
| `APP_BACKUP_MIN_KEEP` | `app.backup.min-keep` | `10` | never keep fewer copies than this |
| `APP_START_BROWSER` | `app.start-browser` | `true`, Docker: `false` | open the browser at the start |
| `APP_SYSTEM_TRAY` | `app.system-tray` | `true` | icon in the system tray (desktop app) |
| `TZ` | – | Docker: UTC | time zone, for example for the nightly backup at 3:00 |

In the file every dot becomes a new level:

```yaml
server:
  port: 9000
tourgaze:
  repository-dir: D:/Dropbox/repository
```

For monitoring: `http://localhost:8085/actuator/health` answers with `"status":"UP"` when everything
runs.

## What TourGaze fetches from the internet

There is no account and no telemetry. These services are asked when they are needed. Without
internet you can still use TourGaze, but these parts stay empty.

| Service | What for | What it learns |
|---|---|---|
| OpenStreetMap, CARTO, Esri, OpenFreeMap, elevation tiles on AWS | map and terrain | which area you look at |
| Nominatim (OpenStreetMap) | names of start and end place, `near:` in the search | start and end point, or the place you search for |
| Open-Meteo | weather and rain showers of a ride | where and on which day you rode |
| Overpass (OpenStreetMap) | forest and peaks along the way | the area of the ride |
| Wikimedia Commons | **Find photos** | the area of the ride |
| MapLibre | font on the map | nothing about your rides |

---

[All pages](README.md)
