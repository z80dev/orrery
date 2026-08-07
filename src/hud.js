// HUD: body index, time transport, live read-outs and display settings.
// Everything here is plain DOM — the canvas stays untouched.

import * as K from './kepler.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const EARTH_MASS = 5.97237e24;
const SUN_MASS = 1.9885e30;
const SPEED_DECADES = 8.5;   // 10^8.5 s/s ≈ 10 years per second

const $ = (sel) => document.querySelector(sel);
const pad = (n, w = 2) => String(Math.abs(n)).padStart(w, '0');

/** Slider position (−100…100) → simulated seconds per real second. */
function sliderToSpeed(v) {
  const m = Math.abs(v);
  if (m < 2) return 0;
  return Math.sign(v) * Math.pow(10, ((m - 2) / 98) * SPEED_DECADES);
}

function speedToSlider(sp) {
  if (!sp) return 0;
  const m = 2 + (Math.log10(Math.abs(sp)) / SPEED_DECADES) * 98;
  return Math.sign(sp) * Math.min(100, Math.max(2, m));
}

function sig(v) {
  const a = Math.abs(v);
  if (a >= 100) return v.toFixed(0);
  if (a >= 10) return v.toFixed(1);
  if (a >= 1) return v.toFixed(2);
  return v.toFixed(3);
}

const UNITS = [
  [31557600, 'yr'], [2629800, 'mo'], [604800, 'wk'],
  [86400, 'day'], [3600, 'hr'], [60, 'min'], [1, 'sec'],
];

function formatSpeed(sp) {
  if (!sp) return 'Paused';
  const a = Math.abs(sp);
  const sign = sp < 0 ? '−' : '';
  if (a < 1.6) return `${sign}${sig(a)}× real time`;
  for (const [k, n] of UNITS) {
    if (a >= k * 0.999) return `${sign}${sig(a / k)} ${n} / sec`;
  }
  return `${sign}${sig(a)} sec / sec`;
}

function formatDuration(days) {
  const a = Math.abs(days);
  if (a >= 365.25) return `${sig(a / 365.25)} years`;
  if (a >= 1) return `${sig(a)} days`;
  return `${sig(a * 24)} hours`;
}

function formatMass(kg) {
  if (kg > 1e29) return `${sig(kg / SUN_MASS)} M☉`;
  return `${sig(kg / EARTH_MASS)} M⊕`;
}

function formatKm(km) {
  return `${Math.round(km).toLocaleString('en-US')} km`;
}

