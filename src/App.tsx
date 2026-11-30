import { useEffect, useState } from 'react';
import { CommandDeskView } from './components/CommandDeskView.tsx';
import { CodeStudioView } from './components/CodeStudioView.tsx';
import { ScheduleView } from './components/ScheduleView.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { TasksView } from './components/TasksView.tsx';
import { TopBar } from './components/TopBar.tsx';
import { VisualRepairView } from './components/VisualRepairView.tsx';
import type {
  ActiveTab,
  ChatMessage,
  CodeLanguage,
  CodeSnippet,
  DiagnosticReport,
  EventCategory,
  TaskCategory,
  TaskItem,
  TaskPriority,
  WorkspaceState,
} from './types/kestrel.ts';

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('command');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const saved = localStorage.getItem('kestrel-theme');
    return saved ? saved === 'dark' : true;
  });

  const [workspace, setWorkspace] = useState<WorkspaceState>({
    tasks: [],
    events: [],
    snippets: [],
    diagnostics: [],
  });
  const [loadingWorkspace, setLoadingWorkspace] = useState(true);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatSending, setChatSending] = useState(false);
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(false);

  const [taskComposerOpen, setTaskComposerOpen] = useState(false);
  const [eventComposerOpen, setEventComposerOpen] = useState(false);
  const [cameraAutoStartSignal, setCameraAutoStartSignal] = useState(0);

  const [codeDraft, setCodeDraft] = useState<{
    id?: string;
    title: string;
    language: CodeLanguage;
    code: string;
    explanation?: string;
  }>({
    title: 'Untitled Snippet',
    language: 'javascript',
    code: '',
    explanation: '',
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem('kestrel-theme', isDark ? 'dark' : 'light');
  }, [isDark]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/workspace');
        if (!res.ok) throw new Error('Failed to load workspace');
        const data = (await res.json()) as WorkspaceState;
        if (!cancelled) {
          setWorkspace(data);
          if (data.snippets.length > 0) {
            const first = data.snippets[0];
            setCodeDraft({
              id: first.id,
              title: first.title,
              language: first.language,
              code: first.code,
              explanation: first.explanation,
            });
          }
        }
      } catch (err) {
        if (!cancelled) {
          setWorkspaceError(err instanceof Error ? err.message : 'Unable to connect to workspace');
        }
      } finally {
        if (!cancelled) setLoadingWorkspace(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const speakIfEnabled = (text: string) => {
    if (!speakReplies || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const cleaned = text.replace(/```[\s\S]*?```/g, 'Code snippet provided.').replace(/[*#`]/g, '');
    const utterance = new SpeechSynthesisUtterance(cleaned);
    window.speechSynthesis.speak(utterance);
  };

  const handleSendMessage = async (text: string) => {
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    };
    const historyPayload = messages.map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, userMsg]);
    setChatSending(true);

    try {
      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, history: historyPayload }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Assistant request failed');
      }
      if (data.workspace) {
        setWorkspace(data.workspace);
      }
      const assistantMsg: ChatMessage = {
        id: `msg-${Date.now()}-a`,
        role: 'assistant',
        content: data.reply,
        timestamp: new Date().toISOString(),
        toolActions: data.toolActions,
      };
      setMessages((prev) => [...prev, assistantMsg]);
      speakIfEnabled(data.reply);
    } catch (err) {
      const errMsg: ChatMessage = {
        id: `msg-${Date.now()}-e`,
        role: 'assistant',
        content: err instanceof Error ? err.message : 'Failed to communicate with Kestrel.',
        timestamp: new Date().toISOString(),
        error: true,
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      setChatSending(false);
    }
  };

  const handleGenerateBriefing = async () => {
    if (briefingLoading) return;
    setBriefingLoading(true);
    try {
      const res = await fetch('/api/assistant/briefing', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Briefing failed');
      const briefingMsg: ChatMessage = {
        id: `msg-${Date.now()}-b`,
        role: 'assistant',
        content: data.briefing,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, briefingMsg]);
      speakIfEnabled(data.briefing);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-${Date.now()}-be`,
          role: 'assistant',
          content: err instanceof Error ? err.message : 'Unable to generate daily briefing.',
          timestamp: new Date().toISOString(),
          error: true,
        },
      ]);
    } finally {
      setBriefingLoading(false);
    }
  };

  const handleCreateTask = async (input: {
    title: string;
    notes?: string;
    priority: TaskPriority;
    category: TaskCategory;
    dueDate: string;
    dueTime?: string;
  }) => {
    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to create task');
    setWorkspace(data.workspace);
  };

  const handleToggleTask = async (task: TaskItem) => {
    const res = await fetch(`/api/tasks/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ completed: !task.completed }),
    });
    const data = await res.json();
    if (res.ok && data.workspace) setWorkspace(data.workspace);
  };

  const handleUpdateTaskPriority = async (task: TaskItem, priority: TaskPriority) => {
    const res = await fetch(`/api/tasks/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ priority }),
    });
    const data = await res.json();
    if (res.ok && data.workspace) setWorkspace(data.workspace);
  };

  const handleDeleteTask = async (id: string) => {
    const res = await fetch(`/api/tasks/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok && data.workspace) setWorkspace(data.workspace);
  };

  const handleCreateEvent = async (input: {
    title: string;
    date: string;
    startTime: string;
    endTime: string;
    category: EventCategory;
    location?: string;
    notes?: string;
  }) => {
    const res = await fetch('/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to create event');
    setWorkspace(data.workspace);
  };

  const handleDeleteEvent = async (id: string) => {
    const res = await fetch(`/api/events/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok && data.workspace) setWorkspace(data.workspace);
  };

  const handleSmartSchedule = async (instruction: string): Promise<string> => {
    const res = await fetch('/api/assistant/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: `Schedule request from Calendar view: ${instruction}`,
        history: [],
      }),
    });
    const data = await res.json();
    if (!res.ok) return data.error || 'Could not process schedule request.';
    if (data.workspace) setWorkspace(data.workspace);
    return data.reply;
  };

  const handleSaveSnippet = async (input: {
    id?: string;
    title: string;
    language: CodeLanguage;
    code: string;
    explanation?: string;
  }): Promise<CodeSnippet> => {
    const res = await fetch('/api/snippets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save snippet');
    setWorkspace(data.workspace);
    return data.snippet;
  };

  const handleDeleteSnippet = async (id: string) => {
    const res = await fetch(`/api/snippets/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok && data.workspace) {
      setWorkspace(data.workspace);
      if (codeDraft.id === id) {
        setCodeDraft({
          title: 'Untitled Snippet',
          language: 'javascript',
          code: '',
          explanation: '',
        });
      }
    }
  };

  const handleDiagnoseSuccess = (report: DiagnosticReport) => {
    setWorkspace((prev) => ({
      ...prev,
      diagnostics: [report, ...prev.diagnostics.filter((d) => d.id !== report.id)].slice(0, 12),
    }));
  };

  const handleToggleDiagnosticStep = async (reportId: string, stepNumber: number) => {
    const res = await fetch(`/api/diagnostics/${reportId}/steps/${stepNumber}`, {
      method: 'PATCH',
    });
    const data = await res.json();
    if (res.ok && data.workspace) setWorkspace(data.workspace);
  };

  const handleDeleteDiagnostic = async (id: string) => {
    const res = await fetch(`/api/diagnostics/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok && data.workspace) setWorkspace(data.workspace);
  };

  const handleAddFixTasks = async (report: DiagnosticReport) => {
    await handleCreateTask({
      title: report.suggestedFollowUpTask.title,
      notes: `${report.objectIdentified}: ${report.issueDetected}. Tools: ${
        report.toolsAndParts.join(', ') || 'Standard tools'
      }`,
      priority: report.suggestedFollowUpTask.priority,
      category: 'repair',
      dueDate: getTodayIso(),
    });
  };

  const handleScheduleRepair = async (report: DiagnosticReport) => {
    const totalMinutes = Math.max(
      30,
      report.fixSteps.reduce((acc, s) => acc + (s.estimatedMinutes || 10), 0)
    );
    const startHour = Math.min(20, new Date().getHours() + 1);
    const endDate = new Date();
    endDate.setHours(startHour, totalMinutes, 0, 0);
    const startTime = `${String(startHour).padStart(2, '0')}:00`;
    const endTime = `${String(endDate.getHours()).padStart(2, '0')}:${String(
      endDate.getMinutes()
    ).padStart(2, '0')}`;

    await handleCreateEvent({
      title: `Repair: ${report.objectIdentified}`,
      date: getTodayIso(),
      startTime,
      endTime,
      category: 'repair',
      location: 'Workbench',
      notes: report.issueDetected,
    });
  };

  const handleTopBarQuickAction = () => {
    if (activeTab === 'command') {
      handleGenerateBriefing();
    } else if (activeTab === 'tasks') {
      setTaskComposerOpen(true);
    } else if (activeTab === 'code') {
      setCodeDraft({
        title: 'Untitled Snippet',
        language: 'javascript',
        code: '',
        explanation: '',
      });
    } else if (activeTab === 'repair') {
      setCameraAutoStartSignal((n) => n + 1);
    } else if (activeTab === 'schedule') {
      setEventComposerOpen(true);
    }
  };

  const today = getTodayIso();
  const openTaskCount = workspace.tasks.filter((t) => !t.completed).length;
  const todayEventCount = workspace.events.filter((e) => e.date === today).length;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        openTaskCount={openTaskCount}
        todayEventCount={todayEventCount}
        snippetCount={workspace.snippets.length}
        diagnosticCount={workspace.diagnostics.length}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex flex-1 flex-col min-w-0 h-full overflow-hidden">
        <TopBar
          activeTab={activeTab}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onQuickAction={handleTopBarQuickAction}
          briefingLoading={briefingLoading}
        />

        <main className="flex-1 min-h-0 overflow-hidden">
          {loadingWorkspace ? (
            <div className="p-6 space-y-4 max-w-4xl mx-auto">
              <div className="h-10 rounded-lg bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
              <div className="h-32 rounded-lg bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
              <div className="h-48 rounded-lg bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
            </div>
          ) : workspaceError ? (
            <div className="p-8 text-center text-sm text-red-600 dark:text-red-400">
              {workspaceError}
            </div>
          ) : activeTab === 'command' ? (
            <CommandDeskView
              messages={messages}
              sending={chatSending}
              onSendMessage={handleSendMessage}
              tasks={workspace.tasks}
              events={workspace.events}
              onToggleTask={handleToggleTask}
              onNavigate={setActiveTab}
              onOpenCodeInStudio={(code, language) => {
                setCodeDraft({
                  title: 'Chat Generated Code',
                  language,
                  code,
                  explanation: 'Imported from Command Desk conversation.',
                });
                setActiveTab('code');
              }}
              speakReplies={speakReplies}
              onToggleSpeakReplies={() => setSpeakReplies((s) => !s)}
            />
          ) : activeTab === 'tasks' ? (
            <TasksView
              tasks={workspace.tasks}
              onCreateTask={handleCreateTask}
              onToggleTask={handleToggleTask}
              onUpdatePriority={handleUpdateTaskPriority}
              onDeleteTask={handleDeleteTask}
              composerOpen={taskComposerOpen}
              onSetComposerOpen={setTaskComposerOpen}
            />
          ) : activeTab === 'code' ? (
            <CodeStudioView
              snippets={workspace.snippets}
              activeDraft={codeDraft}
              onChangeDraft={setCodeDraft}
              onSaveSnippet={handleSaveSnippet}
              onDeleteSnippet={handleDeleteSnippet}
            />
          ) : activeTab === 'repair' ? (
            <VisualRepairView
              diagnostics={workspace.diagnostics}
              onDiagnoseSuccess={handleDiagnoseSuccess}
              onToggleStep={handleToggleDiagnosticStep}
              onDeleteDiagnostic={handleDeleteDiagnostic}
              onAddFixTasks={handleAddFixTasks}
              onScheduleRepair={handleScheduleRepair}
              autoStartSignal={cameraAutoStartSignal}
            />
          ) : (
            <ScheduleView
              events={workspace.events}
              onCreateEvent={handleCreateEvent}
              onDeleteEvent={handleDeleteEvent}
              onSmartSchedule={handleSmartSchedule}
              composerOpen={eventComposerOpen}
              onSetComposerOpen={setEventComposerOpen}
            />
          )}
        </main>
      </div>
    </div>
  );
}
