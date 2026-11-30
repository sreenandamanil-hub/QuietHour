let subjects = [];

function addSubject() {
  const container = document.getElementById('subjectList');
  if (!container) return;

  const nameEl = document.getElementById('subjectName');
  const chapterEl = document.getElementById('chapterName');
  const difficultyEl = document.getElementById('difficulty');
  const pagesEl = document.getElementById('pages');

  const subjectName = nameEl ? nameEl.value.trim() : `Subject ${subjects.length + 1}`;
  const chapterName = chapterEl ? chapterEl.value.trim() : `Chapter ${subjects.length + 1}`;
  const difficulty = difficultyEl ? difficultyEl.value : 'Medium';
  const pages = pagesEl ? pagesEl.value.trim() : '';

  if ((nameEl || chapterEl) && (!subjectName || !chapterName)) {
    if (typeof toast === 'function') toast('Please enter subject and chapter.');
    return;
  }

  subjects.push({
    id: Date.now() + Math.floor(Math.random() * 1000),
    name: subjectName,
    chapter: chapterName,
    difficulty,
    pages
  });

  if (nameEl) nameEl.value = '';
  if (chapterEl) chapterEl.value = '';
  if (pagesEl) pagesEl.value = '';

  renderSubjects();
}

function removeSubject(id) {
  subjects = subjects.filter(s => s.id !== id);
  renderSubjects();
}

function updateSubjectField(id, field, value) {
  const target = subjects.find(s => s.id === id);
  if (target) {
    target[field] = value;
  }
}

function renderSubjects() {
  const container = document.getElementById('subjectList');
  if (!container) return;

  if (!subjects.length) {
    container.innerHTML = `<p class="empty-message">No subjects added yet. Click "+ Add another subject" to begin.</p>`;
    return;
  }

  container.innerHTML = subjects.map((s, idx) => `
    <div class="subject-card">
      <div class="subject-card-head">
        <strong>Session ${idx + 1}</strong>
        <button type="button" class="remove-subject" onclick="removeSubject(${s.id})" aria-label="Remove subject">×</button>
      </div>
      <div class="subject-fields">
        <label class="field-label">
          Subject
          <input type="text" value="${escapeHTML(s.name)}" placeholder="e.g. DBMS" oninput="updateSubjectField(${s.id}, 'name', this.value)">
        </label>
        <label class="field-label">
          Difficulty
          <select onchange="updateSubjectField(${s.id}, 'difficulty', this.value)">
            <option value="Hard" ${s.difficulty === 'Hard' ? 'selected' : ''}>Hard</option>
            <option value="Medium" ${s.difficulty === 'Medium' ? 'selected' : ''}>Medium</option>
            <option value="Easy" ${s.difficulty === 'Easy' ? 'selected' : ''}>Easy</option>
          </select>
        </label>
        <label class="field-label">
          Chapter / Topic
          <input type="text" value="${escapeHTML(s.chapter)}" placeholder="e.g. Normalization" oninput="updateSubjectField(${s.id}, 'chapter', this.value)">
        </label>
        <label class="field-label">
          Pages (optional)
          <input type="number" min="1" value="${escapeHTML(s.pages)}" placeholder="e.g. 12" oninput="updateSubjectField(${s.id}, 'pages', this.value)">
        </label>
      </div>
    </div>
  `).join('');
}

function timeToMinutes(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

async function generateTimetable() {
  if (!subjects.length) {
    if (typeof toast === 'function') toast('Add at least one subject.');
    return;
  }

  const startInput = document.getElementById('startTime');
  const endInput = document.getElementById('endTime');
  const studyInput = document.getElementById('studyMinutes');
  const shortBreakInput = document.getElementById('shortBreak');
  const longBreakInput = document.getElementById('longBreak');
  const longEveryInput = document.getElementById('longEvery');

  if (!startInput?.value || !endInput?.value) {
    if (typeof toast === 'function') toast('Please select study start and end times.');
    return;
  }

  const start = startInput.value;
  const end = endInput.value;
  const studyMinutes = Number(studyInput?.value || 25);
  const shortBreak = Number(shortBreakInput?.value || 5);
  const longBreak = Number(longBreakInput?.value || 20);
  const longEvery = Number(longEveryInput?.value || 4);

  if (timeToMinutes(end) <= timeToMinutes(start)) {
    if (typeof toast === 'function') toast('End time must be after start time.');
    return;
  }

  if (studyMinutes <= 0 || shortBreak < 0 || longBreak < 0 || longEvery < 1) {
    if (typeof toast === 'function') toast('Please enter valid study and break durations.');
    return;
  }

  const groupedMap = new Map();
  for (const s of subjects) {
    const cleanName = (s.name || '').trim() || 'Subject';
    const cleanChapter = (s.chapter || '').trim() || 'Study portion';
    const key = `${cleanName}__${s.difficulty}`;
    if (!groupedMap.has(key)) {
      groupedMap.set(key, {
        name: cleanName,
        difficulty: s.difficulty,
        chapters: []
      });
    }
    groupedMap.get(key).chapters.push(cleanChapter);
  }

  const payload = {
    subjects: Array.from(groupedMap.values()).map(item => ({
      name: item.name,
      difficulty: item.difficulty,
      chapters: item.chapters.join(', ')
    })),
    start,
    end,
    studyMinutes,
    shortBreak,
    longBreak,
    longEvery
  };

  try {
    const response = await fetch('/api/generate-plan', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const result = await response.json();

    if (!response.ok) {
      if (typeof toast === 'function') toast(result.error || 'Could not generate timetable.');
      return;
    }

    const blocks = Array.isArray(result.blocks) ? result.blocks : [];
    if (typeof savePlan === 'function') {
      savePlan(blocks);
    } else {
      localStorage.setItem('studyflowPlan', JSON.stringify(blocks));
    }
    localStorage.setItem('studyflowSubjects', JSON.stringify(subjects));

    if (typeof toast === 'function') toast(result.message || 'Your timetable has been generated!');
    window.location.href = '/timetable';
  } catch (err) {
    console.error('API error:', err);
    if (typeof toast === 'function') toast('Failed to connect to the server.');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('addSubject')?.addEventListener('click', addSubject);
  document.getElementById('generatePlan')?.addEventListener('click', generateTimetable);
  renderSubjects();
});