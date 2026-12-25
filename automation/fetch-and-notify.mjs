/**
 * مستثمري – سكربت اختياري للتحديث المجدول وإرسال تنبيهات Telegram أثناء إغلاق التطبيق
 * يعمل مجاناً عبر GitHub Actions أو أي مهمة مجدولة محلية (Node.js >= 18).
 *
 * المتغيرات البيئية الاختيارية:
 * - TELEGRAM_BOT_TOKEN
 * - TELEGRAM_CHAT_ID
 * - PREV_USD_RATE (اختياري لمقارنة نسبة التغير)
 * - ALERT_THRESHOLD_PCT (الافتراضي: 1.0%)
 */

const THRESHOLD_PCT = Number(process.env.ALERT_THRESHOLD_PCT || '1.0');
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const CHAT_ID = process.env.TELEGRAM_CHAT_ID || '';
const PREV_RATE = process.env.PREV_USD_RATE ? Number(process.env.PREV_USD_RATE) : null;

async function fetchUsdEgp() {
  const res = await fetch('https://open.er-api.com/v6/latest/USD');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const rate = data?.rates?.EGP;
  if (!rate) throw new Error('لم يتوفر سعر EGP في الاستجابة');
  return { rate: Number(rate), updatedAt: data.time_last_update_utc || new Date().toISOString() };
}

async function sendTelegram(text) {
  if (!BOT_TOKEN || !CHAT_ID) {
    console.log('[تنبيه] لم تُضبط مفاتيح Telegram — طُبعت الرسالة محلياً فقط:\n' + text);
    return;
  }
  const url = `https://api.telegram.org/bot${encodeURIComponent(BOT_TOKEN)}/sendMessage`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: CHAT_ID, text, parse_mode: 'Markdown' })
  });
  if (!resp.ok) throw new Error(`Telegram HTTP ${resp.status}`);
  console.log('تم إرسال التنبيه إلى Telegram بنجاح.');
}

async function main() {
  const { rate, updatedAt } = await fetchUsdEgp();
  console.log(`السعر المرجعي الحالي للدولار: ${rate.toFixed(4)} ج.م (${updatedAt})`);

  if (PREV_RATE && PREV_RATE > 0) {
    const diffPct = ((rate - PREV_RATE) / PREV_RATE) * 100;
    console.log(`التغير عن القراءة السابقة (${PREV_RATE}): ${diffPct.toFixed(2)}%`);
    if (Math.abs(diffPct) < THRESHOLD_PCT) {
      console.log(`التغير أقل من العتبة الانتقائية (${THRESHOLD_PCT}%) — لن يُرسل إشعار مكرر.`);
      return;
    }
    const direction = diffPct > 0 ? 'صعود' : 'تراجع';
    const msg = [
      `📌 *تطور اقتصادي قد يؤثر على الدولار*`,
      '',
      `تحرّك سعر الدولار المرجعي نحو *${direction}* بنسبة \`${diffPct > 0 ? '+' : ''}${diffPct.toFixed(2)}%\` ليصل إلى \`${rate.toFixed(2)} ج.م\`.`,
      `• *التأثير على الجنيه:* ${diffPct > 0 ? 'سلبي (ضغط)' : 'إيجابي (دعم)'}`,
      `• *التوقيت المتوقع:* فوري إلى أيام`,
      `• *الأهمية:* ${Math.abs(diffPct) >= 2 ? 'عاجل' : 'مهم'}`,
      `• *ماذا أفعل؟* راقب السعر الرسمي في البنك المركزي وعوائد أذون الخزانة قبل اتخاذ قرار تحويل.`,
      '',
      `المصدر: ExchangeRate-API (${updatedAt})`
    ].join('\n');
    await sendTelegram(msg);
  } else {
    const msg = [
      `📌 *ملخص سعر الدولار المرجعي اليومي – مستثمري*`,
      '',
      `السعر المرجعي الحالي: \`${rate.toFixed(2)} ج.م\` لكل دولار.`,
      `• *المصدر:* ExchangeRate-API (${updatedAt})`,
      `• *ملاحظة:* لم تتوفر قراءة سابقة للمقارنة في متغير PREV_USD_RATE.`
    ].join('\n');
    await sendTelegram(msg);
  }
}

main().catch((err) => {
  console.error('فشل التحديث المجدول:', err.message);
  process.exit(1);
});
