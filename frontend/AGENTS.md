# Frontend agent notes

Next.js (App Router) + TypeScript strict + Tailwind + shadcn/ui. Layout follows `docs/ARCHITECTURE.md` §2: `app/` routes, `components/ui` (shadcn only), `components/layout`, other feature folders under `components/`, `lib/` (config, `lib/api` clients), `tests/` (Vitest), `e2e/` (Playwright).

## Commands (run in `frontend/`)
- Dev: `npm run dev` (needs `frontend/.env.local` with `AUTH_PROVIDER=disabled` and `BACKEND_API_URL=http://localhost:8000`; the backend also runs with `AUTH_PROVIDER=disabled`)
- Build: `npm run build` (also type-checks tests)
- Lint: `npm run lint`
- Test: `npm test -- --configLoader runner` (Vitest + Testing Library, offline, mocked fetch)
- E2E: `npm run e2e` (Playwright in installed Chrome, mock providers; **empties `TEST_DATABASE_URL`**; needs `backend/.venv` or `E2E_PYTHON`; see `docs/plans/S6-QA1-e2e.md`)
- Primary actions use `PrimaryButton` / `primaryButtonClass` (`components/common/primary-button.tsx`), never the default `Button` variant (D91).
- Add a UI component: `npx shadcn@latest add <name>`; build UI only from shadcn/ui components (also https://www.shadcn.io/ when shadcn/ui lacks one).

## Conventions
- All user-facing text is Vietnamese, using the exact strings in the plan; code and docs in English.
- The browser calls only its own origin (`getApiBaseUrl()` is empty): `app/api/[...path]/route.ts` adds the Auth0 token and forwards to `BACKEND_API_URL` (server-only). Never hard-code a backend URL and never expose the access token to the browser (D89). `AUTH_PROVIDER=disabled` works only when `NODE_ENV !== "production"`.
- No patient data or transcript text in logs.
- Dependency notes: `@types/node` ^22, `vite` ^7 and `@vitejs/plugin-react` ^5 are pinned to avoid peer conflicts with shadcn's Babel 7.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
