# Plainly — AI Health Pre-Consultation & Report Understanding Assistant

Plainly helps users in India understand blood sugar and blood pressure reports, check symptoms safely, and ask questions by voice in **English**, **Hindi**, and **Marathi**.

> **Informational only. Not a substitute for a doctor.**

## Simple Serverless Stack (Supabase + Vercel)

- **Database**: Supabase PostgreSQL (`pgvector` enabled) via Prisma (`DATABASE_URL` + `DIRECT_URL`)
- **Storage**: Supabase Storage (`plainly-reports` private bucket, AES-256-GCM encrypted at rest)
- **Auth**: Supabase Auth (Phone OTP) with `AUTH_PROVIDER=dev` fallback for local testing
- **App & APIs**: Next.js (App Router) PWA deployed directly to **Vercel** (zero Docker, zero Redis)
- **Voice Agent**: ElevenLabs Agents Platform (`@elevenlabs/react` + server-side Signed URLs)
- **Packages**: `@plainly/db`, `@plainly/shared`, `@plainly/normalizer`, `@plainly/rules`, `@plainly/ai`, `@plainly/storage`

## Local Setup

1. Copy environment variables and add your Supabase + API keys:
   ```bash
   cp .env.example .env
   ```
2. Install dependencies and generate Prisma client:
   ```bash
   pnpm install
   ```
3. Run database migrations and seed against Supabase:
   ```bash
   pnpm db:migrate && pnpm db:seed
   ```
4. Start the app:
   ```bash
   pnpm dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Deploy to Vercel

1. Push this repository to GitHub/GitLab/Bitbucket.
2. Import the repository in **Vercel** (root directory = repo root; `vercel.json` handles the monorepo build automatically).
3. Add all environment variables from `.env.example` in **Vercel -> Project Settings -> Environment Variables**.
4. Deploy!

## Verification Commands

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm eval:extraction
pnpm rules:classify --test FASTING_GLUCOSE --value 126
```
