// Analytics tools shown in the Analytics tab (detection runs in collectTechData).

const ANALYTICS_TOOLS = [
  { name: 'Google Analytics', icon: 'googleanalytics' },
  { name: 'Google Tag Manager', icon: 'googletagmanager' },
  { name: 'Matomo', icon: 'matomo' },
  { name: 'Adobe Tag Manager', icon: 'adobe' },
  { name: 'Meta Pixel', icon: 'meta' },
  { name: 'Microsoft Clarity', icon: 'clarity' },
  { name: 'Hotjar', icon: 'hotjar' },
  { name: 'Plausible', icon: 'plausibleanalytics' },
];

function analyzeAnalytics(techData) {
  // Comes from the page's own JS world: keep only well-formed values.
  const found = techData?.analytics && typeof techData.analytics === 'object' ? techData.analytics : {};
  const tools = ANALYTICS_TOOLS.map((t) => {
    const ids = Array.isArray(found[t.name]?.ids) ? found[t.name].ids : [];
    return {
      ...t,
      detected: !!found[t.name]?.detected,
      ids: ids.filter((id) => typeof id === 'string').map((id) => id.slice(0, 40)).slice(0, 4),
    };
  });
  return { tools, detected: tools.filter((t) => t.detected).length };
}
