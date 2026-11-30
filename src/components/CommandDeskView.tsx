import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Camera,
  CheckCircle2,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  AlertCircle,
} from 'lucide-react';
import type {
  ActiveTab,
  ChatMessage,
  CodeLanguage,
  ScheduleEvent,
  TaskItem,
} from '../types/kestrel.ts';
import { MarkdownContent } from './MarkdownContent.tsx';

interface CommandDeskViewProps {
  messages: ChatMessage[];
  sending: boolean;
  onSendMessage: (text: string) => Promise<void>;
  tasks: TaskItem[];
  events: ScheduleEvent[];
  onToggleTask: (task: TaskItem) => Promise<void>;
  onNavigate: (tab: ActiveTab) => void;
  onOpenCodeInStudio: (code: string, language: CodeLanguage) => void;
  speakReplies: boolean;
  onToggleSpeakReplies: () => void;
}

const QUICK_PROMPTS = [
  'Add a high-priority task to inspect my bike brakes tonight at 6pm',
  'Schedule a 90-minute focus block tomorrow morning at 09:00',
  'Write a TypeScript debounce hook and save it to Code Studio',
  'Summarize my open priorities and next scheduled block',
];

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function CommandDeskView({
  messages,
  sending,
  onSendMessage,
  tasks,
  events,
  onToggleTask,
  onNavigate,
  onOpenCodeInStudio,
  speakReplies,
  onToggleSpeakReplies,
}: CommandDeskViewProps) {
  const [input, setInput] = useState('');
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending]);

  const today = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  })();

  const openTasks = tasks.filter((t) => !t.completed).slice(0, 5);
  const upcomingEvents = events.filter((e) => e.date >= today).slice(0, 4);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;
    setInput('');
    await onSendMessage(trimmed);
  };

  const toggleVoiceInput = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    const recognition = new SpeechRec();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
    );

  return (
    <div className="grid h-full grid-cols-1 xl:grid-cols-12 overflow-hidden">
      {/* Main Conversational Desk */}
      <section className="flex flex-col xl:col-span-8 h-full min-h-0 border-b xl:border-b-0 xl:border-r border-slate-200 dark:border-slate-800">
        {/* Sub-toolbar */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-3 bg-slate-50/70 dark:bg-[#0B0F17]/60">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Unified assistant · Tasks, Code, Visual Diagnostics & Schedule
          </div>
          <button
            type="button"
            onClick={onToggleSpeakReplies}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              speakReplies
                ? 'bg-blue-600/15 text-blue-600 dark:text-blue-400'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800'
            }`}
          >
            {speakReplies ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            <span>{speakReplies ? 'Voice Output On' : 'Voice Output Off'}</span>
          </button>
        </div>

        {/* Messages Feed */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-6 space-y-6">
          {messages.length === 0 ? (
            <div className="mx-auto max-w-2xl py-8 space-y-6">
              <div className="space-y-2">
                <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance">
                  Ready to manage your tasks, schedule, and code.
                </h2>
                <p className="text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
                  Ask Kestrel in plain English to create tasks, book focus blocks, write and save
                  code snippets, or jump to Visual Repair to inspect hardware with your camera.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => onSendMessage(prompt)}
                    className="group flex items-start justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 text-left text-sm text-slate-700 dark:text-slate-200 hover:border-blue-500/60 dark:hover:border-blue-500/60 transition-colors cursor-pointer"
                  >
                    <span className="leading-snug">{prompt}</span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-blue-500 transition-colors mt-0.5" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div className="mb-1.5 flex items-center gap-2 text-xs text-slate-400 dark:text-slate-500">
                    <span className="font-medium text-slate-600 dark:text-slate-300">
                      {msg.role === 'user' ? 'You' : 'Kestrel'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {new Date(msg.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>

                  <div
                    className={`max-w-full rounded-lg px-4 py-3 ${
                      msg.role === 'user'
                        ? 'bg-blue-600 text-white max-w-[85%]'
                        : msg.error
                        ? 'border border-red-300 dark:border-red-900/70 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-200 w-full'
                        : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] w-full'
                    }`}
                  >
                    {msg.role === 'user' ? (
                      <p className="text-[15px] leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                    ) : msg.error ? (
                      <div className="flex items-start gap-2.5 text-sm">
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>{msg.content}</span>
                      </div>
                    ) : (
                      <MarkdownContent content={msg.content} onOpenCode={onOpenCodeInStudio} />
                    )}

                    {msg.toolActions && msg.toolActions.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                        {msg.toolActions.map((act, idx) => (
                          <div
                            key={idx}
                            className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300"
                          >
                            <CheckCircle2
                              className={`h-3.5 w-3.5 shrink-0 ${
                                act.status === 'applied' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'
                              }`}
                            />
                            <span className="font-medium">{act.toolName}</span>
                            <span aria-hidden="true" className="text-slate-400">
                              ·
                            </span>
                            <span className="truncate">{act.summary}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {sending && (
                <div className="flex flex-col items-start">
                  <div className="mb-1.5 text-xs font-medium text-slate-500">Kestrel</div>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-4 py-3 text-sm text-slate-500 dark:text-slate-400">
                    Thinking and checking workspace...
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141F] p-4"
        >
          <div className="mx-auto flex max-w-3xl items-center gap-2">
            {speechSupported && (
              <button
                type="button"
                onClick={toggleVoiceInput}
                title={listening ? 'Stop voice input' : 'Speak command'}
                aria-label={listening ? 'Stop voice input' : 'Speak command'}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                  listening
                    ? 'border-red-500 bg-red-500/10 text-red-500'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
            )}
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                listening
                  ? 'Listening for voice command...'
                  : 'Ask Kestrel to add tasks, schedule events, or write code...'
              }
              className="h-10 flex-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] px-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || sending}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Send</span>
            </button>
          </div>
        </form>
      </section>

      {/* Right Summary Rail */}
      <aside className="xl:col-span-4 overflow-y-auto bg-slate-50/50 dark:bg-[#0B0F17] p-5 space-y-6">
        {/* Visual Repair Quick Launch */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Camera Visual Repair
            </h3>
            <Camera className="h-4 w-4 text-slate-400" />
          </div>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Point your webcam or upload a photo of hardware, wiring, appliances, or leaks to get
            step-by-step repair diagnostics.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('repair')}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            Launch Camera Inspector
          </button>
        </div>

        {/* Upcoming Schedule Snapshot */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Upcoming Schedule
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('schedule')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
            >
              View Calendar
            </button>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
            {upcomingEvents.length === 0 ? (
              <div className="p-4 text-xs text-slate-500">No upcoming events scheduled.</div>
            ) : (
              upcomingEvents.map((evt) => (
                <div key={evt.id} className="p-3.5 space-y-1">
                  <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {evt.title}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    <Calendar className="h-3 w-3 shrink-0" />
                    <span>{evt.date === today ? 'Today' : evt.date}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {evt.startTime}–{evt.endTime}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Priority Tasks Snapshot */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Open Priorities
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
            >
              All Tasks
            </button>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
            {openTasks.length === 0 ? (
              <div className="p-4 text-xs text-slate-500">All tasks completed.</div>
            ) : (
              openTasks.map((task) => (
                <label
                  key={task.id}
                  className="flex items-start gap-3 p-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={task.completed}
                    onChange={() => onToggleTask(task)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-sm font-medium text-slate-900 dark:text-white leading-snug">
                      {task.title}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span
                        className={
                          task.priority === 'high'
                            ? 'text-amber-600 dark:text-amber-400 font-medium'
                            : ''
                        }
                      >
                        {task.priority === 'high'
                          ? 'High priority'
                          : task.priority === 'medium'
                          ? 'Medium'
                          : 'Low'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{task.dueDate}</span>
                    </div>
                  </div>
                </label>
              ))
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
