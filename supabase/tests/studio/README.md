# Visual Studio tests

- `00-stub.sql` + `10-visual-studio.sql`: run the migration `20261217140000_landshop_visual_studio.sql` against a plain Postgres 16 with stubbed `auth`/`storage`, then the checks (lines after `EXPECT` must error).
- `preview-entry.tsx` + `preview-build.mjs`: build the real Studio with the in-browser backend (no database) into a static page, used for the Playwright run and the preview.
- `studio-e2e.cjs`: Playwright checks on desktop (1440), tablet (iPad) and phone (iPhone 13) against that page.
- `studio-unit.tsx`: server-renders every template, checks unsafe input is dropped, and that the TS style whitelist matches the SQL one.

Paths inside the scripts point at the build container used on 17 Dec 2026; adjust them before running elsewhere.
