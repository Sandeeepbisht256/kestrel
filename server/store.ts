import fs from 'fs';
import path from 'path';
import type {
  CodeLanguage,
  CodeSnippet,
  DiagnosticReport,
  EventCategory,
  ScheduleEvent,
  TaskCategory,
  TaskItem,
  TaskPriority,
  WorkspaceState,
} from '../src/types/kestrel.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'kestrel-workspace.json');

function formatDateOffset(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function createInitialWorkspace(): WorkspaceState {
  const today = formatDateOffset(0);
  const tomorrow = formatDateOffset(1);
  const nowIso = new Date().toISOString();

  return {
    tasks: [
      {
        id: 'tsk-1',
        title: 'Inspect kitchen faucet aerator for low water pressure',
        notes: 'Check gasket wear and mineral buildup using Visual Repair camera.',
        priority: 'high',
        category: 'repair',
        dueDate: today,
        dueTime: '17:30',
        completed: false,
        createdAt: nowIso,
      },
      {
        id: 'tsk-2',
        title: 'Refactor API rate limiter middleware to sliding window',
        notes: 'Add unit tests covering burst edge cases.',
        priority: 'high',
        category: 'engineering',
        dueDate: today,
        dueTime: '14:00',
        completed: false,
        createdAt: nowIso,
      },
      {
        id: 'tsk-3',
        title: 'Order replacement USB-C braided cable and thermal paste',
        priority: 'medium',
        category: 'errand',
        dueDate: tomorrow,
        completed: false,
        createdAt: nowIso,
      },
      {
        id: 'tsk-4',
        title: 'Review quarterly budget spreadsheet and tax deductions',
        priority: 'low',
        category: 'personal',
        dueDate: tomorrow,
        completed: true,
        createdAt: nowIso,
      },
    ],
    events: [
      {
        id: 'evt-1',
        title: 'Morning Engineering Deep Work',
        date: today,
        startTime: '09:00',
        endTime: '11:00',
        category: 'focus',
        location: 'Home Office',
        notes: 'Core API refactor & test suite.',
      },
      {
        id: 'evt-2',
        title: 'Architecture Sync with Product Team',
        date: today,
        startTime: '13:30',
        endTime: '14:15',
        category: 'meeting',
        location: 'Video Call',
      },
      {
        id: 'evt-3',
        title: 'Hardware Bench: Desk Lamp Dimmer Fix',
        date: today,
        startTime: '18:00',
        endTime: '18:45',
        category: 'repair',
        location: 'Workbench',
      },
      {
        id: 'evt-4',
        title: 'Sprint Planning & Weekly Review',
        date: tomorrow,
        startTime: '10:00',
        endTime: '11:00',
        category: 'meeting',
        location: 'Video Call',
      },
    ],
    snippets: [
      {
        id: 'snp-1',
        title: 'Retry with Exponential Backoff',
        language: 'javascript',
        explanation:
          'Utility function that retries async operations with jittered exponential backoff.',
        code: `async function retryWithBackoff(fn, maxRetries = 3, baseDelayMs = 200) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (attempt === maxRetries) throw error;
      const jitter = Math.random() * 50;
      const delay = baseDelayMs * Math.pow(2, attempt) + jitter;
      console.log(\`Attempt \${attempt + 1} failed. Retrying in \${Math.round(delay)}ms...\`);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

// Quick runnable test
let count = 0;
retryWithBackoff(async () => {
  count++;
  if (count < 3) throw new Error('Transient network timeout');
  return { ok: true, attempts: count };
}).then((res) => console.log('Result:', res));`,
        updatedAt: nowIso,
      },
      {
        id: 'snp-2',
        title: 'Interactive Pomodoro Focus Widget',
        language: 'html',
        explanation: 'Self-contained HTML/CSS/JS 25-minute focus timer ready to preview.',
        code: `<!doctype html>
<html>
<head>
<style>
  body { font-family: system-ui, sans-serif; background: #0f172a; color: #f8fafc; display: grid; place-items: center; height: 100vh; margin: 0; }
  .card { border: 1px solid #334155; background: #1e293b; padding: 28px 36px; border-radius: 12px; text-align: center; }
  .time { font-size: 48px; font-weight: 700; font-variant-numeric: tabular-nums; margin: 12px 0 20px; letter-spacing: -0.02em; }
  button { background: #2563eb; color: white; border: none; padding: 10px 18px; border-radius: 8px; font-weight: 600; cursor: pointer; margin: 0 4px; }
  button.secondary { background: #334155; }
</style>
</head>
<body>
  <div class="card">
    <div style="font-size: 13px; color: #94a3b8;">Focus Timer</div>
    <div class="time" id="display">25:00</div>
    <div>
      <button onclick="toggle()" id="btn">Start</button>
      <button class="secondary" onclick="reset()">Reset</button>
    </div>
  </div>
  <script>
    let seconds = 25 * 60, timer = null;
    function render() {
      const m = String(Math.floor(seconds / 60)).padStart(2, '0');
      const s = String(seconds % 60).padStart(2, '0');
      document.getElementById('display').textContent = m + ':' + s;
    }
    function toggle() {
      if (timer) { clearInterval(timer); timer = null; document.getElementById('btn').textContent = 'Start'; return; }
      document.getElementById('btn').textContent = 'Pause';
      timer = setInterval(() => { if (seconds > 0) { seconds--; render(); } }, 1000);
    }
    function reset() { clearInterval(timer); timer = null; seconds = 25 * 60; document.getElementById('btn').textContent = 'Start'; render(); }
  </script>
</body>
</html>`,
        updatedAt: nowIso,
      },
    ],
    diagnostics: [],
  };
}

let memoryFallback: WorkspaceState | null = null;

function ensureLoaded(): WorkspaceState {
  if (memoryFallback) return memoryFallback;

  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as WorkspaceState;
      memoryFallback = {
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        events: Array.isArray(parsed.events) ? parsed.events : [],
        snippets: Array.isArray(parsed.snippets) ? parsed.snippets : [],
        diagnostics: Array.isArray(parsed.diagnostics) ? parsed.diagnostics : [],
      };
      return memoryFallback;
    }
    const seeded = createInitialWorkspace();
    fs.writeFileSync(DATA_FILE, JSON.stringify(seeded, null, 2), 'utf-8');
    memoryFallback = seeded;
    return memoryFallback;
  } catch {
    memoryFallback = createInitialWorkspace();
    return memoryFallback;
  }
}

