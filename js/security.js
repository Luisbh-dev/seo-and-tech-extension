// Security checks: HTTPS and the usual security response headers.

const SECURITY_HEADERS = [
  {
    label: 'Content Security Policy', headers: ['content-security-policy'], meta: 'metaCsp',
    help: 'Restricts which scripts, styles and other resources the page may load.',
  },
  {
    label: 'Permissions Policy', headers: ['permissions-policy', 'feature-policy'],
    help: 'Controls access to browser features such as camera, geolocation or microphone (formerly Feature-Policy).',
  },
  {
    label: 'Referrer Policy', headers: ['referrer-policy'], meta: 'metaReferrer',
    help: 'Controls how much referrer information is sent with requests.',
  },
  {
    label: 'Strict Transport Security', headers: ['strict-transport-security'],
    help: 'Forces browsers to use HTTPS for future visits (HSTS).',
  },
  {
    label: 'X Content Type Options', headers: ['x-content-type-options'],
    help: 'Stops browsers from MIME-sniffing responses (nosniff).',
  },
  {
    label: 'X Frame Options', headers: ['x-frame-options'], cspDirective: 'frame-ancestors',
    help: 'Protects against clickjacking. CSP frame-ancestors is the modern equivalent.',
  },
  {
    label: 'X XSS Protection', headers: ['x-xss-protection'], legacy: true,
    help: 'Legacy XSS filter header; modern browsers ignore it in favour of CSP, so it isn’t needed.',
  },
];

function analyzeSecurity(page, net) {
  const headers = net?.document?.headers || null;
  const https = (page?.protocol || '') === 'https:';
  const csp = headers?.['content-security-policy'] || page?.metaCsp || '';

  const items = SECURITY_HEADERS.map((def) => {
    const name = def.headers.find((h) => headers?.[h]);
    let value = name ? headers[name] : null;
    let source = name ? `${name} header` : null;
    if (!value && def.meta && page?.[def.meta]) { value = page[def.meta]; source = 'meta tag'; }
    if (!value && def.cspDirective && new RegExp(`(^|;)\\s*${def.cspDirective}\\b`, 'i').test(csp)) {
      value = (csp.match(new RegExp(`${def.cspDirective}[^;]*`, 'i')) || [])[0];
      source = 'CSP directive';
    }
    const reportOnly = !value && def.headers[0] === 'content-security-policy' && headers?.['content-security-policy-report-only'];
    const note = reportOnly ? 'Only a Content-Security-Policy-Report-Only header was found: violations are reported, not blocked.' : null;
    return { label: def.label, help: def.help, legacy: !!def.legacy, present: !!value, value, source, note };
  });

  return {
    https,
    headersAvailable: !!headers,
    error: net?.document?.error || null,
    items,
    present: items.filter((i) => i.present).length,
  };
}
