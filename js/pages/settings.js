/**
 * مستثمري – صفحة الإعدادات، سجل دقة التوقعات، النسخ الاحتياطي، ودليل التثبيت
 */

import { exportAllData, importAllData, wipeAllData } from '../db.js';
import { saveSettings, saveForecast } from '../data-service.js';
import { sendTelegramAlert } from '../notifications.js';
import { escapeHtml, fmtDateAr, fmtNum, openModal, showToast } from '../ui-helpers.js';

export function renderSettingsPage(container, state, actions) {
  const settings = state.settings || {};
  const forecasts = state.forecasts || [];

  container.innerHTML = `
    <div class="page-intro">
      <div>
        <h1>الإعدادات والمصادر وسجل التوقعات</h1>
        <p>كل مفاتيح API والبيانات الشخصية تُخزَّن محلياً داخل جهازك فقط ولا تُرسل إلى أي خادم وسيط.</p>
      </div>
    </div>

    <section class="card">
      <h2 style="font-size:1.02rem;">افتراضات الحسابات الافتراضية</h2>
      <form id="form-calc-defaults" class="form-grid cols-2 mt-3">
        <div class="field">
          <label for="set-tax">ضريبة أذون الخزانة الافتراضية (%)</label>
          <input id="set-tax" class="input num" type="number" step="0.5" min="0" max="50" value="${settings.taxRatePercent ?? 20}" />
        </div>
        <div class="field">
          <label for="set-fee">عمولة بنكية سنوية افتراضية (%)</label>
          <input id="set-fee" class="input num" type="number" step="0.05" min="0" max="10" value="${settings.bankFeePercent ?? 0}" />
        </div>
        <div class="field" style="grid-column:1/-1;">
          <button class="btn btn-primary btn-sm" type="submit">حفظ الافتراضات</button>
        </div>
      </form>
    </section>

    <section class="card">
      <h2 style="font-size:1.02rem;">إعداد الذكاء الاصطناعي (اختياري)</h2>
      <p class="text-xs text-muted mt-2">التطبيق يعمل كاملاً بدون AI API باستخدام المحرك المحلي. أضف مفتاحك فقط إذا رغبت في ملخصات لغوية إضافية.</p>
      <form id="form-ai-settings" class="form-grid mt-3">
        <div class="form-grid cols-2">
          <div class="field">
            <label for="ai-provider">المزوّد</label>
            <select id="ai-provider" class="select">
              <option value="none" ${settings.aiProvider === 'none' ? 'selected' : ''}>معطّل (المحرك المحلي فقط)</option>
              <option value="gemini" ${settings.aiProvider === 'gemini' ? 'selected' : ''}>Google Gemini API</option>
              <option value="openai" ${settings.aiProvider === 'openai' ? 'selected' : ''}>OpenAI API</option>
            </select>
          </div>
          <div class="field">
            <label for="ai-model">النموذج</label>
            <input id="ai-model" class="input" type="text" value="${escapeHtml(settings.aiModel || 'gemini-2.5-flash')}" />
          </div>
        </div>
        <div class="field">
          <label for="ai-key">مفتاح API (يُحفظ محلياً فقط)</label>
          <input id="ai-key" class="input" type="password" value="${escapeHtml(settings.aiApiKey || '')}" placeholder="أدخل مفتاحك هنا..." />
        </div>
        <div>
          <button class="btn btn-primary btn-sm" type="submit">حفظ إعدادات الذكاء الاصطناعي</button>
        </div>
      </form>
    </section>

    <section class="card">
      <h2 style="font-size:1.02rem;">إعداد تنبيهات Telegram (اختياري)</h2>
      <p class="text-xs text-muted mt-2">مناسب جداً لاستلام التنبيهات حتى عندما يكون التطبيق مغلقاً عبر سكربت التشغيل المجدول المرفق.</p>
      <form id="form-tg-settings" class="form-grid mt-3">
        <div class="form-grid cols-2">
          <div class="field">
            <label for="tg-token">Bot Token</label>
            <input id="tg-token" class="input" type="password" value="${escapeHtml(settings.telegramBotToken || '')}" placeholder="123456:ABC..." />
          </div>
          <div class="field">
            <label for="tg-chat">Chat ID</label>
            <input id="tg-chat" class="input" type="text" value="${escapeHtml(settings.telegramChatId || '')}" placeholder="مثال: 987654321" />
          </div>
        </div>
        <div class="row-wrap">
          <button class="btn btn-primary btn-sm" type="submit">حفظ إعدادات Telegram</button>
          <button class="btn btn-secondary btn-sm" id="btn-tg-test" type="button">إرسال رسالة اختبار</button>
        </div>
      </form>
    </section>

    <section class="card">
      <div class="row-between">
        <h2 style="font-size:1.02rem;">سجل التوقعات ودقة التحليل</h2>
        <button class="btn btn-soft btn-sm" id="btn-add-forecast" type="button">+ تسجيل توقع</button>
      </div>
      <p class="text-xs text-muted mt-2">نحتفظ بكل تحليل وتوقعاته السابقة ونقارنها بالسعر الفعلي لاحقاً لتقييم دقة النظام بموضوعية.</p>

      <div class="event-list mt-3">
        ${forecasts.length === 0 ? `<div class="empty-state">لا توجد توقعات مسجلة بعد.</div>` : forecasts.map((fc) => `
          <div class="factor-row">
            <div class="factor-top">
              <span class="factor-name">${escapeHtml(fc.subject)}</span>
              <span class="badge ${fc.isAI ? 'badge-info' : 'badge-neutral'}">${fc.isAI ? 'تحليل AI' : 'تحليل محلي'}</span>
            </div>
            <div class="text-xs text-secondary">
              الاتجاه المتوقع: <strong>${escapeHtml(fc.direction)}</strong> • المدة: ${escapeHtml(fc.timeframe || '—')} • التاريخ: ${fmtDateAr(fc.createdAt)}
            </div>
            <div class="text-xs text-secondary">
              سعر الأساس: <span class="num">${fc.baselineUsd != null ? fmtNum(fc.baselineUsd, 2) : '—'}</span> ج.م • السعر الفعلي: <span class="num">${fc.actualUsd != null ? fmtNum(fc.actualUsd, 2) : 'قيد الانتظار'}</span>
            </div>
            <div class="row-between mt-2">
              <span class="badge ${fc.outcome === 'متطابق' ? 'badge-pos' : fc.outcome === 'غير متطابق' ? 'badge-neg' : 'badge-warn'}">${escapeHtml(fc.outcome || 'قيد المتابعة')}</span>
              <button class="btn btn-secondary btn-sm" data-eval-fc="${escapeHtml(fc.id)}" type="button">تسجيل النتيجة الفعلية</button>
            </div>
          </div>
        `).join('')}
      </div>
    </section>

    <section class="card">
      <h2 style="font-size:1.02rem;">النسخ الاحتياطي وإدارة البيانات المحلية</h2>
      <div class="row-wrap mt-3">
        <button class="btn btn-secondary btn-sm" id="btn-export-json" type="button">تصدير نسخة احتياطية (JSON)</button>
        <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
          استيراد نسخة احتياطية
          <input id="input-import-json" type="file" accept="application/json" hidden />
        </label>
        <button class="btn btn-danger btn-sm" id="btn-reset-app" type="button">إعادة تعيين البيانات المحلية</button>
      </div>
    </section>

    <section class="card">
      <h2 style="font-size:1.02rem;">طريقة التثبيت على الموبايل والكمبيوتر</h2>
      <div class="summary-list mt-3">
        <div class="summary-row">
          <span class="summary-row-label">Android</span>
          <span>افتح التطبيق في Chrome ثم اضغط قائمة النقاط الثلاث ⋮ واختر «إضافة إلى الشاشة الرئيسية / تثبيت التطبيق».</span>
        </div>
        <div class="summary-row">
          <span class="summary-row-label">iPhone</span>
          <span>افتح التطبيق في Safari ثم اضغط زر المشاركة (Share) واختر «إضافة إلى الصفحة الرئيسية / Add to Home Screen».</span>
        </div>
        <div class="summary-row">
          <span class="summary-row-label">Windows</span>
          <span>افتح التطبيق في Edge أو Chrome ثم اضغط أيقونة التثبيت (+) في شريط العنوان ليظهر كتطبيق مستقل.</span>
        </div>
      </div>
    </section>
  `;

  container.querySelector('#form-calc-defaults').addEventListener('submit', async (e) => {
    e.preventDefault();
    await saveSettings({
      ...settings,
      taxRatePercent: Number(container.querySelector('#set-tax').value),
      bankFeePercent: Number(container.querySelector('#set-fee').value)
    });
    showToast('تم حفظ افتراضات الحاسبة بنجاح', 'success');
    await actions.reloadState(false);
  });

  container.querySelector('#form-ai-settings').addEventListener('submit', async (e) => {
    e.preventDefault();
    await saveSettings({
      ...settings,
      aiProvider: container.querySelector('#ai-provider').value,
      aiModel: container.querySelector('#ai-model').value.trim(),
      aiApiKey: container.querySelector('#ai-key').value.trim()
    });
    showToast('تم حفظ إعدادات الذكاء الاصطناعي محلياً', 'success');
    await actions.reloadState(false);
  });

  container.querySelector('#form-tg-settings').addEventListener('submit', async (e) => {
    e.preventDefault();
    await saveSettings({
      ...settings,
      telegramBotToken: container.querySelector('#tg-token').value.trim(),
      telegramChatId: container.querySelector('#tg-chat').value.trim()
    });
    showToast('تم حفظ إعدادات Telegram محلياً', 'success');
    await actions.reloadState(false);
  });

  container.querySelector('#btn-tg-test').addEventListener('click', async () => {
    const tempSettings = {
      ...settings,
      telegramBotToken: container.querySelector('#tg-token').value.trim(),
      telegramChatId: container.querySelector('#tg-chat').value.trim()
    };
    const r = await sendTelegramAlert({
      title: 'رسالة اختبار من My Investment Advisor',
      summary: 'تم ربط البوت بنجاح لاستقبال التنبيهات الاقتصادية المباشرة.',
      egpImpact: 'محايد',
      timeframe: 'فوري',
      importance: 'للمتابعة',
      action: 'لا يتطلب أي إجراء.'
    }, tempSettings);
    if (r.ok) showToast('وصلت رسالة الاختبار إلى Telegram بنجاح!', 'success');
    else showToast(r.error, 'error', 4200);
  });

  container.querySelector('#btn-add-forecast').addEventListener('click', () => {
    const usd = state.indicators.usd_egp?.spotRef || state.indicators.usd_egp?.mid || 53.91;
    openModal('تسجيل توقع جديد لقياس الدقة', `
      <form id="form-new-fc" class="form-grid">
        <div class="field">
          <label for="fc-sub">موضوع التوقع</label>
          <input id="fc-sub" class="input" type="text" required placeholder="مثال: اتجاه الدولار بعد مزاد الأذون" />
        </div>
        <div class="field">
          <label for="fc-dir">الاتجاه المتوقع</label>
          <input id="fc-dir" class="input" type="text" required placeholder="مثال: استقرار نسبي / ميل للصعود" />
        </div>
        <div class="form-grid cols-2">
          <div class="field">
            <label for="fc-time">الإطار الزمني</label>
            <input id="fc-time" class="input" type="text" value="4 أسابيع" />
          </div>
          <div class="field">
            <label for="fc-base">سعر الدولار وقت التوقع</label>
            <input id="fc-base" class="input num" type="number" step="0.01" value="${usd.toFixed(2)}" />
          </div>
        </div>
        <button class="btn btn-primary btn-block" type="submit">حفظ في السجل</button>
      </form>
    `, (mb) => {
      mb.querySelector('#form-new-fc').addEventListener('submit', async (e) => {
        e.preventDefault();
        await saveForecast({
          id: `fc_${Date.now()}`,
          createdAt: new Date().toISOString().slice(0, 10),
          subject: mb.querySelector('#fc-sub').value.trim(),
          direction: mb.querySelector('#fc-dir').value.trim(),
          timeframe: mb.querySelector('#fc-time').value.trim(),
          baselineUsd: Number(mb.querySelector('#fc-base').value),
          actualUsd: null,
          outcome: 'قيد المتابعة',
          isAI: false
        });
        actions.closeModal();
        showToast('تم تسجيل التوقع في سجل الدقة', 'success');
        await actions.reloadState();
      });
    });
  });

  container.querySelectorAll('[data-eval-fc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const fc = forecasts.find((x) => x.id === btn.dataset.evalFc);
      if (!fc) return;
      openModal('تقييم التوقع مقابل النتيجة الفعلية', `
        <form id="form-eval-fc" class="form-grid">
          <p class="text-sm">${escapeHtml(fc.subject)}</p>
          <div class="field">
            <label for="ev-actual">سعر الدولار الفعلي (ج.م)</label>
            <input id="ev-actual" class="input num" type="number" step="0.01" value="${fc.actualUsd ?? ''}" required />
          </div>
          <div class="field">
            <label for="ev-outcome">نتيجة التقييم</label>
            <select id="ev-outcome" class="select">
              <option value="متطابق" ${fc.outcome === 'متطابق' ? 'selected' : ''}>متطابق مع التوقع</option>
              <option value="متقارب جزئياً" ${fc.outcome === 'متقارب جزئياً' ? 'selected' : ''}>متقارب جزئياً</option>
              <option value="غير متطابق" ${fc.outcome === 'غير متطابق' ? 'selected' : ''}>غير متطابق</option>
            </select>
          </div>
          <button class="btn btn-primary btn-block" type="submit">حفظ التقييم</button>
        </form>
      `, (mb) => {
        mb.querySelector('#form-eval-fc').addEventListener('submit', async (e) => {
          e.preventDefault();
          await saveForecast({
            ...fc,
            actualUsd: Number(mb.querySelector('#ev-actual').value),
            outcome: mb.querySelector('#ev-outcome').value
          });
          actions.closeModal();
          showToast('تم تحديث تقييم دقة التوقع', 'success');
          await actions.reloadState();
        });
      });
    });
  });

  container.querySelector('#btn-export-json').addEventListener('click', async () => {
    const snap = await exportAllData();
    const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mustathmiry-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('تم تصدير النسخة الاحتياطية بنجاح', 'success');
  });

  container.querySelector('#input-import-json').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importAllData(JSON.parse(text));
      showToast('تم استيراد البيانات بنجاح', 'success');
      await actions.reloadState();
    } catch {
      showToast('ملف النسخة الاحتياطية غير صالح', 'error');
    }
  });

  container.querySelector('#btn-reset-app').addEventListener('click', async () => {
    await wipeAllData();
    showToast('تمت إعادة تعيين البيانات المحلية إلى اللقطة الرسمية', 'warn');
    await actions.reloadState();
  });
}
