/**
 * مستثمري – صفحة المحفظة الاستثمارية الشخصية (تخزين محلي خاص 100%)
 */

import { deleteItem } from '../db.js';
import { saveHolding } from '../data-service.js';
import { renderDonutChart } from '../charts.js';
import {
  escapeHtml,
  fmtNum,
  fmtPct,
  fmtDateAr,
  openModal,
  showToast
} from '../ui-helpers.js';

const TYPE_META = {
  egp_cash: { label: 'نقد بالجنيه المصري', color: '#0F5C4D' },
  usd: { label: 'دولار أمريكي', color: '#A67C2E' },
  tbill: { label: 'أذون خزانة', color: '#215375' },
  stock: { label: 'أسهم (البورصة)', color: '#1F8A65' },
  other: { label: 'استثمارات أخرى', color: '#6E7D78' }
};

function computeHoldingValue(h, usdRate, stocks) {
  const qty = Number(h.amount) || 0;
  const buyPrice = Number(h.buyPrice) || 1;
  let currentUnit = Number(h.currentValuePerUnit);

  if (h.type === 'egp_cash') {
    const cost = qty;
    const value = qty;
    return { cost, value, profit: 0, returnPct: 0 };
  }

  if (h.type === 'usd') {
    const liveUsd = usdRate || buyPrice;
    const cost = qty * buyPrice;
    const value = qty * (Number.isFinite(currentUnit) && currentUnit > 0 ? currentUnit : liveUsd);
    const profit = value - cost;
    return { cost, value, profit, returnPct: cost > 0 ? (profit / cost) * 100 : 0 };
  }

  if (h.type === 'stock') {
    const match = (stocks || []).find((s) => s.ticker === (h.ticker || '').toUpperCase());
    const liveStockPrice = match && match.price != null ? match.price : null;
    const effectiveCurrent = (liveStockPrice != null) ? liveStockPrice : (currentUnit > 0 ? currentUnit : buyPrice);
    const cost = qty * buyPrice;
    const value = qty * effectiveCurrent;
    const profit = value - cost;
    return { cost, value, profit, returnPct: cost > 0 ? (profit / cost) * 100 : 0 };
  }

  // tbill or other: user enters invested amount (EGP) and current valuation (total)
  const cost = qty;
  const value = (Number.isFinite(currentUnit) && currentUnit > 0) ? currentUnit : qty;
  const profit = value - cost;
  return { cost, value, profit, returnPct: cost > 0 ? (profit / cost) * 100 : 0 };
}

