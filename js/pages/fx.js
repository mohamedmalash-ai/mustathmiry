/**
 * مستثمري – صفحة الدولار والاقتصاد (سعر الصرف + الفائدة وأذون الخزانة + استثمارات الأجانب)
 */

import { buildExchangeRateFactors, calculateTBillVsUsd } from '../analysis-engine.js';
import { saveIndicator, saveEvent } from '../data-service.js';
import { renderLineChart, renderBarChart } from '../charts.js';
import {
  UNAVAILABLE_TEXT,
  escapeHtml,
  fmtNum,
  fmtPct,
  fmtDateAr,
  dataTypeBadge,
  impactBadge,
  openModal,
  showToast
} from '../ui-helpers.js';

export function renderFxPage(container, state, actions, subTab = 'exchange') {
  const activeTab = ['exchange', 'tbills', 'foreign'].includes(subTab) ? subTab : 'exchange';

  container.innerHTML = `
    <div class="page-intro">
      <div>
        <h1>الدولار والاقتصاد الكلي</h1>
        <p>تحليل مبسط لسعر الصرف، عوائد أذون الخزانة، وتدفقات الأجانب بمصادرها الرسمية.</p>
      </div>
    </div>

    <div class="tabs-bar" role="tablist" aria-label="أقسام الاقتصاد">
      <button class="tab-btn ${activeTab === 'exchange' ? 'active' : ''}" data-tab="exchange" role="tab" type="button">سعر الصرف (15 عاملاً)</button>
      <button class="tab-btn ${activeTab === 'tbills' ? 'active' : ''}" data-tab="tbills" role="tab" type="button">الفائدة وأذون الخزانة</button>
      <button class="tab-btn ${activeTab === 'foreign' ? 'active' : ''}" data-tab="foreign" role="tab" type="button">استثمارات الأجانب</button>
    </div>

    <div id="fx-tab-body" style="display:flex; flex-direction:column; gap:16px;"></div>
  `;

  container.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      actions.navigate(`fx/${btn.dataset.tab}`);
    });
  });

  const body = container.querySelector('#fx-tab-body');
  if (activeTab === 'exchange') renderExchangeTab(body, state, actions);
  else if (activeTab === 'tbills') renderTBillsTab(body, state, actions);
  else renderForeignTab(body, state);
}

