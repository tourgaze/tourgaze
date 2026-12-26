# Contributing to TourGaze

Thanks for your interest! TourGaze is AGPL-3.0; by contributing you agree your
changes are licensed under the same terms.

## Dev setup

- **JDK 25+**, **Node 22.12+**.
- Backend: `cd server && mvn spring-boot:run` (http://localhost:18085).
- Frontend: `cd frontend && npm install && npm run dev` (http://localhost:5173, proxies `/api` → 18085).

## Checks before a PR

```bash
# Frontend types + lint
cd frontend && npx vue-tsc --noEmit && npm run lint && npm run test:unit
# Backend build/tests
cd server && mvn verify
# End-to-end (needs a running backend with some data)
cd frontend && npx playwright test
```

Code style is enforced by **Spotless** on the backend (`mvn spotless:apply`).

## Conventions

Full details in **[README-dev.md](README-dev.md)**. The essentials:

- **Database:** Flyway owns the schema (`V1__baseline.sql`, generated from the
  entities); Hibernate `ddl-auto=validate` only checks it. Add an `@Entity`/field
  (+`@Index`) and ship a forward `V2+` migration — never edit V1.
- **API types:** `src/types/schema.ts` + `src/enums/generated/` are generated from the
  backend OpenAPI — `cd server && mvn -Pspec verify -DskipTests`, then
  `cd frontend && npm run generate`. Don't hand-edit them.
- **DTOs only** out of controllers; entity→DTO via MapStruct mappers in `service.mapper`.
- **New ride formats:** implement `TrackFileParser` in `io.github.tourgaze.parser` and
  register it as a bean (provider pattern) — no format conditionals elsewhere.
- **Distance:** use `util.Geo` (backend) / `src/lib/geo.ts` (frontend), not haversine.
- Keep new code in the style of the surrounding code; comments explain *why*.

## Translations

The interface texts are in `frontend/src/i18n/locales/`, one file per language.
`en.json` is the source; a text missing from another file appears in English, so an
unfinished translation is welcome too.

**Improve or add a language:** the easiest way is
[Weblate](https://hosted.weblate.org/projects/tourgaze/app/), in the browser and without
any programming. The German and Kurdish (Kurmancî) texts are first drafts, so
corrections by native speakers are very welcome.

**Or on GitHub:** edit the file of the language and open a pull request. For a new
language copy `en.json` to a file named by the language code (`fr.json`, `pt_BR.json`,
`ckb.json` for Soranî) and translate the values, not the keys. That's all: TourGaze finds
the file by itself and offers the language in Settings → Language.

What to keep in mind:

- `{name}` and other words in braces are filled in by TourGaze: keep them as they are,
  wherever they fit in your sentence.
- `**bold**` and `` `code` `` are formatting. Translate bold text; keep file names and paths.
- `|` separates plural forms: `{n} ride | {n} rides`. Use as many forms as your language
  needs, in the order zero, one, two, few, many, other (leaving out those it doesn't have).
  Polish has four: one, few, many, other.
- Many places are narrow. Prefer the shorter word, e.g. for buttons and tabs.
- Names stay as they are: TourGaze, Garmin, OpenStreetMap, FIT, GPX, and search terms
  such as `sport:cycling`.

`npm run test:unit` in `frontend/` checks all of this; it also runs on every pull request.

## Reporting bugs

Open an issue with steps to reproduce, the ride file format if relevant, and
console/server logs. Never attach files containing private location data you
don't want public.
