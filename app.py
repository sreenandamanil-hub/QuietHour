import json
import os
from dotenv import load_dotenv
load_dotenv()
import sqlite3
from datetime import datetime, timedelta
from pathlib import Path
from typing import Literal, Optional

from flask import Flask, render_template, request, jsonify
from pydantic import BaseModel
from google import genai
from google.genai import types

app = Flask(__name__)

DATA_DIR = Path(os.getenv('DATA_DIR', str(Path(__file__).parent)))
DATA_DIR.mkdir(parents=True, exist_ok=True)

DB_PATH = DATA_DIR / 'studyflow.db'


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with get_db() as conn:
        conn.execute('''
            CREATE TABLE IF NOT EXISTS app_state (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            )
        ''')
        conn.commit()

def today_key():
    return datetime.now().strftime('%Y-%m-%d')


def dated_key(base_key: str, date_str: str | None = None) -> str:
    return f"{base_key}:{date_str or today_key()}"


def load_json_state(key, default, date_str=None):
    dk = dated_key(key, date_str)
    with get_db() as conn:
        row = conn.execute('SELECT value FROM app_state WHERE key = ?', (dk,)).fetchone()
        if not row:
            return default
        try:
            return json.loads(row['value'])
        except json.JSONDecodeError:
            return default


def save_json_state(key, value, date_str=None):
    dk = dated_key(key, date_str)
    with get_db() as conn:
        conn.execute(
            'INSERT INTO app_state (key, value) VALUES (?, ?) '
            'ON CONFLICT(key) DO UPDATE SET value = excluded.value',
            (dk, json.dumps(value))
        )
        conn.commit()



init_db()


class ScheduleBlock(BaseModel):
    type: Literal['study', 'break', 'revision']
    subject: Optional[str] = None
    chapter: Optional[str] = None
    difficulty: Optional[Literal['Hard', 'Medium', 'Easy']] = None
    label: Optional[str] = None
    start: str
    end: str
    duration: int
    done: bool = False


class TimetableResponse(BaseModel):
    blocks: list[ScheduleBlock]
    message: str


def generate_plan_with_gemini(
    subjects_payload,
    start: str,
    end: str,
    study: int,
    short_break: int,
    long_break: int,
    long_every: int,
):
    api_key = os.environ.get('GEMINI_API_KEY')
    if not api_key:
        return None

    client = genai.Client(api_key=api_key)
    prompt = f"""
Create a focused daily study timetable from {start} to {end} (24-hour HH:MM format).
Subjects & chapters: {json.dumps(subjects_payload)}
Study session length: {study} minutes
Short break length: {short_break} minutes
Long break length: {long_break} minutes (every {long_every} study sessions)
Include a short 'revision' block at the end if time allows.
Prioritize 'Hard' topics earlier and alternate subjects when possible.
Do not schedule any block past {end}.
""".strip()

    response = client.models.generate_content(
        model='gemini-3.5-flash-lite',
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type='application/json',
            response_schema=TimetableResponse,
        ),
    )

    if not response.text:
        return None

    parsed = TimetableResponse.model_validate_json(response.text)
    return [b.model_dump(exclude_none=True) for b in parsed.blocks], parsed.message


@app.route('/')
def dashboard():
    return render_template('index.html')


@app.route('/create')
def create_plan():
    return render_template('create.html')


@app.route('/timetable')
def timetable():
    return render_template('timetable.html')


@app.route('/focus')
def focus():
    return render_template('focus.html')


@app.route('/analytics')
def analytics():
    return render_template('analytics.html')


@app.route('/revision')
def revision():
    return render_template('revision.html')

@app.route('/api/plan', methods=['GET', 'POST'])
def api_plan():
    date_str = request.args.get('date')
    if request.method == 'GET':
        return jsonify({'date': date_str or today_key(), 'blocks': load_json_state('plan', [], date_str)})
    data = request.get_json(silent=True) or {}
    date_str = data.get('date') or date_str
    blocks = data.get('blocks', [])
    save_json_state('plan', blocks, date_str)
    return jsonify({'date': date_str or today_key(), 'blocks': blocks, 'message': 'Plan saved.'})