function renderExchangeTab(body, state, actions) {
  const usd = state.indicators.usd_egp || {};
  const factors = buildExchangeRateFactors(state.indicators);
  const events = state.events || [];

  body.innerHTML = `
    <section class="grid-4">
      <div class="kpi-card">
        <span class="kpi-label">شراء رسمي (المركزي)</span>
        <span class="kpi-value num">${usd.buy != null ? fmtNum(usd.buy, 4) : '—'}</span>
        <span class="kpi-note">ج.م لكل دولار</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">بيع رسمي (المركزي)</span>
        <span class="kpi-value num">${usd.sell != null ? fmtNum(usd.sell, 4) : '—'}</span>
        <span class="kpi-note">ج.م لكل دولار</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">متوسط السوق الرسمي</span>
        <span class="kpi-value num">${usd.avgMarketBuy != null ? fmtNum(usd.avgMarketBuy, 4) : '—'}</span>
        <span class="kpi-note">مرجع البنك المركزي</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">السعر الفوري المرجعي</span>
        <span class="kpi-value num">${usd.spotRef != null ? fmtNum(usd.spotRef, 2) : '—'}</span>
        <span class="kpi-note">${usd.spotUpdatedAt ? fmtDateAr(usd.spotUpdatedAt) : fmtDateAr(usd.updatedAt)}</span>
      </div>
    </section>

    <section class="card">
      <div class="row-between">
        <div>
          <h2 style="font-size:1.02rem;">تاريخ حركة الدولار مقابل الجنيه</h2>
          <p class="text-xs text-muted">نطاق 2026: أقل سعر <span class="num">${usd.yearLow ?? '—'}</span> (${usd.yearLowDate || ''}) — أعلى سعر <span class="num">${usd.yearHigh ?? '—'}</span> (${usd.yearHighDate || ''})</p>
        </div>
        <button class="btn btn-secondary btn-sm" id="btn-edit-usd" type="button">تحديث السعر يدوياً</button>
      </div>

      <div class="mt-3">
        ${renderLineChart(usd.history || [], { unit: 'ج.م', decimals: 2, ariaLabel: 'حركة سعر الدولار خلال 2026' })}
      </div>

      <div class="grid-3 mt-3">
        <div class="kpi-card" style="background:var(--bg-subtle);">
          <span class="kpi-label">التغير اليومي</span>
          <span class="kpi-value">${usd.dailyChangePct != null ? fmtPct(usd.dailyChangePct, 2, true) : UNAVAILABLE_TEXT}</span>
        </div>
        <div class="kpi-card" style="background:var(--bg-subtle);">
          <span class="kpi-label">التغير الأسبوعي</span>
          <span class="kpi-value">${usd.weeklyChangePct != null ? fmtPct(usd.weeklyChangePct, 2, true) : UNAVAILABLE_TEXT}</span>
        </div>
        <div class="kpi-card" style="background:var(--bg-subtle);">
          <span class="kpi-label">التغير الشهري</span>
          <span class="kpi-value text-sm">${usd.monthlyChangePct != null ? fmtPct(usd.monthlyChangePct, 2, true) : UNAVAILABLE_TEXT}</span>
        </div>
      </div>

      <div class="source-line">
        ${dataTypeBadge(usd.dataType)}
        <span>المصدر: <a href="${escapeHtml(usd.sourceUrl || '#')}" target="_blank" rel="noopener">${escapeHtml(usd.source || 'البنك المركزي المصري')}</a> • آخر تحديث: ${fmtDateAr(usd.updatedAt)}</span>
      </div>
    </section>

    <section class="card">
      <h2 style="font-size:1.02rem;">محرك تحليل سعر الصرف (15 عاملاً)</h2>
      <p class="text-xs text-muted mt-2">لا نفترض أن تثبيت الفائدة أو رفعها يغيّر سعر الدولار تلقائياً؛ يُقيّم كل عامل ضمن الصورة الكاملة للاقتصاد.</p>
      <div class="factor-list mt-3">
        ${factors.map((f) => `
          <div class="factor-row">
            <div class="factor-top">
              <span class="factor-name">${escapeHtml(f.name)}</span>
              <div class="row-wrap">
                ${impactBadge(f.effect)}
                <span class="badge badge-neutral">قوة: ${escapeHtml(f.strength)}</span>
              </div>
            </div>
            <div class="factor-value">${escapeHtml(f.value)}</div>
            <div class="factor-explain">${escapeHtml(f.explain)}</div>
          </div>
        `).join('')}
      </div>
    </section>

    <section>
      <div class="section-header">
        <h2>تحليل الأحداث الاقتصادية المؤثرة</h2>
        <button class="btn btn-soft btn-sm" id="btn-add-event" type="button">+ إضافة حدث</button>
      </div>
      <div class="event-list mt-2">
        ${events.map((ev) => `
          <article class="event-card">
            <div class="event-head">
              <h3 class="event-title">${escapeHtml(ev.title)}</h3>
              <span class="text-xs text-muted">${fmtDateAr(ev.date)}</span>
            </div>
            <div class="event-qa">
              <p><strong>ماذا يعني ذلك؟</strong> ${escapeHtml(ev.whatHappened)} ${escapeHtml(ev.whyItMatters)}</p>
              <p><strong>الخلاصة:</strong> ${escapeHtml(ev.takeaway || '')}</p>
              ${ev.whatCouldChangeIt ? `<p><strong>ما الذي قد يغير التوقع؟</strong> ${escapeHtml(ev.whatCouldChangeIt)}</p>` : ''}
            </div>
            <div class="event-tags">
              ${impactBadge(`الجنيه: ${ev.egpImpact}`)}
              <span class="badge badge-neutral">القوة: ${escapeHtml(ev.impactStrength || 'متوسط')}</span>
              <span class="badge badge-neutral">التوقيت: ${escapeHtml(ev.timeframe || 'أسابيع')}</span>
              ${ev.probability ? `<span class="badge badge-info">الاحتمالية: ${escapeHtml(ev.probability)}</span>` : ''}
              ${dataTypeBadge(ev.dataType)}
            </div>
            <div class="source-line">
              <span>المصدر: ${ev.sourceUrl ? `<a href="${escapeHtml(ev.sourceUrl)}" target="_blank" rel="noopener">${escapeHtml(ev.source)}</a>` : escapeHtml(ev.source)}</span>
            </div>
          </article>
        `).join('')}
      </div>
    </section>
  `;

  body.querySelector('#btn-edit-usd').addEventListener('click', () => {
    openModal('تحديث سعر الدولار الرسمي يدوياً', `
      <form id="form-update-usd" class="form-grid">
        <div class="form-grid cols-2">
          <div class="field">
            <label for="usd-buy">سعر الشراء (ج.م)</label>
            <input id="usd-buy" class="input num" type="number" step="0.0001" value="${usd.buy ?? ''}" required />
          </div>
          <div class="field">
            <label for="usd-sell">سعر البيع (ج.م)</label>
            <input id="usd-sell" class="input num" type="number" step="0.0001" value="${usd.sell ?? ''}" required />
          </div>
        </div>
        <div class="field">
          <label for="usd-source">المصدر</label>
          <input id="usd-source" class="input" type="text" value="${escapeHtml(usd.source || 'البنك المركزي المصري')}" required />
        </div>
        <button class="btn btn-primary btn-block" type="submit">حفظ التحديث محلياً</button>
      </form>
    `, (mb) => {
      mb.querySelector('#form-update-usd').addEventListener('submit', async (e) => {
        e.preventDefault();
        const buy = Number(mb.querySelector('#usd-buy').value);
        const sell = Number(mb.querySelector('#usd-sell').value);
        const mid = (buy + sell) / 2;
        const next = {
          ...usd,
          buy,
          sell,
          mid: Number(mid.toFixed(4)),
          spotRef: Number(mid.toFixed(4)),
          source: mb.querySelector('#usd-source').value.trim(),
          updatedAt: new Date().toISOString().slice(0, 10),
          dataType: 'official'
        };
        await saveIndicator(next);
        actions.closeModal();
        showToast('تم حفظ سعر الدولار المحدّث بنجاح', 'success');
        await actions.reloadState();
      });
    });
  });

  body.querySelector('#btn-add-event').addEventListener('click', () => {
    openModal('إضافة حدث اقتصادي جديد', `
      <form id="form-add-event" class="form-grid">
        <div class="field">
          <label for="ev-title">عنوان الحدث</label>
          <input id="ev-title" class="input" type="text" placeholder="مثال: إعلان بيانات التضخم لشهر ديسمبر" required />
        </div>
        <div class="form-grid cols-2">
          <div class="field">
            <label for="ev-date">تاريخ الإعلان</label>
            <input id="ev-date" class="input" type="date" value="${new Date().toISOString().slice(0, 10)}" required />
          </div>
          <div class="field">
            <label for="ev-source">المصدر</label>
            <input id="ev-source" class="input" type="text" placeholder="البنك المركزي / CAPMAS..." required />
          </div>
        </div>
        <div class="field">
          <label for="ev-what">ماذا حدث؟</label>
          <textarea id="ev-what" class="textarea" required></textarea>
        </div>
        <div class="field">
          <label for="ev-why">لماذا يهمني كمستثمر؟</label>
          <textarea id="ev-why" class="textarea" required></textarea>
        </div>
        <div class="form-grid cols-3">
          <div class="field">
            <label for="ev-impact">التأثير على الجنيه</label>
            <select id="ev-impact" class="select">
              <option value="إيجابي">إيجابي</option>
              <option value="محايد إلى إيجابي">محايد إلى إيجابي</option>
              <option value="محايد">محايد</option>
              <option value="سلبي">سلبي</option>
            </select>
          </div>
          <div class="field">
            <label for="ev-strength">قوة التأثير</label>
            <select id="ev-strength" class="select">
              <option value="ضعيف">ضعيف</option>
              <option value="متوسط" selected>متوسط</option>
              <option value="قوي">قوي</option>
            </select>
          </div>
          <div class="field">
            <label for="ev-time">توقيت الأثر</label>
            <select id="ev-time" class="select">
              <option value="فوري">فوري</option>
              <option value="أيام">أيام</option>
              <option value="أسابيع" selected>أسابيع</option>
              <option value="شهور">شهور</option>
            </select>
          </div>
        </div>
        <div class="field">
          <label for="ev-takeaway">الخلاصة المختصرة</label>
          <input id="ev-takeaway" class="input" type="text" placeholder="ما الذي يستحق المراقبة؟" />
        </div>
        <button class="btn btn-primary btn-block" type="submit">إضافة الحدث وحفظه</button>
      </form>
    `, (mb) => {
      mb.querySelector('#form-add-event').addEventListener('submit', async (e) => {
        e.preventDefault();
        const ev = {
          id: `ev_user_${Date.now()}`,
          title: mb.querySelector('#ev-title').value.trim(),
          date: mb.querySelector('#ev-date').value,
          category: 'cbe',
          source: mb.querySelector('#ev-source').value.trim(),
          sourceUrl: '',
          dataType: 'official',
          whatHappened: mb.querySelector('#ev-what').value.trim(),
          whyItMatters: mb.querySelector('#ev-why').value.trim(),
          egpImpact: mb.querySelector('#ev-impact').value,
          impactStrength: mb.querySelector('#ev-strength').value,
          timeframe: mb.querySelector('#ev-time').value,
          takeaway: mb.querySelector('#ev-takeaway').value.trim(),
          probability: 'يخضع للسياق العام'
        };
        await saveEvent(ev);
        actions.closeModal();
        showToast('تمت إضافة الحدث الاقتصادي بنجاح', 'success');
        await actions.reloadState();
      });
    });
  });
}

