// Icon library: interface icons (hand-drawn, 24x24 line icons) and brand logos.

const line = (body, extra = '') =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${body}</svg>`;

const ICONS = {
  // Tabs
  tabSeo: line('<circle cx="10.5" cy="10.5" r="7"/><path d="m15.5 15.5 5.5 5.5"/><path d="m7 13 2.6-2.6 2 2 2.9-3.1"/><path d="M12.3 9.3h2.2v2.2"/>'),
  tabTech: line('<rect x="6" y="6" width="12" height="12" rx="1.5"/><rect x="9.5" y="9.5" width="5" height="5" rx=".6"/><path d="M9 2.5v3.5M12 2.5v3.5M15 2.5v3.5M9 18v3.5M12 18v3.5M15 18v3.5M2.5 9H6M2.5 12H6M2.5 15H6M18 9h3.5M18 12h3.5M18 15h3.5"/>'),
  tabCdn: line('<path d="M7.5 12.5a3.5 3.5 0 0 1-.3-6.98 5 5 0 0 1 9.6.98h.2a3 3 0 0 1 0 6Z"/><path d="M12 12.5V18M7 18v-3h10v3"/><circle cx="7" cy="19.5" r="1.5"/><circle cx="12" cy="19.5" r="1.5"/><circle cx="17" cy="19.5" r="1.5"/>'),
  tabAnalytics: line('<circle cx="13.5" cy="10.5" r="7"/><path d="M8.5 15.5 3 21"/><path d="M10.5 13v-1.5M13.5 13V8M16.5 13v-3"/>'),
  tabAi: line('<path d="M10 3.5 11.7 8.3 16.5 10l-4.8 1.7L10 16.5l-1.7-4.8L3.5 10l4.8-1.7Z"/><path d="M18 14l.9 2.1L21 17l-2.1.9L18 20l-.9-2.1L15 17l2.1-.9Z"/><path d="M18 3.5v3M16.5 5h3"/>'),
  tabSecurity: line('<path d="M12 2.8 4.5 5.6v6.1c0 4.6 3.1 8 7.5 9.5 4.4-1.5 7.5-4.9 7.5-9.5V5.6Z"/><rect x="9" y="11" width="6" height="4.8" rx="1"/><path d="M10.2 11V9.6a1.8 1.8 0 0 1 3.6 0V11"/>'),

  // Rows
  link: line('<path d="M9 17H7A5 5 0 0 1 7 7h2"/><path d="M15 7h2a5 5 0 1 1 0 10h-2"/><path d="M8 12h8"/>', ' stroke-width="2.1"'),
  canonical: line('<circle cx="12" cy="12" r="8.5"/><path d="M6 18 18 6M3.8 14.2 14.2 3.8M9.8 20.2 20.2 9.8"/>', ' stroke-width="2"'),
  openGraph: line('<path d="M3 3v18h18"/><path d="m7 15 4-5 3 3 5-6"/>'),
  jsonLd: line('<path d="M14 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8Z"/><path d="M14 2.5V8h5.5"/><path d="M9 12v4.2a1.3 1.3 0 0 1-2.4.6M15.2 12.6a1.6 1.6 0 0 0-1.5-.6c-.8 0-1.4.5-1.4 1.2 0 1.6 3.1.9 3.1 2.6 0 .7-.7 1.2-1.6 1.2a2 2 0 0 1-1.7-.8"/>', ' stroke-width="1.7"'),
  owl: line('<path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/><path d="m14.5 4-5 16"/>'),
  robots: line('<path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4Z"/><circle cx="7.5" cy="7.5" r="1.3" fill="currentColor"/>'),
  sitemap: line('<rect x="7" y="8" width="14" height="12" rx="1.5"/><path d="M3.5 16.5V5.5A1.5 1.5 0 0 1 5 4h12.5"/>'),
  words: line('<path d="M4 6h16M4 10h16M4 14h10M4 18h7"/>'),
  external: line('<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>'),
  lightbulb: line('<path d="M9 18h6M10 21.5h4"/><path d="M12 2.5a6.5 6.5 0 0 0-3.9 11.7c.6.5.9 1.1.9 1.8h6c0-.7.3-1.3.9-1.8A6.5 6.5 0 0 0 12 2.5Z"/>'),
  socialCard: line('<rect x="2.5" y="4.5" width="19" height="15" rx="2"/><path d="M2.5 13.5 8 9l4.5 4 3-2.5 6 4.5"/>'),
  globe: line('<circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19M12 2.5c2.6 2.6 3.9 5.8 3.9 9.5s-1.3 6.9-3.9 9.5c-2.6-2.6-3.9-5.8-3.9-9.5s1.3-6.9 3.9-9.5Z"/>'),
  llms: line('<path d="M14 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8Z"/><path d="M14 2.5V8h5.5"/><path d="M8.5 12.5h7M8.5 16h4.5"/>'),
  markdown: line('<rect x="2.5" y="5.5" width="19" height="13" rx="2"/><path d="M6 15V9l2.5 3L11 9v6M15.5 9v5.5M13.5 12.5l2 2 2-2"/>'),
  noJs: line('<path d="m8 8-4 4 4 4M16 8l4 4-4 4"/><path d="M14 5 10 19"/>'),
  agent: line('<rect x="5" y="8" width="14" height="11" rx="2.5"/><path d="M12 4.5V8M9.5 13h.01M14.5 13h.01M9.5 16h5"/><circle cx="12" cy="3.5" r="1"/>'),
  policy: line('<path d="M7 3.5h10a1.5 1.5 0 0 1 1.5 1.5v14.5L15.5 18 12 20.5 8.5 18l-3 1.5V5A1.5 1.5 0 0 1 7 3.5Z"/><path d="M9 8.5h6M9 12h6"/>'),
  alert: line('<circle cx="12" cy="12" r="9.5"/><path d="M12 7.5v5.5M12 16.5h.01"/>', ' stroke-width="2"'),

  // Small glyphs for badges
  check: line('<path d="M20 6 9 17l-5-5"/>', ' stroke-width="2.6"'),
  cross: line('<path d="M18 6 6 18M6 6l12 12"/>', ' stroke-width="2.6"'),
  help: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M9.3 9.2a2.8 2.8 0 0 1 5.4 1c0 1.9-2.7 2.5-2.7 2.5" fill="none" stroke="var(--help-ink, #4CAF50)" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="17" r="1.2" fill="var(--help-ink, #4CAF50)"/></svg>',

  // Status dots (detected / not detected)
  statusOk: '<svg class="status" viewBox="0 0 24 24" role="img" aria-label="Yes"><circle cx="12" cy="12" r="11" fill="var(--ok-dark)"/><path d="m7.2 12.4 3.2 3.2 6.6-6.8" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  statusErr: '<svg class="status" viewBox="0 0 24 24" role="img" aria-label="No"><circle cx="12" cy="12" r="11" fill="var(--err)"/><path d="m8.6 8.6 6.8 6.8m0-6.8-6.8 6.8" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>',
  statusUnknown: '<svg class="status" viewBox="0 0 24 24" role="img" aria-label="Unknown"><circle cx="12" cy="12" r="11" fill="#B9BEC5"/><path d="M8 12h8" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>',

  // URL bar shield (white), with check when the page is served over HTTPS
  shieldSecure: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 4 5v6.5c0 5 3.4 8.8 8 10.5 4.6-1.7 8-5.5 8-10.5V5Z" fill="#fff"/><path d="m8.6 12 2.4 2.4 4.4-4.6" fill="none" stroke="var(--green)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  shieldInsecure: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 4 5v6.5c0 5 3.4 8.8 8 10.5 4.6-1.7 8-5.5 8-10.5V5Z" fill="#fff"/><path d="M12 7.5v5M12 16h.01" fill="none" stroke="var(--err)" stroke-width="2.4" stroke-linecap="round"/></svg>',
};

// Brand colours (logos are monochrome paths painted in the brand's colour).
const BRAND_COLORS = {
  wordpress: '#21759B', prestashop: '#DF0067', drupal: '#0678BE', joomla: '#5091CD',
  angular: '#DD0031', react: '#58C4DC', vuedotjs: '#41B883', nextdotjs: '#000000', astro: '#17191E',
  jquery: '#0769AD', lodash: '#3492FF', d3: '#F9A03C', chartdotjs: '#FF6384', threedotjs: '#000000',
  bootstrap: '#7952B3', bulma: '#00D1B2', tailwindcss: '#06B6D4',
  cloudflare: '#F38020', akamai: '#0096D6', amazonwebservices: '#FF9900', fastly: '#FF282D',
  stackpath: '#00A9E0', unpkg: '#111111', jsdelivr: '#E84D3D',
  googleanalytics: '#E37400', googletagmanager: '#246FDB', matomo: '#3152A0', adobe: '#EB1000',
  shopify: '#7AB55C', wix: '#0C6EFC', squarespace: '#000000', webflow: '#146EF5', ghost: '#15171A',
  nuxt: '#00DC82', svelte: '#FF3E00', gatsby: '#663399',
  meta: '#0467DF', hotjar: '#FF3C00', plausibleanalytics: '#5850EC',
  anthropic: '#191919', google: '#4285F4', perplexity: '#1FB8CD', apple: '#000000',
  mistralai: '#FA520F', bytedance: '#3C8CFF', duckduckgo: '#DE5833',
};

// Letter badge for brands whose logos are not in Simple Icons.
const monogram = (text, bg, size = 11) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="${bg}"/><text x="12" y="${size > 10 ? 16 : 15.2}" text-anchor="middle" font-family="Inter, 'Segoe UI', sans-serif" font-size="${size}" font-weight="700" fill="#fff">${text}</text></svg>`;

