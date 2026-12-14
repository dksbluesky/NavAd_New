// The first usable weather report wins; a single overall deadline covers all routes.
export async function raceWeather(routes, deadlineMs, { signal, fetcher = fetch } = {}) {
  if (signal?.aborted) return { error: 'fetch-failed' };
  const controllers = routes.map(() => new AbortController());
  const abortAll = (except = -1) => controllers.forEach((controller, index) => { if (index !== except) controller.abort(); });
  signal?.addEventListener('abort', abortAll, { once: true });
  let sawEmpty = false;
  let timer;
  const deadline = new Promise(resolve => { timer = setTimeout(() => resolve(null), deadlineMs); });
  const attempts = routes.map(async (route, index) => {
    const response = await fetcher(route.url, { cache: 'no-store', signal: controllers[index].signal });
    if (response.status === 404) { sawEmpty = true; throw Error('no data'); }
    if (!response.ok) throw Error(`HTTP ${response.status}`);
    const data = await route.parse(response);
    if (!data) { sawEmpty = true; throw Error('no data'); }
    return { data: { ...data, source: route.source }, winner: index };
  });
  const result = await Promise.race([Promise.any(attempts).catch(() => null), deadline]);
  clearTimeout(timer);
  abortAll(result?.winner);
  signal?.removeEventListener('abort', abortAll);
  return result?.data || { error: sawEmpty ? 'no-data' : 'fetch-failed' };
}
