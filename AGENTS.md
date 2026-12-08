# AGENTS.md

Project instructions for every AI coding agent working here: Claude Code
(which reads them through `CLAUDE.md`), Codex CLI, Antigravity CLI or any
other. Personal working-style preferences live in `CLAUDE.local.md`
(gitignored). Plans and next steps live in `docs/roadmap.md`; where the
work in progress stands lives in `docs/status.md` (see Handoff between
agents).

## What this is

Personal portfolio and case-study site for Alexander Le, built as a real
product meant to keep growing, not just a portfolio piece.
Live: https://the-portfolio-site-flax.vercel.app
Backend API: https://portfolio-backend-leto.onrender.com (`/health`, `/docs`)

Monorepo:
- `backend/`: FastAPI, SQLAlchemy 2.x, Alembic, Pydantic v2. Deployed to
  Render (Docker, free tier). Postgres on Neon in production; SQLite
  locally and in CI.
- `frontend/`: Next.js App Router, React 19, TypeScript. Deployed to
  Vercel (Hobby).
- The root `package.json` declares an npm workspace (`frontend` only),
  so the one `package-lock.json` and `node_modules/` are at the repo
  root.
- `docs/`: one runbook per service, plus `roadmap.md`.
- `render.yaml`: Render Blueprint. `docker-compose.yml`: optional local
  Postgres.

## Commands

Backend (run from `backend/`, always via venv binaries; there is no plain
`python` on macOS):
- Setup: `python3 -m venv .venv && ./.venv/bin/pip install -e ".[test]"`
- If tests fail locally but pass in CI, rebuild the venv before
  debugging: `rm -rf .venv`, then Setup. `pip install -e` adds missing
  packages but never upgrades installed ones, while CI installs the
  newest versions the open ranges allow.
- Migrate: `./.venv/bin/alembic upgrade head`
- Seed (empty database only, fails on duplicate slugs): `./.venv/bin/python seed.py`
- Run: `./.venv/bin/uvicorn app.main:app --reload` (interactive docs at localhost:8000/docs)
- Test: `./.venv/bin/pytest -v`
- New migration after editing `app/models.py`:
  `./.venv/bin/alembic revision --autogenerate -m "describe change"`, then
  read the generated file before upgrading. Autogenerate treats a column
  rename as drop + add, which deletes data. Then run
  `scripts/check-migration.sh` to try it on Postgres.

Frontend (run from `frontend/`; expects the backend at
`NEXT_PUBLIC_API_URL`, default `http://localhost:8000`):
- Install: `npm ci` at the repo root (npm workspaces: one lockfile
  there). Other npm commands still run from `frontend/`. Packages are hoisted to the root `node_modules/`, so
  Next's bundled docs are at `node_modules/next/dist/docs/` there.
- `npm run dev`, `npm run lint`, `npm run build`
- `npm test`: Vitest, `lib/**/*.test.ts` (`vitest.config.mts`).
  `npx vitest` watches.
- `npm run test:smoke`: Playwright against production by default
  (`BASE_URL`/`API_URL` override it). Run `npx playwright install chromium`
  once first. See `docs/ci-cd-runbook.md`.
- After any backend route or schema change, regenerate the typed client:
  export `backend/openapi.json` (command in `frontend/README.md`), then
  `npm run generate:types`.

Before opening a PR, run backend `pytest` and frontend `lint` + `test` +
`build`.
These are exactly what CI runs.

Scripts (`scripts/`, run from anywhere in the checkout). Prefer these to
retyping the commands they wrap; each explains itself in its header:
- `scripts/setup-worktree.sh`: venv, `npm ci` at the repo root, and
  `.env` copies from the main checkout. Run first in every new worktree.
- `scripts/check.sh [backend|frontend]`: the pre-PR checks above, one line
  per step; full logs in `.logs/`.
- `scripts/gen-types.sh`: export `openapi.json` and regenerate
  `lib/api-types.ts`; prints the files that changed.
- `scripts/local-stack.sh`: backend :8000 + frontend :3000 on a throwaway
  seeded SQLite database, notifications off, prints `ready`. Env vars pass
  through (`CONTACT_RATE_LIMIT=1 scripts/local-stack.sh`).
- `scripts/wait-for-backend.sh [sha]`: after a merge, waits until
  production's backend matches (default: `origin/main`).
- `scripts/cleanup-merged.sh [--apply]`: after a merge, removes local
  branches and worktrees whose remote is gone and that are merged
  (merge commit or squash). Dry run by default.
