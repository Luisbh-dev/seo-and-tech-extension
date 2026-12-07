// CDN detection from the page's response headers (who serves the HTML) and from the
// hosts of the resources it loads (who serves the assets).

const CDN_PROVIDERS = [
  {
    name: 'Cloudflare', icon: 'cloudflare',
    headers: (h) => !!(h['cf-ray'] || h['cf-cache-status'] || /cloudflare/i.test(h.server || '')),
    host: /(^|\.)cdnjs\.cloudflare\.com$|\.cloudflare\.com$|\.cloudflareinsights\.com$|\.r2\.dev$|\.pages\.dev$/,
  },
  {
    name: 'Akamai', icon: 'akamai',
    headers: (h) => !!(h['akamai-grn'] || h['x-akamai-transformed'] || h['x-akamai-request-id'] || h['akamai-cache-status'] ||
      /akamai/i.test(h.server || '')),
    host: /\.akamaized\.net$|\.akamaihd\.net$|\.akamaiedge\.net$|\.edgekey\.net$|\.edgesuite\.net$|\.akamai\.net$/,
  },
  {
    name: 'Amazon CloudFront', icon: 'amazonwebservices',
    headers: (h) => !!(h['x-amz-cf-id'] || h['x-amz-cf-pop'] || /cloudfront/i.test(`${h.via || ''} ${h['x-cache'] || ''} ${h.server || ''}`)),
    host: /\.cloudfront\.net$/,
  },
  {
    name: 'Fastly', icon: 'fastly',
    headers: (h) => !!(h['x-fastly-request-id'] || h['fastly-debug-digest'] || /fastly/i.test(`${h.server || ''} ${h.via || ''}`) ||
      (/^cache-[a-z0-9-]+/i.test(h['x-served-by'] || '') && h['x-timer'])),
    host: /\.fastly\.net$|\.fastlylb\.net$|\.global\.ssl\.fastly\.net$/,
  },
  {
    name: 'StackPath', icon: 'stackpath',
    headers: (h) => !!(h['x-hw'] || /stackpath|highwinds/i.test(h.server || '')),
    host: /\.stackpathdns\.com$|\.stackpathcdn\.com$|\.hwcdn\.net$/,
  },
  { name: 'unpkg', icon: 'unpkg', headers: () => false, host: /^unpkg\.com$/ },
  { name: 'jsDelivr', icon: 'jsdelivr', headers: () => false, host: /(^|\.)jsdelivr\.net$/ },
];

const CUSTOM_CDN_HOST = /^(cdn|static|assets?|media|content|img|images|files|s)\d*[.-]/i;

// Edge networks without a tile of their own, recognised from the page's response headers.
const OTHER_CDN_HEADERS = [
  { name: 'Vercel', test: (h) => !!h['x-vercel-id'] || /^vercel$/i.test(h.server || '') },
  { name: 'Netlify', test: (h) => !!h['x-nf-request-id'] || /^netlify$/i.test(h.server || '') },
  { name: 'Azure Front Door', test: (h) => !!h['x-azure-ref'] },
  { name: 'Google Cloud', test: (h) => /\b1\.1 google\b/i.test(h.via || '') },
  { name: 'Bunny CDN', test: (h) => /bunnycdn/i.test(h.server || '') || !!h['cdn-pullzone'] },
  { name: 'KeyCDN', test: (h) => /keycdn/i.test(h.server || '') },
  { name: 'Sucuri', test: (h) => !!h['x-sucuri-id'] || /sucuri/i.test(h.server || '') },
  { name: 'Imperva', test: (h) => !!h['x-iinfo'] || /incapsula|imperva/i.test(h['x-cdn'] || '') },
];

function analyzeCDN(page, net) {
  const headers = net?.document?.headers || {};
  const hosts = Object.entries(page?.hosts || {});
  const known = new Set();

  const providers = CDN_PROVIDERS.map((p) => {
    const servesPage = p.headers(headers);
    const assetHosts = hosts.filter(([h]) => p.host.test(h));
    assetHosts.forEach(([h]) => known.add(h));
    const requests = assetHosts.reduce((n, [, c]) => n + c, 0);
    const evidence = [];
    if (servesPage) evidence.push('Serves this page (response headers)');
    assetHosts.slice(0, 4).forEach(([h, c]) => evidence.push(`${h} (${c} request${c === 1 ? '' : 's'})`));
    return { name: p.name, icon: p.icon, detected: servesPage || requests > 0, servesPage, requests, evidence };
  });

  const customHosts = hosts.filter(([h]) => !known.has(h) && CUSTOM_CDN_HOST.test(h));
  const edge = providers.some((p) => p.servesPage) ? null : OTHER_CDN_HEADERS.find((c) => c.test(headers));
  const genericHeader = headers['x-cdn'] || headers['cdn-cache-status'] || headers['x-edge-location'];
  const otherEvidence = customHosts.slice(0, 5).map(([h, c]) => `${h} (${c} request${c === 1 ? '' : 's'})`);
  if (genericHeader) otherEvidence.unshift(`CDN header: ${genericHeader}`);
  if (edge) otherEvidence.unshift(`${edge.name} serves this page (response headers)`);
  providers.push({
    name: 'Other/Custom Domain', icon: 'other',
    detected: customHosts.length > 0 || !!genericHeader || !!edge,
    servesPage: !!(edge || genericHeader),
    provider: edge?.name || null,
    requests: customHosts.reduce((n, [, c]) => n + c, 0),
    evidence: otherEvidence,
  });

  return { providers, detected: providers.filter((p) => p.detected).length };
}
