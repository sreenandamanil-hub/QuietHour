function updateDashboard() {
  if (typeof getPlan !== 'function') return;

  const plan = getPlan();
  const studySessions = plan.filter(item => item.type === 'study');
  const completed = studySessions.filter(item => item.done);

  const total = studySessions.length;
  const done = completed.length;
  const percentage = total ? Math.round((done / total) * 100) : 0;

  const totalMinutes = completed.reduce(
    (sum, item) => sum + Number(item.duration || 0),
    0
  );
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  const studyHoursEl = document.getElementById('studyHours');
  const completedCountEl = document.getElementById('completedCount');
  const progressPercentEl = document.getElementById('progressPercent');
  const progressRingEl = document.getElementById('progressRing');
  const summaryEl = document.getElementById('progressSummary');
  const dashScheduleEl = document.getElementById('dashboardSchedule');

  if (studyHoursEl) {
    studyHoursEl.textContent = `${hours}h ${String(minutes).padStart(2, '0')}m`;
  }

  if (completedCountEl) {
    completedCountEl.innerHTML = `${done} <small>/ ${total}</small>`;
  }

  if (progressPercentEl) {
    progressPercentEl.textContent = `${percentage}%`;
  }

  if (progressRingEl) {
    const deg = Math.round((percentage / 100) * 360);
    progressRingEl.style.background = `conic-gradient(#70aaff ${deg}deg, #263b55 ${deg}deg)`;
  }

  if (summaryEl) {
    const heading = summaryEl.querySelector('strong');
    const desc = summaryEl.querySelector('p');

    if (total === 0) {
      if (heading) heading.textContent = "You're just getting started.";
      if (desc) desc.textContent = 'Complete a session to build your progress.';
    } else if (percentage === 100) {
      if (heading) heading.textContent = 'All sessions completed!';
      if (desc) desc.textContent = 'Great consistency today.';
    } else {
      if (heading) heading.textContent = `${done} of ${total} completed`;
      if (desc) desc.textContent = 'Keep going—every session counts.';
    }
  }

  if (dashScheduleEl && typeof renderSchedule === 'function') {
    renderSchedule(dashScheduleEl, plan);
  }
}

document.addEventListener('DOMContentLoaded', updateDashboard);
document.addEventListener('planUpdated', updateDashboard);