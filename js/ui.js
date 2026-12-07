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
    ${r.recommendations.length
      ? `<ul class="recs">${r.recommendations.map((t) => `<li>${ICONS.lightbulb}<span>${esc(t)}</span></li>`).join('')}</ul>`
      : `<div class="recs-empty">${ICONS.check}<span>Great job, nothing to improve here.</span></div>`}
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

// ---------- Security ----------

function renderSecurity(result, url) {
  const httpsRow = `<div class="item"${tipAttr(result.https ? 'The page is served over HTTPS' : 'The page is served over plain HTTP')}>
    <span class="item-label">HTTPS</span>${statusIcon(result.https)}</div>`;
  const note = !result.headersAvailable
    ? `<div class="inline-error">${ICONS.alert}<span>Couldn’t read the response headers${result.error ? ` (${esc(result.error)})` : ''}.</span></div>`
    : '';
  const rows = result.items.map((i) => `
    <div class="item"${tipAttr(`${i.help}${i.present ? `\n\n${i.source}: ${i.value}` : ''}${i.note ? `\n\n${i.note}` : ''}`)}>
      <span class="item-label">${esc(i.label)}</span>${result.headersAvailable || i.present ? statusIcon(i.present) : ICONS.statusUnknown}
    </div>`).join('');
  return `${urlBar(url)}${note}<div class="stack">${httpsRow}${rows}</div>`;
}
