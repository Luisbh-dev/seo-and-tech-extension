// Popup controller: runs the collectors in the active tab and renders each panel.

const TABS = ['seo', 'ai', 'tech', 'cdn', 'analytics', 'security'];

const state = {
  tab: null,
  url: '',
  activeTab: 'seo',
  runId: 0,
  running: false,
  analytics: null, // null while loading, an Error on failure, or the analysis result
  psi: { mobile: null, desktop: null },
  psiStarted: false,
  psiForce: false,
  psiHasKey: false,
};

document.addEventListener('DOMContentLoaded', init);

async function init() {
  document.querySelectorAll('[data-icon]').forEach((el) => { el.innerHTML = ICONS[el.dataset.icon] || ''; });

  const tabs = document.querySelector('.tabs');
  tabs.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tab]');
    if (btn) selectTab(btn.dataset.tab);
  });
  tabs.addEventListener('keydown', onTabKeydown);
  document.addEventListener('click', onAction);
  document.addEventListener('submit', onSubmit);
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[data-open]')) {
      e.preventDefault();
      openUrl(e.target.dataset.open);
    }
  });
  const scroller = document.querySelector('.app');
  scroller.addEventListener('scroll', () => {
    tabs.classList.toggle('stuck', scroller.scrollTop > document.querySelector('.app-header').offsetHeight);
  }, { passive: true });
  setupTooltip();

  const { lastTab } = await chrome.storage.local.get('lastTab');
  selectTab(TABS.includes(lastTab) ? lastTab : 'seo', { persist: false });

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  state.tab = tab || null;
  runAnalysis();
}

// ---------- Analysis ----------

function exec(func, world) {
  return chrome.scripting
    .executeScript({ target: { tabId: state.tab.id }, func, world })
    .then((results) => {
      const result = results?.[0]?.result;
      if (result == null) throw new Error('The page did not return any data.');
      return result;
    });
}

const isBlockedError = (err) => /cannot be scripted|cannot access|chrome:\/\/|extensions gallery|webstore/i.test(err?.message || '');

async function runAnalysis({ force = false } = {}) {
  const runId = ++state.runId;
  state.url = state.tab?.url || '';
  state.analytics = null;
  state.psi = { mobile: null, desktop: null };
  state.psiStarted = false;
  state.psiForce = force;
  setRunning(true);

  if (!state.tab || !/^https?:\/\//i.test(state.url)) {
    TABS.forEach((t) => setPanel(t, renderUnsupported(state.url)));
    setRunning(false);
    return;
  }

  TABS.forEach((t) => setPanel(t, renderLoading()));
  const current = () => runId === state.runId;

  const pageP = exec(collectPageData, 'ISOLATED');
  const netP = exec(collectNetworkData, 'ISOLATED');
  const techP = exec(collectTechData, 'MAIN');
  const aiP = exec(collectAiData, 'ISOLATED');
  aiP.catch(() => {}); // only awaited when the page data arrives

  const techDone = techP.then(
    (techData) => {
      if (!current()) return;
      renderSafely('tech', () => renderTech(analyzeTechnologies(techData)));
      try {
        state.analytics = analyzeAnalytics(techData);
      } catch (err) {
        state.analytics = err;
      }
      renderAnalyticsPanel();
    },
    (err) => {
      if (!current()) return;
      if (isBlockedError(err)) return; // handled below with the other panels
      setPanel('tech', renderError(err));
      state.analytics = err instanceof Error ? err : new Error(String(err));
      renderAnalyticsPanel();
    },
  );

  const [pageR, netR] = await Promise.allSettled([pageP, netP]);
  if (!current()) return;

  if (pageR.status === 'rejected') {
    const err = pageR.reason;
    if (isBlockedError(err)) {
      TABS.forEach((t) => setPanel(t, renderUnsupported(state.url)));
    } else {
      ['seo', 'ai', 'cdn', 'security'].forEach((t) => setPanel(t, renderError(err)));
    }
  } else {
    const page = pageR.value;
    const net = netR.status === 'fulfilled' ? netR.value : null;
    let seo = null;
    renderSafely('seo', () => renderSEO(seo = analyzeSEO(page, net)));
    renderSafely('cdn', () => renderCDN(analyzeCDN(page, net), state.url));
    renderSafely('security', () => renderSecurity(analyzeSecurity(page, net), state.url));

    const aiR = await aiP.then((value) => ({ value }), (reason) => ({ reason }));
    if (!current()) return;
    if (aiR.reason) setPanel('ai', renderError(aiR.reason));
    else renderSafely('ai', () => renderAI(analyzeAI(page, net, aiR.value, seo)));
  }

  await techDone;
  if (current()) setRunning(false);
}

function renderSafely(panel, build) {
  try {
    setPanel(panel, build());
  } catch (err) {
    console.error(err);
    setPanel(panel, renderError(err));
  }
}

