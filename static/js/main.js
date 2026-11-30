const BASE_PLAN_KEY = 'studyflowPlan';
const USER_SETTINGS_KEY = 'studyflowUserSettings';

function getTodayDateStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getPlanStorageKey(dateStr = getTodayDateStr()) {
  return `${BASE_PLAN_KEY}_${dateStr}`;
}

function getPlan() {
  try {
    return JSON.parse(localStorage.getItem(getPlanStorageKey())) || [];
  } catch (e) {
    return [];
  }
}

function savePlan(plan) {
  const today = getTodayDateStr();
  localStorage.setItem(getPlanStorageKey(today), JSON.stringify(plan));
  fetch(`/api/plan?date=${encodeURIComponent(today)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ date: today, blocks: plan })
  }).catch(err => console.error('Plan sync failed:', err));
}

async function syncPlanFromServer() {
  const today = getTodayDateStr();
  try {
    const res = await fetch(`/api/plan?date=${encodeURIComponent(today)}`);
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data.blocks)) {
      localStorage.setItem(getPlanStorageKey(today), JSON.stringify(data.blocks));
      document.dispatchEvent(new Event('planUpdated'));
    }
  } catch (err) {
    console.error('Could not load plan from server:', err);
  }
}

setInterval(() => {
  const currentKey = getPlanStorageKey();
  if (!localStorage.getItem(currentKey)) {
    syncPlanFromServer();
  }
}, 60000);

function getUserSettings() {
  try {
    return JSON.parse(localStorage.getItem(USER_SETTINGS_KEY)) || {
      name: 'Student',
      dailyGoalHours: 4
    };
  } catch (e) {
    return { name: 'Student', dailyGoalHours: 4 };
  }
}

function applyUserSettings() {
  const settings = getUserSettings();
  const cleanName = (settings.name || 'Student').replace(/🪄/g, '').trim() || 'Student';
  const firstLetter = cleanName.charAt(0).toUpperCase();
  const goalHours = Number(settings.dailyGoalHours) > 0 ? Number(settings.dailyGoalHours) : 4;

  const topInitial = document.getElementById('topUserInitial');
  const sideInitial = document.getElementById('sidebarUserInitial');
  const sideName = document.getElementById('sidebarUserName');
  const goalDisplay = document.getElementById('dailyGoalHours');

  if (topInitial) topInitial.textContent = firstLetter;
  if (sideInitial) sideInitial.textContent = firstLetter;
  if (sideName) sideName.textContent = `${cleanName} 🪄`;
  if (goalDisplay) goalDisplay.textContent = String(goalHours);
}

function toast(message) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  setTimeout(() => {
    el.classList.remove('show');
  }, 2500);
}
function formatToday() {
  const now = new Date();
  const el = document.getElementById('todayDate');
  if (el) {
    el.textContent = new Intl.DateTimeFormat('en', {
      weekday: 'short',
      month: 'short',
      day: 'numeric'
    }).format(now).toUpperCase();
  }

  const dayEl = document.getElementById('heroDayName');
  if (dayEl) {
    const weekday = new Intl.DateTimeFormat('en', { weekday: 'long' })
      .format(now)
      .toUpperCase();
    dayEl.textContent = `${weekday}, YOUR DAY YOUR PACE`;
  }
}


function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

function renderSchedule(container, plan) {
  if (!container) return;

  const items = (Array.isArray(plan) ? plan : []).filter(x =>
    x.type === 'study' ||
    x.type === 'break' ||
    x.type === 'revision'
  );

  if (!items.length) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">▦</div>
        <strong>No sessions yet.</strong>
        <p>Create a study plan to see your sessions here.</p>
        <a href="/create" class="button button-secondary">
          Create study plan
        </a>
      </div>
    `;
    return;
  }

  container.innerHTML = items.map((b, i) => {
    const isStudy = b.type === 'study';
    const title = isStudy
      ? `${escapeHTML(b.subject)} — ${escapeHTML(b.chapter)}`
      : escapeHTML(b.label);

    return `
      <div class="schedule-item ${b.type === 'break' ? 'is-break' : ''} ${b.type === 'revision' ? 'is-revision' : ''}">
        <div class="schedule-time">
          ${escapeHTML(b.start || '')}<br>
          <span>to ${escapeHTML(b.end || '')}</span>
        </div>

        <div class="schedule-stripe ${b.type}"></div>

        <div class="schedule-info">
          <strong>${title}</strong>
          <small>
            ${isStudy
              ? `${escapeHTML(b.difficulty || 'Medium')} · Study session`
              : b.type === 'break'
                ? 'Take a breather'
                : 'Review what you learned'
            }
          </small>
        </div>

        ${isStudy
          ? `<button class="schedule-check ${b.done ? 'done' : ''}" data-index="${i}" title="Mark complete">
              ${b.done ? '✓' : '○'}
             </button>`
          : `<span class="schedule-meta">${b.type === 'break' ? 'BREAK' : 'REVISION'}</span>`
        }
      </div>
    `;
  }).join('');

  container.querySelectorAll('.schedule-check').forEach(btn => {
    btn.addEventListener('click', () => {
      toggleBlock(Number(btn.dataset.index));
    });
  });
}

function toggleBlock(index) {
  const plan = getPlan();
  const items = plan.filter(x =>
    x.type === 'study' ||
    x.type === 'break' ||
    x.type === 'revision'
  );

  const selected = items[index];
  if (!selected || selected.type !== 'study') return;

  selected.done = !selected.done;
  savePlan(plan);
  document.dispatchEvent(new Event('planUpdated'));
  toast(
    selected.done
      ? 'Session completed. Nice work!'
      : 'Session marked incomplete.'
  );
}

