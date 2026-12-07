// Google PageSpeed Insights (Lighthouse performance score) for mobile and desktop.
// Runs only when the Analytics tab is opened, and caches results for an hour per URL.

const PSI_ENDPOINT = 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed';
const PSI_TTL_MS = 60 * 60 * 1000;
const PSI_KEY_HELP_URL = 'https://developers.google.com/speed/docs/insights/v5/get-started#APIKey';

async function getPageSpeedKey() {
  return (await chrome.storage.local.get('psiApiKey')).psiApiKey || '';
}

async function setPageSpeedKey(key) {
  if (key) await chrome.storage.local.set({ psiApiKey: key });
  else await chrome.storage.local.remove('psiApiKey');
}

function pageSpeedReportUrl(url, strategy) {
  return `https://pagespeed.web.dev/analysis?url=${encodeURIComponent(url)}&form_factor=${strategy}`;
}

/** PageSpeed cannot reach private or local addresses. */
function isPublicUrl(url) {
  try {
    const { protocol, hostname } = new URL(url);
    if (protocol !== 'http:' && protocol !== 'https:') return false;
    if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local') ||
        hostname.endsWith('.test') || hostname.endsWith('.internal') || hostname === '[::1]') return false;
    if (/^(127|10|0)\.|^192\.168\.|^169\.254\.|^172\.(1[6-9]|2\d|3[01])\./.test(hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

async function prunePageSpeedCache() {
  const all = await chrome.storage.local.get(null);
  const stale = Object.keys(all).filter((k) => k.startsWith('psi:') && Date.now() - (all[k]?.time || 0) > PSI_TTL_MS);
  if (stale.length) await chrome.storage.local.remove(stale);
}

async function getPageSpeed(url, strategy, { force = false } = {}) {
  const pageUrl = url.split('#')[0];
  const cacheKey = `psi:${strategy}:${pageUrl}`;
  if (!force) {
    const cached = (await chrome.storage.local.get(cacheKey))[cacheKey];
    if (cached && Date.now() - cached.time < PSI_TTL_MS) return cached.data;
  }

  const api = new URL(PSI_ENDPOINT);
  api.searchParams.set('url', pageUrl);
  api.searchParams.set('strategy', strategy);
  api.searchParams.set('category', 'performance');
  const key = await getPageSpeedKey();
  if (key) api.searchParams.set('key', key);

  const res = await fetch(api, { signal: AbortSignal.timeout(120000) });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.lighthouseResult) {
    const apiMessage = json?.error?.message?.split('\n')[0] || '';
    let error;
    if (res.status === 429) {
      error = new Error(key ? 'Your API key has run out of quota for today' : 'Google’s shared quota is used up; add your own API key below');
      error.code = 'quota';
    } else if (/api key/i.test(apiMessage)) {
      error = new Error('The PageSpeed API key is not valid');
      error.code = 'badkey';
    } else {
      error = new Error(apiMessage || `PageSpeed request failed (HTTP ${res.status})`);
    }
    throw error;
  }

  const lh = json.lighthouseResult;
  const audit = (id) => lh.audits?.[id]?.displayValue || null;
  const data = {
    score: Math.round((lh.categories?.performance?.score ?? 0) * 100),
    metrics: {
      LCP: audit('largest-contentful-paint'),
      CLS: audit('cumulative-layout-shift'),
      TBT: audit('total-blocking-time'),
      FCP: audit('first-contentful-paint'),
    },
  };
  await chrome.storage.local.set({ [cacheKey]: { time: Date.now(), data } });
  prunePageSpeedCache().catch(() => {});
  return data;
}
