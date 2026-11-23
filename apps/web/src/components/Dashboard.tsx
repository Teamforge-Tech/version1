import React, { useState, useEffect } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  Code2,
  Cpu,
  Download,
  Eye,
  Layers,
  Pause,
  Play,
  PlaySquare,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  UserCheck,
  Zap,
} from 'lucide-react';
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

export const Dashboard: React.FC<DashboardProps> = ({ onSignOut }) => {
  const [project, setProject] = useState<ProjectData>(INITIAL_PROJECT);
  const [agents, setAgents] = useState<AgentState[]>(INITIAL_AGENTS);
  const [tasks, setTasks] = useState<TaskItem[]>(INITIAL_TASKS);
  const [logs, setLogs] = useState<EventLog[]>(INITIAL_LOGS);
  const [scoreboard] = useState<ScoreboardRow[]>(INITIAL_SCOREBOARD);

  // Modals & Drawers state
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [showNewProject, setShowNewProject] = useState(false);
  const [humanTakeoverRole, setHumanTakeoverRole] = useState<Role | null>(null);
  const [takeoverCode, setTakeoverCode] = useState('');
  const [takeoverNotes, setTakeoverNotes] = useState('');
  const [pendingApproval, setPendingApproval] = useState<string | null>(
    'Approval Required (Level 2): TASK-104 Stripe Webhook signature logic'
  );

  // 30-min preview timer countdown
  const [previewTimer, setPreviewTimer] = useState(project.previewExpiresInSec);

  useEffect(() => {
    const timer = setInterval(() => {
      setPreviewTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Format timer into mm:ss
  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Toggle Human Takeover on an agent (FR-53, FR-54)
  const handleTakeoverClick = (role: Role) => {
    setHumanTakeoverRole(role);
    setAgents((prev) =>
      prev.map((a) =>
        a.role === role
          ? { ...a, mode: 'HUMAN_TAKEOVER' as AgentMode, status: 'HUMAN' as any }
          : a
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
    // Add hand-back event log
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

  // Simulate approving pending item
  const handleApprovePending = () => {
    setPendingApproval(null);
    // Move TASK-104 to TESTING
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

  // Download project as zip (FR-22)
  const handleDownloadZip = () => {
    alert(`Downloading ${project.name.replace(/\s+/g, '-').toLowerCase()}-build.zip (FR-22)`);
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-neutral-100 flex flex-col font-sans selection:bg-[#D4FF00] selection:text-black">
      {/* Top Header Bar */}
      <header className="border-b border-neutral-800 bg-[#121214] px-6 py-4 flex flex-wrap items-center justify-between gap-4 sticky top-0 z-30">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 bg-[#D4FF00] animate-pulse"></span>
            <span className="font-headline font-black text-xl tracking-tight uppercase text-white">
              TEAMFORGE<span className="text-[#D4FF00]">®</span>
            </span>
          </div>

          <div className="h-4 w-[1px] bg-neutral-800 hidden sm:block"></div>

          {/* Project Title */}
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

          {/* Quick Action Buttons */}
          <button
            onClick={() => setShowScoreboard(true)}
            className="px-3 py-1.5 border border-neutral-700 bg-neutral-900 hover:bg-neutral-800 text-white flex items-center gap-1.5 transition-colors"
          >
            <Activity className="w-3.5 h-3.5 text-[#D4FF00]" />
            <span>Scoreboard</span>
          </button>

          <button
            onClick={() => setShowPreview(true)}
            className="px-3 py-1.5 bg-[#D4FF00] hover:bg-white text-black font-bold uppercase flex items-center gap-1.5 transition-colors"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Live Preview ({formatTimer(previewTimer)})</span>
          </button>

          <button
            onClick={onSignOut}
            className="px-3 py-1.5 border border-neutral-700 text-neutral-400 hover:text-white transition-colors"
          >
            Exit
          </button>
        </div>
      </header>

      {/* Pending Approval Banner (FR-48, FR-49, FR-51) */}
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
              onClick={() => handleTakeoverClick('DEVELOPER')}
              className="px-3 py-1 border border-[#D4FF00] text-[#D4FF00] hover:bg-[#D4FF00]/20 font-bold uppercase text-[11px] transition-colors"
            >
              Take Over Role
            </button>
          </div>
        </div>
      )}

      {/* Main Studio View */}
      <main className="flex-1 p-6 max-w-7xl mx-auto w-full space-y-6">
        {/* Agent Roster Grid (The 4 Employees) */}
        <div>
          <div className="flex items-center justify-between mb-3 text-xs font-mono">
            <span className="text-neutral-400 uppercase tracking-widest">[ ACTIVE AGENT SQUAD — 4 ROLES ]</span>
            <span className="text-neutral-500">Continuous Bayesian Feedback Loop</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {agents.map((agent) => (
              <div
                key={agent.role}
                className={`p-4 border transition-all ${
                  agent.mode === 'HUMAN_TAKEOVER'
                    ? 'border-amber-500/80 bg-amber-950/20'
                    : 'border-neutral-800 bg-[#121214] hover:border-neutral-700'
                }`}
              >
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <div className="text-[10px] font-mono text-neutral-500 tracking-wider">
                      {agent.role}
                    </div>
                    <div className="font-headline font-black text-lg text-white">
                      {agent.name}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] font-mono px-2 py-0.5 border border-neutral-700 bg-neutral-900 text-neutral-300">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        agent.mode === 'HUMAN_TAKEOVER'
                          ? 'bg-amber-400 animate-ping'
                          : agent.status === 'EXECUTING'
                          ? 'bg-[#D4FF00] animate-pulse'
                          : 'bg-emerald-400'
                      }`}
                    ></span>
                    <span>{agent.mode === 'HUMAN_TAKEOVER' ? 'HUMAN' : agent.status}</span>
                  </div>
                </div>

                <div className="text-xs text-neutral-400 font-mono mb-3 line-clamp-1">
                  Task: {agent.currentTask || 'Idle'}
                </div>

                <div className="pt-3 border-t border-neutral-800 flex items-center justify-between text-xs font-mono">
                  <span className="text-neutral-500 text-[11px]">{agent.assignedModel}</span>
                  <div className="flex gap-2">
                    {/* Co-Pilot Toggle (FR-59) */}
                    <button
                      onClick={() => handleToggleCoPilot(agent.role)}
                      title="Co-Pilot mode: require approval on each output"
                      className={`px-2 py-0.5 text-[10px] border ${
                        agent.mode === 'CO_PILOT'
                          ? 'border-[#D4FF00] text-[#D4FF00] bg-[#D4FF00]/10 font-bold'
                          : 'border-neutral-700 text-neutral-400 hover:text-white'
                      }`}
                    >
                      Co-Pilot
                    </button>
                    {/* Take Over Button (FR-53) */}
                    <button
                      onClick={() => handleTakeoverClick(agent.role)}
                      className="px-2 py-0.5 text-[10px] bg-neutral-800 hover:bg-[#D4FF00] hover:text-black text-white font-bold transition-colors"
                    >
                      Take Over
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Task Board & Live Event Terminal */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Kanban Task Board (FR-61) - 8 cols */}
          <div className="lg:col-span-8 space-y-4">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-neutral-400 uppercase tracking-widest">[ KANBAN EXECUTION BOARD ]</span>
              <span className="text-neutral-500">{tasks.length} total tasks</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Column 1: Pending */}
              <div className="bg-[#121214] border border-neutral-800 p-3 flex flex-col">
                <div className="flex items-center justify-between text-xs font-mono pb-2 border-b border-neutral-800 mb-3">
                  <span className="font-bold text-neutral-400">PENDING</span>
                  <span className="px-1.5 py-0.5 bg-neutral-800 text-[10px]">
                    {tasks.filter((t) => t.status === 'PENDING').length}
                  </span>
                </div>
                <div className="space-y-2 flex-1">
                  {tasks
                    .filter((t) => t.status === 'PENDING')
                    .map((task) => (
                      <div
                        key={task.id}
                        className="bg-neutral-900 border border-neutral-800 p-3 hover:border-neutral-700 transition-colors"
                      >
                        <div className="flex justify-between items-start mb-1 text-[10px] font-mono text-neutral-500">
                          <span>{task.id}</span>
                          <span className="text-[#D4FF00]">Diff: {task.difficulty}★</span>
                        </div>
                        <div className="text-xs font-bold text-white mb-2">{task.title}</div>
                        <div className="text-[10px] font-mono text-neutral-400 line-clamp-2 mb-2">
                          {task.description}
                        </div>
                        <div className="text-[10px] font-mono text-neutral-500 flex justify-between">
                          <span>Role: {task.role}</span>
                          <span>Est: $0.02</span>
                        </div>
                      </div>
                    ))}
                </div>
              </div>

              {/* Column 2: In Flight (Running / Testing) */}
              <div className="bg-[#121214] border border-[#D4FF00]/30 p-3 flex flex-col">
                <div className="flex items-center justify-between text-xs font-mono pb-2 border-b border-neutral-800 mb-3">
                  <span className="font-bold text-[#D4FF00] flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#D4FF00] animate-ping"></span>
                    IN FLIGHT
                  </span>
                  <span className="px-1.5 py-0.5 bg-[#D4FF00]/20 text-[#D4FF00] text-[10px]">
                    {tasks.filter((t) => t.status === 'RUNNING' || t.status === 'TESTING').length}
                  </span>
                </div>
                <div className="space-y-2 flex-1">
                  {tasks
                    .filter((t) => t.status === 'RUNNING' || t.status === 'TESTING')
                    .map((task) => (
                      <div
                        key={task.id}
                        className="bg-neutral-900 border border-[#D4FF00]/50 p-3 shadow-[0_0_15px_rgba(212,255,0,0.1)]"
                      >
                        <div className="flex justify-between items-start mb-1 text-[10px] font-mono">
                          <span className="text-[#D4FF00]">{task.id}</span>
                          <span className="px-1.5 bg-[#D4FF00] text-black font-bold uppercase text-[9px]">
                            {task.status}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-white mb-2">{task.title}</div>
                        <div className="text-[10px] font-mono text-neutral-300 line-clamp-2 mb-2">
                          {task.description}
                        </div>
                        <div className="text-[10px] font-mono text-neutral-400 flex justify-between pt-2 border-t border-neutral-800">
                          <span>Model: gpt-4o-mini</span>
                          <span className="text-[#D4FF00]">${task.actualCostUSD.toFixed(3)}</span>
                        </div>
                      </div>
                    ))}
                </div>
              </div>

              {/* Column 3: Passed / Verified */}
              <div className="bg-[#121214] border border-neutral-800 p-3 flex flex-col">
                <div className="flex items-center justify-between text-xs font-mono pb-2 border-b border-neutral-800 mb-3">
                  <span className="font-bold text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> VERIFIED
                  </span>
                  <span className="px-1.5 py-0.5 bg-emerald-950 text-emerald-400 text-[10px]">
                    {tasks.filter((t) => t.status === 'PASSED').length}
                  </span>
                </div>
                <div className="space-y-2 flex-1">
                  {tasks
                    .filter((t) => t.status === 'PASSED')
                    .map((task) => (
                      <div
                        key={task.id}
                        className="bg-neutral-900/60 border border-neutral-800 p-3 hover:border-emerald-500/50 transition-colors"
                      >
                        <div className="flex justify-between items-start mb-1 text-[10px] font-mono text-neutral-500">
                          <span>{task.id}</span>
                          <span className="text-emerald-400 font-bold">EXIT 0</span>
                        </div>
                        <div className="text-xs font-bold text-white mb-2">{task.title}</div>
                        <div className="text-[10px] font-mono text-neutral-500 flex justify-between">
                          <span>Files: {task.filesModified?.length || 1} modified</span>
                          <span className="text-emerald-400">${task.actualCostUSD.toFixed(4)}</span>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </div>

          {/* Real-Time Live Event Stream (FR-62, FR-63) - 4 cols */}
          <div className="lg:col-span-4 bg-[#121214] border border-neutral-800 p-4 flex flex-col h-[520px]">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-3">
              <div className="flex items-center gap-2 text-xs font-mono text-white">
                <Terminal className="w-4 h-4 text-[#D4FF00]" />
                <span className="font-bold uppercase tracking-wider">LIVE EVENT STREAM (SSE)</span>
              </div>
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
            </div>

            {/* Scrollable event list */}
            <div className="flex-1 overflow-y-auto space-y-2.5 font-mono text-xs pr-1">
              {logs.map((log) => (
                <div key={log.id} className="p-2 border border-neutral-800/80 bg-neutral-900/50">
                  <div className="flex items-center justify-between text-[10px] text-neutral-500 mb-1">
                    <span className="text-neutral-400">{log.timestamp}</span>
                    <span
                      className={`px-1 font-bold ${
                        log.type === 'ROUTING'
                          ? 'text-cyan-400'
                          : log.type === 'TEST'
                          ? 'text-emerald-400'
                          : log.type === 'APPROVAL'
                          ? 'text-[#D4FF00]'
                          : 'text-neutral-300'
                      }`}
                    >
                      [{log.type}]
                    </span>
                  </div>
                  <div className="text-neutral-300 leading-snug">{log.message}</div>
                  {log.costUSD && (
                    <div className="text-[10px] text-[#D4FF00] text-right mt-1 font-bold">
                      Cost: ${log.costUSD.toFixed(4)}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-neutral-800 text-[10px] font-mono text-neutral-500 flex justify-between items-center">
              <span>Latency: 45ms</span>
              <span>NFR-2: &lt;2s Stream</span>
            </div>
          </div>
        </div>
      </main>

      {/* MODAL 1: Live App Preview & Review (FR-20, FR-21, FR-22) */}
      {showPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8 bg-black/90 backdrop-blur-md">
          <div className="relative w-full max-w-5xl h-[85vh] bg-[#121214] border border-neutral-700 flex flex-col shadow-2xl">
            {/* Header */}
            <div className="px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="w-2.5 h-2.5 bg-emerald-400 animate-pulse"></span>
                <h3 className="font-headline font-black text-lg uppercase text-white">
                  Live Application Sandbox Preview (FR-20)
                </h3>
                <span className="text-xs font-mono px-2 py-0.5 bg-neutral-800 text-neutral-300">
                  TTL: {formatTimer(previewTimer)}
                </span>
              </div>
              <button
                onClick={() => setShowPreview(false)}
                className="text-neutral-400 hover:text-white font-mono text-sm"
              >
                ✕ Close
              </button>
            </div>

            {/* Embedded Preview Body (Mock live running web app) */}
            <div className="flex-1 bg-neutral-950 p-6 overflow-y-auto">
              <div className="max-w-2xl mx-auto bg-neutral-900 border border-neutral-800 p-8 shadow-xl">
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
                  <button className="flex-1 py-2.5 bg-[#D4FF00] text-black font-bold text-xs uppercase">
                    Download Tax Receipt (PDF)
                  </button>
                </div>
              </div>
            </div>

            {/* Review Controls (FR-21 & FR-22) */}
            <div className="px-6 py-4 border-t border-neutral-800 bg-[#09090b] flex flex-wrap items-center justify-between gap-4">
              <div className="text-xs font-mono text-neutral-400">
                FR-21: Review outcome before release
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
                  onClick={() => {
                    alert('Changes requested. Creating bug-fix task for Developer agent.');
                    setShowPreview(false);
                  }}
                  className="px-4 py-2 border border-amber-500/50 text-amber-400 hover:bg-amber-950/40 font-bold text-xs uppercase"
                >
                  Request Changes
                </button>
                <button
                  onClick={() => {
                    setProject((prev) => ({ ...prev, status: 'DELIVERED' }));
                    alert('Project officially APPROVED and marked as DELIVERED!');
                    setShowPreview(false);
                  }}
                  className="px-5 py-2 bg-[#D4FF00] text-black font-headline font-black text-xs uppercase tracking-wider hover:bg-white transition-colors"
                >
                  Approve & Deliver Result
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: HR Model Scoreboard (FR-39, FR-65) */}
      {showScoreboard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8 bg-black/90 backdrop-blur-md">
          <div className="relative w-full max-w-4xl bg-[#121214] border border-neutral-700 p-6 sm:p-8 shadow-2xl flex flex-col max-h-[85vh]">
            <div className="flex justify-between items-start mb-6">
              <div>
                <span className="font-mono text-xs text-[#D4FF00] tracking-widest uppercase block mb-1">
                  [ HR DIRECTOR AGENT — TELEMETRY ]
                </span>
                <h3 className="font-headline font-black text-2xl uppercase text-white">
                  Model Performance Scoreboard (FR-39)
                </h3>
              </div>
              <button
                onClick={() => setShowScoreboard(false)}
                className="text-neutral-400 hover:text-white font-mono"
              >
                ✕ Close
              </button>
            </div>

            <div className="overflow-x-auto flex-1">
              <table className="w-full text-left font-mono text-xs">
                <thead>
                  <tr className="border-b border-neutral-800 text-neutral-500 uppercase">
                    <th className="py-2.5">Model</th>
                    <th className="py-2.5">Role</th>
                    <th className="py-2.5">Diff</th>
                    <th className="py-2.5">Score</th>
                    <th className="py-2.5">Pass %</th>
                    <th className="py-2.5">Avg Cost</th>
                    <th className="py-2.5">Runs</th>
                    <th className="py-2.5">HR Verdict</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800/60">
                  {scoreboard.map((row) => (
                    <tr key={`${row.modelId}-${row.role}`} className="hover:bg-neutral-900/40">
                      <td className="py-3 font-bold text-white">{row.modelId}</td>
                      <td className="py-3 text-neutral-400">{row.role}</td>
                      <td className="py-3 text-[#D4FF00]">{row.difficulty}★</td>
                      <td className="py-3 font-bold text-white">{row.score.toFixed(3)}</td>
                      <td className="py-3 text-emerald-400">{row.passRatePercent}%</td>
                      <td className="py-3 text-neutral-300">${row.avgCostUSD.toFixed(4)}</td>
                      <td className="py-3 text-neutral-400">{row.runCount}</td>
                      <td className="py-3">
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

            <div className="mt-6 pt-4 border-t border-neutral-800 text-xs font-mono text-neutral-500 flex justify-between">
              <span>FR-32: Empirical Bayesian smoothing applied</span>
              <span>FR-40: Cost router routes tasks to lowest qualifying cost</span>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Human Takeover Interface (FR-55, FR-56, FR-57) */}
      {humanTakeoverRole && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8 bg-black/90 backdrop-blur-md">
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
