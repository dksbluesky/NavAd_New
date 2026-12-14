# NavAd New

Standalone cockpit-style preflight PWA. Open through a local web server or GitHub Pages; no build step is needed. The weather route is live, so a network connection is required for METAR and TAF. The shell and Holding trainer work offline after service-worker installation.

## Run locally

```text
python -m http.server 8000
```

Open `http://localhost:8000/`. Tests: `node --test`.

## Source data and derivation

The three source files were copied from the public `dksbluesky/pilot-s-tools` repository: `database.json`, `runways.csv`, and `navaids.csv`. `database.json` contains 1,590 airports. Regenerate the smaller airport file with `python generate_airports_lite.py`. The generator uses runway endpoint coordinates, elevations, and `le_heading_degT` / `he_heading_degT` only. If an endpoint lacks heading, it is omitted; the UI never infers true heading from a runway designator. The derived file has coordinates for 1,442 airports, elevation for 1,426, and at least one heading for 1,420. Raw data is an older reference cycle, so verify against current charts before flight.

## Weather source

The exact METAR URLs from `pocket-metar/app.js` are used: `https://aviationweather.gov/api/data/metar?ids={ICAO}&format=json&hours=2`, that URL through `https://corsproxy.io/?{encoded_url}`, through `https://api.allorigins.win/raw?url={encoded_url}`, and `https://metar.vatsim.net/metar.php?id={ICAO}`. All four start together; the first valid response wins within an eight-second overall deadline. VATSIM provides METAR only. TAF races the AviationWeather TAF endpoint through those two proxies, NOAA tgftp plain text directly and through the same proxies, then both sources through the no-key public `proxy.cors.dev` service. Its overall deadline is ten seconds. Losing requests are aborted. The UI shows each product's source and age, and saves the last successful reports per airport locally for immediate display on the next visit. API requests are never cached by the service worker.

## Holding discrepancy

The old `holding-pattern-entry/index.html` classifier takes a radial from the fix and, after converting to an arrival heading toward the fix, swaps Parallel and Teardrop versus the specified six cases. This app implements the requested sector ranges directly and re-derives boundary markers, buffer pairs, and entry paths. The old repository was not changed.