@app.route('/api/revisions', methods=['GET', 'POST'])
def api_revisions():
    date_str = request.args.get('date')
    if request.method == 'GET':
        return jsonify({'date': date_str or today_key(), 'revisions': load_json_state('revisions', [], date_str)})
    data = request.get_json(silent=True) or {}
    date_str = data.get('date') or date_str
    revisions = data.get('revisions', [])
    save_json_state('revisions', revisions, date_str)
    return jsonify({'date': date_str or today_key(), 'revisions': revisions, 'message': 'Revisions saved.'})



@app.route('/api/analytics', methods=['GET'])
def api_analytics():
    plan = load_json_state('plan', [])
    sessions = [item for item in plan if item.get('type') == 'study']
    completed = [item for item in sessions if item.get('done')]
    total_minutes = sum(int(item.get('duration') or 0) for item in completed)
    completion_rate = round((len(completed) / len(sessions)) * 100) if sessions else 0

    subject_stats = {}
    for item in sessions:
        subj = item.get('subject', 'Subject')
        if subj not in subject_stats:
            subject_stats[subj] = {'total': 0, 'completed': 0, 'minutes': 0}
        subject_stats[subj]['total'] += 1
        if item.get('done'):
            subject_stats[subj]['completed'] += 1
            subject_stats[subj]['minutes'] += int(item.get('duration') or 0)

    return jsonify({
        'totalMinutes': total_minutes,
        'completedCount': len(completed),
        'totalCount': len(sessions),
        'missedCount': len(sessions) - len(completed),
        'completionRate': completion_rate,
        'subjects': subject_stats
    })


