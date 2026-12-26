# Searching your tours

The search field above the tour list understands plain words and **filters** such as
`year:2020`. Type one or more, press **Enter**, and each filter turns into a small label
you can remove again with ×.

```text
sport:cycling year:2014..2018 dist:>50
```

This shows all bike rides from 2014 to 2018 that are longer than 50 km.

> Filters are the same in every interface language: it is `sport:cycling` in German and
> Kurdish, too. Saved searches therefore keep working when you change the language.

## All filters

| Filter | Finds | Example | Other names |
|---|---|---|---|
| `title:` | words in the title | `title:mallorca` | `name:` |
| `sport:` | the kind of sport, written exactly | `sport:cycling` | `activity:` |
| `year:` | the year the ride started | `year:2020` | |
| `tag:` | rides with this tag **or one below it**, see [Tags](tags.md) | `tag:alpine` | |
| `gear:` | bike, shoes or other gear; part of the name is enough | `gear:canyon` | `bike:` |
| `event:` | something that happened on the ride | `event:puncture` | |
| `loc:` | text in the start or end place | `loc:brixen` | `location:` `place:` |
| `near:` | rides that start inside a town, an island or a region | `near:mallorca` | `around:` `in:` |
| `country:` | start or end country, as a two-letter code | `country:it` | |
| `dist:` | distance in km | `dist:>50` | `distance:` `km:` |
| `elev:` | metres climbed | `elev:1000+` | `elevation:` `climb:` `ascent:` |
| `hr:` | average heart rate | `hr:<130` | `heartrate:` |
| `speed:` | average speed in km/h | `speed:25+` | `kmh:` |

You don't have to remember them: start typing a filter name and choose from the list. After
the colon the list shows the sports, years, tags, gear, places and events you really have.

Upper and lower case make no difference.

## Numbers and years

`year:`, `dist:`, `elev:`, `hr:` and `speed:` take ranges:

| You type | Means |
|---|---|
| `year:2020` | exactly 2020 |
| `year:2014..2018` | from 2014 to 2018, both included |
| `year:2020+` | 2020 and later |
| `year:2020-` | 2020 and earlier |
| `dist:>50` | more than 50 km |
| `dist:>=50` | 50 km or more |
| `dist:<50` | less than 50 km |
| `dist:<=50` | 50 km or less |

A plain number means exactly that number, so `dist:50` finds almost nothing. Use
`dist:50+` or `dist:45..55`. Write decimals with a point: `dist:42.5..43`.

## Names with spaces

Put quotes around them:

```text
gear:"Race Bike"
tag:"Alpine climbs" year:2024
event:"drink break"
```

## Plain words

Everything that isn't a filter is searched in the title and the description. All words have
to appear, in any order. Words and filters can be mixed:

```text
sunday sport:cycling year:2024
```

This finds bike rides from 2024 that have "sunday" in the title or description.

## How filters combine

A ride has to match **all** of them. The same goes for two filters of one kind:

```text
tag:alpine tag:holiday
dist:>50 dist:<80
```

The first finds rides with both tags, the second the ones between 50 and 80 km.

There is no "or" and no "not". For "one tag or the other", put both tags below a common
[parent tag](tags.md) and search for that one.

## `loc:` or `near:`?

- `loc:` compares **text** with the start and end place of the ride. `loc:palma` finds rides
  that start or end in a place called Palma, but not one that starts in Andratx.
- `near:` looks the place up on the **map** and finds every ride that starts within it.
  `near:mallorca` finds Palma, Andratx and all the rest of the island.

It uses a rectangle around the place, so a ride that starts just outside may show up, too.

`near:` needs an internet connection: TourGaze asks OpenStreetMap where the place is.
Until the answer is there, and if the place isn't found, the filter hides nothing.

## Saving a search

The save button beside **Saved searches…** stores the filters together with the grouping of
the list. Pick the name again later to get both back. After changing something, save under
the same name to replace it. The arrow button returns to what was saved.

TourGaze also remembers the last search in your browser, so the list looks the same after a
restart. If rides seem to be missing, look for a filter that is still active.

## Keyboard

| Key | Does |
|---|---|
| Enter | applies what you typed, or picks the marked suggestion |
| ↑ ↓ | move through the suggestions, or down into the list of tours |
| Esc | closes the suggestions |
| Backspace in the empty field | removes the last filter |

---

[Tags](tags.md) · [Back to the README](../README.md)
