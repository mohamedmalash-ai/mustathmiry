/**
 * مستثمري – محرك التحليل الاقتصادي والمالي الشفاف (مبني على قواعد اقتصادية واضحة)
 * القاعدة الذهبية:
 * - لا يفترض أن تثبيت الفائدة أو رفعها يرفع الجنيه تلقائياً.
 * - يحلل السياق الكامل (15 عاملاً لسعر الصرف).
 * - لا يصدر توصية شراء سهم إذا كانت بياناته قديمة أو غير كافية.
 * - لا يستخدم عبارة «السهم سيصعد» بل «فرصة صعود محتملة».
 */

import { UNAVAILABLE_TEXT } from './ui-helpers.js';

/**
 * تحليل العوامل الـ 15 المؤثرة على سعر الدولار مقابل الجنيه
 */
export function buildExchangeRateFactors(indicators) {
  const cbe = indicators.cbe_rates || {};
  const inf = indicators.inflation || {};
  const tb = indicators.tbills || {};
  const res = indicators.reserves || {};
  const macro = indicators.macro_external || {};
  const fd = indicators.foreign_debt_flows || {};

  const realRate = (cbe.depositRate != null && inf.urbanAnnual != null)
    ? (cbe.depositRate - inf.urbanAnnual)
    : null;
  const spreadVsFed = (tb.yields && tb.yields.d364 != null && macro.fedRateMid != null)
    ? (tb.yields.d364 * 0.8 - macro.fedRateMid) // عائد أذن 364 يوماً بعد ضريبة 20% ناقص الفائدة الأمريكية
    : null;

  return [
    {
      name: '1. أسعار الفائدة في مصر',
      value: cbe.depositRate != null ? `إيداع ${cbe.depositRate}% / إقراض ${cbe.lendingRate}%` : UNAVAILABLE_TEXT,
      effect: 'داعم جزئياً للجنيه',
      strength: 'قوي',
      explain: `تثبيت الفائدة عند مستوى مرتفع في ${cbe.lastMeetingDate || 'الاجتماع الأخير'} يحافظ على عائد حقيقي موجب تقريباً (${realRate != null ? realRate.toFixed(1) + '%' : 'غير محدد'})، لكنه لا يضمن وحده صعود الجنيه إذا ضعفت التدفقات الخارجية.`
    },
    {
      name: '2. التضخم المحلي',
      value: inf.urbanAnnual != null ? `${inf.urbanAnnual}% سنوياً (${inf.periodLabel || ''})` : UNAVAILABLE_TEXT,
      effect: 'ضغط سلبي على الجنيه',
      strength: 'متوسط',
      explain: `ارتفاع التضخم من ${inf.prevUrbanAnnual ?? '—'}% إلى ${inf.urbanAnnual ?? '—'}% يقلص العائد الحقيقي ويضغط على القوة الشرائية للعملة المحلية على المدى المتوسط.`
    },
    {
      name: '3. عوائد أذون الخزانة',
      value: tb.yields ? `91 يوم: ${tb.yields.d91}% | سنة: ${tb.yields.d364}%` : UNAVAILABLE_TEXT,
      effect: 'داعم جزئياً للجنيه',
      strength: 'قوي',
      explain: `العائد الصافي بعد ضريبة 20% على أجل سنة يقارب ${tb.yields ? (tb.yields.d364 * 0.8).toFixed(2) : '—'}%، وهو فارق جذاب مقارنة بالفائدة الأمريكية (${spreadVsFed != null ? '+' + spreadVsFed.toFixed(1) + '% قبل مخاطر سعر الصرف' : '—'}).`
    },
    {
      name: '4. تدفقات الاستثمارات الأجنبية في الدين',
      value: fd.latestTBillsHoldingEgpT != null ? `${fd.latestTBillsHoldingEgpT} تريليون جنيه` : UNAVAILABLE_TEXT,
      effect: 'محايد / يحتاج متابعة',
      strength: 'قوي',
      explain: fd.mprContextNote || 'لا توجد بيانات شهرية رسمية حديثة متاحة للتأكد من حجم الدخول أو الخروج الفعلي.'
    },
    {
      name: '5. الأموال الساخنة (دخول أو خروج)',
      value: fd.netFlowUsdB != null ? `${fd.netFlowUsdB} مليار دولار` : UNAVAILABLE_TEXT,
      effect: 'حساس للفائدة العالمية',
      strength: 'قوي',
      explain: 'رفع الفيدرالي الأمريكي للفائدة في ديسمبر يبقي مخاطر تذبذب الأموال الساخنة قائمة؛ لذلك لا يُعتمد عليها كدعم دائم للجنيه.'
    },
    {
      name: '6. الاحتياطي النقدي الأجنبي',
      value: res.valueUsdB != null ? `${res.valueUsdB} مليار دولار (${res.periodLabel || ''})` : UNAVAILABLE_TEXT,
      effect: 'داعم للاستقرار',
      strength: 'متوسط',
      explain: `ارتفاع الاحتياطي بنحو ${(res.valueUsdB - res.dec2025UsdB).toFixed(2)} مليار دولار منذ ديسمبر 2025 يعزز قدرة البنك المركزي على امتصاص الصدمات المؤقتة.`
    },
    {
      name: '7. تحويلات المصريين بالخارج',
      value: macro.remittances8m2026B != null ? `${macro.remittances8m2026B} مليار دولار (8 شهور 2026)` : UNAVAILABLE_TEXT,
      effect: 'إيجابي ومستدام',
      strength: 'قوي',
      explain: `تجاوزت التحويلات ${macro.remittancesFY2526B ?? '—'} مليار دولار في العام المالي 2025/2026، وهي أهم مصدر دولاري منتظم وأكثر استقراراً من الأموال الساخنة.`
    },
    {
      name: '8. إيرادات السياحة',
      value: macro.tourism8m2026B != null ? `${macro.tourism8m2026B} مليار دولار (يناير–أغسطس 2026)` : UNAVAILABLE_TEXT,
      effect: 'إيجابي للجنيه',
      strength: 'متوسط',
      explain: `تسجيل ${macro.tourismArrivals8m2026M ?? '—'} مليون سائح في 8 شهور يمثل رافداً دولارياً مهماً يدعم المعروض النقدي الأجنبي.`
    },
    {
      name: '9. إيرادات قناة السويس',
      value: macro.suezCanalOct2026M != null ? `${macro.suezCanalOct2026M} مليون دولار (أكتوبر 2026)` : UNAVAILABLE_TEXT,
      effect: 'تحسن تدريجي إيجابي',
      strength: 'متوسط',
      explain: `تعافٍ ملحوظ في الملاحة مقارنة بعام 2025، وبلغت إيرادات 2025/2026 نحو ${macro.suezCanalFY2526B ?? '—'} مليار دولار (+${macro.suezCanalGrowthPct ?? '—'}%)، مع بقاء الحساسية لتوترات البحر الأحمر.`
    },
    {
      name: '10. ميزان المدفوعات والحساب الجاري',
      value: macro.currentAccountDeficitPctGDP != null ? `عجز الحساب الجاري ${macro.currentAccountDeficitPctGDP}% من الناتج` : UNAVAILABLE_TEXT,
      effect: 'ضغط سلبي هيكلي',
      strength: 'متوسط',
      explain: 'اتساع عجز الحساب الجاري نتيجة ارتفاع فاتورة الواردات (خاصة الطاقة والذهب) يعني حاجة مستمرة لتدفقات دولارية لتغطيته.'
    },
    {
      name: '11. التزامات الدين الخارجي',
      value: macro.externalDebtUsdB != null ? `${macro.externalDebtUsdB} مليار دولار (${macro.externalDebtPctGDP}% من الناتج)` : UNAVAILABLE_TEXT,
      effect: 'ضغط متوسط على الأجل المتوسط',
      strength: 'متوسط',
      explain: `البيانات المعلنة حتى مارس 2026 تُظهر تراجع نسبة الدين للناتج المحلي من ${macro.externalDebtPrevPctGDP ?? '—'}% إلى ${macro.externalDebtPctGDP ?? '—'}% مع استمرار أعباء خدمة الدين.`
    },
    {
      name: '12. قرارات صندوق النقد الدولي',
      value: macro.imfDate ? `مراجعة مكتملة (${macro.imfDate})` : UNAVAILABLE_TEXT,
      effect: 'إيجابي للثقة والسيولة',
      strength: 'قوي',
      explain: macro.imfReview || 'لا توجد تحديثات رسمية حديثة.'
    },
    {
      name: '13. أسعار الفائدة الأمريكية',
      value: macro.fedRateRange || UNAVAILABLE_TEXT,
      effect: 'ضغط عالمي لصالح الدولار',
      strength: 'قوي',
      explain: `${macro.fedLastAction || ''}، ما يرفع تكلفة الدولار عالمياً ويشدد المنافسة على تدفقات رأس المال تجاه الأسواق الناشئة.`
    },
    {
      name: '14. مؤشر الدولار العالمي (DXY)',
      value: macro.dxyValue != null ? `${macro.dxyValue.toFixed(2)} (${macro.dxyDate || ''})` : UNAVAILABLE_TEXT,
      effect: 'ضغط صعودي عالمي للدولار',
      strength: 'متوسط',
      explain: `ارتفع المؤشر مقارنة بالشهر السابق (${macro.dxyPrevMonth ?? '—'})، ما يعكس قوة عامة للدولار مقابل معظم العملات العالمية.`
    },
    {
      name: '15. الأحداث الجيوسياسية الإقليمية',
      value: 'مخاطر متوسطة ومستمرة',
      effect: 'عنصر عدم يقين',
      strength: 'متوسط',
      explain: 'أي تصعيد إقليمي يؤثر فوراً على أسعار الطاقة وملاحة قناة السويس وشهيّة المستثمرين الأجانب.'
    }
  ];
}

