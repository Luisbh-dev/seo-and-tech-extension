// SEO analysis: turns the raw page/network data into checks, scores and recommendations.

const LENGTH_RULES = {
  // The ideal range scores 100. Shorter text scales down proportionally; every
  // character above the range costs `k` points (search engines truncate it).
  title: { idealMin: 50, idealMax: 60, okMin: 50, okMax: 60, warnMin: 30, warnMax: 70, k: 3 },
  meta: { idealMin: 120, idealMax: 160, okMin: 70, okMax: 160, warnMin: 50, warnMax: 200, k: 1.5 },
};

function lengthCheck(length, rule) {
  if (!length) return { length: 0, score: 0, status: 'bad' };
  let score = 100;
  if (length < rule.idealMin) score = (100 * length) / rule.idealMin;
  else if (length > rule.idealMax) score = 100 - (length - rule.idealMax) * rule.k;
  score = Math.max(0, Math.round(score));
  let status = 'bad';
  if (length >= rule.okMin && length <= rule.okMax) status = 'good';
  else if (length >= rule.warnMin && length <= rule.warnMax) status = 'warn';
  return { length, score, status };
}

function normalizeUrl(u) {
  try {
    const x = new URL(u);
    x.hash = '';
    return x.origin + x.pathname.replace(/\/+$/, '') + x.search;
  } catch {
    return u;
  }
}

function canonicalStatus(page) {
  if (!page.canonical) return { status: 'missing', href: null };
  return { status: normalizeUrl(page.canonical) === normalizeUrl(page.url) ? 'self' : 'other', href: page.canonical };
}

/**
 * Splits robots.txt into user-agent groups. Besides Allow/Disallow it keeps the AI usage
 * lines: Cloudflare's `Content-Signal` and the IETF AIPREF `Content-Usage` (with its
 * optional path). Lines before the first User-agent go to `global`.
 */
