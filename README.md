# SEO & Tech Analyzer

SEO & Tech Analyzer is a Chrome extension designed to provide a comprehensive analysis of the SEO and technology stack of any web page you visit. This tool helps web developers, SEO specialists, and digital marketers understand the structure, technologies, and optimization levels of websites.

## Features

- **SEO Analysis**:
  - Overall SEO score (0–100)
  - Title and meta description with a length score and the recommended range
  - URL indexability: meta robots, `X-Robots-Tag`, HTTP status, robots.txt rules and canonical
  - Canonical tag: self-referencing, canonicalized to another URL, or missing
  - Open Graph tags, Twitter Card, JSON-LD (with its schema types) and OWL / RDF markup
  - Hreflang alternate languages
  - robots.txt and sitemap (read from robots.txt, `/sitemap.xml`, `/sitemap_index.xml`, `/wp-sitemap.xml`); click to open them
  - Images without alt text, H1–H6 counts, internal and external links, word count
  - Actionable recommendations

- **AI Readiness**:
  - AI readiness score (0–100): can AI search engines and agents reach and read the page? Blocking training crawlers doesn't lower it
  - Content without JavaScript: how much of the text is already in the HTML the server sends, as AI crawlers that don't run JavaScript see it
  - `llms.txt` (checked against the llmstxt.org format) and `llms-full.txt`
  - Markdown version (`Accept: text/markdown` or a `rel="alternate"` link), JSON-LD, indexability, and experimental agent endpoints (A2A agent card, NLWeb)
  - AI crawlers allowed or blocked by robots.txt for the page: OpenAI, Anthropic, Google-Extended, Perplexity, Apple, Meta, Amazon, Mistral AI, DuckDuckGo, Common Crawl and ByteDance, grouped into search and training
  - AI usage preferences for training, AI answers and search, from Content-Signal and Content-Usage (robots.txt and header), TDMRep and `noai`
  - Recommendations

- **Technology Detection** (with version when available):
  - CMS: WordPress, PrestaShop, Adobe Experience Manager, Drupal, Joomla, Shopify, Wix, Squarespace, Webflow, Magento, Ghost
  - Front-end: Angular, React, Vue.js, Next.js, Astro, Nuxt, Svelte, Gatsby, jQuery
  - JavaScript libraries: Lodash, D3.js, Chart.js, Three.js, Moment.js
  - CSS frameworks: Bootstrap, Foundation, Bulma, Tailwind CSS

- **CDN Detection**, from the page's response headers (who serves the page) and from the hosts of its assets:
  - Cloudflare, Akamai, Amazon CloudFront, Fastly, StackPath, unpkg, jsDelivr
  - Other: custom CDN domains, plus Vercel, Netlify, Azure Front Door, Google Cloud, Bunny CDN, KeyCDN, Sucuri and Imperva from their headers

- **Analytics Detection**, showing the tracking IDs found:
  - Google Analytics, Google Tag Manager, Matomo (and Matomo Cloud), Adobe Tag Manager, Meta Pixel, Microsoft Clarity, Hotjar, Plausible

- **PageSpeed**: mobile and desktop Lighthouse performance scores with LCP, CLS, TBT and FCP, from Google PageSpeed Insights

- **Security Detection**:
  - HTTPS
  - Content-Security-Policy, Permissions-Policy (Feature-Policy), Referrer-Policy, Strict-Transport-Security, X-Content-Type-Options, X-Frame-Options, X-XSS-Protection

Hover any row for details, and use **Re-Test!** to run the analysis again.

## Installation

1. Clone or download this repository.
2. Open Chrome and go to `chrome://extensions/`.
3. Enable "Developer mode" at the top right corner.
4. Click on "Load unpacked" and select the folder where you downloaded this repository.
5. The SEO & Tech Analyzer extension should now appear in your extensions list.

## Packaging

To build the zip for the Chrome Web Store and Microsoft Edge Add-ons, run:

```powershell
powershell -ExecutionPolicy Bypass -File package.ps1
```

It writes `dist/seo-tech-analyzer-<version>.zip` with only the files the extension needs. Bump `version` in `manifest.json` before each store update.

## Usage

1. Navigate to any web page you want to analyze.
2. Click on the SEO & Tech Analyzer extension icon in the Chrome toolbar.
3. The extension will display various tabs with detailed information about the web page's SEO metrics, technologies used, CDN providers, analytics tools, and security measures.

### PageSpeed API key

PageSpeed scores come from the [PageSpeed Insights API](https://developers.google.com/speed/docs/insights/v5/get-started). Without a key, requests share a small Google quota that is often used up. If that happens, the Analytics tab asks for a free API key ([get one here](https://developers.google.com/speed/docs/insights/v5/get-started#APIKey)); it is stored locally in the extension.

## Permissions Justification

- `activeTab`: This permission is required to access the currently active tab and analyze the web page content.
- `scripting`: This permission is necessary to execute scripts on the active tab to gather SEO and technology data.
- `storage`: Remembers the last open tab, the optional PageSpeed API key and cached PageSpeed results (one hour).

## Privacy

The analysis runs locally in your browser. Besides the page itself, it only requests files from the analyzed site (such as robots.txt, the sitemap and llms.txt). The only external request is the PageSpeed Insights call, which sends the URL of the analyzed page to Google, and it only happens when you open the Analytics tab.

## Credits

- Brand logos from [Simple Icons](https://simpleicons.org) (CC0 1.0). Logos are trademarks of their respective owners.
- [Inter](https://github.com/rsms/inter) typeface, SIL Open Font License 1.1 (see `fonts/LICENSE-Inter.txt`).

## Contributing

Contributions are welcome! Please fork this repository and submit a pull request for any enhancements, bug fixes, or new features.

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.

## Contact

For any questions or feedback, please contact dev@luisbh.com.

---

Developed by Luis Blanco Hijazo
