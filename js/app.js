/**
 * My Investment Advisor – نقطة الدخول الرئيسية والمزامنة الحية التلقائية
 */

import { loadAppState, syncLiveSnapshot, refreshLiveFxRate } from './data-service.js';
import { closeModal, showToast } from './ui-helpers.js';
import { renderHomePage } from './pages/home.js';
import { renderFxPage } from './pages/fx.js';
import { renderEgxPage } from './pages/egx.js';
import { renderPortfolioPage } from './pages/portfolio.js';
import { renderAlertsPage } from './pages/alerts.js';
import { renderSettingsPage } from './pages/settings.js';

let appState = null;
let currentRoute = 'home';
let currentSub = '';
let isSyncing = false;

const AUTO_REFRESH_MS = 5 * 60 * 1000; // كل 5 دقائق أثناء فتح التطبيق

const ROUTE_SUBTITLES = {
  home: 'الملخص اليومي المباشر للاقتصاد المصري',
  fx: 'سعر الصرف، أذون الخزانة، واستثمارات الأجانب',
  egx: 'البورصة المصرية والأسهم والمؤشرات الفنية الحية',
  portfolio: 'محفظتك الاستثمارية الشخصية',
  alerts: 'التنبيهات الذكية والانتقائية',
  settings: 'الإعدادات، المصادر، وسجل دقة التوقعات'
};

function parseHash() {
  const raw = (location.hash || '#home').replace(/^#/, '');
  const [main, sub] = raw.split('/');
  const valid = ['home', 'fx', 'egx', 'portfolio', 'alerts', 'settings'];
  return {
    route: valid.includes(main) ? main : 'home',
    sub: sub || ''
  };
}

function setLiveStatus(mode, label) {
  const chip = document.getElementById('live-status-chip');
  const sidePill = document.getElementById('connection-status-side');
  if (chip) {
    chip.className = `live-chip ${mode === 'live' ? '' : mode}`;
    chip.textContent = label;
  }
  if (sidePill) {
    const dot = sidePill.querySelector('.status-dot');
    const txt = sidePill.querySelector('span:last-child');
    if (dot) dot.classList.toggle('offline', mode === 'stale' || !navigator.onLine);
    if (txt) {
      if (!navigator.onLine) txt.textContent = 'وضع بدون إنترنت';
      else if (mode === 'syncing') txt.textContent = 'جاري المزامنة الحية...';
      else if (appState?.liveMeta?.lastSnapshotAt) {
        const t = new Date(appState.liveMeta.lastSnapshotAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
        txt.textContent = `مباشر • آخر تحديث ${t}`;
      } else {
        txt.textContent = 'متصل • مباشر';
      }
    }
  }
}

function updateNavUI(route) {
  document.querySelectorAll('[data-route]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.route === route);
  });
  const subEl = document.getElementById('header-subtitle');
  if (subEl) subEl.textContent = ROUTE_SUBTITLES[route] || '';

  const unread = (appState?.alerts || []).filter((a) => !a.read).length;
  const sideBadge = document.getElementById('side-alert-badge');
  const bottomBadge = document.getElementById('bottom-alert-badge');
  [sideBadge, bottomBadge].forEach((b) => {
    if (!b) return;
    b.hidden = unread <= 0;
    b.textContent = unread > 9 ? '9+' : String(unread);
  });
}

function renderCurrentRoute() {
  const container = document.getElementById('app-content');
  if (!container || !appState) return;

  updateNavUI(currentRoute);

  const actions = { navigate, reloadState, closeModal };

  switch (currentRoute) {
    case 'home': renderHomePage(container, appState, actions); break;
    case 'fx': renderFxPage(container, appState, actions, currentSub || 'exchange'); break;
    case 'egx': renderEgxPage(container, appState, actions); break;
    case 'portfolio': renderPortfolioPage(container, appState, actions); break;
    case 'alerts': renderAlertsPage(container, appState, actions); break;
    case 'settings': renderSettingsPage(container, appState, actions); break;
    default: renderHomePage(container, appState, actions);
  }
}

function navigate(target) {
  const nextHash = `#${target}`;
  if (location.hash === nextHash) {
    const parsed = parseHash();
    currentRoute = parsed.route;
    currentSub = parsed.sub;
    renderCurrentRoute();
  } else {
    location.hash = nextHash;
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
}

async function reloadState(shouldRender = true) {
  appState = await loadAppState();
  if (shouldRender) renderCurrentRoute();
  else updateNavUI(currentRoute);
}

async function performLiveSync({ manual = false } = {}) {
  if (isSyncing || !navigator.onLine) return;
  isSyncing = true;
  const refreshBtn = document.getElementById('btn-refresh-data');
  if (refreshBtn) {
    refreshBtn.classList.add('spinning');
    refreshBtn.disabled = true;
  }
  setLiveStatus('syncing', 'تحديث...');

  const [snapRes, fxRes] = await Promise.all([
    syncLiveSnapshot({ triggerNotifications: true }),
    appState?.indicators?.usd_egp ? refreshLiveFxRate(appState.indicators.usd_egp) : Promise.resolve({ ok: false })
  ]);

  await reloadState(true);

  if (refreshBtn) {
    refreshBtn.classList.remove('spinning');
    refreshBtn.disabled = false;
  }
  isSyncing = false;

  if (snapRes.ok || fxRes.ok) {
    setLiveStatus('live', 'مباشر');
    if (manual) {
      const rate = fxRes.ok ? fxRes.rate : appState?.indicators?.usd_egp?.spotRef;
      showToast(`تم تحديث البيانات المباشرة بنجاح (الدولار: ${rate ? rate.toFixed(2) : '—'} ج.م)`, 'success');
    }
  } else {
    setLiveStatus('stale', 'محفوظ');
    if (manual) showToast('تعذر الاتصال بالمصادر الحية حالياً. تُعرض آخر بيانات محفوظة.', 'warn', 4000);
  }
}

function updateOnlineStatus() {
  const offline = !navigator.onLine;
  const banner = document.getElementById('offline-banner');
  if (banner) banner.hidden = !offline;
  if (offline) setLiveStatus('stale', 'بدون إنترنت');
  else setLiveStatus('live', 'مباشر');
}

async function registerSW() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    try {
      await navigator.serviceWorker.register('./sw.js');
      navigator.serviceWorker.addEventListener('message', (event) => {
        if (event.data && event.data.type === 'NAVIGATE' && event.data.url) {
          const hashIdx = event.data.url.indexOf('#');
          if (hashIdx >= 0) navigate(event.data.url.slice(hashIdx + 1));
        }
      });
    } catch {
      // ignore in restricted environments
    }
  }
}

