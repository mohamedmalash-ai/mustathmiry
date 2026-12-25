/**
 * مستثمري – أدوات مساعدة للواجهة وتنسيق الأرقام العربية والشارات والرسائل
 */

export const UNAVAILABLE_TEXT = 'لا توجد بيانات حديثة موثوقة متاحة حالياً';

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function fmtNum(value, decimals = 2) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return null;
  }
  return Number(value).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

export function fmtEgp(value, decimals = 2) {
  const n = fmtNum(value, decimals);
  return n === null ? '—' : `<span class="num">${n}</span> ج.م`;
}

export function fmtUsd(value, decimals = 2) {
  const n = fmtNum(value, decimals);
  return n === null ? '—' : `<span class="num">$${n}</span>`;
}

export function fmtPct(value, decimals = 2, showSign = false) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  const num = Number(value);
  const sign = showSign && num > 0 ? '+' : '';
  return `<span class="num" dir="ltr">${sign}${num.toFixed(decimals)}%</span>`;
}

export function dataTypeBadge(type) {
  switch (type) {
    case 'official':
      return `<span class="badge badge-info">بيانات رسمية</span>`;
    case 'market':
      return `<span class="badge badge-neutral">مصدر مالي منشور</span>`;
    case 'estimate':
      return `<span class="badge badge-warn">تحليل / تقدير</span>`;
    case 'demo':
      return `<span class="badge badge-demo">بيانات تجريبية</span>`;
    default:
      return `<span class="badge badge-neutral">غير مصنف</span>`;
  }
}

export function impactBadge(impactText) {
  const t = String(impactText || '');
  if (t.includes('سلبي') || t.includes('ضغط صعودي على الدولار') || t.includes('تراجع')) {
    return `<span class="badge badge-neg">${escapeHtml(t)}</span>`;
  }
  if (t.includes('محايد')) {
    return `<span class="badge badge-warn">${escapeHtml(t)}</span>`;
  }
  if (t.includes('إيجابي') || t.includes('دعم') || t.includes('تحسن')) {
    return `<span class="badge badge-pos">${escapeHtml(t)}</span>`;
  }
  return `<span class="badge badge-neutral">${escapeHtml(t || 'غير محدد')}</span>`;
}

export function importanceBadge(imp) {
  if (imp === 'عاجل') return `<span class="badge badge-neg">عاجل</span>`;
  if (imp === 'مهم') return `<span class="badge badge-warn">مهم</span>`;
  return `<span class="badge badge-info">للمتابعة</span>`;
}

export function stockClassBadge(cls) {
  switch (cls) {
    case 'فرصة شراء محتملة':
      return `<span class="badge badge-pos">${cls}</span>`;
    case 'فرصة تحت المراقبة':
      return `<span class="badge badge-info">${cls}</span>`;
    case 'احتفاظ':
      return `<span class="badge badge-warn">${cls}</span>`;
    case 'تجنب حالياً':
      return `<span class="badge badge-neg">${cls}</span>`;
    default:
      return `<span class="badge badge-neutral">${cls || 'بيانات غير كافية'}</span>`;
  }
}

export function fmtDateAr(isoDate) {
  if (!isoDate) return 'غير محدد';
  try {
    const d = new Date(isoDate.length === 10 ? `${isoDate}T12:00:00Z` : isoDate);
    return d.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  } catch {
    return isoDate;
  }
}

export function showToast(message, variant = 'default', duration = 3200) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast ${variant}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 200ms ease';
    setTimeout(() => el.remove(), 220);
  }, duration);
}

export function openModal(title, htmlContent, onBind = null) {
  const backdrop = document.getElementById('modal-backdrop');
  const titleEl = document.getElementById('modal-title');
  const bodyEl = document.getElementById('modal-body');
  if (!backdrop || !titleEl || !bodyEl) return;

  titleEl.textContent = title;
  bodyEl.innerHTML = htmlContent;
  backdrop.hidden = false;
  document.body.style.overflow = 'hidden';

  if (typeof onBind === 'function') {
    onBind(bodyEl);
  }
}

export function closeModal() {
  const backdrop = document.getElementById('modal-backdrop');
  if (!backdrop) return;
  backdrop.hidden = true;
  document.body.style.overflow = '';
}
