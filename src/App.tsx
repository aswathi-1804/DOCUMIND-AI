import { useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  Brain,
  FlaskConical,
  GitBranch,
  History,
  LayoutDashboard,
  Menu,
  Moon,
  Play,
  Settings,
  Sun,
  Workflow,
  Wrench,
  X,
} from 'lucide-react';
import { DocuMindLogo } from './components/DocuMindLogo';
import { AgentWorkspacePage } from './pages/AgentWorkspacePage';
import { AutomationStudioPage } from './pages/AutomationStudioPage';
import { DashboardPage } from './pages/DashboardPage';
import { EvaluationCenterPage } from './pages/EvaluationCenterPage';
import { ExecutionMonitorPage } from './pages/ExecutionMonitorPage';
import { MemoryCenterPage } from './pages/MemoryCenterPage';
import { SettingsPage } from './pages/SettingsPage';
import { TaskHistoryPage } from './pages/TaskHistoryPage';
import { TaskPlannerPage } from './pages/TaskPlannerPage';
import { ToolExplorerPage } from './pages/ToolExplorerPage';
import type { NavModule } from './types';

const NAV_ITEMS: Array<{ id: NavModule; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'workspace', label: 'Agent Workspace', icon: Bot },
  { id: 'planner', label: 'Task Planner', icon: GitBranch },
  { id: 'tools', label: 'Tool Explorer', icon: Wrench },
  { id: 'monitor', label: 'Execution Monitor', icon: Activity },
  { id: 'memory', label: 'Memory Center', icon: Brain },
  { id: 'history', label: 'Task History', icon: History },
  { id: 'automation', label: 'Automation Studio', icon: Workflow },
  { id: 'evaluation', label: 'Evaluation Center', icon: FlaskConical },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [activeNav, setActiveNav] = useState<NavModule>('dashboard');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('documind_theme') === 'light' ? 'light' : 'dark';
    }
    return 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('documind_theme', theme);
  }, [theme]);

  const activeItem = NAV_ITEMS.find((n) => n.id === activeNav) || NAV_ITEMS[0];

  const handleNavigate = (mod: NavModule) => {
    setActiveNav(mod);
    setSidebarOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Responsive Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <DocuMindLogo className="w-8 h-8 shrink-0" />
            <span className="font-display font-bold text-base tracking-tight text-slate-900 dark:text-white whitespace-nowrap truncate">
              DocuMind Agent
            </span>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#0F172A] text-white dark:bg-blue-600/20 dark:text-blue-200'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800">
          <button
            onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <span>{theme === 'dark' ? 'Dark Navy Theme' : 'Crisp White Theme'}</span>
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-sm font-medium text-slate-500 dark:text-slate-400 truncate">
              DocuMind Agent /{' '}
              <span className="text-slate-900 dark:text-white font-semibold">
                {activeItem.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => handleNavigate('workspace')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0F172A] text-white dark:bg-blue-600 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              New Agent Task
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 overflow-y-auto max-w-[1440px] w-full mx-auto">
          {activeNav === 'dashboard' && (
            <DashboardPage
              onNavigate={handleNavigate}
              onSelectTask={(id) => setSelectedTaskId(id)}
            />
          )}
          {activeNav === 'workspace' && (
            <AgentWorkspacePage
              initialTaskId={selectedTaskId}
              onTaskUpdated={(id) => setSelectedTaskId(id)}
            />
          )}
          {activeNav === 'planner' && <TaskPlannerPage selectedTaskId={selectedTaskId} />}
          {activeNav === 'tools' && <ToolExplorerPage />}
          {activeNav === 'monitor' && <ExecutionMonitorPage />}
          {activeNav === 'memory' && <MemoryCenterPage />}
          {activeNav === 'history' && (
            <TaskHistoryPage
              onInspectTask={(id, dest) => {
                setSelectedTaskId(id);
                handleNavigate(dest);
              }}
            />
          )}
          {activeNav === 'automation' && (
            <AutomationStudioPage
              onOpenTask={(id, dest) => {
                setSelectedTaskId(id);
                handleNavigate(dest);
              }}
            />
          )}
          {activeNav === 'evaluation' && <EvaluationCenterPage />}
          {activeNav === 'settings' && (
            <SettingsPage
              theme={theme}
              onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            />
          )}
        </main>
      </div>
    </div>
  );
}
