# DeliGo Fleet — ride-sharing fleet manager panel (prototype)

A clickable **frontend-only prototype** of the panel DeliGo's fleet companies (TVDE operators) use
to sign up, manage their drivers and vehicles, follow their rides, and see settlements and driver
payouts. It runs on realistic **sample data inside the app** — there is no backend, no API key and
no environment variable.

- Requirements: `../fleet_doc.md`
- Build plan and progress: `../fleet_plan.md`
- Design and code conventions come from the ride admin prototype
  (`../deligo-ride-sharing-admin-frontend`).

## Run locally

Requires Node.js 20.9+ (22 recommended, see `.nvmrc`) and pnpm (version pinned in `package.json`;
`corepack enable` sets it up).

```bash
pnpm install
pnpm dev          # http://localhost:3000
```

| Script                | What it does                                    |
| --------------------- | ----------------------------------------------- |
| `pnpm dev`            | Development server                              |
| `pnpm build`          | Production build (exactly what Vercel runs)     |
| `pnpm start`          | Serve the production build                      |
| `pnpm typecheck`      | TypeScript, no emit                             |
| `pnpm lint`           | ESLint                                          |
| `pnpm format`         | Prettier                                        |
| `pnpm check:messages` | Portuguese and English texts have the same keys |
| `pnpm check:api`      | API helpers + safe live API calls (no sign-in)  |

## Real sign-in (API)

Sign-in uses the real ride-sharing API (`../ride_sharing/api_plan.md`,
contract `../Auth.md`). Every other screen still shows sample data.

- The browser never talks to the API and never sees a token: our Next.js server (proxy, server
  actions) calls it and keeps the tokens in httpOnly cookies (`ride-fleet-at`, `ride-fleet-rt`).
  The proxy refreshes the access token before it runs out. Code: `src/lib/api/`.
- Optional settings (see `.env.example`): `RIDE_API_URL` (default the live API) and
  `NEXT_PUBLIC_AUTH_SOURCE` — `api` (default) or `demo` for the sample accounts below.

What's real: login (with "Keep me signed in for 30 days"), signup with the e-mailed 6-digit code,
sign-out, idle sign-out, and the account state (pending / submitted / approved / rejected / blocked)
that decides which pages open. A real account is shown the sample fleet of its state, with a
"Sample data" badge. Hidden until the API has them: forgot / reset / change password, the device limit.

**Switching mode.** `NEXT_PUBLIC_AUTH_SOURCE` is read at build time: set it, then `pnpm build` (or restart
`pnpm dev`). In `demo` mode nothing calls the API and the prototype behaves as before.

**Testing sign-in.** `pnpm check:api` (offline checks + a few live, no login). End-to-end:
`pnpm build`, then `pnpm test:e2e` — it starts its own servers:

- `stub-api` project: `e2e/stub-api.mjs` plays the API being down, slow (the panel gives up after
  15 s), rate limited, or failing to refresh, plus two tabs signing out. No account needed.
- `real-api` project: one real login against the live API — `FLEET_EMAIL` and `FLEET_PASSWORD` in the environment
  (never in a file); skipped without them. The API allows 10 logins per account and 20 per IP per
  15 minutes, so don't loop it.

**Known limits** (open questions in `api_plan.md` §F): approved / rejected / blocked status names are assumed (Q3); all visitors' logins count against the
server's IP until the backend trusts `X-Forwarded-For` (Q8).

## Demo access

Added with the login screen (phase P5): one demo account per account state (in onboarding, under
review, rejected, approved, blocked).

## Deploy on Vercel

1. Push this folder to a GitHub repository (it has its own git repository).
2. In Vercel: **Add New → Project → Import** the repository.
3. Framework preset: **Next.js** (auto-detected). Root directory: the folder containing this
   `package.json`. Leave build/install commands and environment variables empty.
4. **Deploy.**

No `vercel.json` or environment variables are needed. pnpm install-script decisions are recorded
in `pnpm-workspace.yaml`, so the install does not stop on Vercel.

## Tech

Next.js 16 (App Router) · React 19 · TypeScript 5.9 (strict) · Tailwind CSS 4 · shadcn/ui (Radix) ·
TanStack Query/Table/Virtual · nuqs · next-intl (PT/EN) · React Hook Form + Zod · Recharts ·
MapLibre · Faker (pt_PT). Same exact versions as the ride admin; see `../fleet_plan.md` §B–§G.