function renderTBillsTab(body, state) {
  const cbe = state.indicators.cbe_rates || {};
  const inf = state.indicators.inflation || {};
  const tb = state.indicators.tbills || {};
  const usd = state.indicators.usd_egp || {};
  const res = state.indicators.reserves || {};
  const settings = state.settings || {};

  const currentFx = usd.spotRef || usd.mid || 53.91;
  const defaultYield = tb.yields?.d364 || 26.16;

  body.innerHTML = `
    <section class="grid-4">
      <div class="kpi-card">
        <span class="kpi-label">سعر الإيداع (المركزي)</span>
        <span class="kpi-value num">${cbe.depositRate != null ? `${cbe.depositRate.toFixed(2)}%` : '—'}</span>
        <span class="kpi-note">${escapeHtml(cbe.lastAction || '')} في ${fmtDateAr(cbe.lastMeetingDate)}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">سعر الإقراض (المركزي)</span>
        <span class="kpi-value num">${cbe.lendingRate != null ? `${cbe.lendingRate.toFixed(2)}%` : '—'}</span>
        <span class="kpi-note">سعر العملية الرئيسية: <span class="num">${cbe.mainOpRate ?? '—'}%</span></span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">التضخم السنوي (الحضر)</span>
        <span class="kpi-value num">${inf.urbanAnnual != null ? `${inf.urbanAnnual.toFixed(1)}%` : '—'}</span>
        <span class="kpi-note">مقابل <span class="num">${inf.prevUrbanAnnual ?? '—'}%</span> الشهر السابق</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">الاحتياطي النقدي</span>
        <span class="kpi-value num">${res.valueUsdB != null ? `$${res.valueUsdB.toFixed(2)}B` : '—'}</span>
        <span class="kpi-note">${escapeHtml(res.periodLabel || '')}</span>
      </div>
    </section>

    <section class="card">
      <h2 style="font-size:1.02rem;">عوائد أذون الخزانة (السوق الثانوي الرسمي)</h2>
      <p class="text-xs text-muted mt-2">بتاريخ ${fmtDateAr(tb.secondaryMarketDate)} قبل خصم الضريبة (الضريبة القياسية المعتادة 20% من الأرباح).</p>
      <div class="mt-3">
        ${renderBarChart(tb.historyYield364 || [], { unit: '%', decimals: 2, ariaLabel: 'عوائد أذون الخزانة حسب الأجل' })}
      </div>

      <div class="notice-box notice-info mt-3">
        <strong>آخر نتائج المزادات المسجلة</strong>
        <span>• مزاد ${fmtDateAr(tb.lastAuction?.date)}: تم قبول <strong class="num">${tb.lastAuction?.acceptedTotalB ?? '—'}</strong> مليار جنيه (91 يوماً: <span class="num">${tb.lastAuction?.d91Yield ?? '—'}%</span> | 273 يوماً: <span class="num">${tb.lastAuction?.d273Yield ?? '—'}%</span>).</span>
        <span>• مزاد ${fmtDateAr(tb.latestAuctionBids?.date)}: عطاءات مقدمة بقيمة <strong class="num">${tb.latestAuctionBids?.submittedB ?? '—'}</strong> مليار جنيه (طرح 50 مليار لأجل 182 يوماً و80 مليار لأجل 364 يوماً).</span>
      </div>

      <div class="source-line">
        ${dataTypeBadge('official')}
        <span>الموعد القادم لاجتماع لجنة السياسة النقدية: ${cbe.nextMeetingDate ? fmtDateAr(cbe.nextMeetingDate) : UNAVAILABLE_TEXT}</span>
      </div>
    </section>

    <section class="card">
      <h2 style="font-size:1.05rem;">حاسبة أذون الخزانة مقابل الاحتفاظ بالدولار</h2>
      <p class="text-xs text-muted mt-2">أدخل أرقامك ليعرض التطبيق صافي العائد بعد الضرائب و«سعر التعادل للدولار» الذي تتساوى عنده الكفتان.</p>

      <form id="tbill-calc-form" class="form-grid cols-2 mt-3">
        <div class="field">
          <label for="calc-principal">مبلغ الاستثمار (جنيه مصري)</label>
          <input id="calc-principal" class="input num" type="number" min="1000" step="1000" value="100000" />
        </div>
        <div class="field">
          <label for="calc-days">مدة الاستثمار (بالأيام)</label>
          <select id="calc-days" class="select">
            <option value="91">91 يوماً (3 شهور) — ${tb.yields?.d91 ?? '—'}%</option>
            <option value="182">182 يوماً (6 شهور) — ${tb.yields?.d182 ?? '—'}%</option>
            <option value="273">273 يوماً (9 شهور) — ${tb.yields?.d273 ?? '—'}%</option>
            <option value="364" selected>364 يوماً (سنة) — ${tb.yields?.d364 ?? '—'}%</option>
          </select>
        </div>
        <div class="field">
          <label for="calc-yield">العائد السنوي قبل الضريبة (%)</label>
          <input id="calc-yield" class="input num" type="number" step="0.01" value="${defaultYield}" />
        </div>
        <div class="field">
          <label for="calc-tax">الضريبة على الأرباح (%)</label>
          <input id="calc-tax" class="input num" type="number" step="0.5" min="0" max="50" value="${settings.taxRatePercent ?? 20}" />
        </div>
        <div class="field">
          <label for="calc-fx0">سعر الدولار الحالي (ج.م)</label>
          <input id="calc-fx0" class="input num" type="number" step="0.01" value="${currentFx.toFixed(2)}" />
        </div>
        <div class="field">
          <label for="calc-fx1">توقع سعر الدولار عند الاستحقاق (ج.م)</label>
          <input id="calc-fx1" class="input num" type="number" step="0.1" value="${(currentFx * 1.12).toFixed(2)}" />
        </div>
        <div class="field">
          <label for="calc-fee">رسوم/عمولة بنكية سنوية (% اختياري)</label>
          <input id="calc-fee" class="input num" type="number" step="0.05" min="0" value="${settings.bankFeePercent ?? 0}" />
        </div>
        <div class="field" style="justify-content:flex-end;">
          <button class="btn btn-primary btn-block" type="submit">احسب المقارنة الآن</button>
        </div>
      </form>

      <div id="tbill-calc-output"></div>
    </section>

    <section class="card">
      <h2 style="font-size:1.02rem;">مسار الاحتياطي النقدي الأجنبي (مليار دولار)</h2>
      <div class="mt-3">
        ${renderLineChart(res.history || [], { unit: 'B$', decimals: 2, color: '#215375', ariaLabel: 'تطور الاحتياطي النقدي الأجنبي' })}
      </div>
      <div class="source-line">
        ${dataTypeBadge('official')}
        <span>المصدر: ${escapeHtml(res.source || 'البنك المركزي المصري')} • ${fmtDateAr(res.updatedAt)}</span>
      </div>
    </section>
  `;

  const daysSel = body.querySelector('#calc-days');
  const yieldInput = body.querySelector('#calc-yield');
  const mapTenorYield = {
    '91': tb.yields?.d91,
    '182': tb.yields?.d182,
    '273': tb.yields?.d273,
    '364': tb.yields?.d364
  };
  daysSel.addEventListener('change', () => {
    const y = mapTenorYield[daysSel.value];
    if (y != null) yieldInput.value = y;
    runCalc();
  });

  const out = body.querySelector('#tbill-calc-output');
  function runCalc() {
    const resCalc = calculateTBillVsUsd({
      principalEgp: body.querySelector('#calc-principal').value,
      days: daysSel.value,
      annualYieldPct: yieldInput.value,
      taxRatePct: body.querySelector('#calc-tax').value,
      bankFeePct: body.querySelector('#calc-fee').value,
      currentUsdRate: body.querySelector('#calc-fx0').value,
      expectedEndUsdRate: body.querySelector('#calc-fx1').value
    });

    const maxBar = Math.max(resCalc.maturityValueEgp, resCalc.holdUsdValueInEgpAtEnd, 1);
    const egpPctBar = (resCalc.maturityValueEgp / maxBar) * 100;
    const usdPctBar = (resCalc.holdUsdValueInEgpAtEnd / maxBar) * 100;

    const winnerBanner = resCalc.winner === 'tbill'
      ? `<div class="notice-box notice-pos"><strong>عند هذا التوقع: الاستثمار في أذون الخزانة أعلى</strong><span>يتفوق بنحو <strong class="num">${fmtNum(Math.abs(resCalc.advantageEgp), 0)}</strong> ج.م مقارنة بالاحتفاظ بالدولار (بافتراض وصول الدولار إلى ${fmtNum(body.querySelector('#calc-fx1').value, 2)} ج.م).</span></div>`
      : resCalc.winner === 'usd'
        ? `<div class="notice-box notice-warn"><strong>عند هذا التوقع: الاحتفاظ بالدولار أعلى</strong><span>يتفوق بنحو <strong class="num">${fmtNum(Math.abs(resCalc.advantageEgp), 0)}</strong> ج.م لأن سعر الدولار المتوقع تجاوز سعر التعادل (<strong class="num">${fmtNum(resCalc.breakevenUsdRate, 2)}</strong> ج.م).</span></div>`
        : `<div class="notice-box notice-info"><strong>تعادل تقريبي بين الخيارين</strong></div>`;

    out.innerHTML = `
      <div class="calc-result">
        ${winnerBanner}
        <div class="grid-4">
          <div class="kpi-card">
            <span class="kpi-label">صافي الربح بعد الضريبة</span>
            <span class="kpi-value num">${fmtNum(resCalc.netInterest, 0)}</span>
            <span class="kpi-note">الضريبة: <span class="num">${fmtNum(resCalc.taxAmount, 0)}</span> ج.م</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">القيمة عند الاستحقاق</span>
            <span class="kpi-value num">${fmtNum(resCalc.maturityValueEgp, 0)}</span>
            <span class="kpi-note">ج.م بنهاية المدة</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">العائد السنوي الفعلي</span>
            <span class="kpi-value num">${resCalc.effectiveAnnualYieldPct.toFixed(2)}%</span>
            <span class="kpi-note">عائد الفترة الصافي: <span class="num">${resCalc.netPeriodReturnPct.toFixed(2)}%</span></span>
          </div>
          <div class="kpi-card" style="background:var(--accent-soft); border-color:var(--accent-soft-2);">
            <span class="kpi-label" style="color:var(--accent); font-weight:700;">سعر تعادل الدولار</span>
            <span class="kpi-value num" style="color:var(--accent);">${resCalc.breakevenUsdRate.toFixed(2)}</span>
            <span class="kpi-note">ارتفاع مسموح: <span class="num">+${resCalc.breakevenMovePct.toFixed(1)}%</span></span>
          </div>
        </div>

        <div class="compare-bar-wrap">
          <div class="compare-bar-row">
            <div class="compare-bar-head">
              <span>قيمة أذون الخزانة عند الاستحقاق</span>
              <span class="num">${fmtNum(resCalc.maturityValueEgp, 0)} ج.م</span>
            </div>
            <div class="bar-track"><div class="bar-fill egp" style="width:${egpPctBar.toFixed(1)}%"></div></div>
          </div>
          <div class="compare-bar-row">
            <div class="compare-bar-head">
              <span>قيمة الاحتفاظ بالدولار (<span class="num">$${fmtNum(resCalc.usdPurchasedToday, 0)}</span>)</span>
              <span class="num">${fmtNum(resCalc.holdUsdValueInEgpAtEnd, 0)} ج.م</span>
            </div>
            <div class="bar-track"><div class="bar-fill usd" style="width:${usdPctBar.toFixed(1)}%"></div></div>
          </div>
        </div>

        <div class="text-xs text-muted" style="line-height:1.6;">
          <strong>افتراضات الحساب:</strong>
          <ul style="padding-right:18px; margin-top:4px;">
            ${resCalc.assumptions.map((a) => `<li>${escapeHtml(a)}</li>`).join('')}
          </ul>
        </div>
      </div>
    `;
  }

  body.querySelector('#tbill-calc-form').addEventListener('submit', (e) => {
    e.preventDefault();
    runCalc();
  });
  body.querySelectorAll('#tbill-calc-form input').forEach((inp) => inp.addEventListener('input', runCalc));
  runCalc();
}

