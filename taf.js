import { raceWeather } from './weather-race.js';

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

export async function fetchTaf(icao, signal) {
  const api = `https://aviationweather.gov/api/data/taf?ids=${icao}&format=json`;
  const noaa = `https://tgftp.nws.noaa.gov/data/forecasts/taf/stations/${icao}.TXT`;
  const parseApi = async response => {
    const data = await response.json();
    const record = Array.isArray(data) ? data.find(item => item.icaoId === icao) : null;
    if (!record?.rawTAF || (record.issueTime && Date.now() - Date.parse(record.issueTime) > 48 * 3600_000)) return null;
    return { raw: record.rawTAF, issued: record.issueTime ? `${record.issueTime.slice(0, 16).replace('T', ' ')} UTC` : '時間未知' };
  };
  const parseNoaa = async response => parseNoaaTaf(await response.text(), icao);
  const routes = [
    ...proxyRoutes(api).map(([name,url]) => ({ url, parse: parseApi, source: `AviationWeather · ${name}` })),
    { url: noaa, parse: parseNoaa, source: 'NOAA tgftp · direct' },
    ...proxyRoutes(noaa).map(([name,url]) => ({ url, parse: parseNoaa, source: `NOAA tgftp · ${name}` })),
    { url: `https://proxy.cors.dev/${api}`, parse: parseApi, source: 'AviationWeather · proxy.cors.dev' },
    { url: `https://proxy.cors.dev/${noaa}`, parse: parseNoaa, source: 'NOAA tgftp · proxy.cors.dev' }
  ];
  const result = await raceWeather(routes, 9000, { signal });
  return result.error ? { raw: null, source: null, issued: null, error: result.error === 'no-data' ? 'no-taf' : 'fetch-failed' } : result;
}
