# SubGuard

SubGuard stops UK subcontractors from losing money to missed contract deadlines.

- **TimeBar Guard** logs site instructions and compensation events, counts down to notice deadlines (for example the NEC4 ECS 7-week time-bar) and drafts the notice.
- **PayGuard** works out the payment timeline under the Construction Act / Scheme, JCT DB Sub-Contract 2016 or NEC4 ECS: due date, payment notice, pay less notice and final date. It flags missing notices and drafts s110B default notices and s112 suspension notices.

Contract forms at launch: NEC4 ECS, JCT Design and Build Sub-Contract 2016, Scheme for Construction Contracts (England and Wales).

> SubGuard calculates dates and drafts notices. It is not legal advice. Every period can be edited per project, and rules marked "Check contract" must be confirmed against the signed subcontract.

## Run it locally (Windows PowerShell)

```powershell
npm install
npm test
npm run dev
```

Open http://localhost:5173. With no Supabase keys set, the app runs in **demo mode** and keeps data in your browser only.

## Go live with Supabase

1. Create a Supabase project.
2. In the SQL editor, run `supabase/migrations/0001_init.sql` (or `supabase db push` with the Supabase CLI).
3. In Authentication > URL configuration, add your local and Vercel URLs as redirect URLs (email magic links).
4. Copy `.env.example` to `.env.local` and fill in the values from Project Settings > API:

```powershell
Copy-Item .env.example .env.local
notepad .env.local
npm run dev
```

## Deploy to Vercel

```powershell
npm i -g vercel
vercel
vercel env add VITE_SUPABASE_URL
vercel env add VITE_SUPABASE_ANON_KEY
vercel --prod
```

`vercel.json` already handles client-side routes and basic security headers.

## How it is built

| Part | Where | Notes |
| --- | --- | --- |
| Rules engine | `src/engine/` | Pure TypeScript, no UI or database code. 34 unit tests in `engine.test.ts` |
| Day counting | `src/engine/dates.ts`, `holidays.ts` | s116: the period starts the day after; Christmas Day, Good Friday and E&W bank holidays are not counted. Holiday list covers 2021 to 2029: **update it every year** from gov.uk |
| Contract defaults | `src/engine/rules.ts` | Each rule has a source and a confidence: Verified, Check contract, Good practice, Your contract |
| Notices | `src/engine/notices.ts` | Plain-text drafts with facts filled in |
| Calendar export | `src/engine/ics.ts` | All-day events with a 2-day reminder |
| Storage | `src/lib/` | One `Repo` interface; `localRepo` (demo) and `supabaseRepo` (live) |
| Database | `supabase/migrations/0001_init.sql` | Row-level security by organisation, project/org consistency triggers, append-only audit log, no deletes from the app |

Design rule: where a period is uncertain, the engine uses the **earliest plausible deadline** for the user's own notices. It never uses a later one.

## Before launch

- [ ] Construction solicitor signs off the rules table (`rules.ts`), especially every rule marked `verify`.
- [ ] Email alerts (Supabase scheduled Edge Function reading the same engine).
- [ ] Terms of use: a calculation and drafting tool, not legal advice.