function parseRobots(text) {
  const groups = [];
  const global = { signals: [], usage: [] };
  let current = null;
  let lastWasAgent = false;
  for (const raw of (text || '').split(/\r?\n/)) {
    const lineText = raw.replace(/#.*/, '').trim();
    const m = lineText.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const field = m[1].toLowerCase();
    const value = m[2].trim();
    if (field === 'user-agent') {
      if (!current || !lastWasAgent) { current = { agents: [], rules: [], signals: [], usage: [] }; groups.push(current); }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    const target = current || global;
    if ((field === 'allow' || field === 'disallow') && value && current) {
      current.rules.push({ allow: field === 'allow', path: value });
    } else if (field === 'content-signal' && value) {
      target.signals.push(value);
    } else if (field === 'content-usage' && value) {
      const pm = value.match(/^(\/\S*)\s+(.*)$/);
      target.usage.push(pm ? { path: pm[1], prefs: pm[2] } : { path: '', prefs: value });
    }
  }
  return { groups, global };
}

/** Does `path` match a robots.txt path pattern (`*` and `$` supported)? */
function robotsPathMatches(pattern, path) {
  const anchored = pattern.endsWith('$');
  const body = (anchored ? pattern.slice(0, -1) : pattern).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  try { return new RegExp(`^${body}${anchored ? '$' : ''}`).test(path); } catch { return false; }
}

/** The groups that apply to a crawler: the ones naming it, else the `*` groups (RFC 9309). */
function robotsGroupsFor(robots, agent) {
  const name = agent.toLowerCase();
  const specific = robots.groups.filter((g) => g.agents.includes(name));
  if (specific.length) return { groups: specific, matched: agent };
  const any = robots.groups.filter((g) => g.agents.includes('*'));
  return { groups: any, matched: any.length ? '*' : null };
}

/** Is `path` disallowed for `agent`? Longest match wins, Allow wins ties. */
function robotsVerdict(robots, path, agent) {
  const { groups, matched } = robotsGroupsFor(robots, agent);
  let best = null;
  for (const r of groups.flatMap((g) => g.rules)) {
    if (!robotsPathMatches(r.path, path)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
  }
  return {
    blocked: !!best && !best.allow,
    rule: best ? `${best.allow ? 'Allow' : 'Disallow'}: ${best.path}` : null,
    matched,
  };
}

/** Does robots.txt disallow `path` for Googlebot (or `*`)? */
function robotsBlocks(text, path) {
  return robotsVerdict(parseRobots(text), path, 'googlebot').blocked;
}

function checkIndexability(page, net, canonical) {
  const reasons = [];
  const robotsMeta = [page.metaRobots, page.metaGooglebot].filter(Boolean).join(', ');
  if (/\b(noindex|none)\b/i.test(robotsMeta)) reasons.push(`Meta robots: ${robotsMeta}`);
  const xRobots = net?.document?.headers?.['x-robots-tag'];
  if (xRobots && /\b(noindex|none)\b/i.test(xRobots)) reasons.push(`X-Robots-Tag: ${xRobots}`);
  const status = net?.document?.status;
  if (status && (status < 200 || status >= 300)) reasons.push(`HTTP status ${status}`);
  if (net?.robots?.exists && robotsBlocks(net.robots.text, page.path)) reasons.push('Blocked by robots.txt');
  if (canonical.status === 'other') reasons.push('Canonical points to another URL');

  const checks = [
    'Meta robots / X-Robots-Tag: no noindex',
    status ? `HTTP status: ${status}` : 'HTTP status: unknown',
    `robots.txt: ${net?.robots?.exists ? 'checked' : 'not found'}`,
    `Canonical: ${canonical.status === 'other' ? 'other URL' : canonical.status === 'self' ? 'self' : 'missing'}`,
  ];
  return { indexable: reasons.length === 0, reasons, checks };
}

function analyzeSEO(page, net) {
  const title = { text: page.title.trim(), ...lengthCheck(page.title.trim().length, LENGTH_RULES.title) };
  const metaText = (page.metaDescription || '').trim();
  const meta = { text: metaText, ...lengthCheck(metaText.length, LENGTH_RULES.meta) };
  const canonical = canonicalStatus(page);
  const indexability = checkIndexability(page, net, canonical);
  const robots = { exists: !!net?.robots?.exists, url: net?.robots?.url || `${page.origin}/robots.txt` };
  const sitemap = {
    exists: !!net?.sitemap?.exists,
    url: net?.sitemap?.url || `${page.origin}/sitemap.xml`,
    declared: !!net?.sitemap?.declared,
    verified: !!net?.sitemap?.verified,
  };
  const openGraph = { present: page.openGraph.count > 0, ...page.openGraph };
  const jsonLd = { present: page.jsonLd.count > 0, ...page.jsonLd };

  const result = {
    url: page.url, title, meta, canonical, indexability, robots, sitemap, openGraph, jsonLd,
    owl: page.owl, headings: page.headings, images: page.images, links: page.links,
    wordCount: page.wordCount, lang: page.lang, viewport: page.viewport,
    twitterCard: { present: !!page.twitterCard, type: page.twitterCardType || null },
    hreflang: Array.isArray(page.hreflang) ? page.hreflang : [],
  };
  result.score = calculateSEOScore(result);
  result.recommendations = generateSEORecommendations(result);
  return result;
}

function calculateSEOScore(r) {
  const tiered = (status, full, partial) => (status === 'good' ? full : status === 'warn' ? partial : 0);
  let score = 0;
  score += tiered(r.title.status, 15, 8);
  score += tiered(r.meta.status, 15, 8);
  score += r.headings.h1 === 1 ? 10 : r.headings.h1 > 1 ? 5 : 0;
  score += r.images.total ? Math.round(10 * (1 - r.images.withoutAlt / r.images.total)) : 10;
  score += r.canonical.status !== 'missing' ? 10 : 0;
  score += r.indexability.indexable ? 10 : 0;
  score += r.sitemap.exists ? 10 : 0;
  score += r.robots.exists ? 5 : 0;
  score += r.openGraph.present ? 5 : 0;
  score += r.jsonLd.present ? 10 : 0;
  return Math.max(0, Math.min(100, score));
}

function generateSEORecommendations(r) {
  const recs = [];
  if (!r.title.length) recs.push('Add a <title> to the page.');
  else if (r.title.status !== 'good') recs.push(`The title has ${r.title.length} characters; aim for 50–60.`);
  if (!r.meta.length) recs.push('Add a meta description.');
  else if (r.meta.status !== 'good') recs.push(`The meta description has ${r.meta.length} characters; aim for 120–160.`);
  if (r.headings.h1 === 0) recs.push('Add one H1 heading.');
  else if (r.headings.h1 > 1) recs.push(`There are ${r.headings.h1} H1 headings; use a single H1.`);
  if (r.images.withoutAlt > 0) recs.push(`Add alt text to the ${r.images.withoutAlt} image${r.images.withoutAlt === 1 ? '' : 's'} missing it.`);
  if (!r.indexability.indexable) recs.push(`The page is not indexable: ${r.indexability.reasons.join('; ')}.`);
  if (r.canonical.status === 'missing') recs.push('Add a canonical tag.');
  if (!r.sitemap.exists) recs.push('Publish a sitemap.xml and reference it from robots.txt.');
  else if (!r.sitemap.declared) recs.push('Reference the sitemap from robots.txt.');
  if (!r.robots.exists) recs.push('Add a robots.txt file.');
  if (!r.openGraph.present) recs.push('Add Open Graph tags for better social sharing.');
  if (!r.jsonLd.present) recs.push('Add JSON-LD structured data.');
  if (!r.lang) recs.push('Declare the page language with <html lang="…">.');
  if (!r.viewport) recs.push('Add a viewport meta tag for mobile devices.');
  return recs;
}
