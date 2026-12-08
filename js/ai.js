// AI readiness: can AI search engines and agents reach and read the page, and what does
// the site say about AI use of its content? Raw data comes from collectPageData,
// collectNetworkData (robots.txt, headers) and collectAiData.

// Crawlers that honour robots.txt, from the vendors' own documentation.
const AI_CRAWLERS = [
  {
    company: 'OpenAI', icon: 'openai', bots: [
      { token: 'GPTBot', purpose: 'training', about: 'Collects content to train OpenAI’s models.' },
      { token: 'OAI-SearchBot', purpose: 'search', about: 'Indexes pages so ChatGPT search can show and link them.' },
      { token: 'ChatGPT-User', purpose: 'user', about: 'Visits a page when a ChatGPT user asks for it. OpenAI says robots.txt may not apply.' },
    ],
  },
  {
    company: 'Anthropic', icon: 'anthropic', bots: [
      { token: 'ClaudeBot', purpose: 'training', about: 'Collects content to train Claude.' },
      { token: 'Claude-SearchBot', purpose: 'search', about: 'Indexes pages to improve the search results in Claude.' },
      { token: 'Claude-User', purpose: 'user', about: 'Visits a page when a Claude user asks for it.' },
    ],
  },
  {
    company: 'Google', icon: 'google', bots: [
      { token: 'Google-Extended', purpose: 'training', about: 'Decides whether Gemini may use the content for training and grounding. AI Overviews follow Googlebot instead.' },
    ],
  },
  {
    company: 'Perplexity', icon: 'perplexity', bots: [
      { token: 'PerplexityBot', purpose: 'search', about: 'Indexes pages so Perplexity can cite them in its answers.' },
      { token: 'Perplexity-User', purpose: 'user', about: 'Visits a page when a Perplexity user asks for it. Perplexity says it generally ignores robots.txt.' },
    ],
  },
  {
    company: 'Apple', icon: 'apple', bots: [
      { token: 'Applebot-Extended', purpose: 'training', about: 'Decides whether Apple may train its models on content crawled by Applebot.' },
    ],
  },
  {
    company: 'Meta', icon: 'meta', bots: [
      { token: 'Meta-ExternalAgent', purpose: 'training', about: 'Collects content to train Meta’s AI models.' },
      { token: 'Meta-ExternalFetcher', purpose: 'user', about: 'Visits a page when a Meta AI user asks for it.' },
    ],
  },
  {
    company: 'Amazon', icon: 'amazon', bots: [
      { token: 'Amazonbot', purpose: 'training', about: 'Improves Amazon’s products and services, and may be used to train its AI models.' },
    ],
  },
  {
    company: 'Mistral AI', icon: 'mistralai', bots: [
      { token: 'MistralAI-User', purpose: 'user', about: 'Visits a page when a Le Chat user asks for it.' },
    ],
  },
  {
    company: 'DuckDuckGo', icon: 'duckduckgo', bots: [
      { token: 'DuckAssistBot', purpose: 'search', about: 'Fetches pages for the AI-assisted answers in DuckDuckGo.' },
    ],
  },
  {
    company: 'Common Crawl', icon: 'commoncrawl', bots: [
      { token: 'CCBot', purpose: 'training', about: 'Builds the open Common Crawl dataset that many AI models are trained on.' },
    ],
  },
  {
    company: 'ByteDance', icon: 'bytedance', bots: [
      { token: 'Bytespider', purpose: 'training', about: 'ByteDance’s crawler, used to train its AI models.' },
    ],
  },
];

const AI_PURPOSES = { training: 'AI training', search: 'AI search', user: 'User requests' };

// ---------- AI usage preferences ----------

/** `search=yes, ai-train=no` (Content-Signal) or `train-ai=n, search=y` (Content-Usage). */
function parseAiPrefs(text) {
  const out = {};
  for (const part of String(text || '').split(/[,;]/)) {
    const m = part.trim().match(/^([a-z0-9-]+)\s*=\s*"?([a-z0-9]+)"?/i);
    if (m) out[m[1].toLowerCase()] = m[2].toLowerCase();
  }
  return out;
}