function persist(state: WorkspaceState): void {
  memoryFallback = state;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), 'utf-8');
  } catch {
    // Continue operating with in-memory state if filesystem is read-only
  }
}

export function getWorkspace(): WorkspaceState {
  return ensureLoaded();
}

export function addTask(input: {
  title: string;
  notes?: string;
  priority?: TaskPriority;
  category?: TaskCategory;
  dueDate?: string;
  dueTime?: string;
}): TaskItem {
  const state = ensureLoaded();
  const task: TaskItem = {
    id: `tsk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: input.title.trim(),
    notes: input.notes?.trim() || undefined,
    priority: input.priority || 'medium',
    category: input.category || 'personal',
    dueDate: input.dueDate || formatDateOffset(0),
    dueTime: input.dueTime || undefined,
    completed: false,
    createdAt: new Date().toISOString(),
  };
  state.tasks = [task, ...state.tasks];
  persist(state);
  return task;
}

export function updateTask(
  id: string,
  patch: Partial<Omit<TaskItem, 'id' | 'createdAt'>>
): TaskItem | null {
  const state = ensureLoaded();
  const idx = state.tasks.findIndex((t) => t.id === id);
  if (idx === -1) return null;
  state.tasks[idx] = { ...state.tasks[idx], ...patch };
  persist(state);
  return state.tasks[idx];
}

export function deleteTask(id: string): boolean {
  const state = ensureLoaded();
  const prevLen = state.tasks.length;
  state.tasks = state.tasks.filter((t) => t.id !== id);
  if (state.tasks.length === prevLen) return false;
  persist(state);
  return true;
}

export function addEvent(input: {
  title: string;
  date?: string;
  startTime: string;
  endTime: string;
  category?: EventCategory;
  location?: string;
  notes?: string;
}): ScheduleEvent {
  const state = ensureLoaded();
  const evt: ScheduleEvent = {
    id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: input.title.trim(),
    date: input.date || formatDateOffset(0),
    startTime: input.startTime,
    endTime: input.endTime,
    category: input.category || 'focus',
    location: input.location?.trim() || undefined,
    notes: input.notes?.trim() || undefined,
  };
  state.events = [...state.events, evt].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.startTime.localeCompare(b.startTime);
  });
  persist(state);
  return evt;
}

export function updateEvent(
  id: string,
  patch: Partial<Omit<ScheduleEvent, 'id'>>
): ScheduleEvent | null {
  const state = ensureLoaded();
  const idx = state.events.findIndex((e) => e.id === id);
  if (idx === -1) return null;
  state.events[idx] = { ...state.events[idx], ...patch };
  state.events.sort((a, b) =>
    a.date !== b.date ? a.date.localeCompare(b.date) : a.startTime.localeCompare(b.startTime)
  );
  persist(state);
  return state.events[idx];
}

export function deleteEvent(id: string): boolean {
  const state = ensureLoaded();
  const prevLen = state.events.length;
  state.events = state.events.filter((e) => e.id !== id);
  if (state.events.length === prevLen) return false;
  persist(state);
  return true;
}

export function saveSnippet(input: {
  id?: string;
  title: string;
  language: CodeLanguage;
  code: string;
  explanation?: string;
}): CodeSnippet {
  const state = ensureLoaded();
  const nowIso = new Date().toISOString();
  if (input.id) {
    const idx = state.snippets.findIndex((s) => s.id === input.id);
    if (idx !== -1) {
      state.snippets[idx] = {
        ...state.snippets[idx],
        title: input.title.trim(),
        language: input.language,
        code: input.code,
        explanation: input.explanation,
        updatedAt: nowIso,
      };
      persist(state);
      return state.snippets[idx];
    }
  }
  const snippet: CodeSnippet = {
    id: `snp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: input.title.trim(),
    language: input.language,
    code: input.code,
    explanation: input.explanation,
    updatedAt: nowIso,
  };
  state.snippets = [snippet, ...state.snippets];
  persist(state);
  return snippet;
}

export function deleteSnippet(id: string): boolean {
  const state = ensureLoaded();
  const prevLen = state.snippets.length;
  state.snippets = state.snippets.filter((s) => s.id !== id);
  if (state.snippets.length === prevLen) return false;
  persist(state);
  return true;
}

export function saveDiagnostic(report: DiagnosticReport): DiagnosticReport {
  const state = ensureLoaded();
  // Keep latest 12 diagnostics to keep JSON store fast and lean
  state.diagnostics = [report, ...state.diagnostics].slice(0, 12);
  persist(state);
  return report;
}

export function toggleDiagnosticStep(reportId: string, stepNumber: number): DiagnosticReport | null {
  const state = ensureLoaded();
  const report = state.diagnostics.find((d) => d.id === reportId);
  if (!report) return null;
  report.fixSteps = report.fixSteps.map((s) =>
    s.stepNumber === stepNumber ? { ...s, completed: !s.completed } : s
  );
  persist(state);
  return report;
}

export function deleteDiagnostic(id: string): boolean {
  const state = ensureLoaded();
  const prevLen = state.diagnostics.length;
  state.diagnostics = state.diagnostics.filter((d) => d.id !== id);
  if (state.diagnostics.length === prevLen) return false;
  persist(state);
  return true;
}
