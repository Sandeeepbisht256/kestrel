import { Camera, Menu, Plus, Sparkles } from 'lucide-react';
import type { ActiveTab } from '../types/kestrel.ts';

interface TopBarProps {
  activeTab: ActiveTab;
  onOpenMobileMenu: () => void;
  onQuickAction: () => void;
  briefingLoading?: boolean;
}

const TAB_TITLES: Record<ActiveTab, string> = {
  command: 'Command Desk',
  tasks: 'Tasks',
  code: 'Code Studio',
  repair: 'Visual Repair',
  schedule: 'Schedule',
};

const ACTION_LABELS: Record<ActiveTab, { label: string; icon: typeof Plus }> = {
  command: { label: 'Daily Briefing', icon: Sparkles },
  tasks: { label: 'New Task', icon: Plus },
  code: { label: 'New Snippet', icon: Plus },
  repair: { label: 'Open Camera', icon: Camera },
  schedule: { label: 'New Event', icon: Plus },
};

export function TopBar({
  activeTab,
  onOpenMobileMenu,
  onQuickAction,
  briefingLoading,
}: TopBarProps) {
  const action = ACTION_LABELS[activeTab];
  const ActionIcon = action.icon;

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141F] px-4 sm:px-6">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="text-slate-400 dark:text-slate-500 hidden sm:inline whitespace-nowrap">
            Kestrel
          </span>
          <span className="text-slate-300 dark:text-slate-700 hidden sm:inline" aria-hidden="true">
            /
          </span>
          <h1 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate">
            {TAB_TITLES[activeTab]}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onQuickAction}
          disabled={activeTab === 'command' && briefingLoading}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          <ActionIcon className="h-3.5 w-3.5 shrink-0" />
          <span>
            {activeTab === 'command' && briefingLoading ? 'Preparing...' : action.label}
          </span>
        </button>
      </div>
    </header>
  );
}