const yesNo = (v) => (v === 'yes' || v === 'y' ? 'yes' : v === 'no' || v === 'n' ? 'no' : null);

/**
 * What the site declares about AI training, AI answers and search. The most specific
 * source wins: the page's Content-Usage header, then robots.txt Content-Usage, then
 * robots.txt Content-Signal, then TDM reservation and noai for training.
 */
function aiUsagePolicy(page, net, ai, robots) {
  const headers = net?.document?.headers || {};
  const statements = [];

  const headerUsage = headers['content-usage'];
  if (headerUsage) statements.push({ source: `Content-Usage header: ${headerUsage}`, prefs: parseAiPrefs(headerUsage), rank: 4 });

  const { groups } = robotsGroupsFor(robots, '*');
  const usageLines = [...robots.global.usage, ...groups.flatMap((g) => g.usage)]
    .filter((u) => !u.path || robotsPathMatches(u.path, page.path))
    .sort((a, b) => b.path.length - a.path.length);
  if (usageLines[0]) {
    const u = usageLines[0];
    statements.push({ source: `robots.txt Content-Usage: ${u.path ? `${u.path} ` : ''}${u.prefs}`, prefs: parseAiPrefs(u.prefs), rank: 3 });
  }

  // Content-Signal lines for every crawler (Cloudflare puts them under User-agent: *).
  const signals = [...robots.global.signals, ...groups.flatMap((g) => g.signals)];
  const signalGroups = signals.length ? [] : robots.groups.filter((g) => g.signals.length);
  for (const s of signals) statements.push({ source: `robots.txt Content-Signal: ${s}`, prefs: parseAiPrefs(s), rank: 2 });
  for (const g of signalGroups.slice(0, 3)) {
    for (const s of g.signals) statements.push({ source: `robots.txt Content-Signal (${g.agents.join(', ')}): ${s}`, prefs: parseAiPrefs(s), rank: 1 });
  }

  // TDM reservation: 1 reserves text and data mining (so AI training), 0 doesn't.
  const tdm = [
    ['tdm-reservation header', headers['tdm-reservation']],
    ['tdm-reservation meta tag', ai?.meta?.tdmReservation],
    ['/.well-known/tdmrep.json', ai?.tdmrep?.exists ? ai.tdmrep.reservation : null],
  ].find(([, v]) => v != null && /^[01]$/.test(String(v).trim()));
  if (tdm) {
    const value = String(tdm[1]).trim();
    statements.push({ source: `${tdm[0]}: ${value}`, prefs: { 'train-ai': value === '1' ? 'n' : 'y' }, rank: 0 });
  }

  const noai = [page.metaRobots, headers['x-robots-tag']].filter(Boolean).join(', ');
  if (/\bnoai\b|\bnoimageai\b/i.test(noai)) {
    statements.push({ source: `noai directive: ${noai}`, prefs: { 'train-ai': 'n' }, rank: 0 });
  }

  const pick = (keys) => {
    const found = statements
      .map((s) => ({ ...s, value: yesNo(keys.map((k) => s.prefs[k]).find((v) => v != null)) }))
      .filter((s) => s.value)
      .sort((a, b) => b.rank - a.rank);
    return { value: found[0]?.value || null, source: found[0]?.source || null, sources: found.map((f) => f.source) };
  };

  return {
    training: pick(['train-ai', 'ai-train', 'train-genai']),
    answers: pick(['ai-use', 'ai-input']),
    search: pick(['search']),
    declared: statements.length > 0,
    statements: statements.map((s) => s.source),
    tdmPolicy: ai?.meta?.tdmPolicy || ai?.tdmrep?.policy || null,
  };
}

// ---------- llms.txt ----------

