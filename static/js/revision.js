const BASE_REVISION_KEY = 'studyflowRevisions';

function revTodayStr() {
  if (typeof getTodayDateStr === 'function') return getTodayDateStr();
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function revEscape(v) {
  if (typeof escapeHTML === 'function') return escapeHTML(v);
  return String(v ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function revToast(msg) {
  if (typeof toast === 'function') toast(msg);
}

function revGetPlan() {
  if (typeof getPlan === 'function') return getPlan();
  const today = revTodayStr();
  try {
    return (
      JSON.parse(localStorage.getItem(`studyflowPlan_${today}`)) ||
      JSON.parse(localStorage.getItem('studyflowPlan')) ||
      []
    );
  } catch (e) {
    return [];
  }
}

function getRevisionKey(dateStr = revTodayStr()) {
  return `${BASE_REVISION_KEY}_${dateStr}`;
}

function getRevisions() {
  try {
    return JSON.parse(localStorage.getItem(getRevisionKey())) || [];
  } catch (e) {
    return [];
  }
}

function saveRevisions(revisions) {
  const today = revTodayStr();
  localStorage.setItem(getRevisionKey(today), JSON.stringify(revisions));
  fetch(`/api/revisions?date=${encodeURIComponent(today)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ date: today, revisions })
  }).catch(err => console.error('Revisions sync failed:', err));
}

async function syncRevisionsFromServer() {
  const today = revTodayStr();
  try {
    const res = await fetch(`/api/revisions?date=${encodeURIComponent(today)}`);
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data.revisions)) {
      localStorage.setItem(getRevisionKey(today), JSON.stringify(data.revisions));
      renderRevisions();
    }
  } catch (err) {
    console.error('Could not load revisions:', err);
  }
}

function addManualRevision() {
  const subjInput = document.getElementById('revQuickSubject') || document.getElementById('revisionSubject');
  const chapInput = document.getElementById('revQuickChapter') || document.getElementById('revisionChapter');
  const dateInput = document.getElementById('revQuickDate') || document.getElementById('revisionDate');

  const subject = subjInput?.value.trim() || '';
  const chapter = chapInput?.value.trim() || '';
  const date = dateInput?.value || revTodayStr();

  if (!subject || !chapter) {
    revToast('Enter both subject and chapter/topic.');
    return;
  }

  const revisions = getRevisions();
  revisions.push({
    id: Date.now() + Math.floor(Math.random() * 1000),
    subject,
    chapter,
    date,
    done: false
  });

  saveRevisions(revisions);
  if (subjInput) subjInput.value = '';
  if (chapInput) chapInput.value = '';
  renderRevisions();
  revToast('Added to revision list!');
}

function importCompletedSessions() {
  const plan = revGetPlan();
  const completed = plan.filter(item => item.type === 'study' && item.done);

  if (!completed.length) {
    revToast('No completed study sessions found yet.');
    return;
  }

  const revisions = getRevisions();
  const today = revTodayStr();
  let added = 0;

  completed.forEach(item => {
    const subject = item.subject || 'Subject';
    const chapter = item.chapter || 'Completed session';
    const exists = revisions.some(r => r.subject === subject && r.chapter === chapter && r.date === today);
    if (!exists) {
      revisions.push({
        id: Date.now() + added + Math.floor(Math.random() * 1000),
        subject,
        chapter,
        date: today,
        done: false
      });
      added++;
    }
  });

  saveRevisions(revisions);
  renderRevisions();
  revToast(added ? `Added ${added} completed topic(s)!` : 'Completed topics already added.');
}

function toggleRevisionDone(id) {
  const revisions = getRevisions();
  const target = revisions.find(r => r.id === id);
  if (!target) return;
  target.done = !target.done;
  saveRevisions(revisions);
  renderRevisions();
}

function removeRevisionItem(id) {
  const revisions = getRevisions().filter(r => r.id !== id);
  saveRevisions(revisions);
  renderRevisions();
  revToast('Removed from revision list.');
}

function renderRevisions() {
  const container = document.getElementById('revisionList');
  if (!container) return;

  const revisions = getRevisions();
  const today = revTodayStr();

  const controlsHtml = `
    <div class="revision-controls" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px;">
      <input type="text" id="revQuickSubject" placeholder="Subject (e.g. Python)" style="padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.06);color:inherit;">
      <input type="text" id="revQuickChapter" placeholder="Topic / Chapter" style="padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.06);color:inherit;">
      <input type="date" id="revQuickDate" value="${today}" style="padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.06);color:inherit;">
      <button type="button" id="revAddBtn" class="button button-primary">+ Add topic</button>
      <button type="button" id="revImportBtn" class="button button-secondary">Import completed</button>
    </div>
  `;

  const listHtml = !revisions.length
    ? `
      <div class="empty-state">
        <div class="empty-icon">↻</div>
        <strong>Your revision list is waiting.</strong>
        <p>Once you create a timetable, your completed topics can be added here for revision.</p>
      </div>
    `
    : [...revisions]
        .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
        .map(item => `
          <div class="revision-card" style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 14px;border-radius:10px;border:1px solid rgba(255,255,255,0.12);margin-bottom:10px;">
            <div>
              <strong>${revEscape(item.subject)}</strong>
              <div>${revEscape(item.chapter)}</div>
              <small style="opacity:0.75;">${revEscape(item.date)}</small>
            </div>
            <div style="display:flex;gap:8px;">
              <button type="button" class="button button-secondary rev-toggle" data-id="${item.id}">
                ${item.done ? '✓ Done' : 'Mark done'}
              </button>
              <button type="button" class="button button-secondary rev-del" data-id="${item.id}">
                Delete
              </button>
            </div>
          </div>
        `)
        .join('');

  container.innerHTML = controlsHtml + listHtml;

  document.getElementById('revAddBtn')?.addEventListener('click', addManualRevision);
  document.getElementById('revImportBtn')?.addEventListener('click', importCompletedSessions);

  container.querySelectorAll('.rev-toggle').forEach(btn => {
    btn.addEventListener('click', () => toggleRevisionDone(Number(btn.dataset.id)));
  });

  container.querySelectorAll('.rev-del').forEach(btn => {
    btn.addEventListener('click', () => removeRevisionItem(Number(btn.dataset.id)));
  });
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('addRevision')?.addEventListener('click', addManualRevision);
  renderRevisions();
  syncRevisionsFromServer();
});