# --- GENERATE PLAN API ---
@app.route('/api/generate-plan', methods=['POST'])
def generate_plan():
    data = request.get_json(silent=True) or {}
    subjects = data.get('subjects', [])
    start = data.get('start', '09:00')
    end = data.get('end', '17:00')
    study = max(5, int(data.get('studyMinutes', 25)))
    short_break = max(0, int(data.get('shortBreak', 5)))
    long_break = max(short_break, int(data.get('longBreak', 20)))
    long_every = max(1, int(data.get('longEvery', 4)))

    try:
        cursor = datetime.strptime(start, '%H:%M')
        finish = datetime.strptime(end, '%H:%M')
    except ValueError:
        return jsonify({'error': 'Invalid start or end time.'}), 400

    if finish <= cursor:
        return jsonify({'error': 'End time must be later than start time.'}), 400

    # Try Gemini AI planner first
    try:
        ai_result = generate_plan_with_gemini(
            subjects, start, end, study, short_break, long_break, long_every
        )
        if ai_result:
            ai_blocks, ai_message = ai_result
            if ai_blocks:
                save_json_state('plan', ai_blocks)
                return jsonify({'blocks': ai_blocks, 'message': ai_message or 'AI study plan ready.'})
    except Exception as e:
        print('Gemini fallback triggered:', e)

    # Rule-based fallback
    priority = {'Hard': 0, 'Medium': 1, 'Easy': 2}
    expanded = []
    for subject in subjects:
        name = str(subject.get('name', 'Subject')).strip() or 'Subject'
        difficulty = subject.get('difficulty', 'Medium')
        chapters = [c.strip() for c in str(subject.get('chapters', '')).split(',') if c.strip()]
        if not chapters:
            chapters = ['Study portion']
        for chapter in chapters:
            expanded.append({
                'subject': name,
                'chapter': chapter,
                'difficulty': difficulty
            })

    expanded.sort(key=lambda item: priority.get(item['difficulty'], 1))

    ordered = []
    while expanded:
        previous = ordered[-1]['subject'] if ordered else None
        index = next((i for i, item in enumerate(expanded) if item['subject'] != previous), 0)
        ordered.append(expanded.pop(index))

    blocks = []
    session_count = 0
    for item in ordered:
        block_end = cursor + timedelta(minutes=study)
        if block_end > finish:
            break
        blocks.append({
            **item,
            'type': 'study',
            'start': cursor.strftime('%H:%M'),
            'end': block_end.strftime('%H:%M'),
            'duration': study,
            'done': False
        })
        cursor = block_end
        session_count += 1

        if session_count < len(ordered) and cursor < finish:
            break_minutes = long_break if session_count % long_every == 0 else short_break
            if break_minutes:
                break_end = cursor + timedelta(minutes=break_minutes)
                if break_end <= finish:
                    blocks.append({
                        'type': 'break',
                        'label': 'Long break' if break_minutes == long_break and session_count % long_every == 0 else 'Short break',
                        'start': cursor.strftime('%H:%M'),
                        'end': break_end.strftime('%H:%M'),
                        'duration': break_minutes,
                        'done': False
                    })
                    cursor = break_end

    if cursor < finish and any(b['type'] == 'study' for b in blocks):
        rev_end = min(cursor + timedelta(minutes=20), finish)
        if rev_end > cursor:
            blocks.append({
                'type': 'revision',
                'label': 'Quick revision',
                'start': cursor.strftime('%H:%M'),
                'end': rev_end.strftime('%H:%M'),
                'duration': int((rev_end - cursor).total_seconds() // 60),
                'done': False
            })

    save_json_state('plan', blocks)
    return jsonify({'blocks': blocks, 'message': 'Your study plan is ready.'})


# --- RESCHEDULE PLAN API ---
@app.route('/api/reschedule-plan', methods=['POST'])
def reschedule_plan():
    data = request.get_json(silent=True) or {}
    plan = data.get('plan') or load_json_state('plan', [])
    start_str = data.get('start')
    end_str = data.get('end')
    study_minutes = max(5, int(data.get('studyMinutes', 25)))
    break_minutes = max(0, int(data.get('breakMinutes', 5)))

    completed_study = [item for item in plan if item.get('type') == 'study' and item.get('done')]
    remaining_study = [item for item in plan if item.get('type') == 'study' and not item.get('done')]

    if not remaining_study:
        return jsonify({'error': 'All study sessions are completed!'}), 400

    now = datetime.now()
    default_start_mins = now.hour * 60 + now.minute

    try:
        if start_str:
            s_h, s_m = map(int, start_str.split(':'))
            current_mins = s_h * 60 + s_m
        else:
            current_mins = default_start_mins

        if end_str:
            e_h, e_m = map(int, end_str.split(':'))
            end_mins = e_h * 60 + e_m
        else:
            end_values = [
                int(item['end'].split(':')[0]) * 60 + int(item['end'].split(':')[1])
                for item in plan if item.get('end')
            ]
            end_mins = max(end_values) if end_values else current_mins
    except ValueError:
        return jsonify({'error': 'Invalid start or end time.'}), 400

    if current_mins >= end_mins:
        return jsonify({'error': 'There is no remaining time today.'}), 400

    def fmt(mins):
        return f"{mins // 60:02d}:{mins % 60:02d}"

    updated = list(completed_study)
    count = 0

    for index, item in enumerate(remaining_study):
        if current_mins + study_minutes > end_mins:
            break
        updated.append({
            **item,
            'start': fmt(current_mins),
            'end': fmt(current_mins + study_minutes),
            'duration': study_minutes
        })
        current_mins += study_minutes
        count += 1

        if index < len(remaining_study) - 1 and break_minutes > 0 and current_mins + break_minutes <= end_mins:
            updated.append({
                'type': 'break',
                'label': 'Short break',
                'start': fmt(current_mins),
                'end': fmt(current_mins + break_minutes),
                'duration': break_minutes,
                'done': False
            })
            current_mins += break_minutes

    revision_item = next((item for item in plan if item.get('type') == 'revision'), None)
    if revision_item and current_mins < end_mins:
        rev_dur = min(int(revision_item.get('duration') or 15), end_mins - current_mins)
        if rev_dur > 0:
            updated.append({
                **revision_item,
                'start': fmt(current_mins),
                'end': fmt(current_mins + rev_dur),
                'duration': rev_dur
            })

    save_json_state('plan', updated)
    if count == 0:
        return jsonify({'blocks': updated, 'message': 'Not enough time for another session.'})

    return jsonify({'blocks': updated, 'message': 'Remaining sessions rescheduled!'})


if __name__ == '__main__':
    app.run(host='127.0.0.1', port=5000, debug=True)
