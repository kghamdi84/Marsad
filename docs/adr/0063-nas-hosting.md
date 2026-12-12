# ADR 0063: Web app served from Khaled's NAS over Tailscale

- Status: accepted (Khaled's choice on 2026-12-12, hosting consolidation phase 5)
- Date: 2026-12-12

## Context

Marsad merged 140 pull requests between 12 Nov and 2 Dec 2026. Each merge published a production deploy to Netlify at 15 credits, about 2,100 credits, more than the 1,000 a month in the Netlify Personal plan that Khaled is moving to. Khaled already runs Daylight on his Synology NAS behind Tailscale. Given three options (public on the NAS through Tailscale Funnel, Tailscale only, or stay on Netlify and publish weekly), he chose Tailscale only.

## Decision

- The web app is served from the NAS at `https://marsad.tail5515ad.ts.net`, reachable only from devices on Khaled's tailnet. A Tailscale container ends TLS, nginx serves the build with the same headers as `apps/web/public/_headers`, and nothing opens on the home router.
- The workflow "Build for the NAS" (`.github/workflows/nas-dist.yml`) builds `apps/web` on every push to `main` and force-pushes the output to the branch `nas-dist`. A pull container on the NAS checks that branch every 5 minutes and switches to a new build in one step, keeping the last three for rollback. The repository is public, so the NAS needs no GitHub key.
- The build reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from repository Actions variables. Both are browser-safe; secrets never go there.
- `SITE_URL` in `packages/core` is the one address used in email, Telegram and web push links. Supabase Auth's site URL moves to the NAS address; the Netlify address stays in the redirect list and in the `ask` CORS list until that site is retired.
- The Netlify site `marsad-k84` stays as the fallback, with automatic publishing stopped, until the hosting plan's decommission phase.

## Consequences

- Friends (ADR 0040) can no longer open Marsad unless Khaled invites them to his tailnet. Khaled accepted this.
- Web push subscriptions belong to an origin, so each device must turn notifications on again at the new address. Email and Telegram are unaffected.
- If the NAS or its internet link is down, the web app is down. Jobs, email, Telegram and push keep running from GitHub Actions and Supabase.
- Deploy previews on pull requests stop once Netlify is retired; check changes locally with `pnpm --filter @marsad/web preview`.
