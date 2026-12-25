/**
 * مستثمري – وحدة التكامل الاختياري مع الذكاء الاصطناعي (Gemini أو OpenAI-compatible)
 * المبادئ:
 * - لا يُستدعى إلا عند طلب المستخدم الصريح.
 * - لا تُرسل إلا البيانات الموثقة المحددة.
 * - يُمنع على النموذج اختلاق أي أرقام أو مصادر.
 * - يُحفظ كل تحليل مع تاريخه ومصدره في IndexedDB.
 */

export async function runAiEconomicBrief({ settings, indicators, event = null }) {
  if (!settings || settings.aiProvider === 'none' || !settings.aiApiKey) {
    return {
      ok: false,
      error: 'لم يتم إعداد مفتاح AI API بعد. يمكنك إضافته اختيارياً من «الإعدادات»، بينما يعمل المحرك المحلي دون الحاجة لأي مفتاح.'
    };
  }

  const usd = indicators.usd_egp || {};
  const cbe = indicators.cbe_rates || {};
  const inf = indicators.inflation || {};
  const tb = indicators.tbills || {};
  const res = indicators.reserves || {};
  const macro = indicators.macro_external || {};

  const groundedContext = {
    snapshotDate: usd.updatedAt || '2026-12-24',
    usdEgpOfficial: { buy: usd.buy, sell: usd.sell, date: usd.updatedAt, source: usd.source },
    cbePolicyRates: { deposit: cbe.depositRate, lending: cbe.lendingRate, action: cbe.lastAction, date: cbe.lastMeetingDate },
    inflationUrbanAnnual: { value: inf.urbanAnnual, prev: inf.prevUrbanAnnual, period: inf.periodLabel },
    tBillsSecondaryYields: tb.yields ? { ...tb.yields, date: tb.secondaryMarketDate } : null,
    netInternationalReservesUsdB: res.valueUsdB,
    usFedRange: macro.fedRateRange,
    dxy: macro.dxyValue,
    imfNote: macro.imfReview,
    targetEvent: event ? {
      title: event.title,
      date: event.date,
      source: event.source,
      details: event.whatHappened
    } : null
  };

  const systemPrompt = `أنت محلل اقتصادي شخصي متخصص في الاقتصاد المصري.
قواعد صارمة:
1. اعتمد فقط على الأرقام الواردة في البيانات المرفقة. لا تخترع أو تقدر أي أرقام جديدة.
2. اكتب باللغة العربية البسيطة والواضحة دون مصطلحات معقدة.
3. لا تستخدم عبارات جازمة مثل "الدولار سيصعد" أو "السهم سيصعد"، واستخدم لغة الاحتمالات والمخاطر.
4. أجب بصيغة JSON فقط بدون أي نص خارجها بالشكل التالي:
{
  "whatHappened": "...",
  "whatItMeans": "...",
  "actionToConsider": "...",
  "egpImpact": "إيجابي | سلبي | محايد إلى إيجابي | محايد",
  "timeframe": "أيام | أسابيع | شهور",
  "riskNote": "..."
}`;

  const userPrompt = `حلّل البيانات التالية وأجب عن الأسئلة الثلاثة (ماذا حدث؟ ماذا يعني هذا بالنسبة لي؟ ما التصرف الذي يستحق التفكير فيه؟):\n${JSON.stringify(groundedContext, null, 2)}`;

  try {
    let rawText = '';

    if (settings.aiProvider === 'gemini') {
      const model = settings.aiModel || 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(settings.aiApiKey)}`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: { temperature: 0.2, responseMimeType: 'application/json' }
        })
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    } else if (settings.aiProvider === 'openai') {
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${settings.aiApiKey}`
        },
        body: JSON.stringify({
          model: settings.aiModel || 'gpt-4o-mini',
          temperature: 0.2,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ]
        })
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      rawText = data?.choices?.[0]?.message?.content || '';
    }

    const cleaned = rawText.replace(/```json\s*/gi, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(cleaned);
    return {
      ok: true,
      result: parsed,
      generatedAt: new Date().toISOString(),
      provider: settings.aiProvider
    };
  } catch (err) {
    return {
      ok: false,
      error: `تعذر إتمام تحليل الذكاء الاصطناعي (${err.message || 'خطأ غير معروف'}). تأكد من صحة المفتاح والاتصال بالإنترنت.`
    };
  }
}
