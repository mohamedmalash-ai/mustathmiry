/**
 * مستثمري – صفحة البورصة المصرية ونظام اكتشاف الفرص (من 100 درجة)
 */

import { evaluateStock } from '../analysis-engine.js';
import { saveStock } from '../data-service.js';
import { renderLineChart } from '../charts.js';
import {
  UNAVAILABLE_TEXT,
  escapeHtml,
  fmtNum,
  fmtPct,
  fmtDateAr,
  dataTypeBadge,
  stockClassBadge,
  openModal,
  showToast
} from '../ui-helpers.js';

export function renderEgxPage(container, state, actions) {
  const market = state.indicators.egx_market || {};
  const stocks = state.stocks || [];
  let activeFilter = 'الكل';

  const evaluated = stocks.map((s) => ({ stock: s, ev: evaluateStock(s) }));
  evaluated.sort((a, b) => (b.ev.score ?? -1) - (a.ev.score ?? -1));

  function draw() {
    const filtered = activeFilter === 'الكل'
      ? evaluated
      : evaluated.filter((x) => x.ev.classification === activeFilter);

    container.innerHTML = `
      <div class="page-intro">
        <div>
          <h1>البورصة المصرية</h1>
          <p>متابعة المؤشرات الرئيسية وتقييم الأسهم من 100 درجة دون تهويل أو وعود مضمونة.</p>
        </div>
        <button class="btn btn-primary btn-sm" id="btn-add-stock" type="button">+ إضافة / تحديث سهم</button>
      </div>

      <section class="grid-4">
        <div class="kpi-card">
          <span class="kpi-label">EGX30</span>
          <span class="kpi-value num">${market.egx30 ? fmtNum(market.egx30.value, 2) : '—'}</span>
          <span class="kpi-note ${market.egx30?.changePct >= 0 ? 'text-pos' : 'text-neg'}">${market.egx30 ? fmtPct(market.egx30.changePct, 2, true) : UNAVAILABLE_TEXT} ${market.egx30?.ytdPct != null ? `• سنوياً +${market.egx30.ytdPct}%` : ''}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">EGX70 EWI</span>
          <span class="kpi-value num">${market.egx70 ? fmtNum(market.egx70.value, 2) : '—'}</span>
          <span class="kpi-note ${market.egx70?.changePct >= 0 ? 'text-pos' : 'text-neg'}">${market.egx70 ? fmtPct(market.egx70.changePct, 2, true) : UNAVAILABLE_TEXT}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">EGX100 EWI</span>
          <span class="kpi-value num">${market.egx100 ? fmtNum(market.egx100.value, 2) : '—'}</span>
          <span class="kpi-note ${market.egx100?.changePct >= 0 ? 'text-pos' : 'text-neg'}">${market.egx100 ? fmtPct(market.egx100.changePct, 2, true) : UNAVAILABLE_TEXT}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">رأس المال السوقي</span>
          <span class="kpi-value num">${market.marketCapB != null ? `${(market.marketCapB / 1000).toFixed(3)}T` : '—'}</span>
          <span class="kpi-note">ج.م (${fmtDateAr(market.updatedAt)})</span>
        </div>
      </section>

      <section class="grid-2">
        <div class="card">
          <h2 style="font-size:0.98rem;">حركة EGX70 EWI (آخر 4 جلسات)</h2>
          <div class="mt-2">
            ${renderLineChart(market.egx70History || [], { height: 160, decimals: 0, ariaLabel: 'مؤشر EGX70 EWI' })}
          </div>
          <div class="source-line">
            ${dataTypeBadge(market.dataType)}
            <span>المصدر: <a href="${escapeHtml(market.sourceUrl || '#')}" target="_blank" rel="noopener">${escapeHtml(market.source || 'البورصة المصرية')}</a></span>
          </div>
        </div>
        <div class="card" style="display:flex; flex-direction:column; gap:10px; justify-content:center;">
          <h2 style="font-size:0.98rem;">بيانات التداول والفئات والقطاعات</h2>
          <div class="notice-box notice-info">
            <strong>شفافية البيانات</strong>
            <span>• حجم وقيمة التداول للجلسة: ${market.turnoverEgpB != null ? `${market.turnoverEgpB} مليار ج.م` : UNAVAILABLE_TEXT}</span>
            <span>• صافي تعاملات المصريين والعرب والأجانب: ${market.investorFlows || UNAVAILABLE_TEXT}</span>
            <span>• ترتيب القطاعات الأعلى والأدنى: ${market.topSectors || UNAVAILABLE_TEXT}</span>
          </div>
          <p class="text-xs text-muted">يمتنع التطبيق عن عرض أرقام تقديرية أو مختلقة لبيانات الجلسة التي لم تتوفر من مصدر موثوق.</p>
        </div>
      </section>

      <section>
        <div class="section-header">
          <h2>نظام اكتشاف فرص الأسهم (من 100 درجة)</h2>
          <span class="section-meta">${stocks.length} أسهم تحت المتابعة</span>
        </div>

        <div class="chip-row mt-2">
          ${['الكل', 'فرصة شراء محتملة', 'فرصة تحت المراقبة', 'احتفاظ', 'تجنب حالياً', 'بيانات غير كافية'].map((f) => `
            <button class="chip-btn ${activeFilter === f ? 'active' : ''}" data-filter="${f}" type="button">${f}</button>
          `).join('')}
        </div>

        <div class="grid-2 mt-3">
          ${filtered.length === 0 ? `<div class="empty-state" style="grid-column:1/-1;">لا توجد أسهم ضمن هذا التصنيف حالياً.</div>` : filtered.map(({ stock, ev }) => {
            const barClass = ev.score == null ? '' : (ev.score >= 70 ? 'score' : ev.score >= 55 ? 'score-warn' : 'score-neg');
            return `
              <button class="stock-card" type="button" data-ticker="${escapeHtml(stock.id)}">
                <div class="stock-head">
                  <div>
                    <div class="stock-name">${escapeHtml(stock.name)}</div>
                    <div class="stock-ticker">${escapeHtml(stock.ticker)} • ${escapeHtml(stock.sector || 'غير محدد')}</div>
                  </div>
                  <div class="stock-price-box">
                    <div class="stock-price num">${stock.price != null ? fmtNum(stock.price, 2) : '—'}</div>
                    <div class="text-xs ${stock.changePct > 0 ? 'text-pos' : stock.changePct < 0 ? 'text-neg' : 'text-muted'}">
                      ${stock.changePct != null ? fmtPct(stock.changePct, 2, true) : 'السعر غير متاح'}
                    </div>
                  </div>
                </div>

                <div class="row-between">
                  ${stockClassBadge(ev.classification)}
                  <span class="text-xs text-muted">${stock.priceDate ? `تحديث: ${fmtDateAr(stock.priceDate)}` : UNAVAILABLE_TEXT}</span>
                </div>

                ${stock.rsi != null || stock.maTrend ? `
                  <div class="event-tags">
                    ${stock.rsi != null ? `<span class="badge badge-neutral" dir="ltr">RSI: ${stock.rsi}</span>` : ''}
                    ${stock.macdSignal ? `<span class="badge ${stock.macdSignal === 'إيجابي' ? 'badge-pos' : stock.macdSignal === 'سلبي' ? 'badge-neg' : 'badge-neutral'}">MACD: ${stock.macdSignal}</span>` : ''}
                    ${stock.maTrend ? `<span class="badge ${stock.maTrend === 'صاعد' ? 'badge-pos' : stock.maTrend === 'هابط' ? 'badge-neg' : 'badge-neutral'}">${stock.maTrend}</span>` : ''}
                  </div>
                ` : ''}

                <div class="stock-score-row">
                  <span class="text-xs fw-700">${ev.score != null ? `التقييم: ${ev.score}/100` : 'بانتظار استكمال البيانات'}</span>
                  <div class="bar-track"><div class="bar-fill ${barClass}" style="width:${ev.score != null ? ev.score : 0}%"></div></div>
                </div>

                <p class="text-xs text-secondary" style="line-height:1.5;">
                  ${escapeHtml(ev.insufficientReason || ev.recommendationText)}
                </p>
              </button>
            `;
          }).join('')}
        </div>
      </section>
    `;

    container.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeFilter = btn.dataset.filter;
        draw();
      });
    });

    container.querySelectorAll('[data-ticker]').forEach((card) => {
      card.addEventListener('click', () => {
        const stock = stocks.find((s) => s.id === card.dataset.ticker);
        if (stock) openStockDetailModal(stock, actions);
      });
    });

    container.querySelector('#btn-add-stock').addEventListener('click', () => {
      openStockEditorModal(null, actions);
    });
  }

  draw();
}

