# Architecture

## Layers

```
src/pages/*        screens, no fetch logic of their own
src/api/*          one prefix, one auth ladder, typed endpoints
src/player/*       engine selection and the signed handoff
src/lib/*          capability probe, token persistence
server/bff.mjs     catalogue proxy, session minting, media edge
server/signing.mjs tokens, media signatures, rotating play cookies
```

## Session model

Two tiers, one header channel:

- `X-Client-Token` is minted for anonymous visitors and persisted in
  `localStorage`.
- `Authorization: Bearer` takes over once a member session exists.
- Every response carries `x-user` with the working token, so the client adopts
  a server-issued token without a separate handshake. `access-control-expose-headers`
  is set so the browser can actually read it.

`src/api/client.ts` is the only place that reads or writes either token.

## Playback model

`GET /play` returns an array of sources. The client:

1. filters by feature flag (`dash`),
2. orders by the runtime probe from `src/lib/capabilities.ts`
   (`MediaSource.isTypeSupported` plus `MediaCapabilities.decodingInfo`),
3. mounts `HypePlayer` with the chosen source,
4. on a fatal engine error, advances the fallback queue and remounts.

`HypePlayer` attaches the signed header at the request layer, so it applies to
playlists, keys, init segments and media segments alike.

## Media edge

`GET /api/v2/media/:sourceId`:

- verifies `HMAC(sourceId|u|exp)`,
- verifies the presented play cookie against the current or previous rotation
  window,
- proxies bytes as-is for segments,
- rewrites HLS playlists so every child URI is itself signed,
- rewrites the DASH `<BaseURL>` so segments resolve against the origin CDN.

## i18n

Locales are real URL prefixes (`/fr`, `/ar`, ...), not just a string table. The
active locale is mirrored into `X-Request-Lang` on every request and into
`document.lang` / `document.dir`, so RTL locales work without per-page rules.

## Deliberate omissions

No auth provider, no database, no billing, no watch history. Those are app
concerns, not the contract this repo is demonstrating. The seams are in place:
`src/api/endpoints.ts` is where new surface area should be added.
