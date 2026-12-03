# HypeStream v2

A streaming PWA built around the architecture patterns recovered from a live
streaming front end, rebuilt on a legitimate catalogue (TMDB) and public test
streams.

The point of v2 is not a new skin. It is a different contract between client,
BFF and media edge:

| Concept | What it replaces | Where it lives |
| --- | --- | --- |
| One BFF prefix, no scattered origins | per-feature fetch calls | `src/api/client.ts`, `server/bff.mjs` |
| Anonymous client token that upgrades to a bearer | a login wall before browsing | `src/api/client.ts`, `server/bff.mjs` |
| Per-source signed play header | a blanket `Referer` check | `server/signing.mjs`, `src/player/HypePlayer.tsx` |
| Dual engine (hls + dash) chosen by a runtime probe | one hardcoded player | `src/lib/capabilities.ts`, `src/player/HypePlayer.tsx` |
| Locale-prefixed routing with `X-Request-Lang` | a client-side string table only | `src/i18n/`, `src/App.tsx` |
| Source fallback queue | a single retry | `src/pages/Watch.tsx` |
| Workbox PWA with artwork caching | no offline shell | `vite.config.ts` |

## Quickstart

```bash
npm install
cp .env.example .env      # add TMDB_API_KEY (v4 token or v3 key)
npm run dev               # BFF on :8787, app on :5173
```

`npm run build` typechecks and produces a Workbox-prefixed bundle in `dist/`.

## Deploying

The API is a Node service, so a static-only host will 404 every `/api/v2/*` call.
This repo ships a Vercel function at `api/v2/[...path].js` that mounts the exact
same Express app `npm run dev:api` runs locally, plus `vercel.json` for the SPA
fallback.

1. Import the repo on Vercel. The Vite preset and the function are detected.
2. Add `TMDB_API_KEY` under Project Settings > Environment Variables.
3. Redeploy.

Check the deployment with `GET /api/v2/health`. It returns
`{"ok":true,"tmdb":true,...}` when the key is live, and the catalogue endpoints
answer `503 catalogue_not_configured` with an actionable message when it is not.

## How playback is gated

1. `GET /api/v2/subject/:type/:id/play` returns sources. Each one carries
   `url`, `signHeaderKey` and `signCookie`.
2. The URL is signed and expiring: `HMAC(sourceId|upstream|exp)`. Change a byte
   and the edge answers 403.
3. The player attaches `signCookie` as the `signHeaderKey` header on every media
   request (`hls.js` `xhrSetup`, `dash.js` `RequestModifier`). The credential
   never appears in a query string.
4. The edge verifies the signature **and** the header. The cookie is scoped to
   the source rather than one URI, so the manifest and every segment share it,
   and it rotates on a ten minute window with one window of grace.

Proven end to end in the sandbox: master playlist, child playlist and a 1.9 MB
segment all return 200 with the header, and 403 without it or with a tampered
signature.

## Notes and honest limits

- Streams are public test assets (Mux HLS, Akamai DASH). The catalogue is TMDB.
  No third-party content or catalogue data is bundled here.
- HLS is fully proxied, so the signed header covers manifests and segments. DASH
  is gated at the manifest only; segments resolve to the origin CDN.
- Native HLS (Safari, iOS) cannot carry a custom header, so that path is flagged
  as a fallback rather than silently played unprotected.
- `PLAY_SIGNING_SECRET` is a dev default. Set a real one before deploying.

See `docs/REVERSE-ENGINEERING.md` for what the reference implementation actually
does, and `docs/ARCHITECTURE.md` for how each concept maps to this codebase.
