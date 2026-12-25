/**
 * مستثمري – رسوم بيانية SVG خفيفة جداً وسريعة الاستجابة بدون مكتبات خارجية ثقيلة
 */

import { escapeHtml } from './ui-helpers.js';

export function renderLineChart(points, options = {}) {
  if (!Array.isArray(points) || points.length < 2) {
    return `<div class="empty-state">لا توجد بيانات تاريخية كافية لرسم المنحنى.</div>`;
  }

  const width = options.width || 620;
  const height = options.height || 200;
  const padL = 52;
  const padR = 20;
  const padT = 22;
  const padB = 34;
  const color = options.color || '#0F5C4D';
  const unit = options.unit || '';

  const vals = points.map((p) => Number(p.value));
  const minRaw = Math.min(...vals);
  const maxRaw = Math.max(...vals);
  const span = maxRaw - minRaw || 1;
  const minVal = minRaw - span * 0.14;
  const maxVal = maxRaw + span * 0.14;

  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const coords = points.map((p, i) => {
    const x = padL + (i / (points.length - 1)) * plotW;
    const y = padT + (1 - (Number(p.value) - minVal) / (maxVal - minVal)) * plotH;
    return { x, y, label: p.label, value: Number(p.value) };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} L${coords[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

  const gridCount = 3;
  let gridSvg = '';
  for (let i = 0; i <= gridCount; i++) {
    const frac = i / gridCount;
    const y = padT + frac * plotH;
    const val = maxVal - frac * (maxVal - minVal);
    gridSvg += `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="#e6eae4" stroke-dasharray="3,4" />
      <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" font-size="11" fill="#76837e" text-anchor="end">${val.toFixed(options.decimals ?? 1)}</text>
    `;
  }

  const xLabelsSvg = coords.map((c, i) => {
    const show = points.length <= 6 || i === 0 || i === points.length - 1 || i % 2 === 0;
    if (!show) return '';
    return `<text x="${c.x.toFixed(1)}" y="${height - 10}" font-size="10.5" fill="#6b7772" text-anchor="middle">${escapeHtml(c.label)}</text>`;
  }).join('');

  const dotsSvg = coords.map((c) => `
    <g>
      <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4.2" fill="#ffffff" stroke="${color}" stroke-width="2.2">
        <title>${escapeHtml(c.label)}: ${c.value.toFixed(options.decimals ?? 2)} ${escapeHtml(unit)}</title>
      </circle>
    </g>
  `).join('');

  const gradId = `grad_${Math.random().toString(36).slice(2, 8)}`;

  return `
    <div class="chart-container" dir="ltr">
      <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(options.ariaLabel || 'رسم بياني خطي')}">
        <defs>
          <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${color}" stop-opacity="0.18" />
            <stop offset="100%" stop-color="${color}" stop-opacity="0.01" />
          </linearGradient>
        </defs>
        ${gridSvg}
        <path d="${areaPath}" fill="url(#${gradId})" />
        <path d="${linePath}" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
        ${dotsSvg}
        ${xLabelsSvg}
      </svg>
    </div>
  `;
}

export function renderBarChart(items, options = {}) {
  if (!Array.isArray(items) || items.length === 0) {
    return `<div class="empty-state">لا توجد بيانات متاحة للرسم.</div>`;
  }

  const width = options.width || 620;
  const height = options.height || 190;
  const padL = 44;
  const padR = 16;
  const padT = 26;
  const padB = 34;
  const color = options.color || '#0F5C4D';
  const unit = options.unit || '%';

  const vals = items.map((x) => Number(x.value));
  const maxVal = Math.max(...vals) * 1.15 || 10;
  const minVal = Math.min(0, ...vals);
  const range = maxVal - minVal || 1;

  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const slotW = plotW / items.length;
  const barW = Math.min(54, slotW * 0.56);

  const barsSvg = items.map((item, i) => {
    const val = Number(item.value);
    const barH = (Math.abs(val) / range) * plotH;
    const x = padL + i * slotW + (slotW - barW) / 2;
    const y = padT + plotH - barH;
    return `
      <g>
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="7" fill="${item.color || color}" opacity="0.9">
          <title>${escapeHtml(item.label)}: ${val.toFixed(2)}${escapeHtml(unit)}</title>
        </rect>
        <text x="${(x + barW / 2).toFixed(1)}" y="${(y - 6).toFixed(1)}" font-size="11.5" font-weight="700" fill="#17201d" text-anchor="middle">${val.toFixed(options.decimals ?? 2)}${escapeHtml(unit)}</text>
        <text x="${(x + barW / 2).toFixed(1)}" y="${height - 10}" font-size="11" fill="#5e6b66" text-anchor="middle">${escapeHtml(item.label)}</text>
      </g>
    `;
  }).join('');

  return `
    <div class="chart-container" dir="ltr">
      <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(options.ariaLabel || 'رسم بياني بالأعمدة')}">
        <line x1="${padL}" y1="${padT + plotH}" x2="${width - padR}" y2="${padT + plotH}" stroke="#d8ddd6" />
        ${barsSvg}
      </svg>
    </div>
  `;
}

export function renderDonutChart(slices) {
  const valid = (slices || []).filter((s) => Number(s.value) > 0);
  const total = valid.reduce((sum, s) => sum + Number(s.value), 0);
  if (total <= 0) {
    return `<div class="empty-state">أضف استثماراً واحداً على الأقل لعرض توزيع المحفظة.</div>`;
  }

  const size = 180;
  const cx = size / 2;
  const cy = size / 2;
  const r = 64;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  const circles = valid.map((s) => {
    const pct = Number(s.value) / total;
    const dash = pct * circ;
    const svg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.color}" stroke-width="24" stroke-dasharray="${dash.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" />`;
    offset += dash;
    return svg;
  }).join('');

  const legend = valid.map((s) => {
    const pct = (Number(s.value) / total) * 100;
    return `<span><i class="legend-dot" style="background:${s.color}"></i>${escapeHtml(s.label)} <strong class="num">${pct.toFixed(1)}%</strong></span>`;
  }).join('');

  return `
    <div style="display:flex; flex-direction:column; align-items:center; gap:10px;">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="توزيع المحفظة الاستثمارية">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#eff2ee" stroke-width="24" />
        ${circles}
        <text x="${cx}" y="${cy - 3}" text-anchor="middle" font-size="11" fill="#76837e">إجمالي التوزيع</text>
        <text x="${cx}" y="${cy + 16}" text-anchor="middle" font-size="14" font-weight="700" fill="#17201d">100%</text>
      </svg>
      <div class="chart-legend" style="justify-content:center;">${legend}</div>
    </div>
  `;
}
