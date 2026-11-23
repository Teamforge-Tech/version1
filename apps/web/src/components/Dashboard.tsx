import React, { useState, useEffect } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  GitBranch,
  Layers,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  User,
  Zap,
} from 'lucide-react';
import { AgentGraph } from './AgentGraph.tsx';
import {
  INITIAL_AGENTS,
  INITIAL_LOGS,
  INITIAL_PROJECT,
  INITIAL_SCOREBOARD,
  INITIAL_TASKS,
} from '../mockData.ts';
import { AgentMode, AgentState, AutonomyLevel, EventLog, ProjectData, Role, ScoreboardRow, TaskItem } from '../types.ts';

interface DashboardProps {
  onSignOut: () => void;
}

type DashboardTab = 'GRAPH' | 'KANBAN' | 'SCOREBOARD' | 'PREVIEW';

export const Dashboard: React.FC<DashboardProps> = ({ onSignOut }) => {
  const [project, setProject] = useState<ProjectData>(INITIAL_PROJECT);
  const [agents, setAgents] = useState<AgentState[]>(INITIAL_AGENTS);
  const [tasks, setTasks] = useState<TaskItem[]>(INITIAL_TASKS);
  const [logs, setLogs] = useState<EventLog[]>(INITIAL_LOGS);
  const [scoreboard] = useState<ScoreboardRow[]>(INITIAL_SCOREBOARD);

  // Active view tab
  const [activeTab, setActiveTab] = useState<DashboardTab>('GRAPH');

  // Bottom drawer terminal toggle
  const [isTerminalExpanded, setIsTerminalExpanded] = useState(false);

  // Human Takeover state
  const [humanTakeoverRole, setHumanTakeoverRole] = useState<Role | null>(null);
  const [takeoverCode, setTakeoverCode] = useState('');
  const [takeoverNotes, setTakeoverNotes] = useState('');

  // Pending approval banner
  const [pendingApproval, setPendingApproval] = useState<string | null>(
    'Approval Required (Level 2): TASK-104 Stripe Webhook signature logic'
  );

  // 30-min preview countdown timer
  const [previewTimer, setPreviewTimer] = useState(project.previewExpiresInSec);

  useEffect(() => {
    const timer = setInterval(() => {
      setPreviewTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Toggle Human Takeover on an agent (FR-53, FR-54)
  const handleTakeoverRole = (role: Role) => {
    setHumanTakeoverRole(role);
    setAgents((prev) =>
      prev.map((a) =>
        a.role === role ? { ...a, mode: 'HUMAN_TAKEOVER' as AgentMode, status: 'HUMAN' as any } : a
      )
    );
  };

  // Hand back control to AI agent (FR-57)
  const handleHandBack = () => {
    if (!humanTakeoverRole) return;
    setAgents((prev) =>
      prev.map((a) =>
        a.role === humanTakeoverRole
          ? { ...a, mode: 'AUTONOMOUS' as AgentMode, status: 'ACTIVE' as any }
          : a
      )
    );
    const newLog: EventLog = {
      id: `ev-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
      type: 'MESSAGE',
      role: humanTakeoverRole,
      message: `Human takeover ended. Owner handed back control: "${takeoverNotes || 'Code modifications applied.'}"`,
    };
    setLogs((prev) => [newLog, ...prev]);
    setHumanTakeoverRole(null);
    setTakeoverNotes('');
    setTakeoverCode('');
  };

  // Toggle Co-Pilot mode (FR-59)
  const handleToggleCoPilot = (role: Role) => {
    setAgents((prev) =>
      prev.map((a) => {
        if (a.role === role) {
          const nextMode: AgentMode = a.mode === 'CO_PILOT' ? 'AUTONOMOUS' : 'CO_PILOT';
          return { ...a, mode: nextMode };
        }
        return a;
      })
    );
  };

  // Change project autonomy level (FR-47)
  const handleAutonomyChange = (lvl: AutonomyLevel) => {
    setProject((prev) => ({ ...prev, autonomyLevel: lvl }));
    if (lvl === 'LEVEL_3') {
      setPendingApproval(null);
    }
  };

  const handleApprovePending = () => {
    setPendingApproval(null);
    setTasks((prev) =>
      prev.map((t) => (t.id === 'TASK-104' ? { ...t, status: 'TESTING' } : t))
    );
    const newLog: EventLog = {
      id: `ev-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
      type: 'APPROVAL',
      message: 'Owner approved TASK-104. QA Agent triggered in Docker container sandbox.',
    };
    setLogs((prev) => [newLog, ...prev]);
  };

  const handleDownloadZip = () => {
    alert(`Downloading ${project.name.replace(/\s+/g, '-').toLowerCase()}-build.zip (FR-22)`);
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-neutral-100 flex flex-col font-sans selection:bg-[#D4FF00] selection:text-black">
      {/* Top Header Bar */}
      <header className="border-b border-neutral-800 bg-[#121214] px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 sticky top-0 z-30">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 bg-[#D4FF00] animate-pulse"></span>
            <span className="font-headline font-black text-xl tracking-tight uppercase text-white">
              TEAMFORGE<span className="text-[#D4FF00]">®</span>
            </span>
          </div>

          <div className="h-4 w-[1px] bg-neutral-800 hidden sm:block"></div>

          <div>
            <h1 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <span>{project.name}</span>
              <span className="text-[10px] font-mono px-2 py-0.5 border border-emerald-500/50 bg-emerald-950/40 text-emerald-400">
                {project.status}
              </span>
            </h1>
          </div>
        </div>

        {/* Global Controls & Metrics */}
        <div className="flex items-center flex-wrap gap-4 text-xs font-mono">
          {/* Autonomy Level Selector (FR-47) */}
          <div className="flex items-center gap-2 border border-neutral-700 bg-neutral-900 px-3 py-1.5">
            <span className="text-neutral-400">AUTONOMY:</span>
            <select
              value={project.autonomyLevel}
              onChange={(e) => handleAutonomyChange(e.target.value as AutonomyLevel)}
              className="bg-transparent text-[#D4FF00] font-bold uppercase focus:outline-none cursor-pointer"
            >
              <option value="LEVEL_1" className="bg-neutral-900 text-white">Level 1 (Suggest Only)</option>
              <option value="LEVEL_2" className="bg-neutral-900 text-white">Level 2 (Act w/ Approval)</option>
              <option value="LEVEL_3" className="bg-neutral-900 text-white">Level 3 (Autonomous)</option>
            </select>
          </div>

          {/* Budget Meter (FR-45) */}
          <div className="flex items-center gap-3 border border-neutral-700 bg-neutral-900 px-3 py-1.5">
            <span className="text-neutral-400">SPEND:</span>
            <span className="text-white font-bold">${project.totalSpendUSD.toFixed(2)}</span>
            <span className="text-neutral-500">/ ${project.budgetLimitUSD.toFixed(2)}</span>
            <div className="w-16 h-1.5 bg-neutral-800 rounded-none overflow-hidden">
              <div
                className="h-full bg-[#D4FF00]"
                style={{ width: `${(project.totalSpendUSD / project.budgetLimitUSD) * 100}%` }}
              ></div>
            </div>
          </div>

          <button
            onClick={onSignOut}
            className="px-3 py-1.5 border border-neutral-700 text-neutral-400 hover:text-white transition-colors"
          >
            Exit Studio
          </button>
        </div>
      </header>

      {/* Pending Approval Alert Banner (FR-48, FR-49, FR-51) */}
      {pendingApproval && (
        <div className="bg-[#D4FF00]/10 border-b border-[#D4FF00]/40 px-6 py-2.5 flex items-center justify-between text-xs font-mono">
          <div className="flex items-center gap-2 text-[#D4FF00]">
            <ShieldAlert className="w-4 h-4 animate-bounce" />
            <span className="font-bold uppercase tracking-wider">{pendingApproval}</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleApprovePending}
              className="px-3 py-1 bg-[#D4FF00] hover:bg-white text-black font-headline font-black uppercase text-[11px] transition-colors"
            >
              Approve Execution
            </button>
            <button
              onClick={() => handleTakeoverRole('DEVELOPER')}
              className="px-3 py-1 border border-[#D4FF00] text-[#D4FF00] hover:bg-[#D4FF00]/20 font-bold uppercase text-[11px] transition-colors"
            >
              Take Over Role
            </button>
          </div>
        </div>
      )}

      {/* Primary Navigation Tabs */}
      <div className="border-b border-neutral-800 bg-[#0c0c0e] px-6 py-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('GRAPH')}
            className={`px-4 py-2 font-mono text-xs uppercase tracking-wider flex items-center gap-2 transition-all ${
              activeTab === 'GRAPH'
                ? 'bg-[#18181b] border-b-2 border-[#D4FF00] text-[#D4FF00] font-bold'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <GitBranch className="w-4 h-4" />
            <span>Agent Workflow Graph</span>
          </button>

          <button
            onClick={() => setActiveTab('KANBAN')}
            className={`px-4 py-2 font-mono text-xs uppercase tracking-wider flex items-center gap-2 transition-all ${
              activeTab === 'KANBAN'
                ? 'bg-[#18181b] border-b-2 border-[#D4FF00] text-[#D4FF00] font-bold'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Task Kanban Board</span>
            <span className="px-1.5 py-0.2 bg-neutral-800 text-[10px] rounded-full text-neutral-300">
              {tasks.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('PREVIEW')}
            className={`px-4 py-2 font-mono text-xs uppercase tracking-wider flex items-center gap-2 transition-all ${
              activeTab === 'PREVIEW'
                ? 'bg-[#18181b] border-b-2 border-[#D4FF00] text-[#D4FF00] font-bold'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Eye className="w-4 h-4" />
            <span>Live App Preview</span>
            <span className="text-[10px] text-emerald-400 font-mono">({formatTimer(previewTimer)})</span>
          </button>

          <button
            onClick={() => setActiveTab('SCOREBOARD')}
            className={`px-4 py-2 font-mono text-xs uppercase tracking-wider flex items-center gap-2 transition-all ${
              activeTab === 'SCOREBOARD'
                ? 'bg-[#18181b] border-b-2 border-[#D4FF00] text-[#D4FF00] font-bold'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Activity className="w-4 h-4" />
            <span>HR Model Scoreboard</span>
          </button>
        </div>

        <div className="hidden sm:flex items-center gap-2 text-xs font-mono text-neutral-500">
          <span>Goal:</span>
          <span className="text-neutral-300 truncate max-w-sm">{project.goal}</span>
        </div>
      </div>

      {/* Main Content Area based on Tab */}
      <main className="flex-1 p-6 max-w-7xl mx-auto w-full space-y-6">
        {/* TAB 1: Visual Agent Collaboration Graph (Default) */}
        {activeTab === 'GRAPH' && (
          <div className="space-y-4">
            <AgentGraph
              agents={agents}
              onTakeoverRole={handleTakeoverRole}
              onToggleCoPilot={handleToggleCoPilot}
            />
          </div>
        )}

        {/* TAB 2: Clean Task Kanban Board */}
        {activeTab === 'KANBAN' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-neutral-400 uppercase tracking-widest">[ DECOMPOSED TASK GRAPH — DAG EXECUTION ]</span>
              <span className="text-neutral-500">Authoritative Sandbox Verification</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Column 1: Pending */}
              <div className="bg-[#121214] border border-neutral-800 p-4">
                <div className="flex items-center justify-between text-xs font-mono pb-2.5 border-b border-neutral-800 mb-4">
                  <span className="font-bold text-neutral-300">PENDING TASKS</span>
                  <span className="px-2 py-0.5 bg-neutral-800 text-[11px] font-bold text-neutral-300">
                    {tasks.filter((t) => t.status === 'PENDING').length}
                  </span>
                </div>
                <div className="space-y-3">
                  {tasks
                    .filter((t) => t.status === 'PENDING')
                    .map((task) => (
                      <div
                        key={task.id}
                        className="bg-neutral-900 border border-neutral-800 p-3.5 hover:border-neutral-700 transition-colors"
                      >
                        <div className="flex justify-between items-center text-[10px] font-mono text-neutral-500 mb-1.5">
                          <span>{task.id}</span>
                          <span className="text-[#D4FF00]">Difficulty {task.difficulty}★</span>
                        </div>
                        <h4 className="text-xs font-bold text-white mb-2">{task.title}</h4>
                        <p className="text-[11px] font-mono text-neutral-400 line-clamp-2 mb-3">
                          {task.description}
                        </p>
                        <div className="text-[10px] font-mono text-neutral-500 flex justify-between pt-2 border-t border-neutral-800">
                          <span>Assigned: {task.role}</span>
                          <span>Est: $0.02</span>
                        </div>
                      </div>
                    ))}
                </div>
              </div>

              {/* Column 2: In Flight */}
              <div className="bg-[#121214] border border-[#D4FF00]/40 p-4">
                <div className="flex items-center justify-between text-xs font-mono pb-2.5 border-b border-neutral-800 mb-4">
                  <span className="font-bold text-[#D4FF00] flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#D4FF00] animate-ping"></span>
                    IN FLIGHT (DEV & QA)
                  </span>
                  <span className="px-2 py-0.5 bg-[#D4FF00]/20 text-[#D4FF00] text-[11px] font-bold">
                    {tasks.filter((t) => t.status === 'RUNNING' || t.status === 'TESTING').length}
                  </span>
                </div>
                <div className="space-y-3">
                  {tasks
                    .filter((t) => t.status === 'RUNNING' || t.status === 'TESTING')
                    .map((task) => (
                      <div
                        key={task.id}
                        className="bg-neutral-900 border border-[#D4FF00]/60 p-3.5 shadow-[0_0_20px_rgba(212,255,0,0.12)]"
                      >
                        <div className="flex justify-between items-center text-[10px] font-mono mb-1.5">
                          <span className="text-[#D4FF00] font-bold">{task.id}</span>
                          <span className="px-1.5 py-0.5 bg-[#D4FF00] text-black font-bold uppercase text-[9px]">
                            {task.status}
                          </span>
                        </div>
                        <h4 className="text-xs font-bold text-white mb-2">{task.title}</h4>
                        <p className="text-[11px] font-mono text-neutral-300 line-clamp-2 mb-3">
                          {task.description}
                        </p>
                        <div className="text-[10px] font-mono text-neutral-400 flex justify-between pt-2 border-t border-neutral-800">
                          <span>Model: gpt-4o-mini</span>
                          <span className="text-[#D4FF00]">${task.actualCostUSD.toFixed(3)}</span>
                        </div>
                      </div>
                    ))}
                </div>
              </div>

              {/* Column 3: Verified */}
              <div className="bg-[#121214] border border-neutral-800 p-4">
                <div className="flex items-center justify-between text-xs font-mono pb-2.5 border-b border-neutral-800 mb-4">
                  <span className="font-bold text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" /> VERIFIED (EXIT CODE 0)
                  </span>
                  <span className="px-2 py-0.5 bg-emerald-950 text-emerald-400 text-[11px] font-bold">
                    {tasks.filter((t) => t.status === 'PASSED').length}
                  </span>
                </div>
                <div className="space-y-3">
                  {tasks
                    .filter((t) => t.status === 'PASSED')
                    .map((task) => (
                      <div
                        key={task.id}
                        className="bg-neutral-900/60 border border-neutral-800 p-3.5 hover:border-emerald-500/50 transition-colors"
                      >
                        <div className="flex justify-between items-center text-[10px] font-mono text-neutral-500 mb-1.5">
                          <span>{task.id}</span>
                          <span className="text-emerald-400 font-bold">EXIT CODE: 0</span>
                        </div>
                        <h4 className="text-xs font-bold text-white mb-2">{task.title}</h4>
                        <div className="text-[10px] font-mono text-neutral-500 flex justify-between pt-2 border-t border-neutral-800">
                          <span>{task.filesModified?.length || 1} files modified</span>
                          <span className="text-emerald-400">${task.actualCostUSD.toFixed(4)}</span>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Live Application Preview (FR-20, FR-21, FR-22) */}
        {activeTab === 'PREVIEW' && (
          <div className="bg-[#121214] border border-neutral-800 p-6 flex flex-col space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-800 pb-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-2.5 h-2.5 bg-emerald-400 animate-pulse"></span>
                  <h3 className="font-headline font-black text-xl text-white uppercase">
                    Live Web Sandbox Preview (FR-20)
                  </h3>
                </div>
                <p className="text-xs font-mono text-neutral-400">
                  Ephemeral container URL active. Auto-terminates in: {formatTimer(previewTimer)}
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={handleDownloadZip}
                  className="px-4 py-2 border border-neutral-700 bg-neutral-900 hover:bg-neutral-800 text-white font-mono text-xs flex items-center gap-2"
                >
                  <Download className="w-3.5 h-3.5 text-[#D4FF00]" />
                  <span>Download .ZIP Archive (FR-22)</span>
                </button>
                <button
                  onClick={() => alert('Changes requested. Task created for Developer.')}
                  className="px-4 py-2 border border-amber-500/50 text-amber-400 hover:bg-amber-950/30 text-xs uppercase font-bold"
                >
                  Request Changes
                </button>
                <button
                  onClick={() => {
                    setProject((prev) => ({ ...prev, status: 'DELIVERED' }));
                    alert('Project APPROVED and marked DELIVERED! (FR-21)');
                  }}
                  className="px-5 py-2 bg-[#D4FF00] hover:bg-white text-black font-headline font-black text-xs uppercase tracking-wider transition-colors"
                >
                  Approve & Deliver Result
                </button>
              </div>
            </div>

            {/* Embedded Live Web App Screen */}
            <div className="bg-neutral-950 border border-neutral-800 p-8 rounded-none max-w-2xl mx-auto w-full shadow-2xl">
              <div className="flex items-center justify-between border-b border-neutral-800 pb-4 mb-6">
                <div>
                  <h2 className="text-xl font-bold text-white">Apex Invoicing Engine</h2>
                  <p className="text-xs text-neutral-400 font-mono">Invoice #INV-2026-089</p>
                </div>
                <span className="px-2.5 py-1 text-xs font-bold bg-emerald-950 text-emerald-400 border border-emerald-500/50">
                  STATUS: PAID VIA STRIPE
                </span>
              </div>

              <div className="space-y-4 text-sm text-neutral-300">
                <div className="flex justify-between">
                  <span>Customer:</span>
                  <span className="text-white font-medium">Acme Global Labs</span>
                </div>
                <div className="flex justify-between">
                  <span>Stripe Webhook Signature:</span>
                  <span className="font-mono text-xs text-emerald-400">t=1700720400,v1=9c7111... [VERIFIED]</span>
                </div>
                <div className="flex justify-between pt-4 border-t border-neutral-800 text-base font-bold text-white">
                  <span>Total Amount:</span>
                  <span className="text-[#D4FF00]">$4,850.00 USD</span>
                </div>
              </div>

              <div className="mt-8 flex gap-3">
                <button className="flex-1 py-2.5 bg-[#D4FF00] text-black font-bold text-xs uppercase hover:bg-white transition-colors">
                  Download Tax Receipt (PDF)
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: HR Model Scoreboard (FR-39) */}
        {activeTab === 'SCOREBOARD' && (
          <div className="bg-[#121214] border border-neutral-800 p-6 space-y-4">
            <div className="flex justify-between items-start border-b border-neutral-800 pb-4">
              <div>
                <span className="font-mono text-xs text-[#D4FF00] tracking-widest uppercase block mb-1">
                  [ HR DIRECTOR AGENT — TELEMETRY & ROUTING MOAT ]
                </span>
                <h3 className="font-headline font-black text-2xl uppercase text-white">
                  Model Quality Scoreboard (FR-39)
                </h3>
              </div>
              <div className="text-xs font-mono text-neutral-400 text-right">
                <div>Empirical Bayesian Smoothing (FR-33)</div>
                <div className="text-[#D4FF00]">Target Gross Margin: &gt;50% (NFR-23)</div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-xs">
                <thead>
                  <tr className="border-b border-neutral-800 text-neutral-500 uppercase">
                    <th className="py-3">Model</th>
                    <th className="py-3">Role</th>
                    <th className="py-3">Diff Target</th>
                    <th className="py-3">Smoothed Score</th>
                    <th className="py-3">Pass Rate</th>
                    <th className="py-3">1st Try Pass</th>
                    <th className="py-3">Avg Cost</th>
                    <th className="py-3">Total Runs</th>
                    <th className="py-3">HR Recommendation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800/60">
                  {scoreboard.map((row) => (
                    <tr key={`${row.modelId}-${row.role}`} className="hover:bg-neutral-900/50">
                      <td className="py-3.5 font-bold text-white">{row.modelId}</td>
                      <td className="py-3.5 text-neutral-400">{row.role}</td>
                      <td className="py-3.5 text-[#D4FF00]">{row.difficulty}★</td>
                      <td className="py-3.5 font-bold text-white">{row.score.toFixed(3)}</td>
                      <td className="py-3.5 text-emerald-400">{row.passRatePercent}%</td>
                      <td className="py-3.5 text-neutral-300">{row.firstTryRatePercent}%</td>
                      <td className="py-3.5 text-neutral-300">${row.avgCostUSD.toFixed(4)}</td>
                      <td className="py-3.5 text-neutral-400">{row.runCount}</td>
                      <td className="py-3.5">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold ${
                            row.recommendation === 'KEEP'
                              ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/40'
                              : row.recommendation === 'PROBATION'
                              ? 'bg-amber-950 text-amber-400 border border-amber-500/40'
                              : 'bg-rose-950 text-rose-400 border border-rose-500/40'
                          }`}
                        >
                          {row.recommendation}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* Collapsible Bottom Event Terminal Drawer (FR-62, FR-63) */}
      <div className="border-t border-neutral-800 bg-[#0c0c0e] sticky bottom-0 z-20">
        <button
          onClick={() => setIsTerminalExpanded((prev) => !prev)}
          className="w-full px-6 py-2 flex items-center justify-between text-xs font-mono text-neutral-400 hover:text-white transition-colors"
        >
          <div className="flex items-center gap-2">
            <Terminal className="w-3.5 h-3.5 text-[#D4FF00]" />
            <span className="font-bold uppercase tracking-wider text-white">Live Event Stream (SSE)</span>
            <span className="text-neutral-500">• {logs.length} events logged</span>
          </div>
          <div className="flex items-center gap-2 text-neutral-500">
            <span>{isTerminalExpanded ? 'Collapse' : 'Expand'}</span>
            {isTerminalExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </div>
        </button>

        {isTerminalExpanded && (
          <div className="max-h-56 overflow-y-auto px-6 py-3 font-mono text-xs border-t border-neutral-800 space-y-2 bg-[#09090b]">
            {logs.map((log) => (
              <div key={log.id} className="flex items-start gap-4 text-neutral-300">
                <span className="text-neutral-500 text-[10px] w-16">{log.timestamp}</span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.2 ${
                    log.type === 'ROUTING'
                      ? 'text-cyan-400 bg-cyan-950/40'
                      : log.type === 'TEST'
                      ? 'text-emerald-400 bg-emerald-950/40'
                      : log.type === 'APPROVAL'
                      ? 'text-[#D4FF00] bg-[#D4FF00]/10'
                      : 'text-neutral-400'
                  }`}
                >
                  [{log.type}]
                </span>
                <span className="flex-1">{log.message}</span>
                {log.costUSD && <span className="text-[#D4FF00] text-[10px]">${log.costUSD.toFixed(4)}</span>}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Human Takeover Modal (FR-55, FR-56, FR-57) */}
      {humanTakeoverRole && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
          <div className="relative w-full max-w-3xl bg-[#121214] border border-amber-500/60 p-6 sm:p-8 shadow-2xl flex flex-col">
            <div className="flex justify-between items-start mb-6">
              <div>
                <span className="font-mono text-xs text-amber-400 tracking-widest uppercase block mb-1">
                  [ EMERGENCY OVERRIDE ACTIVE (FR-53) ]
                </span>
                <h3 className="font-headline font-black text-2xl uppercase text-white">
                  Human Control: {humanTakeoverRole}
                </h3>
                <p className="text-xs text-neutral-400 mt-1">
                  AI model calls for this role are paused. Work directly through this terminal.
                </p>
              </div>
              <button
                onClick={() => setHumanTakeoverRole(null)}
                className="text-neutral-400 hover:text-white font-mono"
              >
                ✕ Cancel
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-mono uppercase text-neutral-400 mb-2">
                  Direct Code / Spec Editor (FR-55)
                </label>
                <textarea
                  value={takeoverCode}
                  onChange={(e) => setTakeoverCode(e.target.value)}
                  placeholder="// Paste or edit code changes directly here...
export function verifySignature(payload, signature) {
  // Human authored implementation
  return true;
}"
                  rows={6}
                  className="w-full p-3 bg-neutral-950 border border-neutral-700 text-neutral-200 font-mono text-xs focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-mono uppercase text-neutral-400 mb-2">
                  Hand-back Notes for Resuming AI Agent (FR-57)
                </label>
                <input
                  type="text"
                  value={takeoverNotes}
                  onChange={(e) => setTakeoverNotes(e.target.value)}
                  placeholder="e.g. Fixed Stripe signature timing bug. Proceed with Docker test suites."
                  className="w-full p-3 bg-neutral-900 border border-neutral-700 text-white text-xs focus:outline-none focus:border-amber-400 font-sans"
                />
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-neutral-800 flex justify-between items-center">
              <span className="text-[11px] font-mono text-neutral-500">
                FR-58: Human runs excluded from model scoring
              </span>
              <button
                onClick={handleHandBack}
                className="px-6 py-2.5 bg-amber-400 text-black font-headline font-black text-xs uppercase tracking-wider hover:bg-white transition-colors"
              >
                Submit & Hand Back Control
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
