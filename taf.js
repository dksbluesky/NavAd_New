export function parseNoaaTaf(text, icao, now = Date.now()) {
  const lines = text.trim().split(/\r?\n/);
  const stamp = lines[0]?.match(/^(\d{4})\/(\d{2})\/(\d{2})\s+(\d{2}):(\d{2})/);
  if (!stamp) return null;
  const published = Date.UTC(Number(stamp[1]), Number(stamp[2]) - 1, Number(stamp[3]), Number(stamp[4]), Number(stamp[5]));
  if (now - published > 48 * 3600_000 || published - now > 2 * 3600_000) return null;
  const raw = lines.slice(1).join('\n').trim();
  if (!new RegExp(`\\bTAF(?:\\s+(?:AMD|COR))?\\s+${icao}\\b`).test(raw)) return null;
  const issue = raw.match(/\b(\d{2})(\d{2})(\d{2})Z\b/);
  return { raw, issued: issue ? `${issue[1]}日 ${issue[2]}:${issue[3]} UTC` : '時間未知' };
}

const proxyRoutes = target => [
  ['corsproxy.io', `https://corsproxy.io/?${encodeURIComponent(target)}`],
  ['allorigins', `https://api.allorigins.win/raw?url=${encodeURIComponent(target)}`]
];

async function attempt(url, mode, icao, timeout = 4000) {
  for (let retry = 0; retry < 2; retry++) {
    try {
      const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(timeout) });
      if (response.status === 404) return { empty: true };
      if (!response.ok) continue;
      if (mode === 'api') {
        const data = await response.json();
        const record = Array.isArray(data) ? data[0] : null;
        if (record?.rawTAF) {
          if (record.issueTime && Date.now() - Date.parse(record.issueTime) > 48 * 3600_000) return { empty: true };
          return { raw: record.rawTAF, issued: record.issueTime ? `${record.issueTime.slice(0, 16).replace('T',' ')} UTC` : '時間未知' };
        }
        if (Array.isArray(data) && data.length === 0) return { empty: true };
      } else {
        const parsed = parseNoaaTaf(await response.text(), icao);
        if (parsed) return parsed;
        return { empty: true };
      }
    } catch { /* one retry, then next route */ }
  }
  return null;
}

export async function fetchTaf(icao) {
  const api = `https://aviationweather.gov/api/data/taf?ids=${icao}&format=json`;
  const noaa = `https://tgftp.nws.noaa.gov/data/forecasts/taf/stations/${icao}.TXT`;
  let sawEmpty = false;
  const routes = [
    ...proxyRoutes(api).map(([name,url]) => [url, 'api', `AviationWeather · ${name}`]),
    [noaa, 'noaa', 'NOAA tgftp · direct'],
    ...proxyRoutes(noaa).map(([name,url]) => [url, 'noaa', `NOAA tgftp · ${name}`]),
    [`https://proxy.cors.dev/${api}`, 'api', 'AviationWeather · proxy.cors.dev'],
    [`https://proxy.cors.dev/${noaa}`, 'noaa', 'NOAA tgftp · proxy.cors.dev']
  ];
  for (const [url, mode, source] of routes) {
    const result = await attempt(url, mode, icao);
    if (result?.raw) return { ...result, source };
    if (result?.empty) sawEmpty = true;
  }
  return { raw: null, source: null, issued: null, error: sawEmpty ? 'no-taf' : 'fetch-failed' };
}