function renderForeignTab(body, state) {
  const fd = state.indicators.foreign_debt_flows || {};

  body.innerHTML = `
    <section class="notice-box notice-warn">
      <strong>تنبيه تحليلي مهم حول «استثمارات الأجانب»</strong>
      <p>لا يجب الخلط أبداً بين زيادة <strong>رصيد حيازة الأجانب</strong> من الدين الحكومي (الذي قد يتغير بتغير سعر الصرف أو إعادة التقييم) وبين <strong>دخول دولارات جديدة فعلياً</strong> إلى الاقتصاد المصري. يُنصح بالتحقق من تقارير ميزان المدفوعات وصافي التدفقات النقدية قبل استخلاص أي نتيجة.</p>
    </section>

    <section class="grid-3">
      <div class="kpi-card">
        <span class="kpi-label">حيازة الأجانب في أذون الخزانة</span>
        <span class="kpi-value text-sm" style="color:var(--text-muted);">${fd.latestTBillsHoldingEgpT != null ? `${fd.latestTBillsHoldingEgpT} تريليون ج.م` : UNAVAILABLE_TEXT}</span>
        <span class="kpi-note">بيانات شهرية رسمية غير منشورة تلقائياً</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">حيازة الأجانب في السندات الحكومية</span>
        <span class="kpi-value text-sm" style="color:var(--text-muted);">${fd.latestBondsHoldingEgpT != null ? `${fd.latestBondsHoldingEgpT} تريليون ج.م` : UNAVAILABLE_TEXT}</span>
        <span class="kpi-note">يتطلب تقرير السياسة النقدية التفصيلي</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">صافي التدفق الدولاري الفعلي</span>
        <span class="kpi-value text-sm" style="color:var(--text-muted);">${fd.netFlowUsdB != null ? `$${fd.netFlowUsdB}B` : UNAVAILABLE_TEXT}</span>
        <span class="kpi-note">لا تُفترض أرقام غير موثقة</span>
      </div>
    </section>

    <section class="card">
      <h2 style="font-size:1.02rem;">ماذا تقول التقارير الرسمية المتاحة؟</h2>
      <div class="summary-list mt-3">
        <div class="summary-row">
          <span class="summary-row-label">السياق الحالي</span>
          <span>${escapeHtml(fd.mprContextNote || UNAVAILABLE_TEXT)}</span>
        </div>
        <div class="summary-row">
          <span class="summary-row-label">أذون الدولار</span>
          <span>${escapeHtml(fd.usdTBillsNote || UNAVAILABLE_TEXT)}</span>
        </div>
        <div class="summary-row">
          <span class="summary-row-label">مرجع تاريخي</span>
          <span>${escapeHtml(fd.historicalRefNote || UNAVAILABLE_TEXT)}</span>
        </div>
      </div>

      <div class="action-box mt-3">
        <h3>كيف يؤثر ذلك على قرارك؟</h3>
        <ul class="action-list">
          <li><span>عندما يتباطأ دخول الأموال الساخنة أو يرتفع العائد الأمريكي، يصبح الاعتماد على مصادر الدولار المستدامة (التحويلات، السياحة، قناة السويس) أهم لتقييم استقرار الجنيه.</span></li>
          <li><span>تابع نتائج مزادات أذون الخزانة الدولية والمحلية وتأكد مما إذا كان المزاد يمثل «أموالاً جديدة» أم مجرد «تدوير استحقاقات قائمة».</span></li>
        </ul>
      </div>

      <div class="source-line">
        ${dataTypeBadge(fd.dataType)}
        <span>المصدر: <a href="${escapeHtml(fd.sourceUrl || '#')}" target="_blank" rel="noopener">${escapeHtml(fd.source || 'البنك المركزي المصري')}</a> • آخر فحص: ${fmtDateAr(fd.updatedAt)}</span>
      </div>
    </section>
  `;
}
