'use strict';

/* ============================================================
   Constants
   ============================================================ */
const STORAGE_KEY = 'fittrack_activities_v1';
const GOALS_KEY   = 'fittrack_goals_v1';

let GOAL_DAILY_STEPS     = 10000;
let GOAL_DAILY_CALORIES  = 500;
let GOAL_WEEKLY_STEPS    = 70000;
let GOAL_WEEKLY_CALORIES = 3500;
const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const CHART_COLORS = ['#5B8DEF','#8B5CF6','#F59E0B','#10B981','#EF4444','#7AB8FF','#F97316'];

/* ============================================================
   State
   ============================================================ */
let activities = [];          // Array of activity objects
let pendingDeleteId = null;   // ID queued for confirm-modal deletion
let weeklyChart = null;
let caloriesChart = null;

/* ============================================================
   Storage
   ============================================================ */
function loadActivities() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    activities = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(activities)) activities = [];
  } catch (_) {
    activities = [];
  }
}

function saveActivities() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(activities));
  } catch (_) {
    showToast('Storage error — could not save data.', 'error');
  }
}

function loadGoals() {
  try {
    const raw = localStorage.getItem(GOALS_KEY);
    if (!raw) return;
    const g = JSON.parse(raw);
    if (g.dailySteps    > 0) GOAL_DAILY_STEPS     = g.dailySteps;
    if (g.dailyCalories > 0) GOAL_DAILY_CALORIES  = g.dailyCalories;
    if (g.weeklySteps   > 0) GOAL_WEEKLY_STEPS    = g.weeklySteps;
    if (g.weeklyCalories > 0) GOAL_WEEKLY_CALORIES = g.weeklyCalories;
  } catch (_) {}
}

function saveGoals() {
  try {
    localStorage.setItem(GOALS_KEY, JSON.stringify({
      dailySteps:    GOAL_DAILY_STEPS,
      dailyCalories: GOAL_DAILY_CALORIES,
      weeklySteps:   GOAL_WEEKLY_STEPS,
      weeklyCalories: GOAL_WEEKLY_CALORIES,
    }));
  } catch (_) {
    showToast('Storage error — could not save goal.', 'error');
  }
}

/* ============================================================
   Helpers
   ============================================================ */
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function fmtDate(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function fmtNum(n) {
  if (n === 0 || n === null || n === undefined) return '—';
  return n.toLocaleString('en-US');
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

/* ============================================================
   Count-up animation
   ============================================================ */
function animateCount(el, target, duration) {
  const start = performance.now();
  const from = parseInt(el.textContent.replace(/,/g, ''), 10) || 0;

  function step(now) {
    const elapsed = now - start;
    const t = Math.min(elapsed / duration, 1);
    const ease = 1 - Math.pow(1 - t, 3);
    const value = Math.round(from + (target - from) * ease);
    el.textContent = value.toLocaleString('en-US');
    if (t < 1) requestAnimationFrame(step);
  }

  requestAnimationFrame(step);
}

/* ============================================================
   Toast
   ============================================================ */
let toastTimer = null;
function showToast(msg, type) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.className = 'toast show' + (type ? ' toast--' + type : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.className = 'toast'; }, 2800);
}

/* ============================================================
   Modal
   ============================================================ */
function openModal(title, body, onConfirm) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').textContent  = body;
  document.getElementById('modal-backdrop').classList.add('open');
  document.getElementById('modal-confirm').onclick = () => { closeModal(); onConfirm(); };
}

function closeModal() {
  document.getElementById('modal-backdrop').classList.remove('open');
}

/* ============================================================
   Goal Modal
   ============================================================ */
let goalModalCallback = null;

function openGoalModal(title, currentVal, unit, onSave) {
  document.getElementById('goal-modal-title').textContent = 'Edit ' + title;
  document.getElementById('goal-modal-label').textContent = 'New target (' + unit + ')';
  const input = document.getElementById('goal-modal-input');
  input.value = currentVal;
  input.classList.remove('error');
  document.getElementById('goal-modal-error').textContent = '';
  goalModalCallback = onSave;
  document.getElementById('goal-modal-backdrop').classList.add('open');
  setTimeout(() => { input.focus(); input.select(); }, 60);
}

function closeGoalModal() {
  document.getElementById('goal-modal-backdrop').classList.remove('open');
  goalModalCallback = null;
}

/* ============================================================
   Stats computation
   ============================================================ */
