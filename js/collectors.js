// Functions injected into the inspected page with chrome.scripting.executeScript.
// Each one is serialised on its own, so it must be fully self-contained: no references
// to anything declared outside its body. They only return plain JSON-able data; all the
// analysis happens in the popup.

/** DOM data for SEO, CDN and security (runs in the extension's isolated world). */
function collectPageData() {
  const q = (s) => { try { return document.querySelector(s); } catch { return null; } };
  const qa = (s) => { try { return Array.from(document.querySelectorAll(s)); } catch { return []; } };
  const metaName = (name) => q(`meta[name="${name}" i]`)?.getAttribute('content')?.trim() || null;

  // Links
  const host = location.hostname.replace(/^www\./, '');
  let internalLinks = 0, externalLinks = 0, nofollowLinks = 0;
  for (const a of qa('a[href]')) {
    let u;
    try { u = new URL(a.getAttribute('href'), location.href); } catch { continue; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') continue;
    if (u.hostname.replace(/^www\./, '') === host) internalLinks++; else externalLinks++;
    if (/\bnofollow\b/i.test(a.rel)) nofollowLinks++;
  }

  // Images
  const imgs = qa('img');
  const imagesWithoutAlt = imgs.filter((i) => !i.hasAttribute('alt')).length;
  const imagesEmptyAlt = imgs.filter((i) => i.hasAttribute('alt') && !i.getAttribute('alt').trim()).length;

  // Structured data
  const jsonLdScripts = qa('script[type="application/ld+json" i]');
  const jsonLdTypes = new Set();
  let jsonLdText = '';
  for (const s of jsonLdScripts) {
    jsonLdText += s.textContent + '\n';
    try {
      const walk = (n) => {
        if (Array.isArray(n)) { n.forEach(walk); return; }
        if (!n || typeof n !== 'object') return;
        if (n['@type']) [].concat(n['@type']).forEach((t) => jsonLdTypes.add(String(t)));
        if (n['@graph']) walk(n['@graph']);
      };
      walk(JSON.parse(s.textContent));
    } catch { /* invalid JSON-LD block */ }
  }

  const owl = !!(
    q('rdf\\:RDF') ||
    q('[typeof*="owl:"], [property*="owl:"], [rel*="owl:"], [prefix*="owl:"]') ||
    q('html[xmlns\\:owl], [vocab*="owl"]') ||
    q('link[type="application/rdf+xml" i], link[type="application/owl+xml" i], link[href$=".owl" i], link[href$=".rdf" i]') ||
    /www\.w3\.org\/2002\/07\/owl/i.test(jsonLdText)
  );

  // Resources requested by the page (for CDN detection)
  const urls = new Set();
  qa('script[src], link[href], img[src], iframe[src], source[src], video[src], audio[src]').forEach((el) => {
    const u = el.src || el.href;
    if (u) urls.add(u);
  });
  try { performance.getEntriesByType('resource').forEach((e) => urls.add(e.name)); } catch { /* not available */ }
  const hosts = {};
  for (const u of urls) {
    try {
      const h = new URL(u).hostname;
      if (h) hosts[h] = (hosts[h] || 0) + 1;
    } catch { /* not a URL */ }
  }

  const ogTags = qa('meta[property^="og:" i]');
  const text = (document.body?.innerText || '').trim();

  return {
    url: location.href,
    origin: location.origin,
    path: location.pathname + location.search,
    protocol: location.protocol,
    title: document.title || '',
    metaDescription: metaName('description'),
    metaRobots: metaName('robots'),
    metaGooglebot: metaName('googlebot'),
    metaReferrer: metaName('referrer'),
    metaCsp: q('meta[http-equiv="content-security-policy" i]')?.getAttribute('content') || null,
    canonical: q('link[rel~="canonical" i]')?.href || null,
    lang: document.documentElement.getAttribute('lang') || null,
    viewport: !!q('meta[name="viewport" i]'),
    headings: {
      h1: qa('h1').length, h2: qa('h2').length, h3: qa('h3').length,
      h4: qa('h4').length, h5: qa('h5').length, h6: qa('h6').length,
    },
    images: { total: imgs.length, withoutAlt: imagesWithoutAlt, emptyAlt: imagesEmptyAlt },
    links: { internal: internalLinks, external: externalLinks, nofollow: nofollowLinks },
    wordCount: text ? text.split(/\s+/).length : 0,
    openGraph: {
      count: ogTags.length,
      tags: ogTags.map((m) => m.getAttribute('property')).slice(0, 30),
    },
    twitterCard: !!q('meta[name^="twitter:" i]'),
    twitterCardType: metaName('twitter:card'),
    hreflang: qa('link[rel~="alternate" i][hreflang]')
      .map((l) => (l.getAttribute('hreflang') || '').trim()).filter(Boolean).slice(0, 60),
    jsonLd: { count: jsonLdScripts.length, types: [...jsonLdTypes].slice(0, 20) },
    owl,
    hosts,
  };
}

/** Response headers of the page, robots.txt and sitemap (isolated world, same-origin fetches). */
async function collectNetworkData() {
  const out = { document: null, robots: null, sitemap: null };
  const get = (url) => fetch(url, {
    credentials: 'include',
    redirect: 'follow',
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
  });
  // Reads at most `max` characters of a body and drops the rest.
  const readStart = async (res, max) => {
    if (!res.body) return '';
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let text = '';
    try {
      while (text.length < max) {
        const { done, value } = await reader.read();
        if (done) break;
        text += decoder.decode(value, { stream: true });
      }
    } finally {
      reader.cancel().catch(() => {});
    }
    return text.slice(0, max);
  };

  try {
    const res = await get(location.href);
    const headers = {};
    res.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
    res.body?.cancel().catch(() => {});
    out.document = { status: res.status, url: res.url, redirected: res.redirected, headers };
  } catch (e) {
    out.document = { error: String(e && e.message || e) };
  }

  const robotsUrl = new URL('/robots.txt', location.origin).href;
  try {
    const res = await get(robotsUrl);
    const type = res.headers.get('content-type') || '';
    const text = res.ok ? await readStart(res, 100000) : '';
    if (!res.ok) res.body?.cancel().catch(() => {});
    const looksHtml = /html/i.test(type) || /^\s*</.test(text);
    out.robots = { url: robotsUrl, status: res.status, exists: res.ok && !looksHtml, text: res.ok && !looksHtml ? text : '' };
  } catch (e) {
    out.robots = { url: robotsUrl, exists: false, error: String(e && e.message || e) };
  }

  const declared = out.robots.exists
    ? [...out.robots.text.matchAll(/^\s*sitemap\s*:\s*(\S+)/gim)].map((m) => m[1])
    : [];
  const candidates = [...new Set(
    [...declared, '/sitemap.xml', '/sitemap_index.xml', '/wp-sitemap.xml']
      .map((u) => { try { return new URL(u, location.origin).href; } catch { return null; } })
      .filter(Boolean),
  )].slice(0, 6);

  for (const url of candidates) {
    const isDeclared = declared.some((d) => { try { return new URL(d, location.origin).href === url; } catch { return false; } });
    if (new URL(url).origin !== location.origin) {
      // Cross-origin sitemaps cannot be fetched from the page; trust robots.txt.
      out.sitemap = { url, exists: true, declared: isDeclared, verified: false };
      break;
    }
    try {
      const res = await get(url);
      if (!res.ok) { res.body?.cancel().catch(() => {}); continue; }
      if (/\.gz$/i.test(new URL(url).pathname)) {
        res.body?.cancel().catch(() => {});
        out.sitemap = { url, exists: true, declared: isDeclared, verified: true };
        break;
      }
      const head = await readStart(res, 4096);
      if (/<(urlset|sitemapindex)[\s>]/i.test(head)) {
        out.sitemap = { url, exists: true, declared: isDeclared, verified: true };
        break;
      }
    } catch { /* try the next candidate */ }
  }
  if (!out.sitemap) out.sitemap = { url: candidates[0] || null, exists: false, declared: declared.length > 0 };

  return out;
}

/** Technologies and analytics tools. Runs in the page's MAIN world to read its globals. */
function collectTechData() {
  const w = window;
  const d = document;
  const q = (s) => { try { return d.querySelector(s); } catch { return null; } };
  const qa = (s) => { try { return Array.from(d.querySelectorAll(s)); } catch { return []; } };
  const safe = (fn) => { try { return fn(); } catch { return undefined; } };

  const scripts = qa('script[src]').map((s) => s.src);
  const links = qa('link[href]').map((l) => l.href);
  const assets = scripts.concat(links, qa('img[src]').slice(0, 300).map((i) => i.src));
  const inline = qa('script:not([src])').slice(0, 80).map((s) => (s.textContent || '').slice(0, 30000)).join('\n');
  const generator = qa('meta[name="generator" i]').map((m) => m.getAttribute('content') || '').join(' | ');
  const anyUrl = (list, re) => list.some((u) => re.test(u));
  const verFromUrls = (list, re) => {
    for (const u of list) { const m = u.match(re); if (m) return m[1]; }
    return null;
  };
  const cssVar = (name) => safe(() => getComputedStyle(d.documentElement).getPropertyValue(name).trim()) || '';

  // Framework fingerprints on DOM nodes (expando properties are only visible from the MAIN world)
  let reactNode = false, vue2Node = null, vue3App = null, astroAttr = false, vueScoped = false;
  const nodes = qa('body, body *').slice(0, 4000);
  for (const el of nodes) {
    const keys = Object.keys(el);
    for (const k of keys) {
      if (!reactNode && (k.startsWith('__reactFiber$') || k.startsWith('__reactContainer$') || k.startsWith('__reactInternalInstance$') || k === '_reactRootContainer')) reactNode = true;
      else if (!vue2Node && k === '__vue__') vue2Node = el.__vue__;
      else if (!vue3App && k === '__vue_app__') vue3App = el.__vue_app__;
    }
    if (!astroAttr || !vueScoped) {
      for (const a of el.attributes) {
        if (!astroAttr && a.name.startsWith('data-astro-')) astroAttr = true;
        else if (!vueScoped && /^data-v-[0-9a-f]{6,8}$/.test(a.name)) vueScoped = true;
      }
    }
  }

  const tech = {};
  const set = (name, detected, version) => {
    tech[name] = { detected: !!detected, version: detected && version ? String(version).slice(0, 24) : null };
  };

  // --- CMS ---
  const wpVersion = (generator.match(/WordPress\s*([\d.]+)/i) || [])[1] || verFromUrls(assets, /\/wp-includes\/[^?]*\?ver=([\d.]+)/);
  set('WordPress',
    /WordPress/i.test(generator) || anyUrl(assets, /\/wp-(content|includes)\//) || !!w.wp || !!q('link[rel="https://api.w.org/"]'),
    wpVersion);

  set('PrestaShop',
    /PrestaShop/i.test(generator) || (typeof w.prestashop === 'object' && w.prestashop !== null) ||
      anyUrl(assets, /\/modules\/ps_[a-z]+\/|\/themes\/[^/]+\/assets\/(js|css)\/theme\.|prestashop/i),
    (generator.match(/PrestaShop\s*([\d.]+)/i) || [])[1]);

  set('Adobe Experience Manager',
    /\bAEM\b|Adobe Experience Manager/i.test(generator) || anyUrl(assets, /\/etc\.clientlibs\/|\/etc\/designs\/|\/content\/dam\//) ||
      !!(w.CQ || w.Granite) || !!q('[data-cmp-is], [data-cmp-data-layer]'),
    null);

  set('Drupal',
    /Drupal/i.test(generator) || !!w.Drupal || !!w.drupalSettings || !!q('[data-drupal-selector], script[data-drupal-selector]') ||
      anyUrl(assets, /\/sites\/(default|all)\/(files|themes|modules)\/|\/core\/misc\/drupal\.js|\/misc\/drupal\.js/),
    (generator.match(/Drupal\s*([\d.]+)/i) || [])[1]);

  set('Joomla',
    /Joomla/i.test(generator) || !!w.Joomla || !!q('script.joomla-script-options, script[type="application/json"].joomla-script-options') ||
      anyUrl(assets, /\/media\/(system|jui|templates)\/(js|css)\/|\/templates\/[^/]+\/(css|js)\/template/i),
    (generator.match(/Joomla!?\s*([\d.]+)/i) || [])[1]);

  const sl = scripts.concat(links);
  set('Shopify',
    (typeof w.Shopify === 'object' && w.Shopify !== null) || !!q('meta[name^="shopify-" i]') || anyUrl(sl, /cdn\.shopify\.com\/|\/cdn\/shop\//),
    null);

  set('Wix',
    /Wix\.com/i.test(generator) || anyUrl(sl, /static\.parastorage\.com\//) || !!w.wixBiSession,
    null);

  const sqCtx = safe(() => w.Static?.SQUARESPACE_CONTEXT);
  set('Squarespace',
    !!sqCtx || /Squarespace/i.test(generator) || anyUrl(sl, /static1\.squarespace\.com\/|\.squarespace-cdn\.com\//),
    safe(() => sqCtx?.templateVersion));

  set('Webflow',
    !!q('html[data-wf-site]') || (typeof w.Webflow === 'object' && w.Webflow !== null) || /Webflow/i.test(generator) ||
      anyUrl(sl, /cdn\.prod\.website-files\.com\/|assets\.website-files\.com\/|uploads-ssl\.webflow\.com\//),
    null);

  set('Magento',
    !!q('script[type="text/x-magento-init"]') || anyUrl(assets, /\/static\/version\d+\/frontend\//) ||
      /['"]Magento_[A-Za-z]+\/(js|template)\//.test(inline),
    null);

  set('Ghost',
    /\bGhost\s*\d/i.test(generator) || !!q('script[data-ghost]') ||
      anyUrl(scripts, /\/ghost\/(portal|sodo-search|comments-ui|announcement-bar|signup-form)\//) ||
      (anyUrl(assets, /\/content\/images\//) && !!q('link[rel="alternate"][type="application/rss+xml"][href$="/rss/"]')),
    (generator.match(/\bGhost\s*([\d.]+)/i) || [])[1]);

  // --- Front-end ---
  const ngVersion = q('[ng-version]')?.getAttribute('ng-version');
  const angularJs = safe(() => w.angular?.version?.full);
  set('Angular', ngVersion || angularJs || !!w.ng || !!q('[_nghost], [ng-app], [data-ng-app]') ||
      nodes.some((el) => Array.from(el.attributes).some((a) => a.name.startsWith('_ngcontent-'))),
    ngVersion || (angularJs ? `AngularJS ${angularJs}` : null));

  const devtoolsReact = safe(() => {
    const r = w.__REACT_DEVTOOLS_GLOBAL_HOOK__?.renderers;
    return r && r.size ? [...r.values()][0]?.version : undefined;
  });
  set('React', reactNode || !!w.React || !!q('[data-reactroot], [data-reactid]') || !!devtoolsReact,
    safe(() => w.React?.version) || devtoolsReact);

  const vueVersion = safe(() => w.Vue?.version) || safe(() => vue3App?.version) ||
    safe(() => vue2Node?.$root?.constructor?.version || vue2Node?.$root?.constructor?.super?.version);
  set('Vue.js', !!(w.Vue || w.__VUE__ || vue2Node || vue3App || vueScoped || q('[data-v-app], #__nuxt')), vueVersion);

  set('Next.js', !!(w.__NEXT_DATA__ || w.next || q('script#__NEXT_DATA__, #__next')) || anyUrl(scripts, /\/_next\/static\//),
    safe(() => w.next?.version));

  set('Astro', !!q('astro-island, astro-slot') || astroAttr || /Astro/i.test(generator) || anyUrl(scripts, /\/_astro\//),
    (generator.match(/Astro\s*v?([\d.]+)/i) || [])[1]);

  set('Nuxt', !!(w.__NUXT__ || w.$nuxt || q('#__nuxt')) || anyUrl(scripts, /\/_nuxt\//), null);

  const svelteVer = safe(() => [...w.__svelte.v][0]);
  const svelteKit = Object.keys(w).some((k) => k.startsWith('__sveltekit')) || anyUrl(assets, /\/_app\/immutable\//) || /__sveltekit_/.test(inline);
  const svelteScoped = nodes.some((el) => /(^|\s)svelte-[a-z0-9]{4,12}(\s|$)/.test(el.getAttribute('class') || ''));
  set('Svelte', svelteKit || svelteScoped || !!w.__svelte, svelteVer || (svelteKit ? 'SvelteKit' : null));

  set('Gatsby', !!q('#___gatsby') || !!w.___gatsby || /Gatsby/i.test(generator), (generator.match(/Gatsby\s*v?([\d.]+)/i) || [])[1]);

  const jq = safe(() => w.jQuery?.fn?.jquery) || safe(() => w.$?.fn?.jquery);
  set('jQuery', !!jq || anyUrl(scripts, /jquery[.-]?(\d[\d.]*)?(\.min)?\.js/i),
    jq || verFromUrls(scripts, /jquery[.-](\d+\.\d+(?:\.\d+)?)/i));

  // --- JavaScript libraries ---
  const lodash = safe(() => (w._ && typeof w._.cloneDeep === 'function' && typeof w._.chunk === 'function') ? w._.VERSION : undefined);
  set('Lodash', !!lodash || anyUrl(scripts, /lodash(\.min)?\.js|\/lodash@/i), lodash || verFromUrls(scripts, /lodash@(\d[\d.]*)/i));

  const d3 = safe(() => (w.d3 && typeof w.d3.select === 'function') ? w.d3.version : undefined);
  set('D3.js', !!d3 || anyUrl(scripts, /\/d3(\.v\d)?(\.min)?\.js|\/d3@/i), d3 || verFromUrls(scripts, /\/d3@(\d[\d.]*)/i));

  const chart = safe(() => (typeof w.Chart === 'function') ? (w.Chart.version || 'v2') : undefined);
  set('Chart.js', !!chart || anyUrl(scripts, /chart(\.umd)?(\.bundle)?(\.min)?\.js|\/chart\.js@/i),
    chart && chart !== 'v2' ? chart : verFromUrls(scripts, /chart\.js@(\d[\d.]*)/i));

  const three = safe(() => w.THREE?.REVISION) || safe(() => w.__THREE__);
  set('Three.js', !!three || anyUrl(scripts, /three(\.module)?(\.min)?\.js|\/three@/i), three ? `r${three}` : null);

  const moment = safe(() => (typeof w.moment === 'function') ? w.moment.version : undefined);
  set('Moment.js', !!moment || anyUrl(scripts, /moment(-with-locales)?(\.min)?\.js|\/moment@/i), moment);

  // --- CSS frameworks ---
  const bsVersion = safe(() => w.bootstrap?.Tooltip?.VERSION || w.bootstrap?.Modal?.VERSION) ||
    safe(() => w.jQuery?.fn?.tooltip?.Constructor?.VERSION);
  set('Bootstrap', !!bsVersion || !!cssVar('--bs-blue') || !!cssVar('--bs-primary') || anyUrl(links.concat(scripts), /bootstrap(\.bundle)?(\.min)?\.(css|js)|\/bootstrap@/i),
    bsVersion || verFromUrls(links.concat(scripts), /bootstrap@(\d[\d.]*)/i));

  set('Foundation', !!w.Foundation || anyUrl(links.concat(scripts), /foundation(\.min)?\.(css|js)|\/foundation-sites@/i),
    safe(() => w.Foundation?.version));

  set('Bulma', anyUrl(links, /bulma(\.min)?\.css|\/bulma@/i) || !!cssVar('--bulma-primary-h') || !!cssVar('--bulma-scheme-h'),
    verFromUrls(links, /bulma@(\d[\d.]*)/i));

  set('Tailwind CSS', !!cssVar('--tw-ring-offset-width') || !!cssVar('--tw-border-spacing-x') || !!cssVar('--tw-translate-x') ||
      !!cssVar('--default-font-family') ||
      anyUrl(scripts.concat(links), /cdn\.tailwindcss\.com|tailwind(\.min)?\.css|\/tailwindcss@/i),
    null);

  // --- Analytics ---
  const analytics = {};
  const gtmObj = safe(() => w.google_tag_manager) || {};
  const tagIds = Object.keys(gtmObj).filter((k) => /^(GTM|G|AW|UA|DC)-/.test(k));
  const idsIn = (re) => {
    const found = new Set();
    for (const s of scripts) { const m = s.match(/[?&]id=([A-Z]{1,3}-[A-Z0-9-]+)/i); if (m && re.test(m[1])) found.add(m[1].toUpperCase()); }
    for (const m of inline.matchAll(/['"](GTM-[A-Z0-9]{5,9}|G-[A-Z0-9]{8,12}|UA-\d{4,10}-\d{1,4})['"]/g)) if (re.test(m[1])) found.add(m[1]);
    tagIds.filter((k) => re.test(k)).forEach((k) => found.add(k));
    return [...found].slice(0, 4);
  };

  const gaIds = idsIn(/^(G|UA)-/);
  analytics['Google Analytics'] = {
    detected: gaIds.length > 0 || typeof w.ga === 'function' || !!w._gaq || !!w.GoogleAnalyticsObject ||
      anyUrl(scripts, /google-analytics\.com\/(ga|analytics|urchin)\.js|googletagmanager\.com\/gtag\/js\?id=(G|UA)-/i),
    ids: gaIds,
  };

  const gtmIds = idsIn(/^GTM-/);
  analytics['Google Tag Manager'] = {
    detected: gtmIds.length > 0 || anyUrl(scripts, /googletagmanager\.com\/gtm\.js/i),
    ids: gtmIds,
  };

  const matomoCloud = anyUrl(scripts, /\.matomo\.cloud\//i);
  analytics['Matomo'] = {
    detected: !!(w.Matomo || w.Piwik || (w._paq && typeof w._paq.push === 'function')) || matomoCloud ||
      anyUrl(scripts, /\/(matomo|piwik)\.js/i),
    ids: matomoCloud ? ['Matomo Cloud'] : [],
  };

  const satellite = safe(() => w._satellite);
  analytics['Adobe Tag Manager'] = {
    detected: !!satellite || anyUrl(scripts, /assets\.adobedtm\.com|\/launch-[a-z0-9]+(\.min)?\.js|satelliteLib-/i),
    ids: [safe(() => satellite?.property?.name)].filter(Boolean),
  };

  // Meta Pixel
  const fbIds = new Set();
  for (const m of inline.matchAll(/fbq\(\s*['"]init['"]\s*,\s*['"]?(\d{6,20})/g)) fbIds.add(m[1]);
  for (const u of assets) { const m = u.match(/facebook\.com\/tr\/?\?[^#]*\bid=(\d{6,20})/i); if (m) fbIds.add(m[1]); }
  for (const n of qa('noscript').slice(0, 40)) { const m = (n.textContent || '').match(/facebook\.com\/tr\/?\?[^"'\s]*\bid=(\d{6,20})/i); if (m) fbIds.add(m[1]); }
  (safe(() => w.fbq.getState().pixels) || []).forEach((p) => { if (p && p.id) fbIds.add(String(p.id)); });
  analytics['Meta Pixel'] = {
    detected: typeof w.fbq === 'function' || anyUrl(scripts, /connect\.facebook\.net\/[^/]+\/fbevents\.js/i) || fbIds.size > 0,
    ids: [...fbIds].slice(0, 4),
  };

  // Microsoft Clarity
  const clarityId = verFromUrls(scripts, /clarity\.ms\/tag\/([a-z0-9]{6,14})/i) ||
    (inline.match(/['"]clarity['"]\s*,\s*['"]script['"]\s*,\s*['"]([a-z0-9]{6,14})['"]/i) || [])[1] || null;
  analytics['Microsoft Clarity'] = {
    detected: typeof w.clarity === 'function' || anyUrl(scripts, /clarity\.ms\/tag\//i),
    ids: clarityId ? [clarityId] : [],
  };

  // Hotjar
  const hjId = safe(() => w._hjSettings.hjid) || verFromUrls(scripts, /static\.hotjar\.com\/c\/hotjar-(\d+)\.js/i) ||
    (inline.match(/\bhjid\s*:\s*(\d+)/) || [])[1] || null;
  analytics['Hotjar'] = {
    detected: typeof w.hj === 'function' || !!w._hjSettings || anyUrl(scripts, /static\.hotjar\.com\/c\/hotjar-\d+\.js/i),
    ids: hjId ? [String(hjId)] : [],
  };

  // Plausible
  const plSrc = qa('script[src]').filter((s) => /^https?:\/\/plausible\.io\/js\/|\/plausible[^/]*\.js(\?|$)/i.test(s.src));
  const plDomain = plSrc.map((s) => s.getAttribute('data-domain')).find(Boolean);
  analytics['Plausible'] = {
    detected: plSrc.length > 0 || typeof w.plausible === 'function',
    ids: plDomain ? [String(plDomain).slice(0, 40)] : [],
  };

  return { tech, analytics };
}
