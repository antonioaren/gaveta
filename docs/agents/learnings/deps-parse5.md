# deps-parse5 learnings

- `parse5` below 8.1.1 fails `pnpm audit --audit-level=high` (GHSA-wp8c-jm64-5g84). Bumping `jsdom` alone does not clear it: `hast-util-raw` and `hast-util-from-html` also bring in 7.3.0. The root `pnpm.overrides` entry covers all of them. Drop it once those packages depend on 8.1.1 or later.