- `scripts/new-worktree.sh <branch>`: next task's worktree from
  `origin/main`, with no upstream (so a bare `git push` can't hit `main`),
  then `setup-worktree.sh`.
- `scripts/check-migration.sh [table ...]`: migrations up, down, up,
  and `alembic check` on a throwaway Postgres container and a throwaway
  SQLite file, then the Postgres table definitions. Run after every new
  migration (CI only runs SQLite). Needs Docker running.
- `scripts/mutate.py FILE OLD NEW [-- pytest args]` (or a JSON list of
  changes): breaks code on purpose and reports which backend tests catch
  it. Use it on new logic whose tests passed on the first run.
- `scripts/mutate.mjs FILE OLD NEW [-- vitest args]` (or the same JSON
  list): the same for the frontend's Vitest suite.
- `scripts/lockfile-diff.mjs [ref] [--added]`: what an install changed in
  `package-lock.json` against a ref (default `origin/main`): every
  changed version and removed package, and the added count. Run it after
  any `npm install` that changes dependencies, and report the result.
- `scripts/fake-backend.py [port]`: fake API (`/__mode/ok|500|down`,
  optionally `?path=`) plus a fake Sentry endpoint that logs envelopes,
  for testing outage handling and what gets reported.
- `frontend/demo/stack.mjs`: helpers for PR demo videos (seeded backend,
  production build, stoppable backend, a frontend restartable with an
  empty data cache, captions, `.webm` in `.logs/`).
  `step()` captions and logs each checked state.
- `frontend/demo/screenshot.mjs <path> [--no-build]`: full-page PNG of
  one page on that stack, signed in for `/admin` paths, in `.logs/`.

## Architecture rules

Backend layering: routers → schemas → models/database. `app/core/`
(config, security, monitoring, rate_limit) is imported by other layers
and imports nothing from them. Imports only point downward.
- `schemas.py` (API contract) stays separate from `models.py` (storage).
  One model can back several schemas; `ProjectSummary` deliberately omits
  `case_study_md`.
- All configuration goes through `Settings` in `app/core/config.py`. Never
  read `os.environ` anywhere else.
- Every schema change goes through an Alembic migration. `create_all` is
  for tests only.
- Tests use an in-memory SQLite database with `StaticPool`, swapped in via
  `app.dependency_overrides[get_db]` (see `tests/conftest.py`). Keep tests
  isolated from each other and from `dev.db`. `conftest.py` also pins
  every setting a developer's `.env` could change (admin key, login,
  notifications); shared helpers live in `tests/helpers.py`, not in
  another test module.
- Every `String(n)` column needs a matching `max_length` on the schemas
  that write it: SQLite ignores the limit, so only Postgres would fail.
  Use one length constant from `models.py` for both.
- `app/dependencies.py` holds lookups routes share through `Depends()`
  (`existing_project`, `existing_media`: the row or a 404).
- `app/services/` holds logic that isn't HTTP handling (currently
  `notifications.py`: Discord and email; `projects.py`: project queries
  shared by the public and admin routers, including the one list order;
  `media.py`: image upload checks, Cloudinary calls, and the `media` row;
  `character_sheet.py`: the one-row config document and its JSON Schema
  check, against a copy of the character sheet package's schema).
  Routers call services and turn results into HTTP (404, 409); services
  import from `core` but never from routers. Move logic there when a route
  handler starts doing more than HTTP handling plus a simple query.