async function init() {
  document.querySelectorAll('[data-route]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.route));
  });

  document.getElementById('btn-open-menu')?.addEventListener('click', () => navigate('settings'));
  document.getElementById('modal-close')?.addEventListener('click', closeModal);
  document.getElementById('modal-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-backdrop') closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });

  document.getElementById('btn-refresh-data')?.addEventListener('click', () => performLiveSync({ manual: true }));

  window.addEventListener('hashchange', () => {
    const parsed = parseHash();
    currentRoute = parsed.route;
    currentSub = parsed.sub;
    renderCurrentRoute();
    window.scrollTo({ top: 0, behavior: 'instant' });
  });

  window.addEventListener('online', () => {
    updateOnlineStatus();
    performLiveSync({ manual: false });
  });
  window.addEventListener('offline', updateOnlineStatus);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && navigator.onLine) {
      const last = appState?.liveMeta?.lastCheckedAt ? new Date(appState.liveMeta.lastCheckedAt).getTime() : 0;
      if (Date.now() - last > AUTO_REFRESH_MS) performLiveSync({ manual: false });
    }
  });

  const initial = parseHash();
  currentRoute = initial.route;
  currentSub = initial.sub;

  // Render immediately from local cache, then auto-sync live snapshot & live FX
  await reloadState(true);
  updateOnlineStatus();
  registerSW();

  if (navigator.onLine) {
    performLiveSync({ manual: false });
  }

  setInterval(() => {
    if (document.visibilityState === 'visible' && navigator.onLine) {
      performLiveSync({ manual: false });
    }
  }, AUTO_REFRESH_MS);
}

init();
