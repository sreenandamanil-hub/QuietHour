async function loadAnalytics() {
  let stats = null;

  try {
    const res = await fetch('/api/analytics');
    if (res.ok) {
      stats = await res.json();
    }
  } catch (err) {
    console.error('Analytics API error:', err);
  }

  // Fallback to local plan if server is unreachable
  if (!stats) {
    const plan = getPlan();
    const sessions = plan.filter(item => item.type === 'study');
    const completed = sessions.filter(item => item.done);
    const totalMinutes = completed.reduce((sum, item) => sum + Number(item.duration || 0), 0);
    const subjectStats = {};
    sessions.forEach(item => {
      if (!subjectStats[item.subject]) {
        subjectStats[item.subject] = { total: 0, completed: 0, minutes: 0 };
      }
      subjectStats[item.subject].total++;
      if (item.done) {
        subjectStats[item.subject].completed++;
        subjectStats[item.subject].minutes += Number(item.duration || 0);
      }
    });
    stats = {
      totalMinutes,
      completedCount: completed.length,
      totalCount: sessions.length,
      missedCount: sessions.length - completed.length,
      completionRate: sessions.length ? Math.round((completed.length / sessions.length) * 100) : 0,
      subjects: subjectStats
    };
  }

  const minutesEl = document.getElementById('analyticsMinutes');
  const doneEl = document.getElementById('analyticsDone');
  const rateEl = document.getElementById('analyticsRate');

  if (minutesEl) minutesEl.textContent = `${stats.totalMinutes} min`;
  if (doneEl) doneEl.textContent = stats.completedCount;
  if (rateEl) rateEl.textContent = `${stats.completionRate}%`;

  const container = document.getElementById('subjectAnalytics');
  if (container) {
    const entries = Object.entries(stats.subjects || {});
    container.innerHTML = entries.length
      ? entries.map(([name, data]) => {
          const percent = data.total ? Math.round((data.completed / data.total) * 100) : 0;
          return `
            <div class="analytics-row">
              <strong>${escapeHTML(name)}</strong>
              <div class="analytics-track">
                <div class="analytics-fill" style="width:${percent}%"></div>
              </div>
              <span>${percent}%</span>
            </div>
          `;
        }).join('')
      : `<div class="empty-state"><strong>Your insights will appear here.</strong><p>Generate a timetable and complete study sessions to start tracking your activity.</p></div>`;
  }
}

document.addEventListener('DOMContentLoaded', loadAnalytics);
document.addEventListener('planUpdated', loadAnalytics);