function openStockDetailModal(stock, actions) {
  const ev = evaluateStock(stock);
  const upside = ev.upsidePct != null ? `${ev.upsidePct >= 0 ? '+' : ''}${ev.upsidePct.toFixed(1)}%` : 'غير محدد';

  openModal(`${stock.name} (${stock.ticker})`, `
    <div class="row-between">
      <div>
        <div class="text-xs text-muted">السعر الحالي • ${stock.priceDate ? fmtDateAr(stock.priceDate) : UNAVAILABLE_TEXT}</div>
        <div style="font-size:1.5rem; font-weight:700;" class="num">${stock.price != null ? `${fmtNum(stock.price, 2)} ج.م` : 'غير متوفر'}</div>
      </div>
      <div style="text-align:left;">
        ${stockClassBadge(ev.classification)}
        <div class="text-xs fw-700 mt-2">${ev.score != null ? `الدرجة: ${ev.score}/100` : 'التقييم غير مكتمل'}</div>
      </div>
    </div>

    ${ev.insufficientReason
      ? `<div class="notice-box notice-warn"><strong>لا تُصدر توصية شراء لهذا السهم حالياً</strong><span>${escapeHtml(ev.insufficientReason)}</span></div>`
      : `<div class="notice-box notice-pos"><strong>التفسير والتقييم</strong><span>${escapeHtml(ev.recommendationText)}</span></div>`
    }

    ${ev.breakdown.length > 0 ? `
      <div>
        <h3 style="font-size:0.9rem; margin-bottom:8px;">تفصيل الدرجة (من 100)</h3>
        <div class="compare-bar-wrap">
          ${ev.breakdown.map((b) => `
            <div class="compare-bar-row">
              <div class="compare-bar-head"><span>${escapeHtml(b.label)}</span><span class="num">${b.points.toFixed(1)} / ${b.max}</span></div>
              <div class="bar-track"><div class="bar-fill egp" style="width:${((b.points / b.max) * 100).toFixed(0)}%"></div></div>
            </div>
          `).join('')}
        </div>
      </div>
    ` : ''}

    ${Array.isArray(stock.recentCloses) && stock.recentCloses.length >= 2 ? `
      <div>
        <h3 style="font-size:0.9rem; margin-bottom:6px;">حركة السهم (آخر 10 جلسات)</h3>
        ${renderLineChart(stock.recentCloses, { height: 150, unit: 'ج.م', decimals: 2, ariaLabel: `حركة سهم ${stock.ticker}` })}
      </div>
    ` : ''}

    <div class="compact-list">
      <div class="compact-kv"><span class="k">القيمة السوقية</span><span class="v">${stock.marketCapB != null ? `${fmtNum(stock.marketCapB, 2)} مليار ج.م` : UNAVAILABLE_TEXT}</span></div>
      <div class="compact-kv"><span class="k">حجم التداول (آخر جلسة)</span><span class="v">${stock.volume != null ? `<span class="num">${fmtNum(stock.volume, 0)}</span> سهم` : UNAVAILABLE_TEXT}</span></div>
      <div class="compact-kv"><span class="k">مضاعف الربحية (P/E)</span><span class="v">${stock.pe != null ? fmtNum(stock.pe, 2) : UNAVAILABLE_TEXT}</span></div>
      <div class="compact-kv"><span class="k">ربحية السهم (EPS)</span><span class="v">${stock.eps != null ? `${fmtNum(stock.eps, 2)} ج.م` : UNAVAILABLE_TEXT}</span></div>
      <div class="compact-kv"><span class="k">التوزيعات النقدية / العائد</span><span class="v">${stock.dividendPerShare != null ? `${fmtNum(stock.dividendPerShare, 2)} ج.م (${stock.dividendYieldPct ?? '—'}%)` : UNAVAILABLE_TEXT}</span></div>
      <div class="compact-kv"><span class="k">نطاق 52 أسبوعاً</span><span class="v">${stock.week52Low != null && stock.week52High != null ? `<span dir="ltr">${stock.week52Low} – ${stock.week52High}</span>` : UNAVAILABLE_TEXT}</span></div>
      <div class="compact-kv"><span class="k">RSI(14) / MACD / المتوسطات</span><span class="v">${stock.rsi != null || stock.macdSignal || stock.maTrend ? `RSI: <span class="num">${stock.rsi ?? '—'}</span> | MACD: ${stock.macdSignal || '—'} | ${stock.maTrend || '—'}` : UNAVAILABLE_TEXT}</span></div>
      <div class="compact-kv"><span class="k">المتوسط المتحرك (20 / 50)</span><span class="v">${stock.sma20 != null ? `<span dir="ltr">${stock.sma20} / ${stock.sma50 ?? '—'}</span>` : UNAVAILABLE_TEXT}</span></div>
      <div class="compact-kv"><span class="k">الدعم / المقاومة (20 جلسة)</span><span class="v">${stock.support != null && stock.resistance != null ? `<span dir="ltr">${stock.support} / ${stock.resistance}</span> ج.م` : UNAVAILABLE_TEXT}</span></div>
      <div class="compact-kv"><span class="k">السعر المستهدف المنشور</span><span class="v">${stock.targetPrice != null ? `${fmtNum(stock.targetPrice, 2)} ج.م (<span dir="ltr">${upside}</span>)` : 'غير محدد'}</span></div>
      <div class="compact-kv"><span class="k">مستوى المخاطرة / المدة</span><span class="v">${escapeHtml(stock.riskLevel || 'غير محدد')} • ${escapeHtml(stock.horizon || 'غير محددة')}</span></div>
    </div>

    <div class="event-qa">
      <p><strong>الأخبار والإفصاحات:</strong> ${escapeHtml(stock.disclosureNote || UNAVAILABLE_TEXT)}</p>
      <p><strong>الأسباب التي قد تجعل التوقع غير صحيح (المخاطر):</strong> ${escapeHtml(stock.risks || 'تقلبات السوق العامة وأسعار الفائدة والعملة.')}</p>
    </div>

    <div class="row-between">
      <span class="text-xs text-muted">المصدر: ${stock.sourceUrl ? `<a href="${escapeHtml(stock.sourceUrl)}" target="_blank" rel="noopener">${escapeHtml(stock.source)}</a>` : escapeHtml(stock.source || 'إدخال يدوي')}</span>
      <button class="btn btn-secondary btn-sm" id="btn-edit-stock-modal" type="button">تحديث بيانات السهم</button>
    </div>
  `, (mb) => {
    mb.querySelector('#btn-edit-stock-modal').addEventListener('click', () => {
      openStockEditorModal(stock, actions);
    });
  });
}

