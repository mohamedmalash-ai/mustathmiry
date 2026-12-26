/**
 * My Investment Advisor – خدمة البيانات المباشرة (Live Snapshot + Browser FX APIs + IndexedDB)
 * تدمج البيانات الحية تلقائياً دون المساس بمحفظتك أو إعداداتك أو أسهمك اليدوية.
 */

import { getAll, getById, putItem, putMany } from './db.js';
import {
  DEFAULT_SETTINGS,
  INITIAL_INDICATORS,
  INITIAL_EVENTS,
  INITIAL_STOCKS,
  INITIAL_ALERTS,
  INITIAL_FORECASTS
} from './seed-data.js';
import { shouldNotify, showLocalNotification } from './notifications.js';

export async function ensureSeeded() {
  const existing = await getById('meta', 'initialized');
  if (!existing) {
    await putMany('indicators', INITIAL_INDICATORS);
    await putMany('events', INITIAL_EVENTS);
    await putMany('stocks', INITIAL_STOCKS);
    await putMany('alerts', INITIAL_ALERTS);
    await putMany('forecasts', INITIAL_FORECASTS);
    await putItem('settings', DEFAULT_SETTINGS);
    await putItem('meta', {
      id: 'initialized',
      version: '2.0.0',
      initializedAt: new Date().toISOString()
    });
  }
}

export async function loadAppState() {
  await ensureSeeded();
  const [indicatorsArr, events, stocks, portfolio, alerts, forecasts, settingsDoc, liveMeta] = await Promise.all([
    getAll('indicators'),
    getAll('events'),
    getAll('stocks'),
    getAll('portfolio'),
    getAll('alerts'),
    getAll('forecasts'),
    getById('settings', 'user_settings'),
    getById('meta', 'live_sync')
  ]);

  const indicators = {};
  for (const ind of indicatorsArr) indicators[ind.id] = ind;

  events.sort((a, b) => String(b.publishedAt || b.date || '').localeCompare(String(a.publishedAt || a.date || '')));
  alerts.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  forecasts.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

  return {
    indicators,
    events,
    stocks,
    portfolio,
    alerts,
    forecasts,
    settings: { ...DEFAULT_SETTINGS, ...(settingsDoc || {}) },
    liveMeta: liveMeta || null
  };
}

/**
 * جلب ملف البيانات الحية المولّد تلقائياً عبر GitHub Actions (data/live-snapshot.json)
 * ودمجه في IndexedDB مع الاحتفاظ بكل تعديلات المستخدم الشخصية.
 */
