import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  CheckCheck,
  ChevronDown,
  Circle,
  Clock3,
  LoaderCircle,
  ListTodo,
  Pencil,
  Plus,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react';

const STATUSES = [
  { value: 'todo', label: 'To do' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
];

const FILTERS = [
  { value: 'all', label: 'All tasks' },
  { value: 'todo', label: 'To do' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
];

const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'Something went wrong. Please try again.');
  }
  return data;
}

function formatDeadline(deadline) {
  if (!deadline) return 'No deadline';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: new Date(`${deadline}T00:00:00`).getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
    timeZone: 'UTC',
  }).format(new Date(`${deadline}T00:00:00Z`));
}

function getInitials(name) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function NameDialog({ initialName = '', onSave }) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState('');

  function submit(event) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Enter your name to get started.');
      return;
    }
    onSave(trimmed);
  }

  return (
    <div className="dialog-backdrop">
      <form className="name-dialog" onSubmit={submit}>
        <div className="dialog-mark"><ListTodo size={23} /></div>
        <span className="eyebrow">WELCOME TO FOLLOWTHROUGH</span>
        <h1>Good meetings deserve<br />good follow-through.</h1>
        <p>What should we call you? Your tasks will be kept separate from other people using this device.</p>
        <label className="field-label" htmlFor="your-name">Your name</label>
        <input
          autoFocus
          id="your-name"
          autoComplete="name"
          placeholder="e.g. Alex Morgan"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setError('');
          }}
        />
        {error && <span className="field-error">{error}</span>}
        <button className="primary-button dialog-button" type="submit">
          Get started <ArrowUpRight size={17} />
        </button>
        <span className="privacy-note">No password needed · You can change this later</span>
      </form>
    </div>
  );
}

function TaskCard({ task, onUpdate }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(task);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => setDraft(task), [task]);

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const updated = await onUpdate(task.id, draft);
      setDraft(updated);
      setEditing(false);
    } catch (caught) {
      setError(caught.message);
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(status) {
    setError('');
    try {
      const updated = await onUpdate(task.id, { ...task, status });
      setDraft(updated);
    } catch (caught) {
      setError(caught.message);
    }
  }

  if (editing) {
    return (
      <form className="task-card edit-card" onSubmit={save}>
        <div className="edit-card-heading">
          <span className="eyebrow">EDIT ACTION ITEM</span>
          <button className="icon-button" type="button" aria-label="Cancel editing" onClick={() => { setDraft(task); setEditing(false); }}>
            <X size={17} />
          </button>
        </div>
        <label className="field-label" htmlFor={`title-${task.id}`}>Task</label>
        <input
          id={`title-${task.id}`}
          value={draft.title}
          maxLength={240}
          onChange={(event) => setDraft({ ...draft, title: event.target.value })}
          required
        />
        <label className="field-label" htmlFor={`description-${task.id}`}>Details</label>
        <textarea
          id={`description-${task.id}`}
          value={draft.description || ''}
          rows={2}
          maxLength={1000}
          onChange={(event) => setDraft({ ...draft, description: event.target.value })}
        />
        <div className="edit-grid">
          <div>
            <label className="field-label" htmlFor={`owner-${task.id}`}>Owner</label>
            <input
              id={`owner-${task.id}`}
              value={draft.owner || ''}
              maxLength={100}
              placeholder="Unassigned"
              onChange={(event) => setDraft({ ...draft, owner: event.target.value })}
            />
          </div>
          <div>
            <label className="field-label" htmlFor={`deadline-${task.id}`}>Deadline</label>
            <input
              id={`deadline-${task.id}`}
              type="date"
              value={draft.deadline || ''}
              onChange={(event) => setDraft({ ...draft, deadline: event.target.value })}
            />
          </div>
        </div>
        <label className="field-label" htmlFor={`status-${task.id}`}>Status</label>
        <select id={`status-${task.id}`} value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value })}>
          {STATUSES.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
        </select>
        {error && <div className="inline-error">{error}</div>}
        <div className="edit-actions">
          <button className="text-button" type="button" onClick={() => { setDraft(task); setEditing(false); }}>Cancel</button>
          <button className="primary-button save-button" type="submit" disabled={saving}>
            {saving ? <LoaderCircle className="spin" size={16} /> : <Check size={16} />}
            Save changes
          </button>
        </div>
      </form>
    );
  }

  const isComplete = task.status === 'completed';
  return (
    <article className={`task-card ${isComplete ? 'task-complete' : ''}`}>
      <div className="task-main">
        <button
          type="button"
          className={`task-check ${isComplete ? 'checked' : ''}`}
          aria-label={isComplete ? 'Mark as to do' : 'Mark as completed'}
          onClick={() => changeStatus(isComplete ? 'todo' : 'completed')}
        >
          {isComplete ? <Check size={15} strokeWidth={2.5} /> : <Circle size={19} strokeWidth={1.7} />}
        </button>
        <div className="task-copy">
          <h3>{task.title}</h3>
          {task.description && <p>{task.description}</p>}
        </div>
        <button type="button" className="icon-button edit-trigger" aria-label="Edit task" onClick={() => setEditing(true)}>
          <Pencil size={15} />
        </button>
      </div>
      <div className="task-footer">
        <div className="task-meta">
          <span className={`meta-chip ${task.owner ? '' : 'muted-chip'}`}>
            <UserRound size={13} /> {task.owner || 'Unassigned'}
          </span>
          <span className={`meta-chip ${task.deadline ? '' : 'muted-chip'}`}>
            <Clock3 size={13} /> {formatDeadline(task.deadline)}
          </span>
        </div>
        <label className={`status-select status-${task.status}`}>
          <span className="status-dot" />
          <select
            aria-label={`Status for ${task.title}`}
            value={task.status}
            onChange={(event) => changeStatus(event.target.value)}
          >
            {STATUSES.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
          </select>
          <ChevronDown size={13} />
        </label>
      </div>
      {error && <div className="inline-error task-error">{error}</div>}
    </article>
  );
}

