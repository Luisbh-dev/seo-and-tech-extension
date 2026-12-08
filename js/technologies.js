// Technology groups shown in the Technologies tab. Detection itself runs in the page
// (collectTechData in collectors.js); this file only decides what is shown and how.

const TECH_GROUPS = [
  {
    title: 'Content Management System (CMS)',
    items: [
      { name: 'WordPress', icon: 'wordpress' },
      { name: 'PrestaShop', icon: 'prestashop' },
      { name: 'Adobe Experience Manager', icon: 'aem' },
      { name: 'Drupal', icon: 'drupal' },
      { name: 'Joomla', icon: 'joomla' },
      { name: 'Shopify', icon: 'shopify' },
      { name: 'Wix', icon: 'wix' },
      { name: 'Squarespace', icon: 'squarespace' },
      { name: 'Webflow', icon: 'webflow' },
      { name: 'Magento', icon: 'magento' },
      { name: 'Ghost', icon: 'ghost' },
    ],
  },
  {
    title: 'Front-end Technologies',
    items: [
      { name: 'Angular', icon: 'angular' },
      { name: 'React', icon: 'react' },
      { name: 'Vue.js', icon: 'vuedotjs' },
      { name: 'Next.js', icon: 'nextdotjs' },
      { name: 'Astro', icon: 'astro' },
      { name: 'Nuxt', icon: 'nuxt' },
      { name: 'Svelte', icon: 'svelte' },
      { name: 'Gatsby', icon: 'gatsby' },
      { name: 'jQuery', icon: 'jquery' },
    ],
  },
  {
    title: 'JavaScript Libraries',
    items: [
      { name: 'Lodash', icon: 'lodash' },
      { name: 'D3.js', icon: 'd3' },
      { name: 'Chart.js', icon: 'chartdotjs' },
      { name: 'Three.js', icon: 'threedotjs' },
      { name: 'Moment.js', icon: 'moment' },
    ],
  },
  {
    title: 'CSS Frameworks',
    items: [
      { name: 'Bootstrap', icon: 'bootstrap' },
      { name: 'Foundation', icon: 'foundation' },
      { name: 'Bulma', icon: 'bulma' },
      { name: 'Tailwind CSS', icon: 'tailwindcss' },
    ],
  },
];

function analyzeTechnologies(techData) {
  // collectTechData runs in the page's own JS world, so treat its output as untrusted.
  const tech = techData?.tech && typeof techData.tech === 'object' ? techData.tech : {};
  const groups = TECH_GROUPS.map((group) => ({
    title: group.title,
    items: group.items.map((item) => {
      const found = tech[item.name];
      return {
        ...item,
        detected: !!found?.detected,
        version: found?.detected && typeof found.version === 'string' ? found.version.slice(0, 24) : null,
      };
    }),
  }));
  const detected = groups.reduce((n, g) => n + g.items.filter((i) => i.detected).length, 0);
  return { groups, detected };
}