function refreshDashboardWidgets() {
  const plan = getPlan();
  const studySessions = plan.filter(item => item.type === 'study');
  const completedSessions = studySessions.filter(item => item.done);

  const completedMinutes = completedSessions.reduce(
    (sum, item) => sum + Number(item.duration || 0),
    0
  );
  const hours = Math.floor(completedMinutes / 60);
  const mins = completedMinutes % 60;

  const studyTimeEl =
    document.getElementById('studyHours') ||
    document.getElementById('studyTimeCompleted') ||
    document.getElementById('totalStudyTime') ||
    document.getElementById('studyTime');
  const sessionsCountEl =
    document.getElementById('completedCount') ||
    document.getElementById('sessionsCompleted') ||
    document.getElementById('completedSessions');
  const progressPercentEl =
    document.getElementById('progressPercent') ||
    document.getElementById('todayProgressPercent') ||
    document.getElementById('progressText');
  const progressBarEl =
    document.getElementById('todayProgressBar') ||
    document.getElementById('progressBar');
  const progressRingEl =
    document.getElementById('progressRing') ||
    document.querySelector('.progress-ring') ||
    document.querySelector('.donut-ring') ||
    document.querySelector('[data-progress-ring]');

  if (studyTimeEl) studyTimeEl.textContent = `${hours}h ${String(mins).padStart(2, '0')}m`;
  if (sessionsCountEl) {
    sessionsCountEl.innerHTML = `${completedSessions.length} <small>/ ${studySessions.length}</small>`;
  }

  const pct = studySessions.length
    ? Math.round((completedSessions.length / studySessions.length) * 100)
    : 0;

  if (progressPercentEl) progressPercentEl.textContent = `${pct}%`;
  if (progressBarEl) progressBarEl.style.width = `${pct}%`;

  if (progressRingEl) {
    const deg = Math.round((pct / 100) * 360);
    progressRingEl.style.background = `conic-gradient(#70aaff ${deg}deg, #263b55 ${deg}deg)`;
  }

  const summaryEl = document.getElementById('progressSummary');
  if (summaryEl) {
    const heading = summaryEl.querySelector('strong');
    const desc = summaryEl.querySelector('p');
    if (studySessions.length === 0) {
      if (heading) heading.textContent = "You're just getting started.";
      if (desc) desc.textContent = 'Complete a session to build your progress.';
    } else if (pct === 100) {
      if (heading) heading.textContent = 'All sessions completed!';
      if (desc) desc.textContent = 'Great consistency today.';
    } else {
      if (heading) heading.textContent = `${completedSessions.length} of ${studySessions.length} completed`;
      if (desc) desc.textContent = 'Keep going—every session counts.';
    }
  }

  const dashTimetable =
    document.getElementById('dashboardSchedule') ||
    document.getElementById('todayTimetable') ||
    document.getElementById('dashboardTimetable') ||
    document.getElementById('upcomingSessions') ||
    document.getElementById('todaySchedule') ||
    document.querySelector('[data-dashboard-timetable]');

  if (dashTimetable) {
    renderSchedule(dashTimetable, plan);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  formatToday();
  applyUserSettings();
  refreshDashboardWidgets();
  syncPlanFromServer();

  const settings = document.getElementById('settingsButton');
  const menu = document.getElementById('settingsMenu');

  settings?.addEventListener('click', () => {
    menu?.classList.toggle('open');
  });

  document.getElementById('aboutOpen')?.addEventListener('click', e => {
    e.preventDefault();
    document.getElementById('aboutModal')?.classList.add('show');
    menu?.classList.remove('open');
  });

  document.getElementById('goalSettingsOpen')?.addEventListener('click', e => {
    e.preventDefault();
    const current = getUserSettings();
    const nameInput = document.getElementById('settingUserName');
    const goalInput = document.getElementById('settingDailyGoal');
    if (nameInput) nameInput.value = (current.name || 'Student').replace(/🪄/g, '').trim();
    if (goalInput) goalInput.value = current.dailyGoalHours || 4;

    document.getElementById('goalSettingsModal')?.classList.add('show');
    menu?.classList.remove('open');
  });

  document.getElementById('saveGoalSettings')?.addEventListener('click', () => {
    const nameVal = document.getElementById('settingUserName')?.value.replace(/🪄/g, '').trim() || 'Student';
    const goalVal = Number(document.getElementById('settingDailyGoal')?.value || 4);

    if (goalVal <= 0 || goalVal > 24) {
      toast('Enter a valid daily study target between 1 and 24 hours.');
      return;
    }

    localStorage.setItem(
      USER_SETTINGS_KEY,
      JSON.stringify({ name: nameVal, dailyGoalHours: goalVal })
    );
    applyUserSettings();
    document.getElementById('goalSettingsModal')?.classList.remove('show');
    toast('Study goal updated!');
  });

  document.querySelectorAll('[data-close]').forEach(button => {
    button.addEventListener('click', () => {
      const target = document.getElementById(button.dataset.close);
      target?.classList.remove('show');
      target?.closest('.modal-backdrop')?.classList.remove('show');
    });
  });

  ['aboutModal', 'goalSettingsModal'].forEach(modalId => {
    document.getElementById(modalId)?.addEventListener('click', e => {
      if (e.target.id === modalId) {
        e.currentTarget.classList.remove('show');
      }
    });
  });

  document.getElementById('mobileMenu')?.addEventListener('click', () => {
    document.getElementById('sidebar')?.classList.toggle('open');
  });
});

document.addEventListener('planUpdated', refreshDashboardWidgets);