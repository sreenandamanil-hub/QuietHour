let timerInterval = null;
let remainingSeconds = 25 * 60;
let totalSeconds = 25 * 60;
let timerRunning = false;

function getFocusDurationMinutes() {
  const input = document.getElementById('focusDuration') || document.getElementById('studyMinutes');
  const mins = Number(input?.value || 25);
  return mins > 0 ? mins : 25;
}

function updateFocusTask() {
  const taskEl = document.getElementById('focusTask');
  if (!taskEl) return;

  const plan = typeof getPlan === 'function' ? getPlan() : [];
  const current = plan.find(item => item.type === 'study' && !item.done);

  if (current) {
    const subj = current.subject || 'Study session';
    const chap = current.chapter ? ` — ${current.chapter}` : '';
    taskEl.textContent = `${subj}${chap}`;
  } else {
    taskEl.textContent = 'Ready when you are';
  }
}

function updateTimerDisplay() {
  const timer = document.getElementById('timerDisplay');
  const caption = document.getElementById('timerCaption');
  const circle = document.querySelector('.timer-circle');

  const safeSecs = Math.max(0, remainingSeconds);
  const minutes = Math.floor(safeSecs / 60);
  const seconds = safeSecs % 60;

  if (timer) {
    timer.textContent =
      String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0');
  }

  if (caption) {
    caption.textContent = timerRunning ? 'STAY FOCUSED' : 'MINUTES OF FOCUS';
  }

  if (circle && totalSeconds > 0) {
    const progressRatio = Math.min(1, Math.max(0, (totalSeconds - safeSecs) / totalSeconds));
    const deg = Math.round(progressRatio * 360);
    circle.style.background = `conic-gradient(#70aaff ${deg}deg, #263c58 ${deg}deg)`;
  }
}

function completeCurrentStudySession() {
  if (typeof getPlan !== 'function' || typeof savePlan !== 'function') return;

  const plan = getPlan();
  const current = plan.find(item => item.type === 'study' && !item.done);
  if (current) {
    current.done = true;
    savePlan(plan);
    document.dispatchEvent(new Event('planUpdated'));
    updateFocusTask();
  }
}

function startTimer() {
  if (timerRunning) return;
  timerRunning = true;
  updateTimerDisplay();

  const startBtn = document.getElementById('timerStart') || document.getElementById('startTimer');
  if (startBtn) startBtn.textContent = 'Pause focus';

  timerInterval = setInterval(() => {
    if (remainingSeconds <= 1) {
      remainingSeconds = 0;
      clearInterval(timerInterval);
      timerInterval = null;
      timerRunning = false;
      updateTimerDisplay();
      completeCurrentStudySession();

      if (startBtn) startBtn.textContent = 'Start focus';
      if (typeof toast === 'function') toast('Study session finished!');

      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('StudyFlow AI', {
          body: 'Your study session is complete!'
        });
      }
      return;
    }

    remainingSeconds--;
    updateTimerDisplay();
  }, 1000);
}

function pauseTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
  timerRunning = false;

  const startBtn = document.getElementById('timerStart') || document.getElementById('startTimer');
  if (startBtn) startBtn.textContent = 'Start focus';
  updateTimerDisplay();
}

function toggleStartPause() {
  if (timerRunning) {
    pauseTimer();
  } else {
    startTimer();
  }
}

function resetTimer() {
  pauseTimer();
  const mins = getFocusDurationMinutes();
  totalSeconds = mins * 60;
  remainingSeconds = mins * 60;
  updateTimerDisplay();
}

document.addEventListener('DOMContentLoaded', () => {
  resetTimer();
  updateFocusTask();

  const startBtn = document.getElementById('timerStart') || document.getElementById('startTimer');
  const resetBtn = document.getElementById('timerReset') || document.getElementById('resetTimer');
  const pauseBtn = document.getElementById('pauseTimer');
  const completeBtn = document.getElementById('completeSession');
  const durationInput = document.getElementById('focusDuration') || document.getElementById('studyMinutes');
  const notifBtn = document.getElementById('notificationButton');

  startBtn?.addEventListener('click', toggleStartPause);
  pauseBtn?.addEventListener('click', pauseTimer);
  resetBtn?.addEventListener('click', resetTimer);
  durationInput?.addEventListener('change', resetTimer);

  completeBtn?.addEventListener('click', () => {
    pauseTimer();
    completeCurrentStudySession();
    resetTimer();
    if (typeof toast === 'function') toast('Focus session completed!');
  });

  notifBtn?.addEventListener('click', async () => {
    if ('Notification' in window) {
      const permission = await Notification.requestPermission();
      if (typeof toast === 'function') {
        toast(
          permission === 'granted'
            ? 'Notifications enabled!'
            : 'Notification permission not granted!'
        );
      }
    }
  });

  document.addEventListener('planUpdated', updateFocusTask);
});