function getStats() {
  const today = todayISO();
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 6);
  const weekAgoISO = weekAgo.toISOString().slice(0, 10);

  let totalSteps = 0, totalCal = 0;
  let dailySteps = 0, dailyCal = 0;
  let weeklySteps = 0, weeklyCal = 0;
  let weekCount = 0;

  for (const a of activities) {
    totalSteps += a.steps;
    totalCal   += a.calories;

    if (a.date === today) {
      dailySteps += a.steps;
      dailyCal   += a.calories;
    }

    if (a.date >= weekAgoISO) {
      weeklySteps += a.steps;
      weeklyCal   += a.calories;
      weekCount++;
    }
  }

  return { totalSteps, totalCal, dailySteps, dailyCal, weeklySteps, weeklyCal, weekCount };
}

function getWeeklyStepsData() {
  const result = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const iso = d.toISOString().slice(0, 10);
    const label = DAYS[d.getDay()];
    const steps = activities
      .filter(a => a.date === iso)
      .reduce((s, a) => s + a.steps, 0);
    result.push({ label, steps, iso });
  }
  return result;
}

function getCaloriesByActivity() {
  const map = {};
  for (const a of activities) {
    if (a.calories > 0) {
      const key = a.name;
      map[key] = (map[key] || 0) + a.calories;
    }
  }
  // Sort desc, top 6
  return Object.entries(map)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);
}

/* ============================================================
   Canvas chart helpers
   ============================================================ */
function drawRoundedRect(ctx, x, y, w, h, r) {
  if (h < 0) return;
  r = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/* ============================================================
   Weekly Chart (Bar)
   ============================================================ */
function drawWeeklyChart(progress) {
  const canvas = document.getElementById('weekly-chart');
  if (!canvas) return;

  const data = getWeeklyStepsData();
  const maxVal = Math.max(...data.map(d => d.steps), 5000);
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.clientWidth || canvas.parentElement.clientWidth || 400;
  const H = 220;

  canvas.width  = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width  = W + 'px';
  canvas.style.height = H + 'px';

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);

  const padL = 44, padR = 16, padT = 16, padB = 40;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;
  const barW = Math.floor(chartW / data.length * 0.5);
  const gap  = (chartW - barW * data.length) / (data.length + 1);

  // Grid lines
  const gridLines = 4;
  ctx.strokeStyle = '#F0F0F5';
  ctx.lineWidth = 1;
  for (let i = 0; i <= gridLines; i++) {
    const y = padT + (chartH / gridLines) * i;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + chartW, y);
    ctx.stroke();

    const val = Math.round(maxVal - (maxVal / gridLines) * i);
    ctx.fillStyle = '#9CA3AF';
    ctx.font = '11px ' + getComputedStyle(document.body).fontFamily;
    ctx.textAlign = 'right';
    ctx.fillText(val >= 1000 ? (val / 1000).toFixed(1) + 'k' : val, padL - 6, y + 4);
  }

  // Bars
  data.forEach((d, i) => {
    const x = padL + gap + i * (barW + gap);
    const animH = Math.round((d.steps / maxVal) * chartH * (progress || 0));
    const y = padT + chartH - animH;

    // Shadow
    ctx.shadowColor = 'rgba(91,141,239,.2)';
    ctx.shadowBlur  = 6;

    ctx.fillStyle = d.steps === 0 ? '#E9ECF1' : CHART_COLORS[0];
    drawRoundedRect(ctx, x, y, barW, animH, 4);
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.shadowBlur  = 0;

    // Label
    ctx.fillStyle = '#9CA3AF';
    ctx.font = '11px ' + getComputedStyle(document.body).fontFamily;
    ctx.textAlign = 'center';
    ctx.fillText(d.label, x + barW / 2, padT + chartH + 18);

    // Value on top
    if (d.steps > 0 && progress > 0.8) {
      ctx.fillStyle = '#1F2937';
      ctx.font = '10px ' + getComputedStyle(document.body).fontFamily;
      ctx.textAlign = 'center';
      const label = d.steps >= 1000 ? (d.steps / 1000).toFixed(1) + 'k' : d.steps;
      ctx.fillText(label, x + barW / 2, y - 5);
    }
  });
}