/**
 * توليد الخلاصة الاستثمارية اليومية للصفحة الرئيسية بناءً على البيانات المتاحة فعلياً
 */
export function buildDailyDigest(indicators, stocks) {
  const usd = indicators.usd_egp || {};
  const tb = indicators.tbills || {};
  const cbe = indicators.cbe_rates || {};
  const inf = indicators.inflation || {};
  const macro = indicators.macro_external || {};
  const egx = indicators.egx_market || {};

  const scoredStocks = (stocks || []).map((s) => ({ stock: s, eval: evaluateStock(s) }));
  const buyCandidates = scoredStocks.filter((x) => x.eval.classification === 'فرصة شراء محتملة');
  const watchCandidates = scoredStocks.filter((x) => x.eval.classification === 'فرصة تحت المراقبة');

  const netAnnualYield364 = tb.yields ? tb.yields.d364 * 0.8 : null; // بافتراض ضريبة 20%
  const realNetYield = (netAnnualYield364 != null && inf.urbanAnnual != null)
    ? (netAnnualYield364 - inf.urbanAnnual)
    : null;

  const usdDirection = Math.abs(usd.weeklyChangePct || 0) < 1.2
    ? 'استقرار نسبي مع تذبذب محدود'
    : (usd.weeklyChangePct > 0 ? 'ميل للصعود' : 'ميل للتراجع');

  const poundStatus = Math.abs(usd.weeklyChangePct || 0) < 1.2
    ? 'مستقر نسبياً'
    : (usd.weeklyChangePct > 0 ? 'تراجع طفيف' : 'تحسن طفيف');

  const tbillAttractiveText = netAnnualYield364 != null
    ? `عائد أذون السنة يقارب ${tb.yields.d364.toFixed(2)}% قبل الضريبة (~${netAnnualYield364.toFixed(1)}% صافياً بعد ضريبة 20%)، وهو أعلى من التضخم الحالي (${inf.urbanAnnual ?? '—'}%) بفارق حقيقي يقارب ${realNetYield != null ? realNetYield.toFixed(1) + '%' : '—'} — جذاب نسبياً شريطة بقاء الدولار تحت سعر التعادل.`
    : UNAVAILABLE_TEXT;

  const egxText = buyCandidates.length > 0
    ? `توجد ${buyCandidates.length} فرصة شراء محتملة تستحق الدراسة (${buyCandidates.map((c) => c.stock.ticker).join('، ')})، مع تحسن مؤشري EGX70 وEGX100.`
    : watchCandidates.length > 0
      ? `لا توجد إشارة شراء حاسمة حالياً لنقص بعض البيانات الفنية، لكن أسهم (${watchCandidates.map((c) => c.stock.ticker).join('، ')}) تحت المراقبة.`
      : `السوق في اتجاه إيجابي سنوياً (EGX30 عند ${egx.egx30 ? egx.egx30.value.toLocaleString('en-US') : '—'})، وتستلزم قرارات الشراء تحديث بيانات الأسهم أولاً.`;

  const mainRisk = `رفع الفيدرالي الأمريكي للفائدة إلى ${macro.fedRateRange || 'مستويات مرتفعة'} وبقاء مؤشر الدولار قرب ${macro.dxyValue ?? '—'}، مع تسارع التضخم المحلي إلى ${inf.urbanAnnual ?? '—'}% وعجز الحساب الجاري (${macro.currentAccountDeficitPctGDP ?? '—'}%).`;

  const actions = [
    `تجنّب القرارات المفاجئة: الفارق الحالي بين الفائدة المصرية المرتفعة (${cbe.depositRate ?? '—'}%) والفائدة الأمريكية يدعم الاستقرار المؤقت، لكنه لا يبرر تسييل كامل الاحتياطي الدولاري.`,
    `استخدم حاسبة أذون الخزانة قبل الربط: قارن صافي عائد ${netAnnualYield364 != null ? netAnnualYield364.toFixed(1) + '%' : 'الإذن'} مع «سعر التعادل للدولار» الذي يجعلك مرتاحاً للمخاطرة.`,
    buyCandidates.length > 0
      ? `راجع سهم ${buyCandidates[0].stock.ticker} في صفحة البورصة وتأكد من حجم المخاطرة وتحديث البيانات اليومية قبل أي دخول تدريجي.`
      : `حدّث أسعار ومؤشرات الأسهم التي تتابعها في صفحة البورصة ليتمكن المحرك من تقييمها بدقة.`,
    `حافظ على تنويع متوازن في صفحة «محفظتي» بين السيولة المحلية والتحوط الدولاري والأصول الإنتاجية.`
  ];

  return {
    usdDirection,
    poundStatus,
    factorBrief: `توازن بين عوامل داعمة (احتياطي 57.57 مليار دولار، وإتاحة 2.3 مليار دولار من صندوق النقد، وفائدة 20%) وضغوط خارجية وداخلية (رفع الفائدة الأمريكية، وقوة مؤشر الدولار، وتضخم 14.3%).`,
    summary: {
      dollar: `اتجاه متوقع لـ ${usdDirection} على المدى القريب، مع بقاء التذبذب مرتبطاً بالأموال الساخنة والفائدة العالمية.`,
      tbills: tbillAttractiveText,
      egx: egxText,
      risks: mainRisk
    },
    actions
  };
}

