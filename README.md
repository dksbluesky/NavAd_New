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

The exact METAR route from `pocket-metar/app.js`: `https://aviationweather.gov/api/data/metar?ids={ICAO}&format=json&hours=2`, then the same URL through `https://corsproxy.io/?{encoded_url}`, then through `https://api.allorigins.win/raw?url={encoded_url}`, then `https://metar.vatsim.net/metar.php?id={ICAO}`. VATSIM provides METAR only. TAF tries the AviationWeather TAF endpoint through those two proxies, NOAA tgftp plain text directly and through the same proxies, then both sources through the no-key public `proxy.cors.dev` service. Each route has a four-second timeout and one retry. The UI shows the TAF issue time and serving source. API requests are never cached.

## Holding discrepancy

The old `holding-pattern-entry/index.html` classifier takes a radial from the fix and, after converting to an arrival heading toward the fix, swaps Parallel and Teardrop versus the specified six cases. This app implements the requested sector ranges directly and re-derives boundary markers, buffer pairs, and entry paths. The old repository was not changed.