function animateWeeklyChart() {
  let start = null;
  const dur = 900;
  function step(ts) {
    if (!start) start = ts;
    const p = Math.min((ts - start) / dur, 1);
    const ease = 1 - Math.pow(1 - p, 3);
    drawWeeklyChart(ease);
    if (p < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

/* ============================================================
   Calories Chart (Horizontal Bar)
   ============================================================ */
function drawCaloriesChart(progress) {
  const canvas = document.getElementById('calories-chart');
  if (!canvas) return;

  const raw = getCaloriesByActivity();
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.clientWidth || canvas.parentElement.clientWidth || 400;
  const H = 220;

  canvas.width  = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width  = W + 'px';
  canvas.style.height = H + 'px';

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);

  if (raw.length === 0) {
    ctx.fillStyle = '#D1D5DB';
    ctx.font = '13px ' + getComputedStyle(document.body).fontFamily;
    ctx.textAlign = 'center';
    ctx.fillText('No calorie data yet', W / 2, H / 2);
    return;
  }

  const padL = 120, padR = 48, padT = 12, padB = 12;
  const chartW = W - padL - padR;
  const n = raw.length;
  const maxVal = raw[0][1];
  const rowH = Math.min(Math.floor((H - padT - padB) / n), 36);
  const gap = 8;

  raw.forEach(([name, val], i) => {
    const y = padT + i * (rowH + gap);
    const fullBarW = Math.floor((val / maxVal) * chartW);
    const animBarW = Math.floor(fullBarW * (progress || 0));
    const cy = y + rowH / 2;

    // Label
    const shortName = name.length > 16 ? name.slice(0, 15) + '…' : name;
    ctx.fillStyle = '#4B5563';
    ctx.font = '12px ' + getComputedStyle(document.body).fontFamily;
    ctx.textAlign = 'right';
    ctx.fillText(shortName, padL - 10, cy + 4);

    // Track
    ctx.fillStyle = '#F3F4F6';
    drawRoundedRect(ctx, padL, y + 4, chartW, rowH - 8, 4);
    ctx.fill();

    // Bar
    ctx.shadowColor = 'rgba(0,0,0,.06)';
    ctx.shadowBlur  = 4;
    ctx.fillStyle = CHART_COLORS[i % CHART_COLORS.length];
    if (animBarW > 0) {
      drawRoundedRect(ctx, padL, y + 4, animBarW, rowH - 8, 4);
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    // Value
    if (progress > 0.8) {
      ctx.fillStyle = '#374151';
      ctx.font = '11px ' + getComputedStyle(document.body).fontFamily;
      ctx.textAlign = 'left';
      ctx.fillText(val.toLocaleString('en-US') + ' kcal', padL + animBarW + 6, cy + 4);
    }
  });
}

function animateCaloriesChart() {
  let start = null;
  const dur = 900;
  function step(ts) {
    if (!start) start = ts;
    const p = Math.min((ts - start) / dur, 1);
    const ease = 1 - Math.pow(1 - p, 3);
    drawCaloriesChart(ease);
    if (p < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

/* ============================================================
   Update UI
   ============================================================ */
function updateStats() {
  const s = getStats();

  animateCount(document.getElementById('stat-activities'), activities.length, 600);
  animateCount(document.getElementById('stat-steps'),      s.totalSteps,       800);
  animateCount(document.getElementById('stat-calories'),   s.totalCal,         800);
  animateCount(document.getElementById('stat-week-activities'), s.weekCount,    600);

  // Progress bars
  const pDailySteps   = clamp(Math.round((s.dailySteps / GOAL_DAILY_STEPS) * 100), 0, 100);
  const pDailyCal     = clamp(Math.round((s.dailyCal / GOAL_DAILY_CALORIES) * 100), 0, 100);
  const pWeeklySteps  = clamp(Math.round((s.weeklySteps / GOAL_WEEKLY_STEPS) * 100), 0, 100);
  const pWeeklyCal    = clamp(Math.round((s.weeklyCal / GOAL_WEEKLY_CALORIES) * 100), 0, 100);

  function setProgress(barId, pctId, capId, pct, current, goal, unit) {
    const bar = document.getElementById(barId);
    const pctEl = document.getElementById(pctId);
    const capEl = document.getElementById(capId);
    setTimeout(() => { bar.style.width = pct + '%'; }, 80);
    pctEl.textContent = pct + '%';
    capEl.textContent = current.toLocaleString('en-US') + ' / ' + goal.toLocaleString('en-US') + ' ' + unit;
  }

  setProgress('prog-daily-steps',   'prog-daily-steps-pct',   'prog-daily-steps-cap',   pDailySteps,   s.dailySteps,   GOAL_DAILY_STEPS,     'steps');
  setProgress('prog-daily-cal',     'prog-daily-cal-pct',     'prog-daily-cal-cap',     pDailyCal,     s.dailyCal,     GOAL_DAILY_CALORIES,  'kcal');
  setProgress('prog-weekly-steps',  'prog-weekly-steps-pct',  'prog-weekly-steps-cap',  pWeeklySteps,  s.weeklySteps,  GOAL_WEEKLY_STEPS,    'steps');
  setProgress('prog-weekly-cal',    'prog-weekly-cal-pct',    'prog-weekly-cal-cap',    pWeeklyCal,    s.weeklyCal,    GOAL_WEEKLY_CALORIES, 'kcal');
}

function updateTable() {
  const tbody = document.getElementById('activity-tbody');
  const empty = document.getElementById('empty-state');
  const wrap  = document.getElementById('table-wrap');

  tbody.innerHTML = '';

  if (activities.length === 0) {
    empty.style.display = 'flex';
    wrap.style.display  = 'none';
    return;
  }

  empty.style.display = 'none';
  wrap.style.display  = 'block';

  // Newest first
  const sorted = [...activities].sort((a, b) => {
    if (b.date !== a.date) return b.date.localeCompare(a.date);
    return b.createdAt - a.createdAt;
  });

  for (const a of sorted) {
    const tr = document.createElement('tr');

    const stepsCell = a.steps > 0
      ? `<span class="num-cell">${a.steps.toLocaleString('en-US')}</span>`
      : `<span class="num-cell num-cell--empty">—</span>`;

    const calCell = a.calories > 0
      ? `<span class="num-cell">${a.calories.toLocaleString('en-US')}</span>`
      : `<span class="num-cell num-cell--empty">—</span>`;

    tr.innerHTML = `
      <td><span class="activity-name">${escHtml(a.name)}</span></td>
      <td><span class="activity-date">${fmtDate(a.date)}</span></td>
      <td>${stepsCell}</td>
      <td>${calCell}</td>
      <td>
        <button class="btn btn--icon" data-id="${a.id}" title="Delete activity" aria-label="Delete ${escHtml(a.name)}">
          <svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="3 6 5 6 21 6"/>
            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
            <path d="M10 11v6M14 11v6"/>
            <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
          </svg>
        </button>
      </td>
    `;

    tbody.appendChild(tr);
  }

  // Bind delete buttons
  tbody.querySelectorAll('.btn--icon[data-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      const act = activities.find(a => a.id === id);
      if (!act) return;
      openModal(
        'Delete Activity',
        `Remove "${act.name}" from ${fmtDate(act.date)}? This cannot be undone.`,
        () => deleteActivity(id)
      );
    });
  });
}

function refreshAll(animateCharts) {
  updateStats();
  updateTable();
  if (animateCharts) {
    animateWeeklyChart();
    animateCaloriesChart();
  } else {
    drawWeeklyChart(1);
    drawCaloriesChart(1);
  }
}

/* ============================================================
   CRUD
   ============================================================ */
function addActivity(name, date, steps, calories) {
  const a = {
    id:        uid(),
    name:      name.trim(),
    date,
    steps:     steps    || 0,
    calories:  calories || 0,
    createdAt: Date.now(),
  };
  activities.push(a);
  saveActivities();
  return a;
}

function deleteActivity(id) {
  const before = activities.length;
  activities = activities.filter(a => a.id !== id);
  if (activities.length < before) {
    saveActivities();
    refreshAll(true);
    showToast('Activity deleted.', '');
  }
}

/* ============================================================
   Form
   ============================================================ */
function validateForm() {
  let ok = true;
  const name     = document.getElementById('field-name');
  const date     = document.getElementById('field-date');
  const steps    = document.getElementById('field-steps');
  const calories = document.getElementById('field-calories');

  const clearError = id => { document.getElementById(id).textContent = ''; };
  const setError   = (id, msg) => { document.getElementById(id).textContent = msg; ok = false; };

  clearError('err-name');
  clearError('err-date');
  clearError('err-steps');
  clearError('err-calories');

  name.classList.remove('error');
  date.classList.remove('error');
  steps.classList.remove('error');
  calories.classList.remove('error');

  if (!name.value.trim()) {
    setError('err-name', 'Activity name is required.');
    name.classList.add('error');
  }

  if (!date.value) {
    setError('err-date', 'Date is required.');
    date.classList.add('error');
  }

  const stepsVal = parseInt(steps.value, 10);
  if (steps.value !== '' && (isNaN(stepsVal) || stepsVal < 0)) {
    setError('err-steps', 'Steps must be a positive number.');
    steps.classList.add('error');
  }

  const calVal = parseInt(calories.value, 10);
  if (calories.value !== '' && (isNaN(calVal) || calVal < 0)) {
    setError('err-calories', 'Calories must be a positive number.');
    calories.classList.add('error');
  }

  return ok;
}

function resetForm() {
  document.getElementById('activity-form').reset();
  document.getElementById('field-date').value = todayISO();
  ['err-name','err-date','err-steps','err-calories'].forEach(id => {
    document.getElementById(id).textContent = '';
  });
  ['field-name','field-date','field-steps','field-calories'].forEach(id => {
    document.getElementById(id).classList.remove('error');
  });
}

/* ============================================================
   XSS guard
   ============================================================ */
function escHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ============================================================
   Event Wiring
   ============================================================ */
function bindEvents() {
  // Form submit
  document.getElementById('activity-form').addEventListener('submit', e => {
    e.preventDefault();
    if (!validateForm()) return;

    const name     = document.getElementById('field-name').value.trim();
    const date     = document.getElementById('field-date').value;
    const steps    = parseInt(document.getElementById('field-steps').value,    10) || 0;
    const calories = parseInt(document.getElementById('field-calories').value, 10) || 0;

    addActivity(name, date, steps, calories);
    resetForm();
    refreshAll(true);
    showToast('Activity added successfully.', 'success');

    // Scroll to table
    document.getElementById('table-wrap').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  // Clear form
  document.getElementById('btn-clear').addEventListener('click', resetForm);

  // Clear all
  document.getElementById('btn-clear-all').addEventListener('click', () => {
    if (activities.length === 0) { showToast('No activities to clear.', ''); return; }
    openModal(
      'Clear All Activities',
      `This will permanently remove all ${activities.length} logged activities. This cannot be undone.`,
      () => {
        activities = [];
        saveActivities();
        refreshAll(true);
        showToast('All activities cleared.', '');
      }
    );
  });

  // Modal cancel
  document.getElementById('modal-cancel').addEventListener('click', closeModal);
  document.getElementById('modal-backdrop').addEventListener('click', e => {
    if (e.target === e.currentTarget) closeModal();
  });

  // Goal modal
  document.getElementById('goal-modal-cancel').addEventListener('click', closeGoalModal);
  document.getElementById('goal-modal-backdrop').addEventListener('click', e => {
    if (e.target === e.currentTarget) closeGoalModal();
  });

  function submitGoalModal() {
    const input  = document.getElementById('goal-modal-input');
    const errEl  = document.getElementById('goal-modal-error');
    const val    = parseInt(input.value, 10);
    if (isNaN(val) || val < 1) {
      errEl.textContent = 'Please enter a positive number.';
      input.classList.add('error');
      input.focus();
      return;
    }
    input.classList.remove('error');
    errEl.textContent = '';
    const cb = goalModalCallback;
    closeGoalModal();
    if (cb) cb(val);
  }

  document.getElementById('goal-modal-save').addEventListener('click', submitGoalModal);
  document.getElementById('goal-modal-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') submitGoalModal();
    if (e.key === 'Escape') closeGoalModal();
  });

  // Edit-goal buttons
  const GOAL_CONFIGS = {
    'daily-steps':  { label: 'Daily Steps Goal',    unit: 'steps', get: () => GOAL_DAILY_STEPS,    set: v => { GOAL_DAILY_STEPS    = v; } },
    'daily-cal':    { label: 'Daily Calories Goal',  unit: 'kcal',  get: () => GOAL_DAILY_CALORIES, set: v => { GOAL_DAILY_CALORIES = v; } },
    'weekly-steps': { label: 'Weekly Steps Goal',   unit: 'steps', get: () => GOAL_WEEKLY_STEPS,   set: v => { GOAL_WEEKLY_STEPS   = v; } },
    'weekly-cal':   { label: 'Weekly Calories Goal', unit: 'kcal',  get: () => GOAL_WEEKLY_CALORIES, set: v => { GOAL_WEEKLY_CALORIES = v; } },
  };

  document.querySelectorAll('.btn--edit-goal').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const key = btn.getAttribute('data-goal');
      const cfg = GOAL_CONFIGS[key];
      if (!cfg) return;
      openGoalModal(cfg.label, cfg.get(), cfg.unit, val => {
        cfg.set(val);
        saveGoals();
        updateStats();
        showToast(cfg.label + ' updated to ' + val.toLocaleString('en-US') + '.', 'success');
      });
    });
  });

  // Redraw charts on resize
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      drawWeeklyChart(1);
      drawCaloriesChart(1);
    }, 120);
  });
}

/* ============================================================
   Header date
   ============================================================ */
function updateHeaderDate() {
  const el = document.getElementById('current-date');
  const now = new Date();
  el.textContent = now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

/* ============================================================
   Init
   ============================================================ */
function init() {
  loadActivities();
  loadGoals();
  updateHeaderDate();

  // Pre-fill date input
  document.getElementById('field-date').value = todayISO();

  bindEvents();

  // Initial render — stagger slightly after CSS animations complete
  setTimeout(() => {
    refreshAll(true);
  }, 200);
}

document.addEventListener('DOMContentLoaded', init);
