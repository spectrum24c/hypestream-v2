# What the reference implementation actually does

Target: `https://themoviebox.xyz/` (a Nuxt SSR streaming front end).
Method: REA `analyze-javascript-application` over the shipped client bundle.
Scope: static client architecture only. No catalogue extraction, no DRM work.

Capture facts: 122 chunks, 4.46 MB, 1.09M AST nodes, 24,773 findings, 338 route
patterns (336 page routes). Evidence sealed as
`ev_af8079a490d2d63251d027815dc27ef23a67b988fdfa92e2871fc142e1341e6f`.

## Transport

CloudFront in front of `istio-envoy`, `x-powered-by: Nuxt`, static assets on
`h5-static.aoneroom.com`. The document is 1.7 MB of SSR HTML carrying a
`window.__NUXT__` payload with `subjectId`, `detailPath`, `cover`, `releaseDate`,
`duration`, `subtitles` and `dub` already resolved, so the first paint does not
wait on an XHR.

## API surface

One prefix, one wrapper, 33 distinct endpoints:

```
/wefeed-h5api-bff/{home,detail,filter,subject/*,staff/*,ranking-list/*,feature/flags,...}
```

Base URL selection is origin-based:

```js
/(localhost|10\.|h5-test)/i.test(location.origin)
  ? 'https://h5-api-test.aoneroom.com'
  : 'https://h5-api.aoneroom.com'
```

Every request carries:

```js
{
  Accept: 'application/json',
  'content-type': 'application/json',
  'X-Client-Info': JSON.stringify({ timezone }),
  Authorization: token ? `Bearer ${token}` : '',
  'X-Request-Lang': lang || 'en',
  ...(token ? {} : { 'X-Client-Token': deviceToken })
}
```

and the wrapper adopts a session from the response:

```js
const user = res.headers.get('x-user');
if (user) token = JSON.parse(user).token;
```

That is the whole auth bootstrap: an anonymous device token today, a bearer
session the moment the server decides to hand one out. No login screen is
required to reach the catalogue.

## Detail payload

`/detail?detailPath=<path>` and `/subject/detail-rec?subjectId=&page=&perPage=12`
drive the title page; `/subject/play?subjectId=` drives playback. The play
response feeds a single state object whose fields give away the whole contract:

```
url, cookieUrl, getSubUrl, subtitle, duration, progress
limited, limitedCode, shareUnlocked, dailyLimitPreviewSeconds, freeNum: 4
playbackType, playbackSourceMode, sourceId, currentSource, format, resolutions
dashReady, dashPlayerSwitchOn, dashRuntimeSupport, dashRuntimeTrackPayload
supportHevc, isSafari, videoCodec, mp4DisabledCodecs
fallbackQueue, fallbackIndex
epList, curSe, curEp
```

Reading that as behaviour:

- Free tier is a preview window (`dailyLimitPreviewSeconds`) with a share gate
  (`shareUnlocked`, `share-unlock`, `qrcode-unlock` endpoints).
- `fallbackQueue` / `fallbackIndex` is an ordered source list, advanced on
  failure rather than retried in place.
- Playback is engine-agnostic by design: `playbackType` starts with `dash` or is
  `hls`, and `dashPlayerSwitchOn` decides at runtime.

## Signed playback handoff

Sources come back with a per-resource credential pair:

```js
{
  signCookie: '...',
  signHeaderKey: 'x-...',
}
```

and the client folds it into a request-level header map, adding the page origin
as `Referer`:

```js
{
  ...source,
  playHeader: {
    [source.signHeaderKey]: source.signCookie,
    Referer: locationOrigin
  }
}
```

So the CDN gate is a header on the media request, not a token in the URL. This
is the single most reusable idea in the build, and v2 implements it in
`server/signing.mjs` + `src/player/HypePlayer.tsx`.

## Engine selection

Before choosing an engine the client builds a capability record:

```
mse, dashH264, dashH265, dashAV1, dashAudio,
{ h264 | h265 | av1 | audio }: {
  typeSupported, decodable, smooth, powerEfficient, contentType
}
```

`typeSupported` comes from `MediaSource.isTypeSupported`, the other three from
`navigator.mediaCapabilities.decodingInfo`. Playback then picks DASH or HLS from
that record plus `isSafari`, and keeps `mp4DisabledCodecs` to exclude sources the
runtime has already refused. v2 reproduces this in `src/lib/capabilities.ts`.

## Routing and locale

Locale is a real path prefix (`/ur/`, `/id/`, ...) across seven locales
(`en, ar, fr, id, hi, ur, fil`), with a router guard that re-issues the path with
the detected locale. `X-Request-Lang` carries the same value to the API.

## What v2 keeps, and what it drops

Kept: single-prefix BFF, anonymous-to-bearer handoff, per-source signed header,
runtime engine selection with a fallback queue, locale prefixes, feature flags.

Dropped: the preview/share-unlock gate, ad and game injection, the multi-domain
mirror network, and anything touching content it does not license.
