# Importing rides

Every ride passes through the **Inbox**. There you check it, and with **Save** it becomes part
of your library. Nothing gets into the library without you.

```text
device or phone  →  Inbox (check)  →  library
```

TourGaze reads `.fit`, `.gpx`, `.tcx`, `.kmz` and `.kml`.

## Getting files into the inbox

**Drag and drop.** Open **Inbox** and drop the files there, or click to choose them. This works
from every computer that can open TourGaze.

**Watch a folder.** Under **Settings → Inbox** add the folder your rides arrive in:

| Device | Folder, for example |
|---|---|
| Garmin connected by USB | `E:\GARMIN\Activity` |
| OpenTracks through a synced cloud folder | `G:\OpenTracks` |

TourGaze looks there about every minute, and a few seconds after you plug the device in. Only
the folder itself is searched, not the folders inside it.

- **keep on device** ticked: the file is copied, the original stays where it is. This is the
  normal setting.
- Not ticked: the original is deleted, but only after the ride is safely in your library.

The folder has to be on the computer TourGaze runs on. With Docker or on a server, use drag
and drop, or [make the folder available to the container](self-hosting.md#watching-a-folder).

## Checking and saving

Click a ride in the inbox. TourGaze has already filled in what it can:

| Field | Where it comes from |
|---|---|
| Sport, times, distance, heart rate | the file |
| Start and end place | looked up in OpenStreetMap |
| Weather and rain showers | looked up at Open-Meteo |
| Gear | [guessed from your earlier rides](#how-the-gear-is-guessed) |
| Tags | tags of earlier rides that started within about 200 m |

Change what's wrong, add photos if you like, then **Save**. **Import all** saves every ride in
the inbox with the values suggested. You can change everything later under **Edit**.

## "Already imported" and "similar route"

- **already imported**: exactly this file is already in your library. TourGaze recognises
  it by its content, so renaming it makes no difference. There is nothing to do.
- **similar route**: the file is new, but you have ridden this way before. That's only a hint.
  You can save the ride as usual.

The same ride from two devices, or as FIT and as GPX, counts as two different files. You then
see *similar route* and decide yourself.

Removing a file from the inbox doesn't destroy it. It moves to `inbox-ignored` in the
[data folder](backup.md#where-your-data-is) and isn't fetched from the device again. To get
it back, move it into `inbox`.

## How the gear is guessed

TourGaze can tell a mountain bike from a road bike. It looks at these signs, in this order:

1. The device says "mountain bike".
2. The ride was fast **for you**: among the fastest third of your rides. As long as you have
   fewer than 6 rides, the limit is 25 km/h.
3. Speed (and power, with a power meter) resemble your earlier rides with one of the two bikes.
   This needs at least 3 rides it is sure about for that bike.

If none of this is clear, the field stays empty. An empty field is better than a wrong bike.

**So that it works for you:** TourGaze recognises your bikes by a word in their name or
description. Under **Settings → Gear** use `MTB` or `mountain` for the mountain bike and `road`
or `race` for the road bike, for example *Canyon Endurace (road)*.

**Correcting it:** open the ride, choose **Edit** and pick the right bike. TourGaze learns from
that, and gear you have set under **Edit** is never changed by a guess.

### Guessing again for all rides

This is a repair tool, for example after moving over from a program that stored wrong bikes.
It goes through all bike rides and there is no button for it.

> **Careful:** it only knows *mountain bike* and *road bike*. Where it isn't sure, it
> **removes** the bike. Only rides whose gear you set under **Edit** are safe, not those where
> you chose it in the inbox. It can't be undone, so make a [backup](backup.md) first.

This only shows what would change, and changes nothing:

```bash
curl -X POST http://localhost:8085/api/activities/reclassify-gear
```

This does it:

```bash
curl -X POST "http://localhost:8085/api/activities/reclassify-gear?apply=true"
```

In Windows PowerShell write `curl.exe` instead of `curl`. For slow, steep rides TourGaze asks
OpenStreetMap how much of the way led through forest, to tell a trail from a mountain pass.
With many rides this can take a few minutes.

---

[All pages](README.md) · Next: [Searching your tours](search.md)
