document.addEventListener('DOMContentLoaded', () => {
  const container =
    document.getElementById('fullSchedule') ||
    document.getElementById('timetableList') ||
    document.getElementById('scheduleList');

  function displayTimetable() {
    const plan = getPlan();
    if (!container) return;

    renderSchedule(container, plan);

    const completed = plan.filter(
      item => item.type === 'study' && item.done
    ).length;

    const total = plan.filter(
      item => item.type === 'study'
    ).length;

    const progress = total ? Math.round((completed / total) * 100) : 0;

    const progressBar = document.getElementById('progressBar');
    const progressText = document.getElementById('progressText');

    if (progressBar) progressBar.style.width = progress + '%';
    if (progressText) progressText.textContent = progress + '%';
  }

  document.getElementById('rescheduleButton')
    ?.addEventListener('click', async () => {
      const plan = getPlan();
      const startInput = document.getElementById('rescheduleStart');
      const endInput = document.getElementById('endTime');
      const studyInput = document.getElementById('studyDuration') || document.getElementById('studyMinutes');
      const breakInput = document.getElementById('breakDuration') || document.getElementById('shortBreak');

      const payload = {
        plan,
        start: startInput?.value || '',
        end: endInput?.value || '',
        studyMinutes: Number(studyInput?.value || 25),
        breakMinutes: Number(breakInput?.value || 5)
      };

      try {
        const response = await fetch('/api/reschedule-plan', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(payload)
        });

        const result = await response.json();

        if (!response.ok) {
          toast(result.error || 'Could not reschedule sessions.');
          return;
        }

        if (Array.isArray(result.blocks)) {
          savePlan(result.blocks);
          displayTimetable();
        }
        toast(result.message || 'Remaining sessions rescheduled!');
      } catch (err) {
        console.error('Reschedule API error:', err);
        toast('Failed to connect to the server.');
      }
    });

  document.addEventListener('planUpdated', displayTimetable);
  displayTimetable();
});