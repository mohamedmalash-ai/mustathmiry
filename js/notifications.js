/**
 * مستثمري – نظام التنبيهات الذكية (Web Notifications + تكامل Telegram الاختياري)
 */

const IMPORTANCE_RANK = {
  'للمتابعة': 1,
  'مهم': 2,
  'عاجل': 3
};

export function shouldNotify(alert, settings) {
  if (!alert || !settings) return false;
  if (settings.alertCategories && alert.category && settings.alertCategories[alert.category] === false) {
    return false;
  }
  const minRank = IMPORTANCE_RANK[settings.minAlertImportance] || 2;
  const alertRank = IMPORTANCE_RANK[alert.importance] || 1;
  return alertRank >= minRank;
}

export async function requestBrowserNotificationPermission() {
  if (!('Notification' in window)) {
    return { supported: false, permission: 'unsupported' };
  }
  if (Notification.permission === 'granted') {
    return { supported: true, permission: 'granted' };
  }
  const permission = await Notification.requestPermission();
  return { supported: true, permission };
}

export async function showLocalNotification(alert) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return false;

  const title = alert.title || 'تطور اقتصادي قد يؤثر على الدولار';
  const body = `${alert.summary || ''}\nالتأثير: ${alert.egpImpact || 'غير محدد'} | الأهمية: ${alert.importance || 'مهم'}\nماذا أفعل؟ ${alert.action || ''}`;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && reg.showNotification) {
        await reg.showNotification(title, {
          body,
          icon: './icons/icon-192.png',
          badge: './icons/icon-192.png',
          dir: 'rtl',
          lang: 'ar',
          tag: alert.id || `alert-${Date.now()}`,
          data: { url: './index.html#alerts' }
        });
        return true;
      }
    }
    new Notification(title, {
      body,
      icon: './icons/icon-192.png',
      dir: 'rtl',
      lang: 'ar'
    });
    return true;
  } catch {
    return false;
  }
}

export function formatAlertForTelegram(alert) {
  return [
    `📌 *${alert.title || 'تطور اقتصادي قد يؤثر على الدولار'}*`,
    '',
    `${alert.summary || ''}`,
    '',
    `• *التأثير على الجنيه:* ${alert.egpImpact || 'غير محدد'}`,
    `• *التوقيت المتوقع:* ${alert.timeframe || 'غير محدد'}`,
    `• *الأهمية:* ${alert.importance || 'مهم'}`,
    `• *ماذا أفعل؟* ${alert.action || ''}`,
    '',
    `المصدر: ${alert.source || 'My Investment Advisor'}`
  ].join('\n');
}

export async function sendTelegramAlert(alert, settings) {
  if (!settings || !settings.telegramBotToken || !settings.telegramChatId) {
    return { ok: false, error: 'يرجى إدخال رمز البوت (Bot Token) ومعرّف المحادثة (Chat ID) أولاً.' };
  }
  const url = `https://api.telegram.org/bot${encodeURIComponent(settings.telegramBotToken)}/sendMessage`;
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: settings.telegramChatId,
        text: formatAlertForTelegram(alert),
        parse_mode: 'Markdown'
      })
    });
    if (!resp.ok) {
      const errData = await resp.json().catch(() => ({}));
      return { ok: false, error: errData.description || `HTTP ${resp.status}` };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'تعذر الإرسال إلى Telegram. تحقق من الاتصال بالإنترنت وصحة البيانات.' };
  }
}
