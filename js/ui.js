// HTML builders for each panel. Every value that comes from the inspected page goes
// through esc() before it reaches innerHTML.

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const scoreStatus = (score) => (score >= 80 ? 'good' : score >= 50 ? 'warn' : 'bad');
const psiStatus = (score) => (score >= 90 ? 'good' : score >= 50 ? 'warn' : 'bad');
const statusIcon = (ok) => (ok ? ICONS.statusOk : ICONS.statusErr);
const tipAttr = (text) => (text ? ` data-tip="${esc(text)}"` : '');
const openAttrs = (url) => (url && /^https?:\/\//i.test(url) ? ` data-open="${esc(url)}" role="link" tabindex="0"` : '');

function prettyUrl(url) {
  try { return decodeURI(url); } catch { return url; }
}

function gauge(value, status, { loading = false } = {}) {
  const size = 68;
  const stroke = 7;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = loading ? 25 : Math.max(0, Math.min(100, Number(value) || 0));
  const label = loading ? '' : value == null ? '–' : value;
  return `<div class="gauge ${loading ? 'loading' : status}">
    <svg viewBox="0 0 ${size} ${size}" aria-hidden="true">
      <circle class="gauge-track" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}"/>
      <circle class="gauge-value" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}"
        stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${(c * (1 - pct / 100)).toFixed(2)}"
        transform="rotate(-90 ${size / 2} ${size / 2})"/>
    </svg>
    <span class="gauge-label">${esc(label)}</span>
  </div>`;
}

function badge(status, text, help, { helpIcon = true } = {}) {
  return `<span class="badge badge-${status}"${tipAttr(help)}>
    ${status === 'good' ? ICONS.check : ICONS.cross}<span>${esc(text)}</span>
    ${help && helpIcon ? `<span class="badge-help">${ICONS.help}</span>` : ''}
  </span>`;
}

function urlBar(url) {
  const https = /^https:/i.test(url);
  return `<div class="urlbar">
    <span class="urlbar-shield"${tipAttr(https ? 'Served over HTTPS' : 'Not served over HTTPS')}>${https ? ICONS.shieldSecure : ICONS.shieldInsecure}</span>
    <span class="urlbar-url" title="${esc(url)}">${esc(prettyUrl(url))}</span>
    <button type="button" class="btn-retest" data-action="retest">Re-Test!</button>
  </div>`;
}

function renderLoading(text = 'Analyzing page…') {
  return `<div class="state"><div class="spinner" role="status" aria-label="Loading"></div><p>${esc(text)}</p></div>`;
}

function renderMessage(title, detail) {
  return `<div class="state">
    <span class="state-icon">${ICONS.alert}</span>
    <p class="state-title">${esc(title)}</p>
    ${detail ? `<p class="state-detail">${esc(detail)}</p>` : ''}
  </div>`;
}

function renderUnsupported(url) {
  return renderMessage(
    'This page can’t be analyzed',
    url ? `Chrome doesn’t let extensions read ${prettyUrl(url).slice(0, 60)}. Open a website and try again.`
      : 'Open a website and click the extension again.',
  );
}

function renderError(err) {
  return renderMessage('Something went wrong', err?.message || String(err || 'Unknown error'));
}

// ---------- SEO ----------

function renderSEO(r) {
  const status = scoreStatus(r.score);
  const titleHelp = 'Recommended: 50–60 characters';
  const metaHelp = 'Recommended: 120–160 characters';
  const idx = r.indexability;
  const idxHelp = idx.indexable
    ? `Search engines can index this page.\n\n${idx.checks.join('\n')}`
    : `Not indexable:\n• ${idx.reasons.join('\n• ')}`;

  const canonicalBadge = {
    self: badge('good', 'Self Referencing', 'The canonical tag points to this URL.', { helpIcon: false }),
    other: badge('warn', 'Canonicalized', 'The canonical tag points to a different URL, so this page asks not to be indexed itself.', { helpIcon: false }),
    missing: badge('bad', 'Missing', 'No <link rel="canonical"> found.', { helpIcon: false }),
  }[r.canonical.status];

  const ogHelp = r.openGraph.present ? r.openGraph.tags.join('\n') : 'No og: meta tags found';
  const ldHelp = r.jsonLd.present ? `${plural(r.jsonLd.count, 'block')}${r.jsonLd.types.length ? `\nTypes: ${r.jsonLd.types.join(', ')}` : ''}` : 'No JSON-LD found';
  const imagesHelp = `${plural(r.images.total, 'image')} on the page\n${r.images.withoutAlt} without alt attribute\n${r.images.emptyAlt} with empty alt (decorative)`;
  const sitemapHelp = r.sitemap.exists
    ? `${r.sitemap.url}${r.sitemap.declared ? '\nDeclared in robots.txt' : '\nNot declared in robots.txt'}`
    : 'No sitemap found in robots.txt, /sitemap.xml, /sitemap_index.xml or /wp-sitemap.xml';

  return `
    <h2 class="section-title">Overall SEO Score</h2>
    <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${r.score}">
      <div class="progress-fill ${status}" style="width:${r.score}%"></div>
    </div>
    <div class="progress-label">${r.score}/100</div>

    <div class="card">
      <div class="row">
        ${gauge(r.title.score, r.title.status)}
        <div class="row-body">
          <div class="row-title">Title</div>
          <div class="row-text clamp">${r.title.text ? esc(r.title.text) : '<em>Missing</em>'}</div>
        </div>
        ${badge(r.title.status, plural(r.title.length, 'character'), titleHelp, { helpIcon: false })}
      </div>
      <div class="row">
        ${gauge(r.meta.score, r.meta.status)}
        <div class="row-body">
          <div class="row-title">Meta Description</div>
          <div class="row-text clamp">${r.meta.text ? esc(r.meta.text) : '<em>Missing</em>'}</div>
        </div>
        ${badge(r.meta.status, plural(r.meta.length, 'character'), metaHelp, { helpIcon: false })}
      </div>
      <div class="row">
        <div class="row-body">
          <div class="row-title">${ICONS.link}URL</div>
          <div class="row-text indent">${esc(prettyUrl(r.url))}</div>
        </div>
        ${badge(idx.indexable ? 'good' : 'bad', idx.indexable ? 'Indexable' : 'Non-indexable', idxHelp)}
      </div>
      <div class="row">
        <div class="row-body">
          <div class="row-title">${ICONS.canonical}Canonical</div>
          <div class="row-text indent">${r.canonical.href ? esc(prettyUrl(r.canonical.href)) : '<em>Not set</em>'}</div>
        </div>
        ${canonicalBadge}
      </div>
    </div>

    <div class="item"${tipAttr(ogHelp)}><span class="item-icon">${ICONS.openGraph}</span><span class="item-label">Open Graph</span>${statusIcon(r.openGraph.present)}</div>
    <div class="item"${tipAttr(ldHelp)}><span class="item-icon">${ICONS.jsonLd}</span><span class="item-label">JSON/LD</span>${statusIcon(r.jsonLd.present)}</div>
    <div class="item"${tipAttr('OWL / RDF ontology markup')}><span class="item-icon">${ICONS.owl}</span><span class="item-label">OWL</span>${statusIcon(r.owl)}</div>
    <div class="item"${tipAttr(r.twitterCard.present ? `twitter:card = ${r.twitterCard.type || '(not set)'}\nX (Twitter) shows the page as a ${r.twitterCard.type || 'summary'} card.` : 'No twitter: meta tags. X falls back to the Open Graph tags.')}><span class="item-icon">${ICONS.socialCard}</span><span class="item-label">Twitter Card</span>${r.twitterCard.type ? `<span class="chip">${esc(r.twitterCard.type)}</span>` : ''}${statusIcon(r.twitterCard.present)}</div>
    <div class="item"${tipAttr(r.hreflang.length ? `Alternate language versions:\n${r.hreflang.join(', ')}${r.hreflang.some((h) => /^x-default$/i.test(h)) ? '' : '\n\nNo x-default fallback'}` : 'No hreflang tags. Only needed when the page exists in other languages or regions.')}><span class="item-icon">${ICONS.globe}</span><span class="item-label">Hreflang</span><span class="item-value">${r.hreflang.length ? plural(r.hreflang.length, 'language') : 'None'}</span></div>

    <div class="split">
      <div class="split-cell"${r.robots.exists ? openAttrs(r.robots.url) : ''}${tipAttr(r.robots.exists ? `${r.robots.url}\nClick to open` : 'No robots.txt found')}>
        <span class="item-icon">${ICONS.robots}</span><span class="item-label strong">Robot.txt</span>${statusIcon(r.robots.exists)}
      </div>
      <div class="split-cell"${r.sitemap.exists ? openAttrs(r.sitemap.url) : ''}${tipAttr(sitemapHelp + (r.sitemap.exists ? '\nClick to open' : ''))}>
        <span class="item-icon">${ICONS.sitemap}</span><span class="item-label strong">SiteMap</span>${statusIcon(r.sitemap.exists)}
      </div>
    </div>

    <div class="item item-strong"${tipAttr(imagesHelp)}>
      <span class="item-label">Images Without Alt</span>
      <span class="item-value ${r.images.withoutAlt ? 'is-warn' : ''}">${r.images.withoutAlt}</span>
    </div>

    <div class="headings">
      ${['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map((h) => `
        <div class="heading-cell">
          <span class="heading-label">${h.toUpperCase()}</span>
          <span class="heading-value ${h === 'h1' && r.headings.h1 !== 1 ? 'is-warn' : ''}">${r.headings[h]}</span>
        </div>`).join('')}
    </div>

    <div class="item item-strong"${tipAttr(`Links to ${new URL(r.url).hostname}`)}><span class="item-icon">${ICONS.link}</span><span class="item-label">Internal Links</span><span class="item-value">${r.links.internal}</span></div>
    <div class="item item-strong"${tipAttr(`Links to other domains\n${r.links.nofollow} nofollow link${r.links.nofollow === 1 ? '' : 's'} in total`)}><span class="item-icon">${ICONS.link}</span><span class="item-label">External Links</span><span class="item-value">${r.links.external}</span></div>
    <div class="item item-strong"><span class="item-icon">${ICONS.words}</span><span class="item-label">Word Count</span><span class="item-value">${r.wordCount.toLocaleString('en-US')}</span></div>

    <h2 class="section-title">Recommendations</h2>
    ${recsBlock(r.recommendations)}
  `;
}

// ---------- Technologies / CDN ----------

function tile({ name, icon, detected, meta, help }) {
  return `<div class="tile ${detected ? 'is-detected' : ''}"${tipAttr(help)}>
    <span class="tile-logo">${brandIcon(icon)}</span>
    <span class="tile-name">${esc(name)}</span>
    <span class="tile-meta">${esc(meta || '')}</span>
    ${statusIcon(detected)}
  </div>`;
}

function renderTech(result) {
  return result.groups.map((group) => `
    <h2 class="section-title">${esc(group.title)}</h2>
    <div class="grid">
      ${group.items.map((item) => tile({
        ...item,
        meta: item.version,
        help: item.detected ? `${item.name} detected${item.version ? ` (version ${item.version})` : ''}` : `${item.name} not detected`,
      })).join('')}
    </div>`).join('');
}

function renderCDN(result, url) {
  return `${urlBar(url)}
    <div class="grid">
      ${result.providers.map((p) => tile({
        ...p,
        meta: p.provider || (p.servesPage ? 'Serves page' : p.requests ? plural(p.requests, 'asset') : ''),
        help: p.detected ? p.evidence.join('\n') : `${p.name} not detected`,
      })).join('')}
    </div>`;
}

// ---------- Analytics ----------

function psiRow(strategy, entry, url) {
  const label = strategy === 'mobile' ? 'Mobile Pagespeed' : 'Desktop Pagespeed';
  let gaugeHtml;
  let detail;
  if (!entry || entry.loading) {
    gaugeHtml = gauge(null, 'good', { loading: true });
    detail = '<div class="row-note">Running Lighthouse, this can take up to 30 s…</div>';
  } else if (entry.error) {
    gaugeHtml = gauge(null, 'bad');
    detail = `<div class="row-note is-error">${esc(entry.error)}</div>`;
  } else {
    gaugeHtml = gauge(entry.data.score, psiStatus(entry.data.score));
    const metrics = Object.entries(entry.data.metrics).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(' · ');
    detail = metrics ? `<div class="row-note">${esc(metrics)}</div>` : '';
  }
  const report = entry?.data || entry?.error ? openAttrs(pageSpeedReportUrl(url, strategy)) : '';
  return `<div class="row ${report ? 'is-link' : ''}" data-psi="${strategy}"${report}${report ? tipAttr('Open the full report on PageSpeed Insights') : ''}>
    ${gaugeHtml}
    <div class="row-body">
      <div class="row-title">${label}</div>
      <div class="row-text">${esc(prettyUrl(url))}</div>
      ${detail}
    </div>
    ${report ? `<span class="row-external">${ICONS.external}</span>` : ''}
  </div>`;
}

function psiNeedsKey(psi) {
  return [psi.mobile, psi.desktop].some((e) => e?.code === 'quota' || e?.code === 'badkey');
}

function psiKeyForm(psi, hasKey) {
  if (!psiNeedsKey(psi)) return '';
  return `<form class="psi-key" data-form="psi-key">
    <div class="psi-key-text">
      ${hasKey ? 'Paste a different PageSpeed Insights API key.' : 'PageSpeed Insights needs a free Google API key.'}
      <span class="link"${openAttrs(PSI_KEY_HELP_URL)}>Get a key</span>
    </div>
    <div class="psi-key-row">
      <input type="password" name="key" placeholder="Paste your API key" autocomplete="off" spellcheck="false" aria-label="PageSpeed Insights API key" required>
      <button type="submit" class="btn-primary">Save &amp; run</button>
    </div>
  </form>`;
}

function renderAnalytics(result, url, psi, psiHasKey) {
  let tools;
  if (result instanceof Error) tools = `<div class="inline-error">${ICONS.alert}<span>${esc(result.message)}</span></div>`;
  else if (!result) tools = renderLoading('Detecting analytics…');
  else {
    tools = result.tools.map((t) => `
      <div class="item"${tipAttr(t.detected ? `${t.name} detected${t.ids.length ? `\n${t.ids.join('\n')}` : ''}` : `${t.name} not detected`)}>
        <span class="item-icon brand">${brandIcon(t.icon)}</span>
        <span class="item-label">${esc(t.name)}</span>
        ${t.ids.map((id) => `<span class="chip">${esc(id)}</span>`).join('')}
        ${statusIcon(t.detected)}
      </div>`).join('');
  }
  return `${urlBar(url)}
    <div class="stack">${tools}</div>
    <div class="card card-psi">
      ${psiRow('mobile', psi.mobile, url)}
      ${psiRow('desktop', psi.desktop, url)}
    </div>
    <div data-psi-key>${psiKeyForm(psi, psiHasKey)}</div>`;
}

// ---------- AI ----------

const optionalIcon = (ok) => (ok ? ICONS.statusOk : ICONS.statusUnknown);

function chip(status, text, help) {
  const glyph = status === 'ok' ? ICONS.check : status === 'bad' ? ICONS.cross : '';
  return `<span class="chip chip-${status}"${tipAttr(help)}${help ? ' tabindex="0"' : ''}>${glyph}${esc(text)}</span>`;
}

function recsBlock(recs, done = 'Great job, nothing to improve here.') {
  return recs.length
    ? `<ul class="recs">${recs.map((t) => `<li>${ICONS.lightbulb}<span>${esc(t)}</span></li>`).join('')}</ul>`
    : `<div class="recs-empty">${ICONS.check}<span>${esc(done)}</span></div>`;
}

function botHelp(bot, robots) {
  let verdict;
  if (robots.state === 'missing') verdict = 'Allowed: the site has no robots.txt.';
  else if (robots.state === 'unreachable') verdict = `Blocked: robots.txt answers ${robots.status}, which crawlers treat as “disallow everything”.`;
  else if (robots.state === 'unknown') verdict = 'Unknown: the extension couldn’t read robots.txt.';
  else if (bot.rule) verdict = `${bot.blocked ? 'Blocked' : 'Allowed'} for this page by “${bot.rule}”${bot.matched === '*' ? ' (rules for all crawlers)' : ''}.`;
  else if (bot.matched) verdict = `Allowed: no ${bot.matched === '*' ? 'rule for all crawlers' : 'rule for it'} matches this page.`;
  else verdict = 'Allowed: robots.txt has no rules for it.';
  return `${bot.token} · ${AI_PURPOSES[bot.purpose]}\n${bot.about}\n\n${verdict}`;
}

function policyItem(label, pref, help) {
  const value = pref.value === 'yes' ? chip('ok', 'Allowed') : pref.value === 'no' ? chip('warn', 'Not allowed') : chip('muted', 'Not stated');
  const tip = pref.sources.length
    ? `${help}\n\n${pref.sources.join('\n')}`
    : `${help}\n\nThe site doesn’t say. Sites can state it with Content-Signal in robots.txt, the Content-Usage header (IETF draft), TDMRep or noai.`;
  return `<div class="item"${tipAttr(tip)}><span class="item-icon">${ICONS.policy}</span><span class="item-label">${esc(label)}</span>${value}</div>`;
}

function renderAI(r) {
  const status = scoreStatus(r.score);
  const c = r.content;
  const pct = c.known ? Math.round(c.ratio * 100) : null;
  const contentBadge = !c.known
    ? badge(c.counts ? 'bad' : 'warn', c.label, c.error, { helpIcon: false })
    : badge(c.status, { good: 'Server-rendered', warn: 'Partly rendered', bad: 'Needs JavaScript' }[c.status],
      `${c.rawWords.toLocaleString('en-US')} words in the HTML the server sends\n${c.renderedWords.toLocaleString('en-US')} words on the rendered page\nH1 in the HTML: ${c.rawH1 ? 'yes' : 'no'}${c.neededCookies ? '\nThe HTML only loads with cookies' : ''}\n\nMany AI crawlers read the HTML without running JavaScript.`,
      { helpIcon: false });

  const l = r.llms;
  const llmsBadge = !l.exists
    ? badge('bad', 'Missing', 'No llms.txt found at the site root or in a rel="describedby" link.', { helpIcon: false })
    : badge(l.status, { good: 'Valid', warn: 'Incomplete', bad: 'Invalid' }[l.status], l.issues.join('\n') || 'Follows the llmstxt.org format.', { helpIcon: false });
  const llmsHelp = l.exists
    ? `${l.url}${l.declared ? '\nLinked from the page' : ''}\n${plural(l.links, 'link')} in ${plural(l.sections, 'section')}\n\nClick to open`
    : 'llms.txt is a proposed standard (llmstxt.org): a Markdown file that points AI tools to your key pages. Some AI tools and agents read it; Google says it doesn’t use it.';

  const searchBots = r.crawlers.flatMap((x) => x.bots).filter((b) => b.purpose !== 'training');
  const trainingBots = r.crawlers.flatMap((x) => x.bots).filter((b) => b.purpose === 'training');
  const listBots = (bots) => bots.map((b) => `${b.blocked === null ? '?' : b.blocked ? '✕' : '✓'} ${b.token}`).join('\n');
  const botsKnown = r.robots.state !== 'unknown';

  const markdownHelp = r.markdown.present
    ? [r.markdown.negotiated && `The server sends Markdown for Accept: text/markdown${r.markdown.tokens ? ` (${r.markdown.tokens} tokens)` : ''}`,
      r.markdown.alternate && `Markdown version: ${r.markdown.alternate}`].filter(Boolean).join('\n')
    : 'No Markdown version. Some AI agents ask for text/markdown, which is lighter to read than HTML; Cloudflare, for example, can convert pages for them.';
  const agentHelp = r.agents.present
    ? [r.agents.card && `A2A agent card: ${r.agents.card.url}${r.agents.card.name ? ` (${r.agents.card.name})` : ''}`,
      r.agents.nlweb && `NLWeb endpoint: ${r.agents.nlweb}`].filter(Boolean).join('\n')
    : 'No A2A agent card (/.well-known/agent-card.json) or NLWeb endpoint. These are new and few sites have them; they don’t count toward the score.';
  const ldHelp = r.jsonLd.present ? `${plural(r.jsonLd.count, 'block')}${r.jsonLd.types.length ? `\nTypes: ${r.jsonLd.types.join(', ')}` : ''}` : 'No JSON-LD found';

  return `
    <h2 class="section-title">AI Readiness Score</h2>
    <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${r.score}">
      <div class="progress-fill ${status}" style="width:${r.score}%"></div>
    </div>
    <div class="progress-label">${r.score}/100</div>

    <div class="card">
      <div class="row">
        ${gauge(pct, c.known ? c.status : 'bad')}
        <div class="row-body">
          <div class="row-title">Content Without JavaScript</div>
          <div class="row-text">${c.known ? `${pct}% of the page text is in the HTML` : esc(c.error)}</div>
        </div>
        ${contentBadge}
      </div>
      <div class="row ${l.exists ? 'is-link' : ''}"${l.exists ? openAttrs(l.url) : ''}${tipAttr(llmsHelp)}>
        <div class="row-body">
          <div class="row-title">${ICONS.llms}llms.txt</div>
          <div class="row-text indent">${l.exists ? esc(l.title || prettyUrl(l.url)) : '<em>Not found</em>'}</div>
          ${l.exists && l.summary ? `<div class="row-note indent clamp">${esc(l.summary)}</div>` : ''}
        </div>
        ${llmsBadge}
      </div>
    </div>

    <div class="split">
      <div class="split-cell"${r.llmsFull.exists ? openAttrs(r.llmsFull.url) : ''}${tipAttr(r.llmsFull.exists ? `${r.llmsFull.url}\nThe full docs in one Markdown file\nClick to open` : 'No /llms-full.txt (optional: all your docs in one Markdown file)')}>
        <span class="item-icon">${ICONS.llms}</span><span class="item-label strong">llms-full.txt</span>${optionalIcon(r.llmsFull.exists)}
      </div>
      <div class="split-cell"${tipAttr(markdownHelp)}>
        <span class="item-icon">${ICONS.markdown}</span><span class="item-label strong">Markdown</span>${optionalIcon(r.markdown.present)}
      </div>
    </div>
    <div class="item"${tipAttr(ldHelp)}><span class="item-icon">${ICONS.jsonLd}</span><span class="item-label">Structured Data (JSON-LD)</span>${statusIcon(r.jsonLd.present)}</div>
    <div class="item"${tipAttr(r.indexable === null ? 'Couldn’t check: the SEO analysis failed.' : r.indexable ? 'Search engines can index this page, so AI search features built on them can use it.' : 'The page isn’t indexable (see the SEO tab).')}><span class="item-icon">${ICONS.tabSeo}</span><span class="item-label">Indexable by Search Engines</span>${r.indexable === null ? ICONS.statusUnknown : statusIcon(r.indexable)}</div>
    <div class="item"${tipAttr(agentHelp)}><span class="item-icon">${ICONS.agent}</span><span class="item-label">Agent Endpoints <span class="tag">Experimental</span></span>${optionalIcon(r.agents.present)}</div>

    <h2 class="section-title">AI Crawlers</h2>
    <p class="section-note">${{
      found: `From <span class="link"${openAttrs(r.robots.url)}>robots.txt</span>, for this page. Blocking training crawlers doesn’t lower the score.`,
      missing: 'The site has no robots.txt, so every crawler is allowed.',
      unreachable: `robots.txt answers ${esc(r.robots.status)}, which crawlers treat as blocking the whole site.`,
      unknown: `Couldn’t read robots.txt${r.robots.error ? ` (${esc(r.robots.error)})` : ''}, so crawler access is unknown.`,
    }[r.robots.state]}</p>
    <div class="split split-stats">
      <div class="split-cell"${tipAttr(`Crawlers that let AI search engines and assistants show and cite this page\n\n${listBots(searchBots)}`)}>
        <span class="stat-value ${!botsKnown ? 'is-neutral' : r.blockedReach.length ? 'is-warn' : ''}">${botsKnown ? searchBots.length - r.blockedReach.length : '–'}/${searchBots.length}</span>
        <span class="item-label">AI search allowed</span>
      </div>
      <div class="split-cell"${tipAttr(`Crawlers that collect content to train AI models\n\n${listBots(trainingBots)}`)}>
        <span class="stat-value is-neutral">${botsKnown ? r.blockedTraining.length : '–'}/${trainingBots.length}</span>
        <span class="item-label">AI training blocked</span>
      </div>
    </div>
    <div class="stack stack-bots">
      ${r.crawlers.map((x) => `
        <div class="item item-bots">
          <span class="item-icon brand">${brandIcon(x.icon)}</span>
          <span class="item-label strong">${esc(x.company)}</span>
          <span class="chips">${x.bots.map((b) => chip(b.blocked === null ? 'muted' : b.blocked ? 'bad' : 'ok', b.token, botHelp(b, r.robots))).join('')}</span>
        </div>`).join('')}
    </div>

    <h2 class="section-title">AI Usage Preferences</h2>
    <div class="stack">
      ${policyItem('AI training', r.policy.training, 'May AI models be trained on this content? (ai-train, train-ai, TDM reservation, noai)')}
      ${policyItem('AI answers', r.policy.answers, 'May AI tools use this content to answer questions, e.g. grounding or RAG? (ai-input, ai-use)')}
      ${policyItem('Search', r.policy.search, 'May search engines index it and show links and snippets? (search)')}
    </div>

    <h2 class="section-title">Recommendations</h2>
    ${recsBlock(r.recommendations, 'Great job, this page is ready for AI.')}
  `;
}

// ---------- Security ----------

function renderSecurity(result, url) {
  const httpsRow = `<div class="item"${tipAttr(result.https ? 'The page is served over HTTPS' : 'The page is served over plain HTTP')}>
    <span class="item-label">HTTPS</span>${statusIcon(result.https)}</div>`;
  const note = !result.headersAvailable
    ? `<div class="inline-error">${ICONS.alert}<span>Couldn’t read the response headers${result.error ? ` (${esc(result.error)})` : ''}.</span></div>`
    : '';
  const rows = result.items.map((i) => `
    <div class="item"${tipAttr(`${i.help}${i.present ? `\n\n${i.source}: ${i.value}` : ''}${i.note ? `\n\n${i.note}` : ''}`)}>
      <span class="item-label">${esc(i.label)}</span>${i.present ? statusIcon(true) : result.headersAvailable && !i.legacy ? statusIcon(false) : ICONS.statusUnknown}
    </div>`).join('');
  return `${urlBar(url)}${note}<div class="stack">${httpsRow}${rows}</div>`;
}