export function createHUD({ bodies, state, settings, actions }) {
  // ── body index ────────────────────────────────────────────────────────────
  const list = $('#body-list');
  const rows = new Map();

  for (const b of bodies) {
    const row = document.createElement('button');
    row.className = `row row--${b.kind}`;
    row.dataset.id = b.id;
    row.innerHTML = `
      <span class="row__dot" style="--dot:${hex(b.def.color || 0x9aa4b2)}"></span>
      <span class="row__name">${b.name}</span>
      <span class="row__meta">${rowMeta(b)}</span>`;
    row.addEventListener('click', () => actions.focus(b.id));
    list.appendChild(row);
    rows.set(b.id, row);
  }

  function rowMeta(b) {
    if (b.kind === 'moon') return 'moon';
    if (b.kind === 'star') return 'G2V';
    if (b.kind === 'comet') return 'comet';
    const a = b.def.elements ? b.def.elements.a : 0;
    return `${sig(a)} AU`;
  }

  // ── time transport ────────────────────────────────────────────────────────
  const speedInput = $('#speed');
  const speedLabel = $('#speed-label');
  const playBtn = $('#btn-play');
  let lastSpeed = state.timeScale;

  speedInput.value = String(speedToSlider(state.timeScale));

  function syncSpeed() {
    const sp = sliderToSpeed(Number(speedInput.value));
    actions.setTimeScale(sp);
    if (sp) lastSpeed = sp;
    actions.setPaused(sp === 0);
    speedLabel.textContent = formatSpeed(state.paused ? 0 : sp);
    playBtn.classList.toggle('is-playing', !state.paused && sp !== 0);
    playBtn.setAttribute('aria-label', state.paused ? 'Play' : 'Pause');
  }

  speedInput.addEventListener('input', syncSpeed);

  function setSpeed(sp) {
    speedInput.value = String(speedToSlider(sp));
    syncSpeed();
  }

  function togglePlay() {
    if (state.paused || state.timeScale === 0) setSpeed(lastSpeed || 86400);
    else { lastSpeed = state.timeScale; setSpeed(0); }
  }

  playBtn.addEventListener('click', togglePlay);

  document.querySelectorAll('[data-speed]').forEach((el) => {
    el.addEventListener('click', () => setSpeed(Number(el.dataset.speed)));
  });
  document.querySelectorAll('[data-jump]').forEach((el) => {
    el.addEventListener('click', () => actions.jumpDays(Number(el.dataset.jump)));
  });
  $('#btn-now').addEventListener('click', () => actions.resetTime());

  // ── display settings ──────────────────────────────────────────────────────
  document.querySelectorAll('[data-toggle]').forEach((el) => {
    const key = el.dataset.toggle;
    el.classList.toggle('is-on', !!settings[key]);
    el.setAttribute('aria-pressed', String(!!settings[key]));
    el.addEventListener('click', () => {
      const next = !settings[key];
      el.classList.toggle('is-on', next);
      el.setAttribute('aria-pressed', String(next));
      actions.changeSetting(key, next);
      if (key === 'trueScale') lockScaleFields(next);
    });
  });

  // The size sliders have no meaning while true scale is on.
  function lockScaleFields(locked) {
    for (const k of ['planetScale', 'sunScale']) {
      const el = document.querySelector(`[data-range="${k}"]`);
      if (!el) continue;
      el.disabled = locked;
      el.closest('.field')?.classList.toggle('is-locked', locked);
    }
  }

  document.querySelectorAll('[data-range]').forEach((el) => {
    const key = el.dataset.range;
    const out = el.parentElement.querySelector('.field__value');
    const render = () => {
      const v = Number(el.value);
      if (out) out.textContent = key === 'compress' ? `${Math.round(v * 100)}%` : `${Math.round(v)}×`;
    };
    el.value = String(settings[key]);
    render();
    el.addEventListener('input', () => {
      render();
      actions.changeSetting(key, Number(el.value));
      if (settings.trueScale) {
        settings.trueScale = false;
        const t = document.querySelector('[data-toggle="trueScale"]');
        if (t) { t.classList.remove('is-on'); t.setAttribute('aria-pressed', 'false'); }
      }
    });
  });

  for (const [btn, panel] of [['#btn-settings', '#panel-settings'], ['#btn-help', '#panel-help']]) {
    const b = $(btn); const p = $(panel);
    b.addEventListener('click', () => {
      const open = p.classList.toggle('is-open');
      b.classList.toggle('is-on', open);
      b.setAttribute('aria-expanded', String(open));
    });
  }
  document.querySelectorAll('[data-close]').forEach((el) => {
    el.addEventListener('click', () => {
      const p = $(el.dataset.close);
      p.classList.remove('is-open');
      const b = $(`#btn-${el.dataset.close.replace('#panel-', '')}`);
      if (b) { b.classList.remove('is-on'); b.setAttribute('aria-expanded', 'false'); }
    });
  });

  // ── selection panel ───────────────────────────────────────────────────────
  const detail = $('#detail');
  const empty = $('#detail-empty');
  let selected = null;

  function setSelection(body) {
    selected = body;
    for (const [id, row] of rows) row.classList.toggle('is-active', !!body && id === body.id);

    if (!body) {
      detail.hidden = true;
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    detail.hidden = false;

    const d = body.def;
    $('#detail-name').textContent = body.name;
    $('#detail-kind').textContent = kindLabel(body);
    $('#detail-kind').style.setProperty('--chip', hex(d.color || 0x9aa4b2));
    $('#detail-blurb').textContent = d.blurb || '';

    const facts = d.facts || {};
    $('#detail-facts').innerHTML = Object.entries(facts)
      .map(([k, v]) => `<div class="fact"><dt>${k}</dt><dd>${v}</dd></div>`)
      .join('');

    $('#stat-radius').textContent = formatKm(d.radiusKm);
    $('#stat-radius-sub').textContent = d.radiusKm
      ? `${sig(d.radiusKm / 6371)} × Earth` : '';
    $('#stat-mass').textContent = d.massKg ? formatMass(d.massKg) : '—';
    $('#stat-mass-sub').textContent = d.massKg ? `${d.massKg.toExponential(2)} kg` : '';

    const per = body.kind === 'moon'
      ? Math.abs(d.periodDays)
      : (d.periodDays || (d.elements ? K.periodDays(d.elements.a) : 0));
    $('#stat-period').textContent = per ? formatDuration(per) : '—';
    $('#stat-period-sub').textContent = body.kind === 'moon' ? 'around its planet' : 'around the Sun';

    const day = d.rotationHours;
    $('#stat-day').textContent = day ? formatDuration(Math.abs(day) / 24) : '—';
    $('#stat-day-sub').textContent = day && day < 0 ? 'retrograde spin' : 'sidereal rotation';
  }

  function kindLabel(b) {
    return {
      star: 'Star', rocky: 'Terrestrial planet', gas: 'Gas giant',
      ice: 'Ice giant', dwarf: 'Dwarf planet', moon: `Moon of ${b.parent ? b.parent.name : ''}`,
      comet: 'Periodic comet',
    }[b.kind] || b.kind;
  }

  // ── per-frame read-outs ───────────────────────────────────────────────────
  const dateEl = $('#clock-date');
  const timeEl = $('#clock-time');
  const jdEl = $('#clock-jd');
  const offsetEl = $('#clock-offset');
  const distEl = $('#stat-dist');
  const distSubEl = $('#stat-dist-sub');
  const velEl = $('#stat-vel');
  const velSubEl = $('#stat-vel-sub');
  let frame = 0;

  function update({ jd, simTime }) {
    if (frame++ % 3 === 0) {
      const d = new Date(simTime);
      const y = d.getUTCFullYear();
      dateEl.textContent = `${pad(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]} ${y < 0 ? `${pad(-y, 4)} BC` : pad(y, 4)}`;
      timeEl.textContent = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} UTC`;
      jdEl.textContent = `JD ${jd.toFixed(4)}`;
      const dy = (simTime - Date.now()) / (365.2425 * 86400000);
      offsetEl.textContent = Math.abs(dy) < 0.003
        ? 'present day'
        : `${dy > 0 ? '+' : '−'}${sig(Math.abs(dy))} yr from today`;

      if (selected && selected.kind !== 'star') {
        const src = selected.kind === 'moon' ? selected.parent : selected;
        if (src && src.rAU != null) {
          distEl.textContent = `${sig(src.rAU)} AU`;
          distSubEl.textContent = formatKm(src.rAU * K.AU_KM);
          velEl.textContent = `${sig(src.speed)} km/s`;
          velSubEl.textContent = `${Math.round(src.speed * 3600).toLocaleString('en-US')} km/h`;
        }
      } else if (selected) {
        distEl.textContent = '0 AU';
        distSubEl.textContent = 'centre of the system';
        velEl.textContent = '220 km/s';
        velSubEl.textContent = 'around the galactic centre';
      }
    }
  }

  syncSpeed();
  lockScaleFields(!!settings.trueScale);

  // ── keyboard ──────────────────────────────────────────────────────────────
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement && e.target.type !== 'range') return;
    const planets = bodies.filter((b) => b.kind !== 'moon' && b.kind !== 'comet' && b.kind !== 'star');
    switch (e.key) {
      case ' ': e.preventDefault(); togglePlay(); break;
      case 'ArrowRight': speedInput.value = String(Math.min(100, Number(speedInput.value) + 2)); syncSpeed(); break;
      case 'ArrowLeft': speedInput.value = String(Math.max(-100, Number(speedInput.value) - 2)); syncSpeed(); break;
      case 'Escape': actions.focus(null); break;
      case 'n': case 'N': actions.resetTime(); break;
      case 'o': case 'O': clickToggle('orbits'); break;
      case 'l': case 'L': clickToggle('labels'); break;
      case 'm': case 'M': clickToggle('moons'); break;
      case '0': actions.focus('sun'); break;
      default:
        if (/^[1-9]$/.test(e.key)) {
          const b = planets[Number(e.key) - 1];
          if (b) actions.focus(b.id);
        }
    }
  });

  function clickToggle(key) {
    const el = document.querySelector(`[data-toggle="${key}"]`);
    if (el) el.click();
  }

  return { update, setSelection };
}

function hex(c) {
  return `#${c.toString(16).padStart(6, '0')}`;
}
