# Backup and encryption

## Where your data is

Everything is in one folder: `.tourgaze` in your home folder (on Windows
`C:\Users\<you>\.tourgaze`), with Docker the volume mounted at `/data`.

| Folder | Content | Back it up? |
|---|---|---|
| `repository/store/` | your original ride files, photos and a small file with the details of each ride | **yes** |
| `repository/db-backup/` | copies of the database, one per start and one every night | **yes** |
| `db/` | the database in use | not needed, the copies are in `db-backup` |
| `inbox/` | files you haven't saved yet | if you like |
| `cache/`, `tiles/`, `logs/` | is created again by itself | no |

**In short: back up `repository`, and you have everything that matters.**

## The simplest backup

**On your computer:** let your backup program include `.tourgaze/repository`, or copy the folder
to an external disk from time to time.

**Into a cloud folder:** put `repository` straight into it. Quit TourGaze, move the folder, and
enter the new place in `.config/tourgaze/tourgaze.yaml` in your home folder:

```yaml
tourgaze:
  repository-dir: D:/Dropbox/repository
```

Leave `db` where it is. A running database doesn't get along with cloud programs.

Bear in mind that your home address is in these files, because most rides start there. Read
[what encryption covers](#encryption) before you choose a cloud.

**With Docker:** see [Self-hosting](self-hosting.md#backup).

## Getting it back

| What happened | What to do |
|---|---|
| The database is damaged or something was deleted by mistake | [Restoring a database backup](../README.md#restoring-a-database-backup) |
| New computer or a broken disk, `repository` is there | [Moving to a new computer](#moving-to-a-new-computer) |
| The ride files are there, but no database backup | [Rebuilding from the ride files](#rebuilding-from-the-ride-files) |

### Moving to a new computer

1. Install TourGaze, but don't start it yet.
2. Copy `repository` to `.tourgaze/repository`.
3. Create the folder `.tourgaze/db`. Unzip the newest `tourgaze-db-startup-…zip` or
   `tourgaze-db-daily-…zip` from `repository/db-backup` into it.
4. Start TourGaze. Rides, tags, gear, markers and settings are back.

### Rebuilding from the ride files

This is the last resort. Next to every ride is a `.metadata.json` with its details, and
`library.metadata.json` holds your profile and your gear.

1. Copy `repository/store` to its place and start TourGaze.
2. **Before** you create a profile, call this (in Windows PowerShell with `curl.exe`):

   ```bash
   curl -X POST http://localhost:8085/api/admin/recover
   ```

3. Reload the page.

| Comes back | Doesn't come back |
|---|---|
| rides with title, notes, places, weather, events and photos | which tag is below which, and tag colours |
| rider profiles and gear | markers |
| the tags on each ride | saved searches, settings, your own sports and event types |

Use a version newer than 1.6.1 for this. Up to 1.6.1, TourGaze empties `library.metadata.json` on the
first start with a new database. Then your profile and unused gear are missing.

## Checking and exporting

Under **Settings → Storage**:

- **Check integrity** compares every ride file with its fingerprint and finds missing or damaged
  files. Useful after moving the folder or trouble with the cloud.
- **Export all rides (ZIP)** gives you all rides under their original names, on request with
  photos. You can use them in any other program. The files in it are not encrypted.
- **Back up metadata now** writes all `.metadata.json` files again. Normally not needed, since
  TourGaze does it after every change.

## Encryption

TourGaze can encrypt ride files and photos, for example when `repository` is in a cloud.

> **Password or salt lost means rides lost.** Nobody can restore them, not even we. Keep both in a
> password manager, not only on the computer TourGaze runs on.

Set these three environment variables before you start TourGaze:

```bash
TOURGAZE_STORE_CRYPTOR=AES-GCM
TOURGAZE_STORE_PASSWORD=<a long password>
TOURGAZE_STORE_SALT=<any other text, at least 16 characters>
```

### What it covers, and what it doesn't

| Encrypted | **Not** encrypted |
|---|---|
| ride files (`.fit`, `.gpx`, …) | `.metadata.json`: title, notes, start place with coordinates, end place by name, heart rate, weight |
| photos and videos | `library.metadata.json`: name, date of birth, weight, gear |
| | `media.json`: names of your photos and where they were taken |
| | `db-backup/*.zip`: the complete database |
| | everything outside `repository` |

So in a cloud folder your routes and photos are protected, but not where your rides start and
end, nor your profile. If that matters to you, encrypt the whole folder with a separate program
such as Cryptomator, or don't put it in a cloud.

### Good to know

- **Encrypt from the start.** Files that are already there stay as they are. Only new ones are
  encrypted.
- **Never change password or salt.** TourGaze then starts as usual, without a warning, but can no
  longer read the older rides. To be sure the password is right, run **Check integrity**: if it
  reports every ride as corrupt, the password or salt is wrong. Correct it and nothing is lost.
- **Switching it off** has the same effect: encrypted rides can't be read any more. Make an
  **Export all rides (ZIP)** first.

---

[All pages](README.md) · Next: [Self-hosting](self-hosting.md)
