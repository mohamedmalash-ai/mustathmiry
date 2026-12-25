/**
 * مستثمري – الصفحة الرئيسية (الملخص اليومي)
 */

import { buildDailyDigest } from '../analysis-engine.js';
import { runAiEconomicBrief } from '../ai-service.js';
import { saveForecast } from '../data-service.js';
import {
  escapeHtml,
  fmtNum,
  fmtPct,
  fmtDateAr,
  dataTypeBadge,
  impactBadge,
  openModal,
  showToast
} from '../ui-helpers.js';

export function renderHomePage(container, state, actions) {
  const { indicators, events, stocks, settings } = state;
  const usd = indicators.usd_egp || {};
  const digest = buildDailyDigest(indicators, stocks);
  const topEvents = events.slice(0, 4);

  const displayRate = usd.spotRef || usd.mid || usd.sell || null;
  const spotDiffNote = usd.spotUpdatedAt
    ? `تحديث مرجعي فوري: ${fmtDateAr(usd.spotUpdatedAt)} (${usd.spotSource || 'مصدر مالي'})`
    : `آخر تحديث رسمي: ${fmtDateAr(usd.updatedAt)}`;

  container.innerHTML = `
    <section class="card-hero" aria-label="حالة الاقتصاد والدولار">
      <div class="hero-top">
        <div>
          <div class="hero-label">سعر الدولار مقابل الجنيه المصري</div>
          <div class="hero-rate-row">
            <span class="hero-rate num">${displayRate != null ? fmtNum(displayRate, 2) : '—'}</span>
            <span class="hero-unit">ج.م لكل دولار</span>
          </div>
        </div>
        <span class="hero-pill">${escapeHtml(digest.usdDirection.includes('استقرار') ? 'مستقر نسبياً' : digest.usdDirection)}</span>
      </div>

      <div class="hero-subrates">
        <span>شراء رسمي: <strong class="num">${usd.buy != null ? fmtNum(usd.buy, 2) : '—'}</strong></span>
        <span>بيع رسمي: <strong class="num">${usd.sell != null ? fmtNum(usd.sell, 2) : '—'}</strong></span>
        <span>حالة الجنيه: <strong>${escapeHtml(digest.poundStatus)}</strong></span>
        ${usd.weeklyChangePct != null ? `<span>أسبوعياً: <strong>${fmtPct(usd.weeklyChangePct, 2, true)}</strong></span>` : ''}
      </div>

      <div class="hero-summary">
        ${escapeHtml(digest.factorBrief)}
      </div>

      <div class="hero-footer">
        <span>${escapeHtml(spotDiffNote)}</span>
        <span>المصدر الرسمي: ${escapeHtml(usd.source || 'البنك المركزي المصري')}</span>
      </div>
    </section>

    <section class="grid-3" aria-label="وصول سريع">
      <button class="quick-link-card" type="button" data-nav="fx/tbills">
        <div>
          <div class="quick-link-title">حاسبة أذون الخزانة</div>
          <div class="quick-link-sub">قارن العائد الصافي مع الدولار</div>
        </div>
        <span class="badge badge-accent" dir="ltr">${indicators.tbills?.yields ? `${indicators.tbills.yields.d364.toFixed(1)}%` : 'احسب'}</span>
      </button>
      <button class="quick-link-card" type="button" data-nav="fx/foreign">
        <div>
          <div class="quick-link-title">استثمارات الأجانب في الدين</div>
          <div class="quick-link-sub">تحليل التدفقات وتأثيرها</div>
        </div>
        <span class="badge badge-neutral">تفاصيل</span>
      </button>
      <button class="quick-link-card" type="button" data-nav="egx">
        <div>
          <div class="quick-link-title">البورصة المصرية</div>
          <div class="quick-link-sub"><span dir="ltr">EGX30: ${indicators.egx_market?.egx30 ? fmtNum(indicators.egx_market.egx30.value, 0) : '—'}</span></div>
        </div>
        <span class="badge badge-pos">فرص</span>
      </button>
    </section>

    <section class="card" aria-label="الخلاصة الاستثمارية اليومية">
      <div class="row-between">
        <h2 style="font-size:1.05rem;">الخلاصة الاستثمارية اليومية</h2>
        <button class="btn btn-soft btn-sm" id="btn-ai-brief" type="button">
          تحليل ذكي إضافي
        </button>
      </div>

      <div class="summary-list mt-3">
        <div class="summary-row">
          <span class="summary-row-label">الدولار</span>
          <span>${escapeHtml(digest.summary.dollar)}</span>
        </div>
        <div class="summary-row">
          <span class="summary-row-label">أذون الخزانة</span>
          <span>${escapeHtml(digest.summary.tbills)}</span>
        </div>
        <div class="summary-row">
          <span class="summary-row-label">البورصة</span>
          <span>${escapeHtml(digest.summary.egx)}</span>
        </div>
        <div class="summary-row">
          <span class="summary-row-label">المخاطر</span>
          <span>${escapeHtml(digest.summary.risks)}</span>
        </div>
      </div>

      <div class="action-box mt-3">
        <h3>ماذا أفعل الآن؟ (أفكار تستحق الدراسة)</h3>
        <ul class="action-list">
          ${digest.actions.map((a) => `<li><span>${escapeHtml(a)}</span></li>`).join('')}
        </ul>
      </div>

      <div class="source-line">
        ${dataTypeBadge('estimate')}
        <span>ملخص مبني تلقائياً على البيانات الرسمية والمالية المحفوظة محلياً؛ هذه ليست نصيحة مالية إلزامية.</span>
      </div>
    </section>

    <section aria-label="أهم الأخبار والأحداث الاقتصادية">
      <div class="section-header">
        <h2>أهم الأحداث الاقتصادية (${topEvents.length})</h2>
        <button class="btn btn-secondary btn-sm" type="button" data-nav="fx/exchange">التحليل الكامل</button>
      </div>

      <div class="event-list mt-2">
        ${topEvents.map((ev) => `
          <article class="event-card">
            <div class="event-head">
              <h3 class="event-title">${escapeHtml(ev.title)}</h3>
              <span class="text-xs text-muted">${fmtDateAr(ev.date)}</span>
            </div>
            <div class="event-qa">
              <p><strong>ماذا حدث؟</strong> ${escapeHtml(ev.whatHappened)}</p>
              <p><strong>لماذا يهمني؟</strong> ${escapeHtml(ev.whyItMatters)}</p>
            </div>
            <div class="event-tags">
              ${impactBadge(`الجنيه: ${ev.egpImpact}`)}
              <span class="badge badge-neutral">التأثير: ${escapeHtml(ev.timeframe)}</span>
              ${dataTypeBadge(ev.dataType)}
              <span class="text-xs text-muted" style="margin-right:auto;">${escapeHtml(ev.source)}</span>
            </div>
          </article>
        `).join('')}
      </div>
    </section>
  `;

  container.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => actions.navigate(btn.dataset.nav));
  });

  const aiBtn = container.querySelector('#btn-ai-brief');
  if (aiBtn) {
    aiBtn.addEventListener('click', async () => {
      if (!settings.aiApiKey || settings.aiProvider === 'none') {
        openModal('تحليل الذكاء الاصطناعي الاختياري', `
          <div class="notice-box notice-info">
            <strong>المحرك المحلي يعمل حالياً بدون أي مفتاح API</strong>
            <p>الخلاصة الظاهرة أمامك مبنية محلياً على القواعد الاقتصادية والبيانات الرسمية الموثقة. لتفعيل تلخيص إضافي بالذكاء الاصطناعي (Gemini أو OpenAI)، أدخل مفتاحك في صفحة الإعدادات — ويُحفظ على جهازك فقط.</p>
          </div>
          <button class="btn btn-primary btn-block" id="go-settings-ai" type="button">فتح إعدادات AI API</button>
        `, (body) => {
          body.querySelector('#go-settings-ai').addEventListener('click', () => {
            actions.closeModal();
            actions.navigate('settings');
          });
        });
        return;
      }

      aiBtn.disabled = true;
      aiBtn.textContent = 'جاري التحليل...';
      const resp = await runAiEconomicBrief({ settings, indicators, event: topEvents[0] || null });
      aiBtn.disabled = false;
      aiBtn.textContent = 'تحليل ذكي إضافي';

      if (!resp.ok) {
        showToast(resp.error, 'error', 4500);
        return;
      }

      const r = resp.result;
      const forecastRec = {
        id: `fc_ai_${Date.now()}`,
        createdAt: new Date().toISOString().slice(0, 10),
        subject: 'تحليل ذكي للخلاصة اليومية',
        direction: `${r.egpImpact || 'محايد'} (${r.timeframe || 'غير محدد'})`,
        timeframe: r.timeframe || 'أسابيع',
        baselineUsd: usd.mid || usd.sell || null,
        targetDate: null,
        actualUsd: null,
        outcome: 'قيد المتابعة',
        accuracyNote: r.riskNote || '',
        sourceBasis: `AI (${resp.provider}) استناداً إلى لقطة ${usd.updatedAt || '2026-12-24'}`,
        isAI: true
      };
      await saveForecast(forecastRec);
      await actions.reloadState(false);

      openModal('نتيجة التحليل الذكي (محفوظة في السجل)', `
        <div class="notice-box notice-info">
          <strong>استند التحليل حصرياً إلى الأرقام الرسمية المحفوظة محلياً</strong>
          <span>المزود: ${escapeHtml(resp.provider)} • ${fmtDateAr(resp.generatedAt)}</span>
        </div>
        <div class="event-qa">
          <p><strong>ماذا حدث؟</strong> ${escapeHtml(r.whatHappened)}</p>
          <p><strong>ماذا يعني هذا بالنسبة لي؟</strong> ${escapeHtml(r.whatItMeans)}</p>
          <p><strong>ما التصرف الذي يستحق التفكير فيه؟</strong> ${escapeHtml(r.actionToConsider)}</p>
          <p><strong>أهم مخاطرة:</strong> ${escapeHtml(r.riskNote)}</p>
        </div>
        <div class="event-tags">
          ${impactBadge(`الجنيه: ${r.egpImpact}`)}
          <span class="badge badge-neutral">المدة: ${escapeHtml(r.timeframe)}</span>
        </div>
      `);
    });
  }
}