function renderAnalyticsPanel() {
  if (!/^https?:\/\//i.test(state.url)) return;
  renderSafely('analytics', () => renderAnalytics(state.analytics, state.url, state.psi, state.psiHasKey));
  maybeRunPageSpeed();
}

// ---------- PageSpeed ----------

async function maybeRunPageSpeed() {
  if (state.activeTab !== 'analytics' || state.psiStarted || !state.url) return;
  if (!document.querySelector('#panel-analytics [data-psi]')) return;
  state.psiStarted = true;

  if (!isPublicUrl(state.url)) {
    const error = 'PageSpeed Insights can’t reach local or private addresses';
    state.psi = { mobile: { error }, desktop: { error } };
    updatePsiRows();
    return;
  }

  const runId = state.runId;
  state.psi = { mobile: { loading: true }, desktop: { loading: true } };
  updatePsiRows();
  state.psiHasKey = !!(await getPageSpeedKey());
  for (const strategy of ['mobile', 'desktop']) {
    getPageSpeed(state.url, strategy, { force: state.psiForce })
      .then((data) => ({ data }))
      .catch((err) => ({ error: err?.message || String(err), code: err?.code }))
      .then((entry) => {
        if (runId !== state.runId) return;
        state.psi[strategy] = entry;
        updatePsiRows(strategy);
      });
  }
}

function updatePsiRows(only) {
  for (const strategy of only ? [only] : ['mobile', 'desktop']) {
    const row = document.querySelector(`#panel-analytics [data-psi="${strategy}"]`);
    if (row) row.outerHTML = psiRow(strategy, state.psi[strategy], state.url);
  }
  // Show or hide the API key form without wiping what the user is typing.
  const box = document.querySelector('#panel-analytics [data-psi-key]');
  if (box && psiNeedsKey(state.psi) !== !!box.querySelector('form')) {
    box.innerHTML = psiKeyForm(state.psi, state.psiHasKey);
  }
}

async function onSubmit(e) {
  const form = e.target.closest('[data-form="psi-key"]');
  if (!form) return;
  e.preventDefault();
  const key = form.elements.key.value.trim();
  if (!key) return;
  await setPageSpeedKey(key);
  state.psiStarted = false;
  state.psiForce = true;
  state.psi = { mobile: null, desktop: null };
  renderAnalyticsPanel();
}

// ---------- UI plumbing ----------

function setPanel(name, html) {
  document.getElementById(`panel-${name}`).innerHTML = html;
  syncRetestButtons();
}

function setRunning(running) {
  state.running = running;
  syncRetestButtons();
}

function syncRetestButtons() {
  document.querySelectorAll('[data-action="retest"]').forEach((btn) => {
    btn.disabled = state.running;
    btn.textContent = state.running ? 'Testing…' : 'Re-Test!';
  });
}

function selectTab(name, { persist = true } = {}) {
  state.activeTab = name;
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    const on = btn.dataset.tab === name;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-selected', String(on));
    btn.tabIndex = on ? 0 : -1;
  });
  document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('active', p.id === `panel-${name}`));

  const scroller = document.querySelector('.app');
  const headerHeight = document.querySelector('.app-header').offsetHeight;
  if (scroller.scrollTop > headerHeight) scroller.scrollTop = headerHeight;

  if (persist) chrome.storage.local.set({ lastTab: name });
  if (name === 'analytics') maybeRunPageSpeed();
}

function onTabKeydown(e) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
  e.preventDefault();
  const i = TABS.indexOf(state.activeTab);
  const next = e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1
    : (i + (e.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length;
  selectTab(TABS[next]);
  document.querySelector(`[data-tab="${TABS[next]}"]`).focus();
}

function onAction(e) {
  if (e.target.closest('[data-action="retest"]')) {
    if (!state.running) runAnalysis({ force: true });
    return;
  }
  const link = e.target.closest('[data-open]');
  if (link) openUrl(link.dataset.open);
}

function openUrl(url) {
  if (/^https?:\/\//i.test(url || '')) chrome.tabs.create({ url });
}

function setupTooltip() {
  const tip = document.getElementById('tooltip');
  let current = null;

  const hide = () => {
    current = null;
    tip.hidden = true;
  };
  const show = (el) => {
    current = el;
    tip.textContent = el.dataset.tip;
    tip.hidden = false;
    const r = el.getBoundingClientRect();
    const t = tip.getBoundingClientRect();
    const viewW = Math.min(window.innerWidth, document.body.clientWidth);
    const viewH = Math.min(window.innerHeight, document.body.clientHeight || window.innerHeight);
    let top = r.bottom + 8;
    if (top + t.height > viewH - 8) top = Math.max(8, r.top - t.height - 8);
    const left = Math.max(8, Math.min(r.left + r.width / 2 - t.width / 2, viewW - t.width - 8));
    tip.style.top = `${top}px`;
    tip.style.left = `${left}px`;
  };

  document.addEventListener('mouseover', (e) => {
    const el = e.target.closest('[data-tip]');
    if (el && el !== current) show(el);
    else if (!el && current) hide();
  });
  document.addEventListener('focusin', (e) => {
    const el = e.target.closest('[data-tip]');
    if (el) show(el); else hide();
  });
  document.addEventListener('mouseleave', hide);
  document.querySelector('.app').addEventListener('scroll', hide, { passive: true });
}