export async function syncLiveSnapshot({ triggerNotifications = true } = {}) {
  try {
    const res = await fetch(`./data/live-snapshot.json?t=${Date.now()}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(8000)
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const snap = await res.json();
    if (!snap || !snap.generatedAt) return { ok: false, error: 'Invalid snapshot' };

    const state = await loadAppState();
    const prevUsd = state.indicators.usd_egp?.spotRef || state.indicators.usd_egp?.mid || null;

    // 1. Update USD/EGP & FX crosses + 3mo history
    if (snap.fx && snap.fx.usdEgp) {
      const curUsd = state.indicators.usd_egp || { id: 'usd_egp' };
      const updatedUsd = {
        ...curUsd,
        spotRef: snap.fx.usdEgp,
        spotSource: snap.fx.source,
        spotUpdatedAt: snap.fx.updatedAt || snap.generatedAt,
        spotDataType: 'market',
        crosses: snap.fx.crosses || curUsd.crosses || null,
        dailyChangePct: snap.fx.dailyChangePct ?? curUsd.dailyChangePct,
        weeklyChangePct: snap.fx.weeklyChangePct ?? curUsd.weeklyChangePct,
        monthlyChangePct: snap.fx.monthlyChangePct ?? curUsd.monthlyChangePct,
        history: (Array.isArray(snap.fx.history) && snap.fx.history.length >= 2) ? snap.fx.history : curUsd.history
      };
      await putItem('indicators', updatedUsd);

      // Generate an automatic alert if FX moved ≥ 0.6% since previous local reading
      if (triggerNotifications && prevUsd && Math.abs((snap.fx.usdEgp - prevUsd) / prevUsd) * 100 >= 0.6) {
        const diffPct = ((snap.fx.usdEgp - prevUsd) / prevUsd) * 100;
        const alertId = `al_fx_${new Date().toISOString().slice(0, 13)}`;
        const already = state.alerts.find((a) => a.id === alertId);
        if (!already) {
          const newAlert = {
            id: alertId,
            title: 'تحرك ملحوظ في سعر الدولار المباشر',
            summary: `تحرك السعر المرجعي للدولار بنسبة ${diffPct > 0 ? '+' : ''}${diffPct.toFixed(2)}% ليصل إلى ${snap.fx.usdEgp.toFixed(2)} ج.م.`,
            egpImpact: diffPct > 0 ? 'سلبي' : 'إيجابي',
            timeframe: 'فوري',
            importance: Math.abs(diffPct) >= 1.5 ? 'عاجل' : 'مهم',
            category: 'cbe',
            action: 'راجع السعر الرسمي في البنك المركزي وقارن بسعر التعادل في حاسبة الأذون.',
            createdAt: new Date().toISOString(),
            source: snap.fx.source,
            read: false
          };
          await putItem('alerts', newAlert);
          if (state.settings.browserAlertsEnabled && shouldNotify(newAlert, state.settings)) {
            showLocalNotification(newAlert);
          }
        }
      }
    }

    // 2. Update global markets (DXY, Gold, Brent Oil)
    if (snap.global) {
      const curMacro = state.indicators.macro_external || { id: 'macro_external' };
      const updatedMacro = {
        ...curMacro,
        dxyValue: snap.global.dxy?.value ?? curMacro.dxyValue,
        dxyChangePct: snap.global.dxy?.changePct ?? curMacro.dxyChangePct,
        dxyDate: snap.global.dxy?.date ?? curMacro.dxyDate,
        goldUsd: snap.global.gold?.value ?? curMacro.goldUsd,
        goldChangePct: snap.global.gold?.changePct ?? curMacro.goldChangePct,
        goldDate: snap.global.gold?.date ?? curMacro.goldDate,
        brentUsd: snap.global.brent?.value ?? curMacro.brentUsd,
        brentChangePct: snap.global.brent?.changePct ?? curMacro.brentChangePct,
        brentDate: snap.global.brent?.date ?? curMacro.brentDate
      };
      await putItem('indicators', updatedMacro);
    }

    // 3. Update EGX30 index
    if (snap.egx30 && snap.egx30.value) {
      const curEgx = state.indicators.egx_market || { id: 'egx_market' };
      const updatedEgx = {
        ...curEgx,
        egx30: {
          ...(curEgx.egx30 || {}),
          value: snap.egx30.value,
          changePct: snap.egx30.changePct ?? curEgx.egx30?.changePct,
          volume: snap.egx30.volume ?? curEgx.egx30?.volume,
          date: snap.egx30.date
        },
        updatedAt: snap.egx30.date || curEgx.updatedAt
      };
      await putItem('indicators', updatedEgx);
    }

    // 4. Merge all 10 live EGX stocks with real technical indicators (preserve custom user-added stocks)
    if (Array.isArray(snap.stocks) && snap.stocks.length > 0) {
      const existingMap = new Map(state.stocks.map((s) => [s.id, s]));
      const merged = snap.stocks.map((liveStock) => {
        const old = existingMap.get(liveStock.id);
        return {
          ...(old || {}),
          ...liveStock,
          // Keep user custom targetPrice if previously set
          targetPrice: liveStock.targetPrice ?? old?.targetPrice ?? null
        };
      });
      await putMany('stocks', merged);
    }

    // 5. Merge live Arabic economic news headlines (deduplicate by id)
    if (Array.isArray(snap.news) && snap.news.length > 0) {
      const existingIds = new Set(state.events.map((e) => e.id));
      const newEvents = snap.news.filter((n) => !existingIds.has(n.id));
      if (newEvents.length > 0) {
        await putMany('events', newEvents);
        // Auto-add an alert for the newest important/urgent headline if first sync after boot
        const existingAlertIds = new Set(state.alerts.map((a) => a.id));
        const topNew = newEvents.find((n) => n.importance === 'عاجل' || n.importance === 'مهم');
        if (triggerNotifications && topNew && !existingAlertIds.has(`al_${topNew.id}`)) {
          const al = {
            id: `al_${topNew.id}`,
            title: topNew.title,
            summary: `خبر حيّ جديد من «${topNew.source}» — ${topNew.whyItMatters}`,
            egpImpact: topNew.egpImpact,
            timeframe: topNew.timeframe,
            importance: topNew.importance,
            category: topNew.category,
            action: topNew.takeaway,
            createdAt: topNew.publishedAt || new Date().toISOString(),
            source: topNew.source,
            read: false
          };
          await putItem('alerts', al);
        }
      }
    }

    await putItem('meta', {
      id: 'live_sync',
      lastSnapshotAt: snap.generatedAt,
      lastCheckedAt: new Date().toISOString(),
      status: 'live',
      stocksCount: (snap.stocks || []).length,
      newsCount: (snap.news || []).length
    });

    return { ok: true, snapshot: snap };
  } catch (err) {
    return { ok: false, error: err.message || 'تعذر جلب لقطة البيانات الحية' };
  }
}

/**
 * جلب سعر صرف الدولار والعملات الرئيسية لحظياً من متصفح المستخدم (CORS-friendly)
 */
export async function refreshLiveFxRate(currentUsdIndicator) {
  const endpoints = [
    {
      url: 'https://open.er-api.com/v6/latest/USD',
      source: 'ExchangeRate-API (مباشر)',
      parse: (json) => {
        if (!json?.rates?.EGP) return null;
        return {
          usdEgp: Number(json.rates.EGP),
          crosses: {
            eurEgp: json.rates.EUR ? Number((json.rates.EGP / json.rates.EUR).toFixed(2)) : null,
            gbpEgp: json.rates.GBP ? Number((json.rates.EGP / json.rates.GBP).toFixed(2)) : null,
            sarEgp: json.rates.SAR ? Number((json.rates.EGP / json.rates.SAR).toFixed(2)) : null,
            aedEgp: json.rates.AED ? Number((json.rates.EGP / json.rates.AED).toFixed(2)) : null
          }
        };
      }
    },
    {
      url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
      source: 'Currency API CDN (مباشر)',
      parse: (json) => {
        if (!json?.usd?.egp) return null;
        return {
          usdEgp: Number(json.usd.egp),
          crosses: {
            eurEgp: json.usd.eur ? Number((json.usd.egp / json.usd.eur).toFixed(2)) : null,
            gbpEgp: json.usd.gbp ? Number((json.usd.egp / json.usd.gbp).toFixed(2)) : null,
            sarEgp: json.usd.sar ? Number((json.usd.egp / json.usd.sar).toFixed(2)) : null,
            aedEgp: json.usd.aed ? Number((json.usd.egp / json.usd.aed).toFixed(2)) : null
          }
        };
      }
    }
  ];

  let lastError = null;
  for (const ep of endpoints) {
    try {
      const res = await fetch(ep.url, { signal: AbortSignal.timeout(7000), cache: 'no-store' });
      if (!res.ok) continue;
      const parsed = ep.parse(await res.json());
      if (parsed && parsed.usdEgp > 10 && parsed.usdEgp < 500) {
        const updated = {
          ...currentUsdIndicator,
          spotRef: Number(parsed.usdEgp.toFixed(4)),
          crosses: parsed.crosses || currentUsdIndicator.crosses || null,
          spotSource: ep.source,
          spotUpdatedAt: new Date().toISOString(),
          spotDataType: 'market'
        };
        await putItem('indicators', updated);
        return { ok: true, indicator: updated, rate: parsed.usdEgp, source: ep.source };
      }
    } catch (err) {
      lastError = err;
    }
  }

  return {
    ok: false,
    error: lastError ? 'تعذر الاتصال بمصدر سعر الصرف الفوري حالياً.' : 'لم تتوفر استجابة صالحة من المصدر.'
  };
}

export async function saveSettings(nextSettings) {
  const merged = { ...DEFAULT_SETTINGS, ...nextSettings, id: 'user_settings' };
  await putItem('settings', merged);
  return merged;
}

export async function saveIndicator(indicator) {
  return putItem('indicators', indicator);
}

export async function saveStock(stock) {
  return putItem('stocks', stock);
}

export async function saveEvent(event) {
  return putItem('events', event);
}

export async function saveAlert(alert) {
  return putItem('alerts', alert);
}

export async function saveForecast(forecast) {
  return putItem('forecasts', forecast);
}

export async function saveHolding(holding) {
  return putItem('portfolio', holding);
}