/**
 * حاسبة مقارنة الاستثمار في أذون الخزانة مقابل الاحتفاظ بالدولار
 */
export function calculateTBillVsUsd({
  principalEgp,
  days,
  annualYieldPct,
  taxRatePct = 20,
  bankFeePct = 0,
  currentUsdRate,
  expectedEndUsdRate
}) {
  const P = Math.max(0, Number(principalEgp) || 0);
  const D = Math.max(1, Number(days) || 364);
  const r = Math.max(0, Number(annualYieldPct) || 0) / 100;
  const tax = Math.max(0, Math.min(100, Number(taxRatePct) || 0)) / 100;
  const fee = Math.max(0, Number(bankFeePct) || 0) / 100;
  const fx0 = Math.max(0.01, Number(currentUsdRate) || 53.91);
  const fx1 = Math.max(0.01, Number(expectedEndUsdRate) || fx0);

  // طريقة حساب أذون الخزانة المصرية القياسية (سنة أساس 365 يوماً، خصم ضريبة على الربح الفعلي)
  const periodFactor = D / 365;
  const grossInterest = P * r * periodFactor;
  const taxAmount = grossInterest * tax;
  const feeAmount = P * fee * periodFactor;
  const netInterest = Math.max(0, grossInterest - taxAmount - feeAmount);
  const maturityValueEgp = P + netInterest;

  const netPeriodReturnPct = P > 0 ? (netInterest / P) * 100 : 0;
  const effectiveAnnualYieldPct = P > 0 ? (Math.pow(maturityValueEgp / P, 365 / D) - 1) * 100 : 0;

  // المقابل بالدولار عند البدء وعند الاستحقاق
  const usdPurchasedToday = P / fx0;
  const holdUsdValueInEgpAtEnd = usdPurchasedToday * fx1;
  const tbillValueInUsdAtEnd = maturityValueEgp / fx1;

  // سعر الدولار الذي تتساوى عنده جدوى الاحتفاظ بالدولار مع الاستثمار بالجنيه
  const breakevenUsdRate = maturityValueEgp / usdPurchasedToday;
  const breakevenMovePct = ((breakevenUsdRate - fx0) / fx0) * 100;

  const advantageEgp = maturityValueEgp - holdUsdValueInEgpAtEnd;
  const winner = advantageEgp > 10 ? 'tbill' : (advantageEgp < -10 ? 'usd' : 'tie');

  return {
    principalEgp: P,
    days: D,
    grossInterest,
    taxAmount,
    feeAmount,
    netInterest,
    maturityValueEgp,
    netPeriodReturnPct,
    effectiveAnnualYieldPct,
    usdPurchasedToday,
    holdUsdValueInEgpAtEnd,
    tbillValueInUsdAtEnd,
    breakevenUsdRate,
    breakevenMovePct,
    advantageEgp,
    winner,
    assumptions: [
      `تم احتساب الفائدة على أساس سنة 365 يوماً (عائد بسيط للفترة ${D} يوماً).`,
      `نسبة الضريبة المخصومة من إجمالي الأرباح: ${(tax * 100).toFixed(1)}% (قابلة للتعديل من الإعدادات أو داخل الحاسبة).`,
      `الرسوم والعمولات البنكية السنوية المفترضة: ${(fee * 100).toFixed(2)}%.`,
      `لا تشمل المقارنة عائد إعادة استثمار الدولار (مثل ودائع دولارية أو أذون دولارية)، ويمكن أخذه في الاعتبار يدوياً.`
    ]
  };
}

