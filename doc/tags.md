# Tags

Tags are your own labels for rides: *alpine*, *with Anna*, *commute*. A ride can have as many
as you like. What makes them special in TourGaze: **tags can contain other tags.**

```text
Pass
 ├─ Jaufenpass
 ├─ Gampenpass
 └─ Stelvio
People
 ├─ Anna
 └─ Club
     └─ Sunday group
```

## A parent finds everything below it

Give a ride the most exact tag, for example *Jaufenpass*. You don't need to add *Pass* as
well, because a search for a parent finds all tags below it, however deep:

| Search | Finds rides tagged |
|---|---|
| `tag:jaufenpass` | Jaufenpass |
| `tag:pass` | Pass, Jaufenpass, Gampenpass, Stelvio |
| `tag:people` | People, Anna, Club, Sunday group |
| `tag:pass tag:anna` | any pass, together with Anna |

So a parent is also the way to say "or": *any* of the passes.

- The name has to be complete: `tag:jaufen` finds nothing. Choose from the list while typing.
- Names with spaces need quotes: `tag:"sunday group"`.
- If two tags have the same name in different places, the search finds both.

More about searching: [Searching your tours](search.md).

## Creating and arranging tags

**Settings → Tags** shows the whole tree. There you add tags, give them a colour and an icon,
rename them, or choose another **parent** to move them. A tag moves together with everything
below it, and its rides stay tagged.

You can also type a new name in the tag field of a ride. **Create** adds it at the top level;
move it below a parent later if you like.

Two to four parents are a good start, such as *Pass*, *People* and *Conditions*. You can
rearrange everything later without touching a single ride.

## Tagging rides

- **While importing or editing a ride:** pick tags in the tag field. When importing,
  TourGaze suggests tags of earlier rides that started within about 200 m.
- **From the tour list:** open **Tags** below the search and drag a tag onto a ride.

## Filtering with the tag tree

Open **Tags** below the search and double-click a tag, or press Enter on it. This adds the
matching `tag:` filter to the search.

| Key in the tree | Does |
|---|---|
| ↑ ↓ Home End | move |
| → ← | open and close |
| `*` | opens everything below the tag |
| Letters | jump to the next tag starting with them |
| Enter | filters the list (in Settings: edits the tag) |
| F2 | edits the tag (only in Settings) |

## Grouping the list by tags

| Choose | The list shows |
|---|---|
| **Tag › Year** | one group per tag, and the years inside |
| **Group by tag children…** and a parent, e.g. *Pass* | one group per pass: Gampenpass, Jaufenpass, Stelvio |

You can also drag a parent tag onto the dashed area below the group buttons.

- A ride with two passes appears in both groups.
- Rides that have the parent tag itself but none below it are collected under *(no sub-tag)*.
- Only the tags **directly** below the parent form groups. A ride that has only a deeper tag,
  such as *Sunday group* when you group by *People*, isn't shown in this view. The search
  does find it.

A [saved search](search.md#saving-a-search) remembers the grouping, too.

## Deleting a tag

Deleting a tag **also deletes all tags below it**. Rides lose these tags, but nothing else
happens to them. Before you confirm, TourGaze shows how many tags, rides and saved searches
are affected. It cannot be undone, so to keep the tags below, give them another parent first.

---

[Searching your tours](search.md) · [Back to the README](../README.md)
