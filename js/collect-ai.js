// AI readiness data, collected in the inspected page (extension's isolated world).
// Like the functions in collectors.js it is serialised on its own, so it must stay fully
// self-contained and return plain JSON-able data. Requests go without cookies, as an AI
// crawler would make them.

/** Raw HTML vs rendered text, llms.txt, Markdown negotiation, TDMRep and agent endpoints. */
async function collectAiData() {
  const q = (s) => { try { return document.querySelector(s); } catch { return null; } };
  const metaName = (name) => q(`meta[name="${name}" i]`)?.getAttribute('content')?.trim() || null;
  const get = (url, init = {}) => fetch(url, {
    credentials: 'omit',
    redirect: 'follow',
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
    ...init,
  });
  // Reads at most `max` characters of a body and drops the rest.
  const readStart = async (res, max, encoding) => {
    if (!res.body) return '';
    const reader = res.body.getReader();
    let decoder;
    try { decoder = new TextDecoder(encoding || 'utf-8'); } catch { decoder = new TextDecoder(); }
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
  const drop = (res) => { res?.body?.cancel().catch(() => {}); };
  const sameOrigin = (u) => {
    try {
      const x = new URL(u, location.href);
      return x.origin === location.origin ? x.href : null;
    } catch { return null; }
  };
  const errText = (e) => String((e && e.message) || e);

  // Words of text content, skipping scripts, styles and other non-text nodes. The same
  // count runs on the rendered page and on the HTML the server sends, so they compare.
  const SKIP = 'script, style, noscript, template, svg, iframe, object, canvas, head';
  const countWords = (root) => {
    if (!root) return 0;
    const doc = root.ownerDocument || document;
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement?.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    let words = 0;
    let seen = 0;
    for (let n = walker.nextNode(); n && seen < 200000; n = walker.nextNode(), seen++) {
      const m = n.nodeValue.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu);
      if (m) words += m.length;
    }
    return words;
  };

  const markdownLink = q('link[rel~="alternate" i][type="text/markdown" i][href]');
  const out = {
    rendered: { words: countWords(document.body), h1: document.querySelectorAll('h1').length },
    raw: null,
    llms: null,
    llmsFull: null,
    markdown: null,
    agentCard: null,
    tdmrep: null,
    meta: {
      markdownAlternate: markdownLink?.getAttribute('href')?.trim() ? markdownLink.href : null,
      nlweb: q('link[rel~="nlweb" i]')?.href || null,
      tdmReservation: metaName('tdm-reservation'),
      tdmPolicy: metaName('tdm-policy'),
    },
  };

  // The page as an anonymous crawler gets it. Retry with cookies only to tell the user
  // when the content needs them.
  const samePage = (a, b) => {
    try {
      const x = new URL(a);
      const y = new URL(b);
      const norm = (u) => `${u.host}${u.pathname.replace(/\/+$/, '')}${u.search}`;
      return norm(x) === norm(y);
    } catch { return false; }
  };
  const rawP = (async () => {
    const read = async (credentials) => {
      const res = await get(location.href, { credentials, headers: { Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8' } });
      const type = res.headers.get('content-type') || '';
      const link = res.headers.get('link') || '';
      // Sent somewhere else (a login or consent page): that's what a crawler would read.
      const redirectedTo = res.redirected && !samePage(res.url, location.href) ? res.url : null;
      if (!res.ok || !/html/i.test(type) || redirectedTo) {
        drop(res);
        return { status: res.status, type, link, ok: false, redirectedTo };
      }
      const charset = (type.match(/charset\s*=\s*"?([\w.:-]+)/i) || [])[1] || document.characterSet;
      const html = await readStart(res, 3000000, charset);
      const doc = new DOMParser().parseFromString(html, 'text/html');
      return {
        status: res.status, type, link, ok: true,
        words: countWords(doc.body),
        h1: doc.querySelectorAll('h1').length,
        truncated: html.length >= 3000000,
      };
    };
    try {
      let r = await read('omit');
      if (!r.ok) {
        const withCookies = await read('include').catch(() => null);
        if (withCookies?.ok) r = { ...withCookies, neededCookies: true, anonStatus: r.status, anonRedirect: r.redirectedTo };
      }
      return r;
    } catch (e) {
      return { ok: false, error: errText(e) };
    }
  })();

  // llms.txt: a rel="describedby" link (HTML or Link header) first, then the site root.
  const llmsP = (async () => {
    const raw = await rawP;
    const fromHeader = (raw.link || '').split(/,(?=\s*<)/)
      .map((part) => part.match(/<([^>]+)>\s*;(.*)$/))
      .find((m) => m && /rel\s*=\s*"?[^";]*\bdescribedby\b/i.test(m[2]) && /llms/i.test(m[1]));
    const declared = [
      q('link[rel~="describedby" i][href*="llms" i]')?.getAttribute('href'),
      fromHeader?.[1],
    ].map((u) => u && u.trim() && sameOrigin(u)).filter(Boolean);
    const candidates = [...new Set([...declared, new URL('/llms.txt', location.origin).href])];
    let last = null;
    for (const url of candidates) {
      try {
        const res = await get(url);
        const type = res.headers.get('content-type') || '';
        if (!res.ok) { drop(res); last = { url, status: res.status, exists: false }; continue; }
        const text = await readStart(res, 200000);
        if (/html/i.test(type) || /^\s*<(!doctype|html|head|body)\b/i.test(text)) {
          last = { url, status: res.status, exists: false, html: true };
          continue;
        }
        return { url, status: res.status, exists: true, type, text, declared: declared.includes(url) };
      } catch (e) {
        last = { url, exists: false, error: errText(e) };
      }
    }
    return last || { url: candidates[0], exists: false };
  })();

  const llmsFullP = (async () => {
    const url = new URL('/llms-full.txt', location.origin).href;
    try {
      const res = await get(url);
      const type = res.headers.get('content-type') || '';
      if (!res.ok) { drop(res); return { url, status: res.status, exists: false }; }
      const head = await readStart(res, 2048);
      const html = /html/i.test(type) || /^\s*<(!doctype|html|head|body)\b/i.test(head);
      return { url, status: res.status, exists: !html, size: Number(res.headers.get('content-length')) || null };
    } catch (e) {
      return { url, exists: false, error: errText(e) };
    }
  })();

  // Markdown for agents: does the server answer Accept: text/markdown with Markdown?
  const markdownP = (async () => {
    try {
      const res = await get(location.href, { headers: { Accept: 'text/markdown' } });
      const type = res.headers.get('content-type') || '';
      drop(res);
      return { negotiated: res.ok && /markdown/i.test(type), type, tokens: res.headers.get('x-markdown-tokens') };
    } catch (e) {
      return { negotiated: false, error: errText(e) };
    }
  })();

  // A2A agent card (the legacy agent.json name is still in use).
  const agentCardP = (async () => {
    for (const path of ['/.well-known/agent-card.json', '/.well-known/agent.json']) {
      const url = new URL(path, location.origin).href;
      try {
        const res = await get(url, { headers: { Accept: 'application/json' } });
        if (!res.ok) { drop(res); continue; }
        const card = JSON.parse(await readStart(res, 200000));
        if (card && typeof card === 'object' && (card.name || card.skills || card.url)) {
          return { url, exists: true, name: typeof card.name === 'string' ? card.name.slice(0, 80) : null };
        }
      } catch { /* not there or not JSON */ }
    }
    return { exists: false };
  })();

  // TDMRep: /.well-known/tdmrep.json, matched against this page's path.
  const tdmrepP = (async () => {
    const url = new URL('/.well-known/tdmrep.json', location.origin).href;
    try {
      const res = await get(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) { drop(res); return { url, exists: false }; }
      const rules = JSON.parse(await readStart(res, 200000));
      if (!Array.isArray(rules)) return { url, exists: false };
      const path = location.pathname + location.search;
      const matches = (pattern) => {
        const p = String(pattern || '').replace(/^https?:\/\/[^/]+/i, '') || '/';
        const re = new RegExp(`^${p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}`);
        return re.test(path);
      };
      const rule = rules.filter((r) => r && matches(r.location))
        .sort((a, b) => String(b.location).length - String(a.location).length)[0];
      return {
        url, exists: true,
        reservation: rule && [0, 1].includes(Number(rule['tdm-reservation'])) ? Number(rule['tdm-reservation']) : null,
        policy: rule && typeof rule['tdm-policy'] === 'string' ? rule['tdm-policy'] : null,
      };
    } catch {
      return { url, exists: false };
    }
  })();

  [out.raw, out.llms, out.llmsFull, out.markdown, out.agentCard, out.tdmrep] =
    await Promise.all([rawP, llmsP, llmsFullP, markdownP, agentCardP, tdmrepP]);
  delete out.raw.link;
  return out;
}