/**
 * تقييم السهم من 100 درجة – يمتنع عن إصدار توصية شراء إذا كانت البيانات ناقصة أو قديمة
 */
export function evaluateStock(stock) {
  if (!stock || stock.price == null) {
    return {
      score: null,
      classification: 'بيانات غير كافية',
      insufficientReason: 'السعر الحالي غير متوفر ضمن المصادر الموثوقة حالياً.',
      breakdown: [],
      recommendationText: 'لا يمكن تقديم توصية شراء قبل تحديث سعر السهم وبياناته المالية الأساسية.',
      upsidePct: null
    };
  }

  // تحقق من حداثة البيانات (أقدم من 21 يوماً تُعد قديمة)
  let isStale = false;
  if (stock.priceDate) {
    const daysOld = (Date.now() - new Date(`${stock.priceDate}T12:00:00Z`).getTime()) / 86400000;
    if (daysOld > 21) isStale = true;
  }

  // عدد المحاور المتوفرة فعلياً
  const hasFinancial = stock.financialStrengthOverride != null || stock.earningsGrowthPct != null || stock.dividendYieldPct != null;
  const hasValuation = stock.pe != null || stock.forwardPe != null;
  const hasTech = stock.rsi != null || stock.macdSignal != null || stock.maTrend != null;
  const hasLiquidity = stock.liquidityScore != null || stock.volume != null;
  const hasSector = stock.sectorStrength != null;
  const hasNews = stock.newsScore != null;

  const availablePillars = [hasFinancial, hasValuation, hasTech, hasLiquidity, hasSector, hasNews].filter(Boolean).length;

  if (isStale || availablePillars < 4) {
    return {
      score: null,
      classification: 'بيانات غير كافية',
      insufficientReason: isStale
        ? 'تاريخ تحديث سعر السهم قديم نسبياً (أكثر من 21 يوماً).'
        : `تتوفر بيانات ${availablePillars} من أصل 6 محاور فقط؛ لا يُنصح بإصدار توصية قبل استكمال البيانات.`,
      breakdown: [],
      recommendationText: 'يمكنك استكمال السعر أو مضاعف الربحية أو المؤشرات الفنية يدوياً من زر «تحديث بيانات السهم».',
      upsidePct: (stock.targetPrice && stock.price) ? ((stock.targetPrice - stock.price) / stock.price) * 100 : null
    };
  }

  // الأوزان الإجمالية = 100
  const breakdown = [];
  let earned = 0;
  let possible = 0;

  // 1) قوة الأداء المالي (25)
  if (hasFinancial) {
    let fin = stock.financialStrengthOverride != null ? stock.financialStrengthOverride : 55;
    if (stock.earningsGrowthPct != null) {
      fin = Math.min(95, Math.max(30, 50 + stock.earningsGrowthPct * 1.1));
    }
    if (stock.dividendYieldPct != null && stock.dividendYieldPct >= 4) fin = Math.min(100, fin + 6);
    const pts = (fin / 100) * 25;
    earned += pts;
    possible += 25;
    breakdown.push({ label: 'قوة الأداء المالي', points: pts, max: 25 });
  }

  // 2) تقييم السهم مقارنة بأرباحه (25)
  if (hasValuation) {
    const pe = stock.pe ?? stock.forwardPe;
    let valScore = 50;
    if (pe <= 6) valScore = 92;
    else if (pe <= 9) valScore = 82;
    else if (pe <= 13) valScore = 68;
    else if (pe <= 18) valScore = 56;
    else if (pe <= 24) valScore = 44;
    else valScore = 30;
    const pts = (valScore / 100) * 25;
    earned += pts;
    possible += 25;
    breakdown.push({ label: 'تقييم السهم (P/E)', points: pts, max: 25 });
  }

  // 3) الاتجاه الفني (15)
  if (hasTech) {
    let tech = 55;
    if (stock.rsi != null) {
      if (stock.rsi >= 40 && stock.rsi <= 62) tech += 18;
      else if (stock.rsi < 35) tech += 10; // تشبع بيعي محتمل
      else if (stock.rsi > 72) tech -= 15; // تشبع شرائي
    }
    if (stock.maTrend === 'صاعد') tech += 15;
    else if (stock.maTrend === 'هابط') tech -= 15;
    if (stock.macdSignal === 'إيجابي') tech += 10;
    else if (stock.macdSignal === 'سلبي') tech -= 10;
    tech = Math.min(100, Math.max(15, tech));
    const pts = (tech / 100) * 15;
    earned += pts;
    possible += 15;
    breakdown.push({ label: 'الاتجاه الفني', points: pts, max: 15 });
  }

  // 4) السيولة وحجم التداول (15)
  if (hasLiquidity) {
    const liq = stock.liquidityScore != null ? stock.liquidityScore : 65;
    const pts = (liq / 100) * 15;
    earned += pts;
    possible += 15;
    breakdown.push({ label: 'السيولة والتداول', points: pts, max: 15 });
  }

  // 5) أداء القطاع (10)
  if (hasSector) {
    const pts = (stock.sectorStrength / 100) * 10;
    earned += pts;
    possible += 10;
    breakdown.push({ label: 'أداء القطاع', points: pts, max: 10 });
  }

  // 6) الأخبار والإفصاحات (10)
  if (hasNews) {
    const pts = (stock.newsScore / 100) * 10;
    earned += pts;
    possible += 10;
    breakdown.push({ label: 'الأخبار والإفصاحات', points: pts, max: 10 });
  }

  const normalizedScore = Math.round((earned / possible) * 100);

  let classification = 'احتفاظ';
  if (normalizedScore >= 75 && hasFinancial && hasValuation) classification = 'فرصة شراء محتملة';
  else if (normalizedScore >= 62) classification = 'فرصة تحت المراقبة';
  else if (normalizedScore >= 48) classification = 'احتفاظ';
  else classification = 'تجنب حالياً';

  const upsidePct = (stock.targetPrice && stock.price)
    ? ((stock.targetPrice - stock.price) / stock.price) * 100
    : null;

  let recommendationText = '';
  if (classification === 'فرصة شراء محتملة') {
    recommendationText = 'فرصة صعود محتملة مدعومة بأساسيات قوية وتقييم مناسب نسبياً؛ يُنصح بالدخول التدريجي بعد مراجعة السيولة والمخاطر.';
  } else if (classification === 'فرصة تحت المراقبة') {
    recommendationText = 'سهم واعد يستحق المتابعة عن قرب وانتظار إشارة فنية أو سعر دخول أكثر جاذبية قبل اتخاذ قرار.';
  } else if (classification === 'احتفاظ') {
    recommendationText = 'مناسب للاحتفاظ لمن يملك السهم حالياً، مع عدم التسرع في زيادة المراكز دون محفزات جديدة.';
  } else {
    recommendationText = 'يفضّل التجنب حالياً بسبب ضعف الجاذبية النسبية أو ارتفاع المخاطر مقارنة بالعائد المحتمل.';
  }

  return {
    score: normalizedScore,
    classification,
    availablePillars,
    breakdown,
    recommendationText,
    upsidePct,
    insufficientReason: null
  };
}