export function renderPortfolioPage(container, state, actions) {
  const holdings = state.portfolio || [];
  const usdRate = state.indicators.usd_egp?.spotRef || state.indicators.usd_egp?.mid || 53.91;
  const stocks = state.stocks || [];

  const totalsByType = { egp_cash: 0, usd: 0, tbill: 0, stock: 0, other: 0 };
  let totalCost = 0;
  let totalValue = 0;

  const enriched = holdings.map((h) => {
    const calc = computeHoldingValue(h, usdRate, stocks);
    totalsByType[h.type] = (totalsByType[h.type] || 0) + calc.value;
    totalCost += calc.cost;
    totalValue += calc.value;
    return { h, calc };
  });

  const totalProfit = totalValue - totalCost;
  const totalReturnPct = totalCost > 0 ? (totalProfit / totalCost) * 100 : 0;
  const totalUsdEq = usdRate > 0 ? totalValue / usdRate : 0;
  const hasDemo = holdings.some((h) => h.isDemo);

  const slices = Object.keys(TYPE_META).map((key) => ({
    label: TYPE_META[key].label,
    value: totalsByType[key] || 0,
    color: TYPE_META[key].color
  }));

  container.innerHTML = `
    <div class="page-intro">
      <div>
        <h1>محفظتي الاستثمارية</h1>
        <p>سجّل استثماراتك يدوياً وتابع توزيعها وأرباحها بخصوصية كاملة (تُحفظ على جهازك فقط).</p>
      </div>
      <div class="row-wrap">
        <button class="btn btn-primary btn-sm" id="btn-add-holding" type="button">+ إضافة استثمار</button>
      </div>
    </div>

    ${hasDemo ? `
      <div class="notice-box notice-demo">
        <strong>تنبيه: تتضمن محفظتك بنوداً «تجريبية» للتوضيح فقط</strong>
        <div class="row-between">
          <span>هذه الأرقام ليست بيانات حقيقية ويمكنك حذفها بضغطة واحدة.</span>
          <button class="btn btn-secondary btn-sm" id="btn-clear-demo" type="button">حذف البنود التجريبية</button>
        </div>
      </div>
    ` : ''}

    <section class="grid-4">
      <div class="kpi-card">
        <span class="kpi-label">إجمالي القيمة الحالية</span>
        <span class="kpi-value num">${fmtNum(totalValue, 0)}</span>
        <span class="kpi-note">ج.م (≈ <span class="num">$${fmtNum(totalUsdEq, 0)}</span>)</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">إجمالي التكلفة</span>
        <span class="kpi-value num">${fmtNum(totalCost, 0)}</span>
        <span class="kpi-note">ج.م</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">صافي الربح / الخسارة</span>
        <span class="kpi-value num ${totalProfit > 0 ? 'text-pos' : totalProfit < 0 ? 'text-neg' : ''}">${totalProfit >= 0 ? '+' : ''}${fmtNum(totalProfit, 0)}</span>
        <span class="kpi-note">ج.م</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">العائد الإجمالي</span>
        <span class="kpi-value ${totalReturnPct > 0 ? 'text-pos' : totalReturnPct < 0 ? 'text-neg' : ''}">${fmtPct(totalReturnPct, 2, true)}</span>
        <span class="kpi-note">بسعر دولار: <span class="num">${fmtNum(usdRate, 2)}</span></span>
      </div>
    </section>

    <section class="grid-2">
      <div class="card">
        <h2 style="font-size:1rem; margin-bottom:10px;">توزيع الأصول</h2>
        ${renderDonutChart(slices)}
      </div>

      <div class="card" style="display:flex; flex-direction:column; gap:10px;">
        <div class="row-between">
          <h2 style="font-size:1rem;">ملخص كل فئة</h2>
          ${holdings.length === 0 ? `<button class="btn btn-soft btn-sm" id="btn-load-demo" type="button">تحميل نموذج تجريبي</button>` : ''}
        </div>
        <div class="compact-list">
          ${slices.map((s) => {
            const pct = totalValue > 0 ? (s.value / totalValue) * 100 : 0;
            return `
              <div class="compact-kv">
                <span class="k"><i class="legend-dot" style="background:${s.color}"></i>${escapeHtml(s.label)}</span>
                <span class="v"><span class="num">${fmtNum(s.value, 0)}</span> ج.م <span class="text-xs text-muted">(${pct.toFixed(1)}%)</span></span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </section>

    <section>
      <div class="section-header">
        <h2>تفاصيل الاستثمارات (${holdings.length})</h2>
      </div>

      ${enriched.length === 0 ? `
        <div class="card empty-state mt-2">
          <p>محفظتك فارغة حالياً — لا توجد بيانات مضافة بعد.</p>
          <p class="text-xs">يمكنك البدء بإضافة استثماراتك الحقيقية أو تحميل نموذج تجريبي مُمَيّز بوضوح لتجربة التطبيق.</p>
          <button class="btn btn-primary btn-sm mt-2" id="btn-add-holding-empty" type="button">+ إضافة أول استثمار</button>
        </div>
      ` : `
        <div class="event-list mt-2">
          ${enriched.map(({ h, calc }) => `
            <article class="holding-row">
              <div class="holding-meta">
                <div class="row-wrap">
                  <strong>${escapeHtml(h.name || TYPE_META[h.type]?.label || 'استثمار')}</strong>
                  ${h.isDemo ? `<span class="badge badge-demo">تجريبي</span>` : ''}
                </div>
                <span class="text-xs text-muted">${escapeHtml(TYPE_META[h.type]?.label || '')} ${h.ticker ? `• ${escapeHtml(h.ticker)}` : ''} • بتاريخ ${fmtDateAr(h.date)}</span>
                <span class="text-xs text-secondary">
                  ${h.type === 'usd'
                    ? `الكمية: <span class="num">$${fmtNum(h.amount, 2)}</span> • سعر الشراء: <span class="num">${fmtNum(h.buyPrice, 2)}</span> ج.م`
                    : h.type === 'stock'
                      ? `العدد: <span class="num">${fmtNum(h.amount, 0)}</span> سهم • متوسط الشراء: <span class="num">${fmtNum(h.buyPrice, 2)}</span> ج.م`
                      : `المبلغ المستثمر: <span class="num">${fmtNum(h.amount, 0)}</span> ج.م`}
                </span>
                <div class="row-wrap mt-2">
                  <button class="btn btn-secondary btn-sm" data-edit-id="${escapeHtml(h.id)}" type="button">تعديل</button>
                  <button class="btn btn-danger btn-sm" data-del-id="${escapeHtml(h.id)}" type="button">حذف</button>
                </div>
              </div>
              <div class="holding-values">
                <span class="fw-700 num">${fmtNum(calc.value, 0)} ج.م</span>
                <span class="text-xs ${calc.profit > 0 ? 'text-pos' : calc.profit < 0 ? 'text-neg' : 'text-muted'}">
                  ${calc.profit >= 0 ? '+' : ''}<span class="num">${fmtNum(calc.profit, 0)}</span> ج.م (${fmtPct(calc.returnPct, 1, true)})
                </span>
              </div>
            </article>
          `).join('')}
        </div>
      `}
    </section>
  `;

  const openAdd = (existing = null) => openHoldingModal(existing, usdRate, actions);
  container.querySelector('#btn-add-holding').addEventListener('click', () => openAdd(null));
  const emptyAdd = container.querySelector('#btn-add-holding-empty');
  if (emptyAdd) emptyAdd.addEventListener('click', () => openAdd(null));

  const demoBtn = container.querySelector('#btn-load-demo');
  if (demoBtn) {
    demoBtn.addEventListener('click', async () => {
      const demoItems = [
        { id: 'demo_egp', type: 'egp_cash', name: 'سيولة طوارئ بالجنيه (تجريبي)', amount: 50000, buyPrice: 1, currentValuePerUnit: 50000, date: '2026-11-01', isDemo: true },
        { id: 'demo_usd', type: 'usd', name: 'تحوط دولاري (تجريبي)', amount: 2500, buyPrice: 51.40, currentValuePerUnit: 0, date: '2026-06-15', isDemo: true },
        { id: 'demo_tbill', type: 'tbill', name: 'أذون خزانة 364 يوماً (تجريبي)', amount: 150000, buyPrice: 1, currentValuePerUnit: 162400, date: '2026-07-20', isDemo: true },
        { id: 'demo_stock', type: 'stock', ticker: 'COMI', name: 'أسهم البنك التجاري الدولي (تجريبي)', amount: 400, buyPrice: 112.00, currentValuePerUnit: 0, date: '2026-08-10', isDemo: true }
      ];
      for (const item of demoItems) await saveHolding(item);
      showToast('تم تحميل محفظة تجريبية للتوضيح فقط (يمكنك حذفها في أي وقت)', 'warn', 3800);
      await actions.reloadState();
    });
  }

  const clearDemoBtn = container.querySelector('#btn-clear-demo');
  if (clearDemoBtn) {
    clearDemoBtn.addEventListener('click', async () => {
      for (const item of holdings.filter((h) => h.isDemo)) {
        await deleteItem('portfolio', item.id);
      }
      showToast('تم حذف جميع البنود التجريبية من محفظتك', 'success');
      await actions.reloadState();
    });
  }

  container.querySelectorAll('[data-edit-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const h = holdings.find((x) => x.id === btn.dataset.editId);
      if (h) openAdd(h);
    });
  });

  container.querySelectorAll('[data-del-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await deleteItem('portfolio', btn.dataset.delId);
      showToast('تم حذف البند من المحفظة', 'success');
      await actions.reloadState();
    });
  });
}

function openHoldingModal(existing, usdRate, actions) {
  const h = existing || { type: 'egp_cash', date: new Date().toISOString().slice(0, 10) };

  openModal(existing ? 'تعديل الاستثمار' : 'إضافة استثمار جديد', `
    <form id="form-holding" class="form-grid">
      <div class="field">
        <label for="h-type">نوع الاستثمار</label>
        <select id="h-type" class="select">
          ${Object.entries(TYPE_META).map(([k, v]) => `<option value="${k}" ${h.type === k ? 'selected' : ''}>${v.label}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label for="h-name">اسم الاستثمار / وصف مختصر</label>
        <input id="h-name" class="input" type="text" value="${escapeHtml(h.name || '')}" placeholder="مثال: أذون 364 يوماً أو سهم CIB" required />
      </div>
      <div class="field" id="wrap-ticker" ${h.type === 'stock' ? '' : 'hidden'}>
        <label for="h-ticker">رمز السهم (اختياري للتقييم التلقائي)</label>
        <input id="h-ticker" class="input" type="text" value="${escapeHtml(h.ticker || '')}" placeholder="مثال: COMI أو FWRY" />
      </div>
      <div class="form-grid cols-2">
        <div class="field">
          <label for="h-amount" id="lbl-amount">المبلغ / الكمية</label>
          <input id="h-amount" class="input num" type="number" step="0.01" value="${h.amount ?? ''}" required />
        </div>
        <div class="field">
          <label for="h-buy" id="lbl-buy">سعر الشراء (إن وجد)</label>
          <input id="h-buy" class="input num" type="number" step="0.01" value="${h.buyPrice ?? 1}" />
        </div>
      </div>
      <div class="form-grid cols-2">
        <div class="field">
          <label for="h-current" id="lbl-current">القيمة الحالية (اتركه 0 للتقييم التلقائي)</label>
          <input id="h-current" class="input num" type="number" step="0.01" value="${h.currentValuePerUnit ?? 0}" />
          <span class="field-hint">للدولار والأسهم المدرجة يتم جلب القيمة تلقائياً إن تُرك صفراً.</span>
        </div>
        <div class="field">
          <label for="h-date">تاريخ الاستثمار</label>
          <input id="h-date" class="input" type="date" value="${h.date || new Date().toISOString().slice(0, 10)}" required />
        </div>
      </div>
      <button class="btn btn-primary btn-block" type="submit">حفظ في محفظتي</button>
    </form>
  `, (mb) => {
    const typeSel = mb.querySelector('#h-type');
    const wrapTicker = mb.querySelector('#wrap-ticker');
    const lblAmount = mb.querySelector('#lbl-amount');
    const lblBuy = mb.querySelector('#lbl-buy');
    const lblCurrent = mb.querySelector('#lbl-current');

    function syncLabels() {
      const t = typeSel.value;
      wrapTicker.hidden = t !== 'stock';
      if (t === 'usd') {
        lblAmount.textContent = 'المبلغ بالدولار ($)';
        lblBuy.textContent = 'سعر شراء الدولار (ج.م)';
        lblCurrent.textContent = `سعر الدولار الحالي (0 = ${usdRate.toFixed(2)})`;
      } else if (t === 'stock') {
        lblAmount.textContent = 'عدد الأسهم';
        lblBuy.textContent = 'متوسط سعر الشراء (ج.م)';
        lblCurrent.textContent = 'سعر السهم الحالي (0 = تلقائي)';
      } else if (t === 'tbill' || t === 'other') {
        lblAmount.textContent = 'المبلغ المستثمر (ج.م)';
        lblBuy.textContent = 'معامل التكلفة (1 افتراضياً)';
        lblCurrent.textContent = 'إجمالي القيمة الحالية (ج.م)';
      } else {
        lblAmount.textContent = 'المبلغ بالجنيه المصري';
        lblBuy.textContent = 'معامل التكلفة (1)';
        lblCurrent.textContent = 'القيمة الحالية (ج.م)';
      }
    }
    typeSel.addEventListener('change', syncLabels);
    syncLabels();

    mb.querySelector('#form-holding').addEventListener('submit', async (e) => {
      e.preventDefault();
      const record = {
        id: existing ? existing.id : `hold_${Date.now()}`,
        type: typeSel.value,
        name: mb.querySelector('#h-name').value.trim(),
        ticker: mb.querySelector('#h-ticker').value.trim().toUpperCase(),
        amount: Number(mb.querySelector('#h-amount').value),
        buyPrice: Number(mb.querySelector('#h-buy').value) || 1,
        currentValuePerUnit: Number(mb.querySelector('#h-current').value) || 0,
        date: mb.querySelector('#h-date').value,
        isDemo: false
      };
      await saveHolding(record);
      actions.closeModal();
      showToast('تم حفظ الاستثمار في محفظتك المحلية', 'success');
      await actions.reloadState();
    });
  });
}