function openStockEditorModal(existing, actions) {
  const s = existing || {};
  openModal(existing ? `تحديث بيانات ${s.ticker}` : 'إضافة سهم جديد للمتابعة', `
    <form id="form-stock-edit" class="form-grid">
      <div class="form-grid cols-2">
        <div class="field">
          <label for="st-ticker">رمز التداول (Ticker)</label>
          <input id="st-ticker" class="input" type="text" value="${escapeHtml(s.ticker || '')}" placeholder="مثال: ETEL" ${existing ? 'readonly' : 'required'} />
        </div>
        <div class="field">
          <label for="st-sector">القطاع</label>
          <input id="st-sector" class="input" type="text" value="${escapeHtml(s.sector || '')}" placeholder="مثال: الاتصالات" />
        </div>
      </div>
      <div class="field">
        <label for="st-name">اسم الشركة</label>
        <input id="st-name" class="input" type="text" value="${escapeHtml(s.name || '')}" required />
      </div>
      <div class="form-grid cols-3">
        <div class="field">
          <label for="st-price">السعر الحالي (ج.م)</label>
          <input id="st-price" class="input num" type="number" step="0.01" value="${s.price ?? ''}" />
        </div>
        <div class="field">
          <label for="st-pe">مضاعف الربحية P/E</label>
          <input id="st-pe" class="input num" type="number" step="0.01" value="${s.pe ?? ''}" />
        </div>
        <div class="field">
          <label for="st-target">السعر المستهدف</label>
          <input id="st-target" class="input num" type="number" step="0.01" value="${s.targetPrice ?? ''}" />
        </div>
      </div>
      <div class="form-grid cols-3">
        <div class="field">
          <label for="st-rsi">مؤشر RSI</label>
          <input id="st-rsi" class="input num" type="number" step="0.1" min="0" max="100" value="${s.rsi ?? ''}" />
        </div>
        <div class="field">
          <label for="st-ma">اتجاه المتوسطات</label>
          <select id="st-ma" class="select">
            <option value="">غير محدد</option>
            <option value="صاعد" ${s.maTrend === 'صاعد' ? 'selected' : ''}>صاعد</option>
            <option value="محايد" ${s.maTrend === 'محايد' ? 'selected' : ''}>محايد</option>
            <option value="هابط" ${s.maTrend === 'هابط' ? 'selected' : ''}>هابط</option>
          </select>
        </div>
        <div class="field">
          <label for="st-macd">إشارة MACD</label>
          <select id="st-macd" class="select">
            <option value="">غير محدد</option>
            <option value="إيجابي" ${s.macdSignal === 'إيجابي' ? 'selected' : ''}>إيجابي</option>
            <option value="محايد" ${s.macdSignal === 'محايد' ? 'selected' : ''}>محايد</option>
            <option value="سلبي" ${s.macdSignal === 'سلبي' ? 'selected' : ''}>سلبي</option>
          </select>
        </div>
      </div>
      <div class="field">
        <label for="st-div">العائد النقدي من التوزيعات (%)</label>
        <input id="st-div" class="input num" type="number" step="0.01" value="${s.dividendYieldPct ?? ''}" />
      </div>
      <div class="field">
        <label for="st-note">ملاحظة / إفصاح أو سبب المخاطرة</label>
        <textarea id="st-note" class="textarea">${escapeHtml(s.disclosureNote || '')}</textarea>
      </div>
      <button class="btn btn-primary btn-block" type="submit">حفظ السهم وتحديث التقييم</button>
    </form>
  `, (mb) => {
    mb.querySelector('#form-stock-edit').addEventListener('submit', async (e) => {
      e.preventDefault();
      const ticker = mb.querySelector('#st-ticker').value.trim().toUpperCase();
      const numOrNull = (val) => (val === '' ? null : Number(val));
      const updated = {
        ...s,
        id: s.id || ticker,
        ticker,
        name: mb.querySelector('#st-name').value.trim(),
        sector: mb.querySelector('#st-sector').value.trim() || 'غير مصنف',
        price: numOrNull(mb.querySelector('#st-price').value),
        priceDate: mb.querySelector('#st-price').value !== '' ? new Date().toISOString().slice(0, 10) : s.priceDate,
        pe: numOrNull(mb.querySelector('#st-pe').value),
        targetPrice: numOrNull(mb.querySelector('#st-target').value),
        rsi: numOrNull(mb.querySelector('#st-rsi').value),
        maTrend: mb.querySelector('#st-ma').value || null,
        macdSignal: mb.querySelector('#st-macd').value || null,
        dividendYieldPct: numOrNull(mb.querySelector('#st-div').value),
        disclosureNote: mb.querySelector('#st-note').value.trim(),
        source: s.source || 'تحديث يدوي بواسطة المستخدم',
        dataType: 'market',
        financialStrengthOverride: s.financialStrengthOverride ?? 68,
        sectorStrength: s.sectorStrength ?? 65,
        newsScore: s.newsScore ?? 65,
        liquidityScore: s.liquidityScore ?? 70
      };
      await saveStock(updated);
      actions.closeModal();
      showToast(`تم حفظ بيانات سهم ${ticker} وتحديث تقييمه`, 'success');
      await actions.reloadState();
    });
  });
}
