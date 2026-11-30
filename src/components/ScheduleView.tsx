import React, { useMemo, useState } from 'react';
import { AlertTriangle, Clock, MapPin, Plus, Sparkles, Trash2, X } from 'lucide-react';
import type { EventCategory, ScheduleEvent } from '../types/kestrel.ts';

interface ScheduleViewProps {
  events: ScheduleEvent[];
  onCreateEvent: (input: {
    title: string;
    date: string;
    startTime: string;
    endTime: string;
    category: EventCategory;
    location?: string;
    notes?: string;
  }) => Promise<void>;
  onDeleteEvent: (id: string) => Promise<void>;
  onSmartSchedule: (instruction: string) => Promise<string>;
  composerOpen: boolean;
  onSetComposerOpen: (open: boolean) => void;
}

function formatDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function hasOverlap(a: ScheduleEvent, b: ScheduleEvent): boolean {
  if (a.id === b.id || a.date !== b.date) return false;
  return a.startTime < b.endTime && b.startTime < a.endTime;
}

export function ScheduleView({
  events,
  onCreateEvent,
  onDeleteEvent,
  onSmartSchedule,
  composerOpen,
  onSetComposerOpen,
}: ScheduleViewProps) {
  const days = useMemo(() => {
    const list: Array<{ iso: string; dayName: string; dayNum: string }> = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date();
      d.setDate(d.getDate() + i);
      list.push({
        iso: formatDate(d),
        dayName: i === 0 ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short' }),
        dayNum: String(d.getDate()).padStart(2, '0'),
      });
    }
    return list;
  }, []);

  const [selectedDate, setSelectedDate] = useState(days[0].iso);
  const [aiCommand, setAiCommand] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [date, setDate] = useState(days[0].iso);
  const [startTime, setStartTime] = useState('15:00');
  const [endTime, setEndTime] = useState('16:00');
  const [category, setCategory] = useState<EventCategory>('focus');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const dayEvents = useMemo(() => {
    return events
      .filter((e) => e.date === selectedDate)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [events, selectedDate]);

  const conflictIds = useMemo(() => {
    const ids = new Set<string>();
    for (let i = 0; i < dayEvents.length; i++) {
      for (let j = i + 1; j < dayEvents.length; j++) {
        if (hasOverlap(dayEvents[i], dayEvents[j])) {
          ids.add(dayEvents[i].id);
          ids.add(dayEvents[j].id);
        }
      }
    }
    return ids;
  }, [dayEvents]);

  const handleManualCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onCreateEvent({
        title: title.trim(),
        date: date || selectedDate,
        startTime,
        endTime,
        category,
        location: location.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      setSelectedDate(date || selectedDate);
      setTitle('');
      setLocation('');
      setNotes('');
      onSetComposerOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAiScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiCommand.trim() || aiLoading) return;
    setAiLoading(true);
    setAiResult(null);
    try {
      const reply = await onSmartSchedule(aiCommand.trim());
      setAiResult(reply);
      setAiCommand('');
    } finally {
      setAiLoading(false);
    }
  };

  const categoryLabels: Record<EventCategory, string> = {
    focus: 'Deep Work',
    meeting: 'Meeting',
    repair: 'Repair',
    personal: 'Personal',
  };

  return (
    <div className="h-full overflow-y-auto p-5 sm:p-6">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Natural Language AI Scheduler */}
        <form
          onSubmit={handleAiScheduleSubmit}
          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-3"
        >
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={aiCommand}
              onChange={(e) => setAiCommand(e.target.value)}
              placeholder={`Ask Kestrel to schedule (e.g. "Book 45 min on ${days[1].iso} at 14:00 for circuit solder repair")`}
              className="h-10 flex-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] px-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!aiCommand.trim() || aiLoading}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{aiLoading ? 'Scheduling...' : 'Smart Schedule'}</span>
            </button>
          </div>
          {aiResult && (
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{aiResult}</p>
          )}
        </form>

        {/* Manual Event Form */}
        {composerOpen && (
          <form
            onSubmit={handleManualCreate}
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Add Calendar Event
              </h2>
              <button
                type="button"
                onClick={() => onSetComposerOpen(false)}
                aria-label="Close event form"
                className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Event Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Architecture Review"
                  className="h-10 w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Date
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm font-mono text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    Start
                  </label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="h-10 w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm font-mono text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    End
                  </label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="h-10 w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm font-mono text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as EventCategory)}
                  className="h-10 w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                >
                  <option value="focus">Deep Work</option>
                  <option value="meeting">Meeting</option>
                  <option value="repair">Repair</option>
                  <option value="personal">Personal</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Location (optional)
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Home Office, Video Call, Workbench"
                  className="h-10 w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => onSetComposerOpen(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !title.trim()}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                {submitting ? 'Saving...' : 'Save Event'}
              </button>
            </div>
          </form>
        )}

        {/* 7-Day Selector Strip */}
        <div className="grid grid-cols-7 gap-2">
          {days.map((d) => {
            const count = events.filter((e) => e.date === d.iso).length;
            const active = selectedDate === d.iso;
            return (
              <button
                key={d.iso}
                type="button"
                onClick={() => {
                  setSelectedDate(d.iso);
                  setDate(d.iso);
                }}
                className={`rounded-lg border p-2.5 text-center transition-colors cursor-pointer ${
                  active
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div
                  className={`text-xs ${
                    active ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {d.dayName}
                </div>
                <div className="mt-0.5 font-display text-base font-semibold tabular-nums">
                  {d.dayNum}
                </div>
                <div
                  className={`mt-0.5 font-mono text-[11px] tabular-nums ${
                    active ? 'text-blue-100' : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {count} {count === 1 ? 'evt' : 'evts'}
                </div>
              </button>
            );
          })}
        </div>

        {/* Conflict Warning */}
        {conflictIds.size > 0 && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-300 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Schedule overlap detected on {selectedDate}. Review conflicting time blocks below.</span>
          </div>
        )}

        {/* Day Agenda */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Agenda for <span className="font-mono tabular-nums">{selectedDate}</span>
            </h3>
            {!composerOpen && (
              <button
                type="button"
                onClick={() => onSetComposerOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Event</span>
              </button>
            )}
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
            {dayEvents.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No events scheduled for {selectedDate}.
                </p>
                <button
                  type="button"
                  onClick={() => onSetComposerOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Schedule Block</span>
                </button>
              </div>
            ) : (
              dayEvents.map((evt) => {
                const isConflict = conflictIds.has(evt.id);
                return (
                  <div
                    key={evt.id}
                    className="flex items-start justify-between gap-4 px-5 py-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <div className="flex items-start gap-5 min-w-0 flex-1">
                      <div className="w-28 shrink-0 font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums pt-0.5">
                        <div className="flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          <span>
                            {evt.startTime}–{evt.endTime}
                          </span>
                        </div>
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-white">
                            {evt.title}
                          </span>
                          {isConflict && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400">
                              <AlertTriangle className="h-3 w-3" />
                              Overlap
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span>{categoryLabels[evt.category]}</span>
                          {evt.location && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3" />
                                {evt.location}
                              </span>
                            </>
                          )}
                        </div>
                        {evt.notes && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                            {evt.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteEvent(evt.id)}
                      aria-label={`Delete ${evt.title}`}
                      className="rounded p-1.5 text-slate-400 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