/** Checks the llmstxt.org structure: an H1, a > summary and Markdown links under H2 sections. */
function checkLlmsTxt(text) {
  const lines = String(text || '').replace(/^﻿/, '').split(/\r?\n/);
  const first = lines.find((l) => l.trim()) || '';
  const title = /^#\s+\S/.test(first) ? first.replace(/^#\s+/, '').trim() : null;
  const summaryLine = lines.find((l) => /^>\s*\S/.test(l));
  const summary = summaryLine ? summaryLine.replace(/^>\s*/, '').trim() : null;
  const sections = lines.filter((l) => /^##\s+\S/.test(l)).length;
  const links = (String(text || '').match(/\[[^\]\n]+\]\([^)\s]+\)/g) || []).length;
  const issues = [];
  if (!title) issues.push('llms.txt should start with a “# Site name” heading.');
  if (!summary) issues.push('Add a “> one-line summary” under the llms.txt heading.');
  if (!links) issues.push('List your key pages in llms.txt as Markdown links under “##” sections.');
  return {
    title, summary, sections, links, issues,
    status: !title ? 'bad' : links && summary ? 'good' : 'warn',
  };
}

// ---------- Analysis ----------

/**
 * found: robots.txt was read. missing: a 4xx (or an HTML soft 404), so everything is
 * allowed. unreachable: a 5xx, which crawlers treat as "disallow everything" (RFC 9309).
 * unknown: the extension couldn't fetch it (network error, cross-origin redirect).
 */
function robotsState(info) {
  if (!info) return 'unknown';
  if (info.exists) return 'found';
  if (info.status >= 500) return 'unreachable';
  if (info.status) return 'missing';
  return 'unknown';
}

function analyzeAI(page, net, ai, seo) {
  const state = robotsState(net?.robots);
  const robots = parseRobots(state === 'found' ? net.robots.text : '');
  const verdict = (token) => {
    if (state === 'found') return robotsVerdict(robots, page.path, token);
    return { blocked: state === 'unreachable' ? true : state === 'missing' ? false : null, rule: null, matched: null };
  };

  const crawlers = AI_CRAWLERS.map((c) => ({
    ...c,
    bots: c.bots.map((b) => ({ ...b, ...verdict(b.token) })),
  }));
  const allBots = crawlers.flatMap((c) => c.bots);
  const reachBots = allBots.filter((b) => b.purpose === 'search' || b.purpose === 'user');
  const blockedReach = reachBots.filter((b) => b.blocked === true);
  const blockedTraining = allBots.filter((b) => b.purpose === 'training' && b.blocked === true);

  // How much of the rendered text is already in the HTML the server sends.
  const raw = ai?.raw || {};
  const renderedWords = ai?.rendered?.words || 0;
  let content;
  if (!raw.ok) {
    // A refusal or a redirect is what crawlers get too; a network error is ours.
    const refused = !!(raw.status || raw.redirectedTo);
    content = {
      known: false, ratio: null, counts: refused, label: refused ? 'Not readable' : 'Unknown',
      error: raw.redirectedTo ? `A request without cookies is redirected to ${prettyUrl(raw.redirectedTo)}`
        : raw.status ? `The server answered ${raw.status} to a crawler-like request`
          : raw.error ? `Couldn’t fetch the HTML (${raw.error})` : 'Couldn’t fetch the HTML',
    };
  } else if (renderedWords < 20 && raw.words < 20) {
    content = { known: false, ratio: null, counts: false, label: 'Little text', error: 'The page has almost no text to compare' };
  } else {
    const ratio = renderedWords > 0 ? Math.min(1, raw.words / renderedWords) : 1;
    content = {
      known: true, counts: true, ratio, rawWords: raw.words, renderedWords,
      rawH1: raw.h1, renderedH1: ai?.rendered?.h1 || 0,
      neededCookies: !!raw.neededCookies, anonRedirect: raw.anonRedirect || null,
      status: ratio >= 0.7 ? 'good' : ratio >= 0.3 ? 'warn' : 'bad',
    };
  }

  const llms = ai?.llms?.exists
    ? { exists: true, url: ai.llms.url, declared: !!ai.llms.declared, ...checkLlmsTxt(ai.llms.text) }
    : { exists: false, url: ai?.llms?.url || `${page.origin}/llms.txt`, status: 'bad' };
  const llmsFull = { exists: !!ai?.llmsFull?.exists, url: ai?.llmsFull?.url || `${page.origin}/llms-full.txt` };

  const markdown = {
    negotiated: !!ai?.markdown?.negotiated,
    tokens: ai?.markdown?.tokens || null,
    alternate: ai?.meta?.markdownAlternate || null,
  };
  markdown.present = markdown.negotiated || !!markdown.alternate;

  const agents = {
    card: ai?.agentCard?.exists ? { url: ai.agentCard.url, name: ai.agentCard.name } : null,
    nlweb: ai?.meta?.nlweb || null,
  };
  agents.present = !!(agents.card || agents.nlweb);

  const policy = aiUsagePolicy(page, net, ai, robots);

  const result = {
    url: page.url,
    robots: {
      state, status: net?.robots?.status || null, error: net?.robots?.error || null,
      url: net?.robots?.url || `${page.origin}/robots.txt`,
    },
    crawlers, reachTotal: reachBots.length, blockedReach, blockedTraining,
    content, llms, llmsFull, markdown, agents, policy,
    jsonLd: { present: page.jsonLd.count > 0, ...page.jsonLd },
    indexable: seo?.indexability ? !!seo.indexability.indexable : null, // null: the SEO analysis failed
  };
  result.score = calculateAIScore(result);
  result.recommendations = generateAIRecommendations(result);
  return result;
}

