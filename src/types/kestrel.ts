export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskCategory = 'personal' | 'engineering' | 'repair' | 'errand';

export interface TaskItem {
  id: string;
  title: string;
  notes?: string;
  priority: TaskPriority;
  category: TaskCategory;
  dueDate: string; // YYYY-MM-DD
  dueTime?: string; // HH:MM
  completed: boolean;
  createdAt: string;
}

export type EventCategory = 'focus' | 'meeting' | 'repair' | 'personal';

export interface ScheduleEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  category: EventCategory;
  location?: string;
  notes?: string;
}

export type CodeLanguage = 'typescript' | 'javascript' | 'python' | 'html' | 'sql' | 'bash';

export interface CodeSnippet {
  id: string;
  title: string;
  language: CodeLanguage;
  code: string;
  explanation?: string;
  updatedAt: string;
}

export interface RepairStep {
  stepNumber: number;
  title: string;
  instruction: string;
  estimatedMinutes: number;
  completed?: boolean;
}

export interface DiagnosticReport {
  id: string;
  capturedAt: string;
  prompt?: string;
  imageDataUrl: string;
  objectIdentified: string;
  issueDetected: string;
  severity: 'low' | 'medium' | 'high';
  confidenceSummary: string;
  safetyWarnings: string[];
  toolsAndParts: string[];
  fixSteps: RepairStep[];
  suggestedFollowUpTask: {
    title: string;
    priority: TaskPriority;
  };
}

export interface ToolActionLog {
  toolName: string;
  summary: string;
  status: 'applied' | 'error';
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  toolActions?: ToolActionLog[];
  error?: boolean;
}

export interface WorkspaceState {
  tasks: TaskItem[];
  events: ScheduleEvent[];
  snippets: CodeSnippet[];
  diagnostics: DiagnosticReport[];
}

export type ActiveTab = 'command' | 'tasks' | 'code' | 'repair' | 'schedule';