export default function App() {
  const [user, setUser] = useState(() => localStorage.getItem('followthrough-name') || '');
  const [nameInput, setNameInput] = useState('');
  const [tasks, setTasks] = useState([]);
  const [notes, setNotes] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadTasks = useCallback(async (name) => {
    setLoadingTasks(true);
    setError('');
    try {
      const data = await request(`/api/tasks?user=${encodeURIComponent(name)}`);
      setTasks(data.tasks);
    } catch (caught) {
      setError(caught.message);
    } finally {
      setLoadingTasks(false);
    }
  }, []);

  useEffect(() => {
    if (user) loadTasks(user);
  }, [user, loadTasks]);

  const counts = useMemo(() => ({
    all: tasks.length,
    todo: tasks.filter((task) => task.status === 'todo').length,
    in_progress: tasks.filter((task) => task.status === 'in_progress').length,
    completed: tasks.filter((task) => task.status === 'completed').length,
  }), [tasks]);

  const visibleTasks = useMemo(() => {
    const filtered = activeFilter === 'all' ? tasks : tasks.filter((task) => task.status === activeFilter);
    return [...filtered].sort((a, b) => {
      if (a.status === 'completed' && b.status !== 'completed') return 1;
      if (b.status === 'completed' && a.status !== 'completed') return -1;
      if (a.deadline && b.deadline) return a.deadline.localeCompare(b.deadline);
      if (a.deadline) return -1;
      if (b.deadline) return 1;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });
  }, [activeFilter, tasks]);

  function saveName(name) {
    localStorage.setItem('followthrough-name', name);
    setUser(name);
  }

  async function extractTasks(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    setExtracting(true);
    try {
      const data = await request('/api/extract', {
        method: 'POST',
        body: JSON.stringify({ user, notes }),
      });
      if (data.tasks.length) {
        setTasks((current) => [...data.tasks, ...current]);
        setNotes('');
        setActiveFilter('all');
        setNotice(`${data.tasks.length} action ${data.tasks.length === 1 ? 'item' : 'items'} added to your list.`);
      } else {
        setNotice('No clear action items found. Your notes are still here if you’d like to try again.');
      }
    } catch (caught) {
      setError(caught.message);
    } finally {
      setExtracting(false);
    }
  }

  const updateTask = useCallback(async (id, changes) => {
    const data = await request(`/api/tasks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ user, ...changes }),
    });
    setTasks((current) => current.map((task) => task.id === id ? data.task : task));
    return data.task;
  }, [user]);

  const progress = tasks.length ? Math.round((counts.completed / tasks.length) * 100) : 0;

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Followthrough home">
          <span className="brand-icon"><ListTodo size={20} strokeWidth={2.2} /></span>
          <span>followthrough<span className="brand-period">.</span></span>
        </a>
        <div className="topbar-right">
          <span className="workspace-label">MY WORKSPACE</span>
          {user && (
            <button className="profile-button" onClick={() => setNameInput(user)} title="Change name">
              <span className="avatar">{getInitials(user)}</span>
              <span>{user}</span>
              <ChevronDown size={14} />
            </button>
          )}
        </div>
      </header>

      <main className="layout">
        <aside className="input-panel">
          <div className="panel-title-row">
            <div className="section-icon"><Sparkles size={17} /></div>
            <span className="eyebrow">THE MEETING COPILOT</span>
          </div>
          <h1>Make the<br />next steps clear.</h1>
          <p className="panel-description">Paste in your meeting notes. We’ll find the action items and make sure nothing slips through.</p>

          <form className="notes-form" onSubmit={extractTasks}>
            <label className="field-label" htmlFor="meeting-notes">MEETING NOTES</label>
            <div className="notes-input-wrap">
              <textarea
                id="meeting-notes"
                placeholder={'Paste your notes here...\n\n“Sam will send the updated budget by Friday. I’ll book a follow-up with design next week.”'}
                value={notes}
                maxLength={20000}
                onChange={(event) => setNotes(event.target.value)}
                required
              />
              <span className="character-count">{notes.length.toLocaleString()} / 20,000</span>
            </div>
            <div className="extract-hint"><Sparkles size={13} /> Owners and dates are only added when mentioned</div>
            {error && <div className="error-banner" role="alert">{error}</div>}
            {notice && <div className="success-banner" role="status"><CheckCheck size={15} />{notice}</div>}
            <button className="primary-button extract-button" type="submit" disabled={extracting || notes.trim().length < 8}>
              {extracting ? <><LoaderCircle className="spin" size={17} /> Finding action items…</> : <><Sparkles size={16} /> Extract action items <ArrowUpRight size={16} /></>}
            </button>
          </form>

          <div className="sidebar-bottom">
            <div className="tip-card">
              <div className="tip-icon"><CheckCheck size={16} /></div>
              <div><strong>Small steps, real progress</strong><span>Clear owners and dates keep good ideas moving.</span></div>
            </div>
            <span className="local-note"><span className="online-dot" /> Your workspace is private to this name</span>
          </div>
        </aside>

        <section className="tasks-panel">
          <div className="tasks-heading">
            <div>
              <span className="eyebrow">YOUR FOLLOW-THROUGH</span>
              <h2>Action items<span className="task-total">{counts.all}</span></h2>
            </div>
            <div className="progress-summary">
              <div className="progress-label"><span>Overall progress</span><strong>{progress}%</strong></div>
              <div className="progress-track"><span style={{ width: `${progress}%` }} /></div>
            </div>
          </div>

          <nav className="filter-tabs" aria-label="Filter tasks">
            {FILTERS.map((filter) => (
              <button
                key={filter.value}
                type="button"
                className={`filter-tab ${activeFilter === filter.value ? 'active' : ''}`}
                onClick={() => setActiveFilter(filter.value)}
              >
                {filter.label}<span className="filter-count">{counts[filter.value]}</span>
              </button>
            ))}
          </nav>

          {loadingTasks ? (
            <div className="loading-state"><LoaderCircle className="spin" size={20} /> Loading your action items…</div>
          ) : visibleTasks.length ? (
            <div className="task-list">
              {visibleTasks.map((task) => <TaskCard key={task.id} task={task} onUpdate={updateTask} />)}
            </div>
          ) : (
            <div className="empty-state">
              <div className="empty-icon">{activeFilter === 'completed' ? <CheckCheck size={22} /> : <ListTodo size={23} />}</div>
              <h3>{activeFilter === 'all' ? 'Your next steps start here' : `No ${FILTERS.find((filter) => filter.value === activeFilter)?.label.toLowerCase()} tasks`}</h3>
              <p>{activeFilter === 'all' ? 'Add your meeting notes and we’ll turn the decisions into a clear list of action items.' : 'Try another filter or update a task’s status.'}</p>
              {activeFilter === 'all' && <button className="empty-cta" type="button" onClick={() => document.getElementById('meeting-notes')?.focus()}><Plus size={16} /> Add meeting notes</button>}
            </div>
          )}

          <footer className="tasks-footer">
            <span><span className="footer-dot" /> Live task list</span>
            <span>Updated as you go <Check size={13} /></span>
          </footer>
        </section>
      </main>

      {(!user || nameInput) && (
        <NameDialog initialName={nameInput} onSave={(name) => { saveName(name); setNameInput(''); }} />
      )}
    </div>
  );
}
