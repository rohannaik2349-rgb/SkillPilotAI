import type { NavModule } from '../lib/navigation';
import { Clock } from 'lucide-react';

interface ModulePlaceholderProps {
  module: NavModule;
}

export function ModulePlaceholder({ module }: ModulePlaceholderProps) {
  const Icon = module.icon;

  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900/70">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
        <Icon className="h-6 w-6" />
      </div>
      <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
        <Clock className="h-3.5 w-3.5" />
        Scheduled for {module.phase}
      </div>
      <h1 className="mt-3 text-xl font-bold">{module.label}</h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{module.description}</p>
      <p className="mt-4 text-xs text-slate-500 dark:text-slate-500">
        This module is not yet connected to live backend services and will be enabled in{' '}
        {module.phase}.
      </p>
    </div>
  );
}
