/**
 * My Investment Advisor – Live Data Pipeline & Alert Broadcaster
 * يجلب البيانات الحية فعلياً (بدون أي أرقام مختلقة) ويكتبها إلى data/live-snapshot.json
 * ليقرأها الموقع مباشرةً على GitHub Pages، ويعمل تلقائياً كل 6 ساعات مجاناً عبر GitHub Actions.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'data');
const OUT_FILE = path.join(OUT_DIR, 'live-snapshot.json');

const THRESHOLD_PCT = Number(process.env.ALERT_THRESHOLD_PCT || '0.8');
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const CHAT_ID = process.env.TELEGRAM_CHAT_ID || '';

// التعريفات الثابتة والمصادر الأساسية الموثوقة للأسهم (تُدمج مع الأسعار والشموع الحية)
const EGX_STOCKS_META = [
  {
    ticker: 'COMI', yahoo: 'COMI.CA',
    name: 'البنك التجاري الدولي – مصر (CIB)', sector: 'البنوك',
    pe: 7.08, forwardPe: 5.52, dividendPerShare: 6.0, dividendYieldPct: 4.74,
    sharesB: 3.405139, financialStrengthOverride: 84, sectorStrength: 76, newsScore: 72,
    disclosureNote: 'توزيع نقدي معلن 6.00 جنيه للسهم (كوبون 49 في أبريل 2026) وموافقة مبدئية لإطلاق نشاط رقمي جديد (yomo).',
    risks: 'حساسية قطاع البنوك لتطورات الضرائب أو الفائدة.'
  },
  {
    ticker: 'FWRY', yahoo: 'FWRY.CA',
    name: 'فوري لتكنولوجيا البنوك والمدفوعات الإلكترونية', sector: 'التكنولوجيا المالية',
    eps: 0.93, marketCapB: 60.67, targetPrice: 27.18, dividendPerShare: 0, dividendYieldPct: 0,
    financialStrengthOverride: 72, sectorStrength: 75, newsScore: 68,
    disclosureNote: 'إعلان النتائج القادمة متوقع في 3 مارس 2027. متوسط السعر المستهدف المنشور من المحللين: 27.18 ج.م.',
    risks: 'مضاعف الربحية أعلى من قطاع البنوك وحساس لأسعار الفائدة.'
  },
  {
    ticker: 'TMGH', yahoo: 'TMGH.CA',
    name: 'مجموعة طلعت مصطفى القابضة', sector: 'العقارات',
    marketCapB: 173.80, financialStrengthOverride: 74, sectorStrength: 70, newsScore: 68,
    disclosureNote: 'بيانات الأسعار والأحجام والمؤشرات الفنية محدثة تلقائياً من تداولات البورصة المصرية.',
    risks: 'ارتفاع أسعار الفائدة يؤثر على تكلفة التمويل العقاري.'
  },
  {
    ticker: 'ABUK', yahoo: 'ABUK.CA',
    name: 'أبو قير للأسمدة والصناعات الكيماوية', sector: 'الموارد الأساسية',
    marketCapB: 87.44, financialStrengthOverride: 72, sectorStrength: 68, newsScore: 64,
    disclosureNote: 'بيانات السعر والحجم والمؤشرات الفنية محدثة تلقائياً؛ حساسة لأسعار الأسمدة والغاز عالمياً.',
    risks: 'تقلبات أسعار اليوريا العالمية وتكلفة وإمدادات الغاز.'
  },
  {
    ticker: 'ETEL', yahoo: 'ETEL.CA',
    name: 'المصرية للاتصالات (WE)', sector: 'الاتصالات',
    financialStrengthOverride: 73, sectorStrength: 72, newsScore: 66,
    disclosureNote: 'متابعة حية للأسعار والتداول والمؤشرات الفنية من البورصة المصرية.',
    risks: 'التزامات النفقات الرأسمالية وأعباء التمويل.'
  },
  {
    ticker: 'SWDY', yahoo: 'SWDY.CA',
    name: 'السويدي إليكتريك', sector: 'الصناعة والطاقة',
    financialStrengthOverride: 78, sectorStrength: 74, newsScore: 70,
    disclosureNote: 'متابعة حية للأسعار والتداول والمؤشرات الفنية من البورصة المصرية.',
    risks: 'تقلبات أسعار النحاس والألومنيوم وعقود المشروعات الخارجية.'
  },
  {
    ticker: 'HRHO', yahoo: 'HRHO.CA',
    name: 'مجموعة إي إف جي القابضة (EFG)', sector: 'الخدمات المالية غير المصرفية',
    financialStrengthOverride: 73, sectorStrength: 71, newsScore: 67,
    disclosureNote: 'متابعة حية للأسعار والتداول والمؤشرات الفنية من البورصة المصرية.',
    risks: 'تأثر إيرادات السمسرة وبنوك الاستثمار بنشاط السوق.'
  },
  {
    ticker: 'EAST', yahoo: 'EAST.CA',
    name: 'الشرقية للدخان (إيسترن كومباني)', sector: 'الأغذية والمشروبات والتبغ',
    financialStrengthOverride: 71, sectorStrength: 66, newsScore: 64,
    disclosureNote: 'متابعة حية للأسعار والتداول والمؤشرات الفنية من البورصة المصرية.',
    risks: 'السياسات الضريبية وتكلفة استيراد المواد الخام.'
  },
  {
    ticker: 'ADIB', yahoo: 'ADIB.CA',
    name: 'مصرف أبو ظبي الإسلامي – مصر', sector: 'البنوك',
    financialStrengthOverride: 76, sectorStrength: 76, newsScore: 68,
    disclosureNote: 'متابعة حية للأسعار والتداول والمؤشرات الفنية من البورصة المصرية.',
    risks: 'حساسية قطاع البنوك لقرارات الفائدة والتضخم.'
  },
  {
    ticker: 'AMOC', yahoo: 'AMOC.CA',
    name: 'الإسكندرية للزيوت المعدنية (أموك)', sector: 'الطاقة والبتروكيماويات',
    financialStrengthOverride: 66, sectorStrength: 65, newsScore: 62,
    disclosureNote: 'متابعة حية للأسعار والتداول والمؤشرات الفنية من البورصة المصرية.',
    risks: 'ارتباط هوامش الربحية بأسعار خام برنت والمشتقات النفطية.'
  }
];

function decodeXml(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function sma(arr, period) {
  if (arr.length < period) return null;
  const slice = arr.slice(arr.length - period);
  return slice.reduce((a, b) => a + b, 0) / period;
}

function emaSeries(arr, period) {
  if (arr.length < period) return [];
  const k = 2 / (period + 1);
  let prev = arr.slice(0, period).reduce((a, b) => a + b, 0) / period;
  const out = [prev];
  for (let i = period; i < arr.length; i++) {
    prev = arr[i] * k + prev * (1 - k);
    out.push(prev);
  }
  return out;
}

function calcRsi(closes, period = 14) {
  if (closes.length < period + 1) return null;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    avgGain = (avgGain * (period - 1) + (diff > 0 ? diff : 0)) / period;
    avgLoss = (avgLoss * (period - 1) + (diff < 0 ? -diff : 0)) / period;
  }
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return Number((100 - 100 / (1 + rs)).toFixed(1));
}

function calcMacdSignal(closes) {
  if (closes.length < 36) return null;
  const ema12 = emaSeries(closes, 12);
  const ema26 = emaSeries(closes, 26);
  const offset = ema12.length - ema26.length;
  const macdLine = ema26.map((val, i) => ema12[i + offset] - val);
  const signalLine = emaSeries(macdLine, 9);
  if (signalLine.length < 2) return null;
  const lastMacd = macdLine[macdLine.length - 1];
  const lastSig = signalLine[signalLine.length - 1];
  const diff = lastMacd - lastSig;
  if (diff > Math.abs(lastMacd) * 0.03) return 'إيجابي';
  if (diff < -Math.abs(lastMacd) * 0.03) return 'سلبي';
  return 'محايد';
}

async function fetchLiveFx() {
  const sources = [
    {
      name: 'ExchangeRate-API (مباشر)',
      url: 'https://open.er-api.com/v6/latest/USD',
      parse: (j) => {
        if (!j?.rates?.EGP) return null;
        return {
          usdEgp: j.rates.EGP,
          eurEgp: j.rates.EUR ? j.rates.EGP / j.rates.EUR : null,
          gbpEgp: j.rates.GBP ? j.rates.EGP / j.rates.GBP : null,
          sarEgp: j.rates.SAR ? j.rates.EGP / j.rates.SAR : null,
          aedEgp: j.rates.AED ? j.rates.EGP / j.rates.AED : null,
          updatedAt: j.time_last_update_utc ? new Date(j.time_last_update_utc).toISOString() : new Date().toISOString()
        };
      }
    },
    {
      name: 'Currency API CDN (مباشر)',
      url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
      parse: (j) => {
        if (!j?.usd?.egp) return null;
        return {
          usdEgp: j.usd.egp,
          eurEgp: j.usd.eur ? j.usd.egp / j.usd.eur : null,
          gbpEgp: j.usd.gbp ? j.usd.egp / j.usd.gbp : null,
          sarEgp: j.usd.sar ? j.usd.egp / j.usd.sar : null,
          aedEgp: j.usd.aed ? j.usd.egp / j.usd.aed : null,
          updatedAt: j.date ? new Date(`${j.date}T00:00:00Z`).toISOString() : new Date().toISOString()
        };
      }
    }
  ];

  for (const s of sources) {
    try {
      const r = await fetch(s.url, { signal: AbortSignal.timeout(9000) });
      if (!r.ok) continue;
      const parsed = s.parse(await r.json());
      if (parsed && parsed.usdEgp > 10 && parsed.usdEgp < 500) {
        return {
          source: s.name,
          sourceUrl: s.url,
          usdEgp: Number(parsed.usdEgp.toFixed(4)),
          crosses: {
            eurEgp: parsed.eurEgp ? Number(parsed.eurEgp.toFixed(2)) : null,
            gbpEgp: parsed.gbpEgp ? Number(parsed.gbpEgp.toFixed(2)) : null,
            sarEgp: parsed.sarEgp ? Number(parsed.sarEgp.toFixed(2)) : null,
            aedEgp: parsed.aedEgp ? Number(parsed.aedEgp.toFixed(2)) : null
          },
          updatedAt: parsed.updatedAt
        };
      }
    } catch {
      // try next fallback
    }
  }
  return null;
}

async function fetchYahooSeries(symbol, range = '3mo') {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=1d`;
    const r = await fetch(url, {
      signal: AbortSignal.timeout(9000),
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    if (!r.ok) return null;
    const json = await r.json();
    const res = json?.chart?.result?.[0];
    if (!res) return null;

    const ts = res.timestamp || [];
    const quote = res.indicators?.quote?.[0] || {};
    const closesRaw = quote.close || [];
    const highsRaw = quote.high || [];
    const lowsRaw = quote.low || [];
    const volsRaw = quote.volume || [];

    const candles = [];
    for (let i = 0; i < ts.length; i++) {
      if (closesRaw[i] != null && Number.isFinite(closesRaw[i])) {
        candles.push({
          date: new Date(ts[i] * 1000).toISOString().slice(0, 10),
          close: Number(closesRaw[i]),
          high: highsRaw[i] != null ? Number(highsRaw[i]) : Number(closesRaw[i]),
          low: lowsRaw[i] != null ? Number(lowsRaw[i]) : Number(closesRaw[i]),
          volume: volsRaw[i] != null ? Number(volsRaw[i]) : null
        });
      }
    }

    return { meta: res.meta || {}, candles };
  } catch {
    return null;
  }
}

function classifyHeadline(title) {
  const t = title.toLowerCase();
  if (/الفائدة|المركزي|السياسة النقدية|بنك مركزي/.test(t)) {
    return {
      category: 'cbe',
      egpImpact: /رفع|تثبيت/.test(t) ? 'محايد إلى إيجابي' : 'محايد',
      timeframe: 'أسابيع',
      importance: 'مهم',
      whyItMatters: 'قرارات البنك المركزي تؤثر مباشرة على عوائد الجنيه وأذون الخزانة وتوقعات سعر الصرف.',
      action: 'قارن عائد الأذون بعد الضريبة بتوقعات الدولار قبل أي تحويل.'
    };
  }
  if (/تضخم|الأسعار/.test(t)) {
    return {
      category: 'inflation',
      egpImpact: /ارتفاع|صعود|تسارع/.test(t) ? 'سلبي' : 'محايد إلى إيجابي',
      timeframe: 'أسابيع إلى شهور',
      importance: 'مهم',
      whyItMatters: 'التضخم يحدد العائد الحقيقي على مدخراتك بالجنيه وتوجهات الفائدة القادمة.',
      action: 'احسب العائد الحقيقي بعد خصم الضريبة والتضخم.'
    };
  }
  if (/صندوق النقد|قرض|تمويل/.test(t)) {
    return {
      category: 'imf',
      egpImpact: 'إيجابي',
      timeframe: 'أيام إلى أسابيع',
      importance: 'عاجل',
      whyItMatters: 'التدفقات الدولية تعزز السيولة الدولارية وتدعم ثقة المستثمرين في السوق المصرية.',
      action: 'راقب استجابة سعر الصرف وسوق السندات دون تسرع.'
    };
  }
  if (/الفيدرالي|أمريك/.test(t)) {
    return {
      category: 'fed',
      egpImpact: /رفع/.test(t) ? 'سلبي' : 'إيجابي',
      timeframe: 'أسابيع',
      importance: 'عاجل',
      whyItMatters: 'تحرك الفائدة الأمريكية يؤثر فوراً على قوة الدولار عالمياً والأموال الساخنة.',
      action: 'حافظ على توازن بين الجنيه والدولار في محفظتك.'
    };
  }
  if (/البورصة|egx|أسهم/.test(t)) {
    return {
      category: 'egx',
      egpImpact: 'محايد',
      timeframe: 'أيام',
      importance: 'للمتابعة',
      whyItMatters: 'يعكس حركة السيولة وشهية المخاطرة لدى المستثمرين في السوق المصرية.',
      action: 'راجع تقييمات الأسهم والمؤشرات الفنية في صفحة البورصة.'
    };
  }
  if (/تراجع الدولار|انخفاض الدولار|هبوط الدولار/.test(t)) {
    return {
      category: 'cbe',
      egpImpact: 'إيجابي',
      timeframe: 'فوري إلى أيام',
      importance: 'مهم',
      whyItMatters: 'تراجع الدولار يعزز قيمة الجنيه مؤقتاً ويؤثر على مقارنة جدوى الأذون مقابل الدولار.',
      action: 'راقب هل يستمر التراجع مع بيانات الاحتياطي وتدفقات العملة الأجنبية.'
    };
  }
  if (/ارتفاع الدولار|صعود الدولار/.test(t)) {
    return {
      category: 'cbe',
      egpImpact: 'سلبي',
      timeframe: 'فوري إلى أيام',
      importance: 'مهم',
      whyItMatters: 'صعود الدولار يضغط على القوة الشرائية ويقترب من سعر التعادل لعوائد الجنيه.',
      action: 'قارن السعر الحالي بسعر التعادل في حاسبة أذون الخزانة.'
    };
  }
  return {
    category: 'cbe',
    egpImpact: 'محايد',
    timeframe: 'أيام إلى أسابيع',
    importance: 'للمتابعة',
    whyItMatters: 'متابعة يومية لمستجدات الاقتصاد المصري وسوق الصرف والبنوك.',
    action: 'تابع التفاصيل من المصدر الرسمي وتجنب القرارات المتسرعة.'
  };
}

async function fetchLiveNews() {
  const queries = [
    'البنك المركزي المصري OR سعر الدولار مصر',
    'البورصة المصرية OR أذون الخزانة مصر'
  ];
  const collected = [];
  const seen = new Set();

  for (const q of queries) {
    try {
      const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=ar&gl=EG&ceid=EG:ar`;
      const r = await fetch(url, { signal: AbortSignal.timeout(9000), headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (!r.ok) continue;
      const xml = await r.text();
      const blocks = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 8);
      for (const b of blocks) {
        const chunk = b[1];
        const titleRaw = (chunk.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '';
        const linkRaw = (chunk.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || '';
        const pubRaw = (chunk.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || '';
        const srcRaw = (chunk.match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1] || 'مصدر إخباري مالي';

        const source = decodeXml(srcRaw);
        let title = decodeXml(titleRaw);
        if (source && title.endsWith(` - ${source}`)) {
          title = title.slice(0, -(` - ${source}`.length)).trim();
        }
        const key = title.slice(0, 42);
        if (!title || seen.has(key)) continue;
        seen.add(key);

        let isoDate = new Date().toISOString();
        if (pubRaw) {
          const parsed = new Date(pubRaw);
          if (!Number.isNaN(parsed.getTime())) isoDate = parsed.toISOString();
        }

        const cls = classifyHeadline(title);
        collected.push({
          id: `live_${Buffer.from(key).toString('base64').replace(/[^a-zA-Z0-9]/g, '').slice(0, 14)}`,
          title,
          date: isoDate.slice(0, 10),
          publishedAt: isoDate,
          category: cls.category,
          source,
          sourceUrl: decodeXml(linkRaw),
          dataType: 'market',
          whatHappened: `خبر منشور عبر «${source}» بتاريخ ${isoDate.slice(0, 10)}. يمكنك فتح المصدر الأصلي لقراءة التفاصيل الكاملة.`,
          whyItMatters: cls.whyItMatters,
          egpImpact: cls.egpImpact,
          impactStrength: cls.importance === 'عاجل' ? 'قوي' : 'متوسط',
          timeframe: cls.timeframe,
          probability: 'خبر إخباري حيّ',
          takeaway: cls.action,
          importance: cls.importance,
          isLiveNews: true
        });
      }
    } catch {
      // continue to next feed
    }
  }

  collected.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  return collected.slice(0, 8);
}

async function sendTelegram(text) {
  if (!BOT_TOKEN || !CHAT_ID) return;
  try {
    await fetch(`https://api.telegram.org/bot${encodeURIComponent(BOT_TOKEN)}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: CHAT_ID, text, parse_mode: 'Markdown' })
    });
    console.log('Telegram alert sent.');
  } catch (err) {
    console.warn('Telegram alert failed:', err.message);
  }
}

async function main() {
  let prevSnapshot = null;
  if (fs.existsSync(OUT_FILE)) {
    try { prevSnapshot = JSON.parse(fs.readFileSync(OUT_FILE, 'utf8')); } catch {}
  }

  console.log('Fetching live data for My Investment Advisor...');

  const [fxLive, egpSeries, dxySeries, goldSeries, oilSeries, egx30Series, newsItems] = await Promise.all([
    fetchLiveFx(),
    fetchYahooSeries('EGP=X', '3mo'),
    fetchYahooSeries('DX-Y.NYB', '1mo'),
    fetchYahooSeries('GC=F', '1mo'),
    fetchYahooSeries('BZ=F', '1mo'),
    fetchYahooSeries('^CASE30', '5d'),
    fetchLiveNews()
  ]);

  // Build USD/EGP history + real daily/weekly/monthly % changes
  let usdHistory = [];
  let dailyPct = null;
  let weeklyPct = null;
  let monthlyPct = null;
  if (egpSeries && egpSeries.candles.length >= 2) {
    const c = egpSeries.candles;
    const last = c[c.length - 1].close;
    const prevDay = c[c.length - 2].close;
    const prevWeek = c[Math.max(0, c.length - 6)].close;
    const prevMonth = c[Math.max(0, c.length - 22)].close;
    dailyPct = Number((((last - prevDay) / prevDay) * 100).toFixed(2));
    weeklyPct = Number((((last - prevWeek) / prevWeek) * 100).toFixed(2));
    monthlyPct = Number((((last - prevMonth) / prevMonth) * 100).toFixed(2));

    // Sample ~10 clean points across the 3-month chart
    const step = Math.max(1, Math.floor((c.length - 1) / 9));
    for (let i = 0; i < c.length; i += step) {
      usdHistory.push({ label: c[i].date.slice(5), value: Number(c[i].close.toFixed(2)) });
    }
    const lastPt = c[c.length - 1];
    if (!usdHistory.length || usdHistory[usdHistory.length - 1].label !== lastPt.date.slice(5)) {
      usdHistory.push({ label: lastPt.date.slice(5), value: Number(lastPt.close.toFixed(2)) });
    }
  }

  // Fetch all 10 EGX stocks in parallel & compute real technical indicators
  const stockResults = await Promise.all(
    EGX_STOCKS_META.map(async (meta) => {
      const series = await fetchYahooSeries(meta.yahoo, '3mo');
      if (!series || series.candles.length < 2) return null;

      const c = series.candles;
      const closes = c.map((x) => x.close);
      const last = c[c.length - 1];
      const prev = c[c.length - 2];
      const changePct = prev.close > 0 ? Number((((last.close - prev.close) / prev.close) * 100).toFixed(2)) : 0;

      const rsi = calcRsi(closes, 14);
      const macdSignal = calcMacdSignal(closes);
      const sma20 = sma(closes, 20);
      const sma50 = sma(closes, 50);

      let maTrend = 'محايد';
      if (sma20 != null && sma50 != null) {
        if (last.close > sma20 && sma20 >= sma50) maTrend = 'صاعد';
        else if (last.close < sma20 && sma20 <= sma50) maTrend = 'هابط';
      } else if (sma20 != null) {
        maTrend = last.close > sma20 ? 'صاعد' : 'هابط';
      }

      const last20 = c.slice(Math.max(0, c.length - 20));
      const support = Number(Math.min(...last20.map((x) => x.low)).toFixed(2));
      const resistance = Number(Math.max(...last20.map((x) => x.high)).toFixed(2));

      const avgVol = last20.reduce((sum, x) => sum + (x.volume || 0), 0) / Math.max(1, last20.length);
      const liquidityScore = avgVol > 2_000_000 ? 90 : avgVol > 700_000 ? 80 : avgVol > 200_000 ? 70 : 58;

      const pe = meta.pe ?? (meta.eps ? Number((last.close / meta.eps).toFixed(2)) : null);
      const marketCapB = meta.sharesB ? Number((meta.sharesB * last.close).toFixed(2)) : (meta.marketCapB ?? null);

      return {
        id: meta.ticker,
        ticker: meta.ticker,
        name: meta.name,
        sector: meta.sector,
        price: Number(last.close.toFixed(2)),
        changePct,
        priceDate: last.date,
        volume: last.volume,
        marketCapB,
        pe,
        forwardPe: meta.forwardPe ?? null,
        eps: meta.eps ?? null,
        dividendPerShare: meta.dividendPerShare ?? null,
        dividendYieldPct: meta.dividendYieldPct ?? null,
        week52Low: series.meta.fiftyTwoWeekLow ? Number(series.meta.fiftyTwoWeekLow.toFixed(2)) : null,
        week52High: series.meta.fiftyTwoWeekHigh ? Number(series.meta.fiftyTwoWeekHigh.toFixed(2)) : null,
        rsi,
        macdSignal,
        sma20: sma20 != null ? Number(sma20.toFixed(2)) : null,
        sma50: sma50 != null ? Number(sma50.toFixed(2)) : null,
        maTrend,
        support,
        resistance,
        targetPrice: meta.targetPrice ?? null,
        disclosureNote: meta.disclosureNote,
        risks: meta.risks,
        financialStrengthOverride: meta.financialStrengthOverride ?? null,
        sectorStrength: meta.sectorStrength ?? null,
        newsScore: meta.newsScore ?? null,
        liquidityScore,
        horizon: '6 إلى 12 شهراً',
        riskLevel: meta.sector === 'البنوك' ? 'متوسط' : 'متوسط إلى مرتفع',
        source: 'البورصة المصرية (عبر Yahoo Finance)',
        sourceUrl: `https://finance.yahoo.com/quote/${encodeURIComponent(meta.yahoo)}`,
        dataType: 'market',
        recentCloses: c.slice(Math.max(0, c.length - 10)).map((x) => ({ label: x.date.slice(5), value: Number(x.close.toFixed(2)) }))
      };
    })
  );

  const stocks = stockResults.filter(Boolean);

  // Global commodities & DXY
  const extractLast = (s) => {
    if (!s || s.candles.length < 2) return null;
    const last = s.candles[s.candles.length - 1];
    const prev = s.candles[s.candles.length - 2];
    const changePct = prev.close > 0 ? Number((((last.close - prev.close) / prev.close) * 100).toFixed(2)) : null;
    return { value: Number(last.close.toFixed(2)), changePct, date: last.date };
  };

  const dxy = extractLast(dxySeries);
  const gold = extractLast(goldSeries);
  const brent = extractLast(oilSeries);

  const egx30 = egx30Series?.meta?.regularMarketPrice
    ? {
        value: Number(egx30Series.meta.regularMarketPrice.toFixed(2)),
        changePct: egx30Series.meta.chartPreviousClose
          ? Number((((egx30Series.meta.regularMarketPrice - egx30Series.meta.chartPreviousClose) / egx30Series.meta.chartPreviousClose) * 100).toFixed(2))
          : null,
        volume: egx30Series.meta.regularMarketVolume || null,
        date: egx30Series.meta.regularMarketTime
          ? new Date(egx30Series.meta.regularMarketTime * 1000).toISOString().slice(0, 10)
          : new Date().toISOString().slice(0, 10)
      }
    : null;

  const snapshot = {
    app: 'My Investment Advisor',
    generatedAt: new Date().toISOString(),
    fx: fxLive ? {
      ...fxLive,
      dailyChangePct: dailyPct,
      weeklyChangePct: weeklyPct,
      monthlyChangePct: monthlyPct,
      history: usdHistory
    } : null,
    global: { dxy, gold, brent },
    egx30,
    stocks,
    news: newsItems,
    sourcesNote: 'بيانات حية من ExchangeRate-API وYahoo Finance وأخبار اقتصادية عربية من Google News RSS. بيانات البنك المركزي الرسمي (الفائدة/الأذون/الاحتياطي/التضخم) تُعرض بآخر إصدار رسمي موثق.'
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(snapshot, null, 2), 'utf8');

  console.log(`Live snapshot written -> ${OUT_FILE}`);
  console.log(`  FX: ${snapshot.fx?.usdEgp} EGP | EUR: ${snapshot.fx?.crosses?.eurEgp} | DXY: ${dxy?.value} | Gold: $${gold?.value} | Brent: $${brent?.value}`);
  console.log(`  EGX30: ${egx30?.value} | Stocks updated: ${stocks.length} | Live News: ${newsItems.length}`);

  // Selective Telegram alert when USD/EGP moves noticeably vs previous snapshot
  const prevFx = prevSnapshot?.fx?.usdEgp;
  const newFx = snapshot.fx?.usdEgp;
  if (prevFx && newFx && prevFx > 0) {
    const diffPct = ((newFx - prevFx) / prevFx) * 100;
    if (Math.abs(diffPct) >= THRESHOLD_PCT) {
      const msg = [
        `📌 *My Investment Advisor – تطور في سعر الدولار*`,
        '',
        `تحرك السعر المرجعي للدولار مقابل الجنيه بنسبة \`${diffPct > 0 ? '+' : ''}${diffPct.toFixed(2)}%\` ليصل إلى \`${newFx.toFixed(2)} ج.م\`.`,
        `• *التأثير على الجنيه:* ${diffPct > 0 ? 'سلبي (ضغط)' : 'إيجابي (دعم)'}`,
        `• *مؤشر الدولار العالمي (DXY):* ${dxy?.value ?? '—'}`,
        `• *الرابط المباشر:* https://mohamedmalash-ai.github.io/mustathmiry/`
      ].join('\n');
      await sendTelegram(msg);
    }
  }
}

main().catch((err) => {
  console.error('Live snapshot update failed:', err);
  process.exit(1);
});