Frontend:
- Server Components by default. Use `"use client"` only for real
  interactivity (currently `components/ContactForm.tsx`,
  `components/LoginForm.tsx`, `components/ProjectForm.tsx`,
  `components/ContentField.tsx`, `components/MediaUploadForm.tsx`,
  `components/MediaAltTextForm.tsx`, `components/MediaDeleteButton.tsx`,
  `components/MediaDeleteNotice.tsx`, `components/CopyButton.tsx`,
  `components/CharacterSheetEditor.tsx`, `components/CharacterJobForm.tsx`,
  `components/CharacterJobAddForm.tsx`,
  `components/CharacterJobRemoveForm.tsx`,
  `components/CharacterDefaultJobForm.tsx`, `components/CharacterWindowTextForm.tsx`,
  `components/SlotTooltipFields.tsx`,
  `components/SlotActionFields.tsx`,
  `components/ThemeToggleForm.tsx`,
  `components/SmoothTargetLink.tsx` (a query-changing link to a
  `#target`, like a stack filter) and `components/AnchorGlide.tsx` (the
  home page's plain `#id` links), which glide through
  `lib/smooth-scroll.ts` instead of jumping,
  `components/PortraitPicker.tsx`, `components/AutoRetry.tsx` (retries a
  page whose loads failed with `router.refresh()`) and the messages that
  read it, `components/FallbackNotice.tsx` and
  `components/ProjectsUnavailable.tsx`,
  the character sheet package's `SlotHover` and `JobMenuFocus` (a
  dependency's own files),
  `lib/cloudinary-loader.ts` (Next requires it for `images.loaderFile`),
  and the required error boundaries
  `app/error.tsx`, `app/admin/error.tsx`, and `app/global-error.tsx`,
  which share `components/ErrorNotice.tsx`; it has no directive of its
  own, so import it only from client code).
- A new site-content key goes in `FALLBACK_CONTENT` (`lib/content.ts`)
  and in `DESCRIPTIONS` (`app/admin/content/page.tsx`); the build fails
  until both have it. Admin code never reads content through
  `getContent()`, which silently falls back.
- Admin pages (`app/admin/`) and admin Server Actions each call
  `verifySession()` from `lib/session.ts` first, directly or through
  `lib/admin-api.ts`, which every admin backend call uses: `adminLoad()`
  in pages, `adminRequest()` in actions (both redirect on a 401).
  Never rely on a layout for auth, and never send the admin key or the
  session token to the browser. Admin pages read the session cookie,
  which already makes them dynamic, so they don't set `force-dynamic`.
- Public pages read backend data only through the cached loaders in
  `lib/` (`getContent()`, `getCharacterConfig()`, `loadProjects()`,
  `getProject()`), each wrapped by `publicCache()` (`lib/cache-tags.ts`):
  `unstable_cache` with a tag from `CACHE_TAGS`, `CACHE_VERSION` (the
  deploy's commit) and `apiBaseUrl` in the key, and a 1-hour backstop, so a visit gets the last good data even while
  Render sleeps. The cached function throws on any failure, so only good
  data is cached and the fallback is decided outside it. The pages render
  per request (`searchParams` or `await connection()`), so they don't
  set `force-dynamic` or `fetchCache` (an explicit
  `fetchCache = "force-no-store"` would skip those caches). Every admin Server Action
  that changes public data calls `revalidatePublic()`
  (`lib/revalidate-public.ts`) after a successful save. Admin pages and
  the admin preview read the backend uncached (`loadProjectsLive()`).
- Admin editors use `useSaveAction()` (`lib/use-save-action.ts`) and
  `SaveStatus`, which submit through `onSubmit` so a rejected save keeps
  the edit; their `action` prop is typed `SaveAction<State>`. Project field rules (slug pattern, max lengths) live in
  `lib/project-rules.ts`, mirroring `schemas.ProjectCreate`.
- The light/dark theme is the `theme` cookie (`lib/theme.ts`), read by
  the root layout into `<html data-theme>`; no cookie follows
  `prefers-color-scheme`. Colors only through the `:root` tokens, which
  have dark values in two blocks of `globals.css` that must stay equal
  (`lib/theme-css.test.ts`). Control borders (inputs, buttons drawn as
  outlines) use `--control-border`, which keeps 3:1 on both papers;
  `--rule-strong` is for rules and frames. `ThemeToggle` (a Server
  Component reading the cookie, rendering `ThemeToggleForm`) is the
  header's toggle and the character window's `gearSetEnd`. Its form
  posts to the `POST /theme` route handler (`app/theme/route.ts`): with
  JavaScript it sets `data-theme` at once and saves with `fetch`, so
  nothing re-renders; without, a 303 goes back to the page.
- Every page renders inside `Sheet` (`components/Sheet.tsx`: the sheet,
  an optional back link and ruled header, and a top `notice` slot, used for
  `FallbackNotice` from the `fallback` flags of `getContent()` and
  `getCharacterConfig()`; a page with loads that can fail wraps its
  `Sheet` in `AutoRetry`), and boxed status text is
  `StatusMessage` (tone `error` | `success` | `info`, which sets the ARIA
  role). Spacing goes in `globals.css` classes, not inline styles.
- The home page (and the admin preview) reads `?stack=` (`STACK_PARAM`
  in `lib/character-anchors.ts`) and filters the project list on the
  server by one stack tag. A `param` action with any other name does
  nothing on this site; the job form warns about one after saving
  (`findDeadParams`, which like `findDeadAnchors` checks slots, gear-set
  links and tab rows). It also passes `?tab=` and `?page=` to the
  package's `CharacterWindow`.
- Page titles are just the page's own name; `title.template` in
  `app/layout.tsx` and `app/admin/layout.tsx` adds the suffix.
- The home page's character sheet is the npm package
  `@solution-nine/wol-character-panel`, developed and released from its
  own repository (`AlexLe08/wol-character-panel`); changes to it go
  there, and this site picks them up by upgrading. Import it only
  through its entries: `.` (data: `parseConfig`, `resolveJob`, `LIMITS`, types; no
  React), `/react` (`EquipmentPanel`, `CharacterWindow`), `/schema` (the config's zod
  schema). Forms read max lengths from `LIMITS` and patterns from the
  exported `ID_PATTERN` / `PARAM_NAME_PATTERN`, never from zod. Public
  pages get the config from `getCharacterConfig()`, which applies
  `publicConfig()` (published jobs only); admin code uses the whole
  config, drafts and hidden jobs included. The host passes
  `renderLink` and `renderPortrait` (see `lib/character-render.tsx`).
  The site's built-in content is `lib/character-config.json`, validated
  by the package's schema at build time. After upgrading the package,
  run `npm run generate:character-schema` from `frontend/`: it copies
  the package's JSON Schema to `backend/app/services/`, which validates
  admin saves against it (`lib/character-schema.test.ts` fails if the
  copies differ, or if the copy's `$id` names another major version).
  Every object in that schema is closed, so the backend rejects unknown
  keys while `parseConfig` strips them.
- `lib/api-types.ts` is generated: never hand-edit it. All API calls go
  through the typed client in `lib/api.ts`.
- Unit tests are Vitest, beside the code as `*.test.ts` in
  `frontend/lib/`, for pure helpers and server-side ones, which mock
  `server-only` and their backend call with `vi.mock` (see
  `lib/character-admin.test.ts`). Server Actions in `app/` are tested
  from `lib/` too, importing them through `@/` (see
  `lib/character-sheet-actions.test.ts`). No component or DOM tests yet;
  pages are checked on the demo stack. CI runs Node 24, the version
  Vercel builds with; keep the two in step (Vitest 5 needs Node 22.12+).

## Hard constraints and known gotchas

- **Free tiers only.** Never configure or suggest anything that adds a
  payment method or a paid feature on Neon, Render, or Vercel. If a
  feature is paid-only, find a free-tier workaround or ask first.
- Render's free tier has no `preDeployCommand` and no shell access.
  Migrations run in the Dockerfile CMD (`alembic upgrade head && uvicorn ...`).
  The CMD must stay in shell form so `${PORT:-8000}` expands.
- The Postgres driver is psycopg v3 (`psycopg[binary]`). SQLAlchemy 2.1+
  maps bare `postgresql://` URLs to it. Use `postgresql+psycopg://` in
  docs and examples, never psycopg2.
- CORS origins come from `ALLOWED_ORIGINS` (comma-separated). Server-side
  fetches aren't affected by CORS; client-side ones (`ContactForm`) are.
  Vercel preview URLs are not allowed origins.
- CI required checks are the job ids `test` (`backend.yml`) and `build`
  (`frontend.yml`). Don't rename them without updating the GitHub ruleset.
  Don't add `paths:` filters to the `pull_request` trigger: a required
  check that never runs hangs as "Expected" forever. (The `push: main`
  filters are fine; nothing waits on those runs.) Don't add a standalone
  `tsc` step, because `next build` type-checks after generating Next's own types.
- Fonts are self-hosted (`next/font/local`, files in `app/fonts/`), so
  builds need no font download. A new weight means adding its file.
- Dependency ranges are open upward, and changed defaults have already
  broken things twice (Starlette's TestClient moving to `httpx2`,
  SQLAlchemy 2.1 switching drivers). When something breaks after a fresh
  install, check the library's changelog first.

## Design system (`frontend/app/globals.css`)

The visual identity is a technical document. Tokens on `:root`: paper,
ink, muted, rule, signal (blue, the primary accent), and oxide (rust,
reserved for errors and incident callouts only). IBM Plex Sans for all
text; Plex Mono only for literal technical identifiers (stack tags,
title-block labels).

Avoid: uppercase or letter-spaced eyebrow labels, arrow-suffixed links,
middot-joined lists, rounded-and-shadowed cards, gradients, and new accent
colors. Keep visible `:focus-visible` rings on everything interactive.
The one exception is the character sheet's `game` theme: inside
`.cs[data-cs-theme="game"]` only, gradients, rounded frames, shadows, and
its gold accent are allowed. The live site uses the `document` theme.

## Workflow

- `main` is protected: branch, PR, CI green, merge. Merging to `main`
  auto-deploys both services.
- Never commit secrets. `.env` and `.env.local` are gitignored; variable
  names are documented in the `.env.example` files and
  `docs/render-runbook.md`.
- Runbooks: `docs/neon-runbook.md`, `docs/render-runbook.md`,
  `docs/vercel-runbook.md`, `docs/ci-cd-runbook.md`. Read the relevant one
  before changing deployment, CI, or database setup, and update it when
  that setup changes.

## Agent workflow

The main session orchestrates; subagents in `.claude/agents/` (planner,
backend-implementer, frontend-implementer, reviewer) take one bounded
task each. These rules add to everything above, for every agent.

- Scope: an implementer edits only its own directory (`backend/` or
  `frontend/`), in a worktree from
  `scripts/new-worktree.sh`, never in the main checkout. The one crossing
  allowed: files written by a generator it ran for its own change
  (`scripts/gen-types.sh` writes `frontend/lib/api-types.ts`;
  `generate:character-schema` writes the backend's schema copy; npm
  writes the root `package-lock.json`). Anything else outside its
  directories, including `AGENTS.md`, `CLAUDE.md`, `.claude/`, `.github/`,
  `scripts/`, `docs/`, and root files, goes in its report for the
  orchestrator.
- Working in the worktree: `EnterWorktree` may refuse the path when the
  session started at the repo root. That's expected; use absolute paths
  into the worktree for file tools and run commands from it. Scratch
  files you write yourself (demo scripts) go in the worktree's root
  `.logs/` (gitignored), next to the scripts' own output; the scope hook
  allows it alongside your directory.
- Stay inside the task. No drive-by refactors, renames, or new
  dependencies unless the plan names them; report what you noticed.
- Tests: never delete, skip, `xfail`, or loosen a test, or change its
  expected values, to make a check pass. If a test looks wrong, stop and
  report why. New behavior gets new tests.
- Production is off limits: no requests to the live site, the backend
  API, Neon, Render, Vercel, Cloudinary, Sentry, Resend, or Discord.
  That includes `npm run test:smoke` without `BASE_URL`/`API_URL` and
  `scripts/wait-for-backend.sh`. Use `scripts/local-stack.sh` or
  `frontend/demo/stack.mjs`. Checking production is the owner's job
  after a merge.
- Secrets: never read, print, or edit `.env` or `.env.local` (copying
  them is `setup-worktree.sh`'s job), and never put a secret in a
  command line, log, or report.
- Git: agents commit to their task branch and push it with an explicit
  refspec (`git push -u origin <branch>`), never to `main` and never
  with `--force`. The orchestrator opens the PR after the reviewer
  passes it; only the owner approves and merges.
- Done means `scripts/check.sh` passes in the worktree, for the side
  that changed. The report lists files changed, the check output lines,
  what was verified and how, what wasn't, and any migration's drop
  operations. If a check still fails after two honest attempts, stop
  and report instead of widening the change.

## Handoff between agents

More than one AI tool may work here, and one may pick up where another
stopped, for instance when a usage limit cuts a task short. They never
talk to each other; they hand off through this file, `docs/status.md`
and GitHub issues.

- Before starting, read `docs/status.md` and the issue you were given.
- Work on a branch named for the agent: `claude/…`, `codex/…` or `agy/…`
  (Antigravity CLI).
- Update `docs/status.md` in every commit, not only at the end: a limit
  can stop an agent mid-task, and the next one starts from that file.
  Replace its fields rather than adding a log; Git keeps the history. In
  the Claude Code subagent workflow above, the implementers stay in their
  own directory, so the orchestrator updates it after each report.
- Open a PR and stop there; never merge it. The owner merges.
- Issues meant for an agent carry one label saying which: `agent:claude`
  (Claude Code), `agent:codex` (Codex CLI) or `agent:free` (a free tool,
  such as Antigravity CLI or Ollama).
