/**
 * مستثمري – خدمة إدارة البيانات والتحديث المباشر (تعمل بدون خادم خاص)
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
      version: '1.0.0',
      initializedAt: new Date().toISOString()
    });
  }
}

export async function loadAppState() {
  await ensureSeeded();
  const [indicatorsArr, events, stocks, portfolio, alerts, forecasts, settingsDoc] = await Promise.all([
    getAll('indicators'),
    getAll('events'),
    getAll('stocks'),
    getAll('portfolio'),
    getAll('alerts'),
    getAll('forecasts'),
    getById('settings', 'user_settings')
  ]);

  const indicators = {};
  for (const ind of indicatorsArr) indicators[ind.id] = ind;

  events.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  alerts.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  forecasts.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

  return {
    indicators,
    events,
    stocks,
    portfolio,
    alerts,
    forecasts,
    settings: { ...DEFAULT_SETTINGS, ...(settingsDoc || {}) }
  };
}

/**
 * جلب سعر صرف الدولار/الجنيه المرجعي الفوري من واجهة مجانية داعمة لـ CORS
 * لا تستبدل السعر الرسمي للبنك المركزي، بل تضيف قراءة "مصدر مالي منشور" مع تاريخ التحديث.
 */
export async function refreshLiveFxRate(currentUsdIndicator) {
  const endpoints = [
    {
      url: 'https://open.er-api.com/v6/latest/USD',
      source: 'ExchangeRate-API (سعر مرجعي فوري)',
      parse: (json) => (json && json.rates && json.rates.EGP ? Number(json.rates.EGP) : null)
    },
    {
      url: 'https://api.exchangerate-api.com/v4/latest/USD',
      source: 'ExchangeRate-API v4 (سعر مرجعي فوري)',
      parse: (json) => (json && json.rates && json.rates.EGP ? Number(json.rates.EGP) : null)
    }
  ];

  let lastError = null;
  for (const ep of endpoints) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 7000);
      const res = await fetch(ep.url, { signal: ctrl.signal, cache: 'no-store' });
      clearTimeout(timer);
      if (!res.ok) continue;
      const json = await res.json();
      const rate = ep.parse(json);
      if (rate && rate > 10 && rate < 500) {
        const prev = Number(currentUsdIndicator.spotRef || currentUsdIndicator.mid || rate);
        const dailyChange = prev ? ((rate - prev) / prev) * 100 : null;
        const todayStr = new Date().toISOString().slice(0, 10);

        const updatedHistory = [...(currentUsdIndicator.history || [])];
        const liveLabel = 'تحديث فوري';
        const existingLiveIdx = updatedHistory.findIndex((h) => h.label === liveLabel);
        if (existingLiveIdx >= 0) updatedHistory[existingLiveIdx] = { label: liveLabel, value: Number(rate.toFixed(2)) };
        else updatedHistory.push({ label: liveLabel, value: Number(rate.toFixed(2)) });

        const updated = {
          ...currentUsdIndicator,
          spotRef: Number(rate.toFixed(4)),
          spotSource: ep.source,
          spotUpdatedAt: new Date().toISOString(),
          spotDataType: 'market',
          liveDailyDiffPct: dailyChange !== null ? Number(dailyChange.toFixed(2)) : null,
          history: updatedHistory,
          lastFetchDate: todayStr
        };
        await putItem('indicators', updated);
        return { ok: true, indicator: updated, rate, source: ep.source };
      }
    } catch (err) {
      lastError = err;
    }
  }

  return {
    ok: false,
    error: lastError ? 'تعذر الاتصال بمصدر سعر الصرف الفوري حالياً. ستظل آخر البيانات المحفوظة معروضة.' : 'لم تتوفر استجابة صالحة من المصدر.'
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
