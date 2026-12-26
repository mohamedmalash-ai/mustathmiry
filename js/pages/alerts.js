/**
 * مستثمري – صفحة التنبيهات الذكية والتحكم في الإشعارات
 */

import { saveAlert, saveSettings } from '../data-service.js';
import {
  requestBrowserNotificationPermission,
  showLocalNotification,
  sendTelegramAlert,
  shouldNotify
} from '../notifications.js';
import {
  escapeHtml,
  fmtDateAr,
  impactBadge,
  importanceBadge,
  showToast
} from '../ui-helpers.js';

const CATEGORY_LABELS = {
  cbe: 'قرارات البنك المركزي والفائدة',
  tbills: 'تغيرات عوائد أذون الخزانة',
  foreign: 'استثمارات الأجانب في الدين',
  inflation: 'بيانات التضخم',
  imf: 'مفاوضات ومراجعات صندوق النقد',
  reserves: 'الاحتياطي النقدي الأجنبي',
  fed: 'قرارات الفائدة الأمريكية',
  egx: 'فرص الأسهم في البورصة'
};

export function renderAlertsPage(container, state, actions) {
  const alerts = state.alerts || [];
  const settings = state.settings || {};
  let filterImp = 'الكل';

  function draw() {
    const filtered = alerts.filter((a) => {
      if (filterImp !== 'الكل' && a.importance !== filterImp) return false;
      return true;
    });
    const unreadCount = alerts.filter((a) => !a.read).length;

    container.innerHTML = `
      <div class="page-intro">
        <div>
          <h1>التنبيهات الذكية</h1>
          <p>إشعارات انتقائية فقط عند التطورات المؤثرة على الدولار أو قراراتك الاستثمارية.</p>
        </div>
        <div class="row-wrap">
          ${unreadCount > 0 ? `<button class="btn btn-secondary btn-sm" id="btn-mark-all-read" type="button">تحديد الكل كمقروء (${unreadCount})</button>` : ''}
          <button class="btn btn-soft btn-sm" id="btn-test-alert" type="button">اختبار إشعار</button>
        </div>
      </div>

      <section class="notice-box notice-info">
        <strong>حدود الإشعارات في تطبيقات PWA (معلومة تقنية صريحة)</strong>
        <span>• <strong>Android (Chrome/Edge) وWindows:</strong> تدعم Web Push وتظهر الإشعارات بعد تثبيت التطبيق ومنح الإذن.</span>
        <span>• <strong>iPhone (iOS Safari 16.4+):</strong> لا تعمل إشعارات الويب إلا بعد «إضافة التطبيق إلى الشاشة الرئيسية» وفتحه منها ثم منح الإذن.</span>
        <span>• <strong>أثناء إغلاق التطبيق تماماً:</strong> يلزم وجود خدمة خارجية أو آلية تشغيل مجدولة (مثل سكربت GitHub Actions المجاني المرفق مع المشروع لإرسال تنبيهات <strong>Telegram</strong> تلقائياً).</span>
      </section>

      <div class="chip-row">
        ${['الكل', 'عاجل', 'مهم', 'للمتابعة'].map((imp) => `
          <button class="chip-btn ${filterImp === imp ? 'active' : ''}" data-imp="${imp}" type="button">${imp}</button>
        `).join('')}
      </div>

      <div class="event-list">
        ${filtered.length === 0 ? `<div class="card empty-state">لا توجد تنبيهات مطابقة لهذا المستوى حالياً.</div>` : filtered.map((al) => `
          <article class="alert-card ${al.read ? '' : 'unread'}">
            <div class="alert-title-row">
              <h3 class="alert-title">${escapeHtml(al.title)}</h3>
              ${importanceBadge(al.importance)}
            </div>
            <p class="text-sm text-secondary" style="line-height:1.55;">${escapeHtml(al.summary)}</p>
            <div class="event-tags">
              ${impactBadge(`التأثير: ${al.egpImpact}`)}
              <span class="badge badge-neutral">التوقيت المتوقع: ${escapeHtml(al.timeframe || 'غير محدد')}</span>
              <span class="badge badge-neutral">${escapeHtml(CATEGORY_LABELS[al.category] || 'عام')}</span>
              <span class="text-xs text-muted" style="margin-right:auto;">${fmtDateAr(al.createdAt)}</span>
            </div>
            <div class="action-box" style="padding:10px 12px; gap:4px;">
              <strong style="font-size:0.82rem; color:var(--accent);">ماذا أفعل؟</strong>
              <span class="text-sm">${escapeHtml(al.action || 'راقب التطورات التالية قبل اتخاذ أي قرار.')}</span>
            </div>
            <div class="row-between">
              <span class="text-xs text-muted">المصدر: ${escapeHtml(al.source || 'My Investment Advisor')}</span>
              <div class="row-wrap">
                ${settings.telegramBotToken && settings.telegramChatId ? `<button class="btn btn-secondary btn-sm" data-tg-id="${escapeHtml(al.id)}" type="button">إرسال لـ Telegram</button>` : ''}
                ${!al.read ? `<button class="btn btn-soft btn-sm" data-read-id="${escapeHtml(al.id)}" type="button">تمت القراءة</button>` : ''}
              </div>
            </div>
          </article>
        `).join('')}
      </div>

      <section class="card">
        <h2 style="font-size:1.02rem;">تخصيص التنبيهات</h2>
        <div class="form-grid cols-2 mt-3">
          <div class="field">
            <label for="pref-min-imp">الحد الأدنى للأهمية لإرسال الإشعار</label>
            <select id="pref-min-imp" class="select">
              <option value="عاجل" ${settings.minAlertImportance === 'عاجل' ? 'selected' : ''}>عاجل فقط</option>
              <option value="مهم" ${settings.minAlertImportance === 'مهم' ? 'selected' : ''}>مهم وعاجل</option>
              <option value="للمتابعة" ${settings.minAlertImportance === 'للمتابعة' ? 'selected' : ''}>جميع المستويات</option>
            </select>
          </div>
          <div class="field" style="justify-content:flex-end;">
            <button class="btn btn-primary btn-block" id="btn-enable-browser-push" type="button">تفعيل إشعارات المتصفح</button>
          </div>
        </div>

        <div class="mt-3">
          ${Object.entries(CATEGORY_LABELS).map(([key, label]) => `
            <div class="switch-row">
              <div>
                <div class="switch-label">${label}</div>
              </div>
              <label class="switch">
                <input type="checkbox" data-cat="${key}" ${(settings.alertCategories?.[key] !== false) ? 'checked' : ''} />
                <span class="switch-slider"></span>
              </label>
            </div>
          `).join('')}
        </div>
      </section>
    `;

    container.querySelectorAll('[data-imp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        filterImp = btn.dataset.imp;
        draw();
      });
    });

    container.querySelectorAll('[data-read-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const al = alerts.find((x) => x.id === btn.dataset.readId);
        if (al) {
          await saveAlert({ ...al, read: true });
          await actions.reloadState();
        }
      });
    });

    const markAll = container.querySelector('#btn-mark-all-read');
    if (markAll) {
      markAll.addEventListener('click', async () => {
        for (const al of alerts.filter((x) => !x.read)) {
          await saveAlert({ ...al, read: true });
        }
        showToast('تم تحديد جميع التنبيهات كمقروءة', 'success');
        await actions.reloadState();
      });
    }

    container.querySelectorAll('[data-tg-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const al = alerts.find((x) => x.id === btn.dataset.tgId);
        if (!al) return;
        const r = await sendTelegramAlert(al, settings);
        if (r.ok) showToast('تم إرسال التنبيه إلى Telegram بنجاح', 'success');
        else showToast(r.error, 'error', 4000);
      });
    });

    container.querySelector('#btn-enable-browser-push').addEventListener('click', async () => {
      const res = await requestBrowserNotificationPermission();
      if (!res.supported) {
        showToast('المتصفح الحالي لا يدعم إشعارات الويب', 'warn');
        return;
      }
      if (res.permission === 'granted') {
        await saveSettings({ ...settings, browserAlertsEnabled: true });
        showToast('تم تفعيل إشعارات المتصفح بنجاح', 'success');
        await actions.reloadState(false);
      } else {
        showToast('لم يُمنح إذن الإشعارات من المتصفح', 'warn');
      }
    });

    container.querySelector('#btn-test-alert').addEventListener('click', async () => {
      const sample = {
        id: `test_${Date.now()}`,
        title: 'تطور اقتصادي قد يؤثر على الدولار (اختبار)',
        summary: 'هذا إشعار تجريبي للتأكد من عمل التنبيهات على جهازك.',
        egpImpact: 'محايد',
        timeframe: 'أيام',
        importance: 'مهم',
        category: 'cbe',
        action: 'كل شيء يعمل بشكل صحيح.'
      };
      const allowed = shouldNotify(sample, settings);
      const sent = await showLocalNotification(sample);
      if (sent) {
        showToast('تم إرسال إشعار الاختبار عبر المتصفح', 'success');
      } else {
        showToast(allowed ? 'فعّل إذن إشعارات المتصفح أولاً لتظهر خارج التطبيق' : 'مستوى أهمية الاختبار أقل من الحد المحدد في إعداداتك', 'info', 4000);
      }
    });

    container.querySelector('#pref-min-imp').addEventListener('change', async (e) => {
      const next = { ...settings, minAlertImportance: e.target.value };
      await saveSettings(next);
      showToast('تم تحديث مستوى أهمية التنبيهات', 'success');
      await actions.reloadState(false);
    });

    container.querySelectorAll('[data-cat]').forEach((chk) => {
      chk.addEventListener('change', async () => {
        const cats = { ...(settings.alertCategories || {}), [chk.dataset.cat]: chk.checked };
        const next = { ...settings, alertCategories: cats };
        await saveSettings(next);
        await actions.reloadState(false);
      });
    });
  }

  draw();
}