// Logos not available in Simple Icons, drawn by hand.
const DRAWN_BRANDS = {
  aem: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11.5" fill="#1F1F1F"/><circle cx="12" cy="12" r="8.2" fill="#EB6A1E"/><circle cx="12" cy="12" r="6" fill="#1F1F1F"/><path d="M8.4 15.6 12 7.6l3.6 8M9.9 12.6h4.2" fill="none" stroke="#EB6A1E" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  foundation: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="5" fill="#2C3E50"/><path d="M9 17.5v-11h6.5M9 11.8h5" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  moment: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11.5" fill="#4E8C82"/><circle cx="12" cy="12" r="8.6" fill="#E6F2EF"/><path d="M12 6.2V12h4.2" fill="none" stroke="#24433E" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  openai: monogram('O', '#111418'),
  amazon: monogram('a', '#FF9900'),
  commoncrawl: monogram('CC', '#2F6F9F', 9),
  magento: monogram('M', '#EE672F'),
  clarity: monogram('C', '#0078D4'),
  other: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="2.5" width="20" height="14.5" rx="2" fill="#4CAF50"/><path d="M8 21.5h8M12 17v4.5" stroke="#4CAF50" stroke-width="2" stroke-linecap="round"/><g fill="none" stroke="#fff" stroke-width="1.3"><circle cx="12" cy="9.75" r="4.6"/><path d="M7.4 9.75h9.2M12 5.15c1.4 1.3 2 2.9 2 4.6s-.6 3.3-2 4.6c-1.4-1.3-2-2.9-2-4.6s.6-3.3 2-4.6Z"/></g></svg>',
};

function brandIcon(slug) {
  if (DRAWN_BRANDS[slug]) return DRAWN_BRANDS[slug];
  const d = typeof BRAND_PATHS !== 'undefined' && BRAND_PATHS[slug];
  if (!d) return DRAWN_BRANDS.other;
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="${BRAND_COLORS[slug] || '#333'}" d="${d}"/></svg>`;
}