/**
 * Points for being reachable and readable by AI search engines and agents, out of 100.
 * Blocking training crawlers is a publisher's choice and doesn't cost points. Checks the
 * extension couldn't run are left out and the rest is scaled to 100.
 */
function calculateAIScore(r) {
  let got = 0;
  let max = 0;
  const add = (points, of, known = true) => {
    if (!known) return;
    got += points;
    max += of;
  };
  add(r.reachTotal ? 25 * (1 - r.blockedReach.length / r.reachTotal) : 25, 25, r.robots.state !== 'unknown');
  add(r.content.known ? 25 * Math.min(1, r.content.ratio / 0.7) : 0, 25, r.content.counts);
  add(r.llms.exists ? { good: 15, warn: 10, bad: 5 }[r.llms.status] : 0, 15);
  add(r.llmsFull.exists ? 5 : 0, 5);
  add(r.jsonLd.present ? 10 : 0, 10);
  add(r.indexable ? 10 : 0, 10, r.indexable !== null);
  add(r.markdown.present ? 5 : 0, 5);
  add(r.policy.declared ? 5 : 0, 5);
  return max ? Math.max(0, Math.min(100, Math.round((100 * got) / max))) : 0;
}

function generateAIRecommendations(r) {
  const recs = [];
  if (r.robots.state === 'unreachable') {
    recs.push(`robots.txt answers ${r.robots.status}. Crawlers treat an unreachable robots.txt as blocking the whole site; make it load or return 404.`);
  } else if (r.blockedReach.length) {
    recs.push(`robots.txt blocks ${r.blockedReach.map((b) => b.token).join(', ')}, so this page can’t show up in those AI answers.`);
  }
  if (r.content.known && r.content.ratio < 0.7) {
    recs.push(`Only ${Math.round(r.content.ratio * 100)}% of the text is in the HTML. AI crawlers that don’t run JavaScript miss the rest; render the main content on the server.`);
  }
  if (r.content.neededCookies) {
    recs.push(r.content.anonRedirect
      ? `Without cookies the page redirects to ${prettyUrl(r.content.anonRedirect)}, so AI crawlers may not be able to read it.`
      : 'The page only loads with cookies, so AI crawlers may not be able to read it.');
  }
  if (!r.content.known && r.content.counts) recs.push(`${r.content.error}, so AI crawlers may not get the page either.`);
  if (!r.llms.exists) recs.push('Publish an /llms.txt that links your key pages in Markdown (see llmstxt.org).');
  else recs.push(...r.llms.issues);
  if (!r.jsonLd.present) recs.push('Add JSON-LD structured data so AI tools can tell what the page is about.');
  if (r.indexable === false) recs.push('The page isn’t indexable, so AI search features built on search indexes won’t show it.');
  if (!r.policy.declared) recs.push('Say how AI may use your content with a Content-Signal line in robots.txt (search, ai-input, ai-train).');
  return recs;
}
