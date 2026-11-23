import React, { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  Cpu,
  Layers,
  Play,
  RotateCcw,
  ShieldCheck,
  Terminal,
  User,
  Zap,
} from 'lucide-react';
import { AgentState, Role } from '../types.ts';

interface AgentGraphProps {
  agents: AgentState[];
  onTakeoverRole: (role: Role) => void;
  onToggleCoPilot: (role: Role) => void;
}

export const AgentGraph: React.FC<AgentGraphProps> = ({
  agents,
  onTakeoverRole,
  onToggleCoPilot,
}) => {
  const [selectedRole, setSelectedRole] = useState<Role | 'OWNER' | 'SANDBOX'>('DEVELOPER');
  const [activePacket, setActivePacket] = useState<number>(0);

  // Cycle animation step for packet flow
  React.useEffect(() => {
    const interval = setInterval(() => {
      setActivePacket((prev) => (prev + 1) % 5);
    }, 2400);
    return () => clearInterval(interval);
  }, []);

  const getAgent = (role: Role) => agents.find((a) => a.role === role);

  const manager = getAgent('MANAGER');
  const developer = getAgent('DEVELOPER');
  const qa = getAgent('QA');
  const hr = getAgent('HR');

  return (
    <div className="bg-[#121214] border border-neutral-800 rounded-none overflow-hidden relative flex flex-col shadow-2xl">
      {/* Top Graph Control Bar */}
      <div className="px-5 py-3 border-b border-neutral-800 bg-[#0d0d0f] flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-white font-bold tracking-wider">
            <span className="w-2 h-2 rounded-full bg-[#D4FF00] animate-ping"></span>
            <span>MULTI-AGENT COLLABORATION TOPOLOGY</span>
          </div>
          <span className="text-neutral-500 hidden sm:inline">|</span>
          <span className="text-neutral-400 hidden sm:inline">
            Click any agent to inspect thoughts or take control
          </span>
        </div>

        <div className="flex items-center gap-4 text-[11px]">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#D4FF00]"></span>
            <span className="text-neutral-400">Executing</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-cyan-400"></span>
            <span className="text-neutral-400">Routing</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
            <span className="text-neutral-400">Docker Sandbox</span>
          </div>
        </div>
      </div>

      {/* Main Canvas & Inspector Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[500px]">
        {/* SVG Network Visualizer (8 cols on desktop) */}
        <div className="lg:col-span-8 p-4 relative flex items-center justify-center bg-[#09090b] overflow-hidden select-none">
          {/* Subtle grid background */}
          <div
            className="absolute inset-0 opacity-15 pointer-events-none"
            style={{
              backgroundImage:
                'radial-gradient(#ffffff 1px, transparent 1px), radial-gradient(#ffffff 1px, #09090b 1px)',
              backgroundSize: '24px 24px',
              backgroundPosition: '0 0, 12px 12px',
            }}
          ></div>

          <svg
            viewBox="0 0 860 480"
            className="w-full h-full max-h-[520px] overflow-visible relative z-10"
          >
            <defs>
              <linearGradient id="flowGradYellow" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#D4FF00" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#00E599" stopOpacity="0.8" />
              </linearGradient>
              <linearGradient id="flowGradCyan" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#D4FF00" stopOpacity="0.8" />
              </linearGradient>
              <filter id="glowEffect" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="3" result="blur" />
                <feComposite in="SourceGraphic" in2="blur" operator="over" />
              </filter>
            </defs>

            {/* 1. Connection: Owner -> Manager */}
            <path
              d="M 120 130 C 190 130, 210 130, 270 130"
              fill="none"
              stroke="#27272a"
              strokeWidth="2.5"
            />
            <path
              d="M 120 130 C 190 130, 210 130, 270 130"
              fill="none"
              stroke="#D4FF00"
              strokeWidth="2"
              className="animate-flow-line"
              filter="url(#glowEffect)"
            />
            <text x="180" y="118" fill="#71717a" fontSize="10" fontFamily="monospace" textAnchor="middle">
              Goal & Budget
            </text>

            {/* 2. Connection: Manager -> Developer */}
            <path
              d="M 390 120 C 440 100, 460 90, 510 90"
              fill="none"
              stroke="#27272a"
              strokeWidth="2.5"
            />
            <path
              d="M 390 120 C 440 100, 460 90, 510 90"
              fill="none"
              stroke="#D4FF00"
              strokeWidth="2"
              className="animate-flow-line"
              filter="url(#glowEffect)"
            />
            <text x="450" y="80" fill="#a1a1aa" fontSize="10" fontFamily="monospace" textAnchor="middle">
              Specs & Task DAG
            </text>

            {/* 3. Connection: Developer -> Docker Sandbox */}
            <path
              d="M 640 90 C 690 90, 710 160, 740 170"
              fill="none"
              stroke="#27272a"
              strokeWidth="2.5"
            />
            <path
              d="M 640 90 C 690 90, 710 160, 740 170"
              fill="none"
              stroke="#D4FF00"
              strokeWidth="2"
              className="animate-flow-line"
            />
            <text x="705" y="115" fill="#a1a1aa" fontSize="9" fontFamily="monospace" textAnchor="middle">
              Code (CREATE/UPDATE)
            </text>

            {/* 4. Connection: QA -> Docker Sandbox */}
            <path
              d="M 640 330 C 690 330, 710 240, 740 210"
              fill="none"
              stroke="#27272a"
              strokeWidth="2.5"
            />
            <path
              d="M 640 330 C 690 330, 710 240, 740 210"
              fill="none"
              stroke="#34D399"
              strokeWidth="2"
              className="animate-flow-line"
            />
            <text x="705" y="295" fill="#34D399" fontSize="9" fontFamily="monospace" textAnchor="middle">
              Executable Tests
            </text>

            {/* 5. Connection: Docker Sandbox -> QA (Authoritative Exit Codes) */}
            <path
              d="M 740 230 C 700 280, 680 340, 640 350"
              fill="none"
              stroke="#10B981"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
            <text x="710" y="255" fill="#10B981" fontSize="9" fontFamily="monospace" textAnchor="middle">
              Exit Code 0/1
            </text>

            {/* 6. Connection: Developer <-> QA (The Auto-Healing Loop FR-17) */}
            <path
              d="M 575 140 C 560 200, 560 230, 575 280"
              fill="none"
              stroke="#F43F5E"
              strokeWidth="2"
              className="animate-flow-line-reverse"
            />
            <rect x="525" y="195" width="105" height="22" fill="#18181b" stroke="#F43F5E" strokeWidth="1" rx="2" />
            <text x="577" y="210" fill="#FDA4AF" fontSize="9" fontFamily="monospace" textAnchor="middle" fontWeight="bold">
              ↻ Bugfix Loop (FR-17)
            </text>

            {/* 7. Connection: HR Director -> Developer & QA (Cost Routing FR-40) */}
            <path
              d="M 390 370 C 440 370, 460 350, 510 330"
              fill="none"
              stroke="#22D3EE"
              strokeWidth="2"
              className="animate-flow-line"
            />
            <text x="440" y="380" fill="#22D3EE" fontSize="9" fontFamily="monospace" textAnchor="middle">
              Bayesian Routing & Models
            </text>

            {/* 8. Connection: Manager -> Owner (Preview Delivery) */}
            <path
              d="M 270 150 C 210 180, 180 180, 120 150"
              fill="none"
              stroke="#27272a"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
            <text x="195" y="180" fill="#71717a" fontSize="9" fontFamily="monospace" textAnchor="middle">
              Live Preview Approval
            </text>

            {/* NODE 1: Owner (You) */}
            <g
              transform="translate(40, 95)"
              className="cursor-pointer group"
              onClick={() => setSelectedRole('OWNER')}
            >
              <rect
                width="85"
                height="70"
                fill={selectedRole === 'OWNER' ? '#1c1917' : '#141416'}
                stroke={selectedRole === 'OWNER' ? '#D4FF00' : '#3f3f46'}
                strokeWidth={selectedRole === 'OWNER' ? 2 : 1}
                rx="4"
              />
              <circle cx="24" cy="22" r="10" fill="#27272a" />
              <User x="17" y="15" width="14" height="14" textAnchor="middle" className="text-white" />
              <text x="42" y="26" fill="#ffffff" fontSize="12" fontWeight="bold" fontFamily="sans-serif">
                OWNER
              </text>
              <text x="42.5" y="46" fill="#D4FF00" fontSize="9" fontFamily="monospace">
                Level 2 Autonomy
              </text>
              <text x="42.5" y="58" fill="#71717a" fontSize="8" fontFamily="monospace">
                You (Founder)
              </text>
            </g>

            {/* NODE 2: Manager Agent (Atlas) */}
            <g
              transform="translate(270, 85)"
              className="cursor-pointer group"
              onClick={() => setSelectedRole('MANAGER')}
            >
              <rect
                width="125"
                height="80"
                fill={selectedRole === 'MANAGER' ? '#18181b' : '#121214'}
                stroke={selectedRole === 'MANAGER' ? '#D4FF00' : '#27272a'}
                strokeWidth={selectedRole === 'MANAGER' ? 2 : 1}
                rx="4"
              />
              <rect x="0" y="0" width="125" height="4" fill="#EAB308" />
              <text x="12" y="24" fill="#71717a" fontSize="9" fontFamily="monospace">
                01 // MANAGER
              </text>
              <text x="12" y="42" fill="#ffffff" fontSize="14" fontWeight="bold" fontFamily="sans-serif">
                Atlas
              </text>
              <text x="12" y="58" fill="#EAB308" fontSize="9" fontFamily="monospace">
                Spec & Tasks
              </text>
              <text x="12" y="70" fill="#71717a" fontSize="8" fontFamily="monospace">
                {manager?.assignedModel}
              </text>
            </g>

            {/* NODE 3: Developer Agent (Cipher) */}
            <g
              transform="translate(510, 50)"
              className="cursor-pointer group"
              onClick={() => setSelectedRole('DEVELOPER')}
            >
              <rect
                width="130"
                height="85"
                fill={selectedRole === 'DEVELOPER' ? '#18181b' : '#121214'}
                stroke={selectedRole === 'DEVELOPER' ? '#D4FF00' : '#27272a'}
                strokeWidth={selectedRole === 'DEVELOPER' ? 2 : 1}
                rx="4"
              />
              <rect x="0" y="0" width="130" height="4" fill="#D4FF00" />
              <text x="12" y="24" fill="#71717a" fontSize="9" fontFamily="monospace">
                02 // DEVELOPER
              </text>
              <text x="12" y="42" fill="#ffffff" fontSize="14" fontWeight="bold" fontFamily="sans-serif">
                Cipher
              </text>
              <text x="12" y="58" fill="#D4FF00" fontSize="9" fontFamily="monospace">
                Building Code
              </text>
              <text x="12" y="72" fill="#71717a" fontSize="8" fontFamily="monospace">
                {developer?.assignedModel}
              </text>
              <circle cx="112" cy="22" r="3" fill="#D4FF00" className="animate-ping" />
            </g>

            {/* NODE 4: QA Engineer (Vigil) */}
            <g
              transform="translate(510, 290)"
              className="cursor-pointer group"
              onClick={() => setSelectedRole('QA')}
            >
              <rect
                width="130"
                height="85"
                fill={selectedRole === 'QA' ? '#18181b' : '#121214'}
                stroke={selectedRole === 'QA' ? '#34D399' : '#27272a'}
                strokeWidth={selectedRole === 'QA' ? 2 : 1}
                rx="4"
              />
              <rect x="0" y="0" width="130" height="4" fill="#34D399" />
              <text x="12" y="24" fill="#71717a" fontSize="9" fontFamily="monospace">
                03 // QA ENGINEER
              </text>
              <text x="12" y="42" fill="#ffffff" fontSize="14" fontWeight="bold" fontFamily="sans-serif">
                Vigil
              </text>
              <text x="12" y="58" fill="#34D399" fontSize="9" fontFamily="monospace">
                Test Synthesis
              </text>
              <text x="12" y="72" fill="#71717a" fontSize="8" fontFamily="monospace">
                {qa?.assignedModel}
              </text>
            </g>

            {/* NODE 5: Docker Container Sandbox */}
            <g
              transform="translate(740, 160)"
              className="cursor-pointer group"
              onClick={() => setSelectedRole('SANDBOX')}
            >
              <rect
                width="110"
                height="85"
                fill="#0c1712"
                stroke={selectedRole === 'SANDBOX' ? '#10B981' : '#065F46'}
                strokeWidth="2"
                rx="4"
              />
              <rect x="0" y="0" width="110" height="4" fill="#10B981" />
              <text x="12" y="24" fill="#34D399" fontSize="9" fontFamily="monospace" fontWeight="bold">
                ISOLATION BOX
              </text>
              <text x="12" y="42" fill="#ffffff" fontSize="13" fontWeight="bold" fontFamily="sans-serif">
                Docker Sandbox
              </text>
              <text x="12" y="58" fill="#10B981" fontSize="9" fontFamily="monospace">
                Air-Gapped (FR-29)
              </text>
              <text x="12" y="72" fill="#6EE7B7" fontSize="8" fontFamily="monospace">
                Quota: 1GB RAM / 1 Core
              </text>
            </g>

            {/* NODE 6: HR Director (Talos) */}
            <g
              transform="translate(270, 330)"
              className="cursor-pointer group"
              onClick={() => setSelectedRole('HR')}
            >
              <rect
                width="125"
                height="80"
                fill={selectedRole === 'HR' ? '#18181b' : '#121214'}
                stroke={selectedRole === 'HR' ? '#22D3EE' : '#27272a'}
                strokeWidth={selectedRole === 'HR' ? 2 : 1}
                rx="4"
              />
              <rect x="0" y="0" width="125" height="4" fill="#22D3EE" />
              <text x="12" y="24" fill="#71717a" fontSize="9" fontFamily="monospace">
                04 // HR DIRECTOR
              </text>
              <text x="12" y="42" fill="#ffffff" fontSize="14" fontWeight="bold" fontFamily="sans-serif">
                Talos
              </text>
              <text x="12" y="58" fill="#22D3EE" fontSize="9" fontFamily="monospace">
                Cost Router
              </text>
              <text x="12" y="70" fill="#71717a" fontSize="8" fontFamily="monospace">
                {hr?.assignedModel}
              </text>
            </g>
          </svg>
        </div>

        {/* Right Side: Selected Agent Inspector & Controller (4 cols) */}
        <div className="lg:col-span-4 p-5 bg-[#121214] border-t lg:border-t-0 lg:border-l border-neutral-800 flex flex-col justify-between">
          <div>
            {selectedRole === 'OWNER' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-3 border-b border-neutral-800">
                  <User className="w-5 h-5 text-[#D4FF00]" />
                  <div>
                    <h3 className="font-headline font-black text-lg text-white">Project Owner (You)</h3>
                    <div className="text-xs font-mono text-neutral-400">Governance & Autonomy Level 2</div>
                  </div>
                </div>
                <p className="text-xs text-neutral-300 leading-relaxed font-sans">
                  You specify goals, set budgets, and approve critical checkpoints. Under Level 2 (default), you approve the specification, model swaps, and final preview.
                </p>
                <div className="p-3 bg-neutral-900 border border-neutral-800 text-xs font-mono space-y-1.5">
                  <div className="text-neutral-500">AUTHORITY CONTROLS:</div>
                  <div className="text-white">✓ One-Click Agent Takeover (FR-53)</div>
                  <div className="text-white">✓ Budget Cap Enforcer (FR-45)</div>
                  <div className="text-white">✓ Instant Pause / Cancel (FR-52)</div>
                </div>
              </div>
            )}

            {selectedRole === 'SANDBOX' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-3 border-b border-neutral-800">
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                  <div>
                    <h3 className="font-headline font-black text-lg text-white">Docker Isolation Sandbox</h3>
                    <div className="text-xs font-mono text-emerald-400">Air-Gapped Container Runtime</div>
                  </div>
                </div>
                <p className="text-xs text-neutral-300 leading-relaxed">
                  Generated code and automated tests execute strictly inside ephemeral containers. No host filesystem access, no container socket access, and no network access during test runs.
                </p>
                <div className="p-3 bg-neutral-900 border border-neutral-800 text-xs font-mono space-y-1.5">
                  <div className="text-neutral-500">CONTAINER SECURITY SPECS:</div>
                  <div className="text-neutral-300">CPU Limit: 1.0 Core (cgroups)</div>
                  <div className="text-neutral-300">Memory Cap: 1024 MB</div>
                  <div className="text-neutral-300">Timeout: 60,000 ms</div>
                  <div className="text-emerald-400">Verdict: Real Exit Code 0 = Pass</div>
                </div>
              </div>
            )}

            {selectedRole !== 'OWNER' && selectedRole !== 'SANDBOX' && (
              (() => {
                const agent = getAgent(selectedRole as Role);
                if (!agent) return null;
                return (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
                      <div>
                        <div className="text-[10px] font-mono text-neutral-500 uppercase">
                          Role: {agent.role}
                        </div>
                        <h3 className="font-headline font-black text-xl text-white">{agent.name}</h3>
                      </div>
                      <span className="px-2 py-0.5 text-[10px] font-mono bg-[#D4FF00]/10 border border-[#D4FF00] text-[#D4FF00] font-bold">
                        {agent.mode}
                      </span>
                    </div>

                    <div className="space-y-2 text-xs font-mono">
                      <div className="flex justify-between py-1 border-b border-neutral-800/60">
                        <span className="text-neutral-500">Model Assigned:</span>
                        <span className="text-white font-bold">{agent.assignedModel}</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-neutral-800/60">
                        <span className="text-neutral-500">Current Task:</span>
                        <span className="text-white truncate max-w-[180px]">{agent.currentTask}</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-neutral-800/60">
                        <span className="text-neutral-500">Quality Score:</span>
                        <span className="text-[#D4FF00] font-bold">{(agent.score * 100).toFixed(0)}% (Smoothed)</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-neutral-800/60">
                        <span className="text-neutral-500">Tasks Delivered:</span>
                        <span className="text-white">{agent.tasksCompleted} tasks</span>
                      </div>
                    </div>

                    <div className="p-3 bg-neutral-900 border border-neutral-800 space-y-2">
                      <div className="text-[10px] font-mono text-neutral-500 uppercase">
                        Current Agent Thought Loop:
                      </div>
                      <p className="text-xs text-neutral-300 font-mono italic">
                        "{agent.role === 'DEVELOPER'
                          ? 'Generating HMAC-SHA256 timestamp signature verification for Stripe payload. Preparing structured file diff.'
                          : agent.role === 'QA'
                          ? 'Executing node:test suite in container sandbox with timeout limit of 60s.'
                          : agent.role === 'MANAGER'
                          ? 'Checking acceptance criteria scenarios against implemented task milestones.'
                          : 'Evaluating cost per token efficiency. Recommending model retention.'}"
                      </p>
                    </div>

                    {/* Action Controls for this Agent */}
                    <div className="pt-2 flex gap-3">
                      <button
                        onClick={() => onToggleCoPilot(agent.role)}
                        className={`flex-1 py-2 text-xs font-mono font-bold uppercase border transition-colors ${
                          agent.mode === 'CO_PILOT'
                            ? 'border-[#D4FF00] bg-[#D4FF00] text-black'
                            : 'border-neutral-700 hover:border-white text-white'
                        }`}
                      >
                        {agent.mode === 'CO_PILOT' ? 'Disable Co-Pilot' : 'Co-Pilot Mode (FR-59)'}
                      </button>

                      <button
                        onClick={() => onTakeoverRole(agent.role)}
                        className="flex-1 py-2 bg-[#D4FF00] hover:bg-white text-black font-headline font-black text-xs uppercase tracking-wider transition-colors"
                      >
                        Take Over Role (FR-53)
                      </button>
                    </div>
                  </div>
                );
              })()
            )}
          </div>

          <div className="pt-4 border-t border-neutral-800 text-[10px] font-mono text-neutral-500 flex justify-between">
            <span>Graph State: Active</span>
            <span>Packet Pulse: 2.4s</span>
          </div>
        </div>
      </div>
    </div>
  );
};
