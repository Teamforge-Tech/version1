import React from 'react';
import { ArrowRight, Terminal, Cpu, ShieldCheck, Zap, Activity, Layers, CheckCircle2 } from 'lucide-react';

interface LandingPageProps {
  onEnterStudio: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ onEnterStudio }) => {
  return (
    <div className="min-h-screen bg-[#09090b] text-neutral-100 flex flex-col font-sans selection:bg-[#D4FF00] selection:text-black">
      {/* Top Navigation */}
      <header className="border-b border-neutral-800/80 px-6 lg:px-16 py-5 flex items-center justify-between sticky top-0 bg-[#09090b]/90 backdrop-blur-md z-40">
        <div className="flex items-center gap-3">
          <span className="w-3 h-3 bg-[#D4FF00] rounded-none animate-pulse"></span>
          <span className="font-headline tracking-tighter text-2xl font-black uppercase text-white">
            TEAMFORGE<span className="text-[#D4FF00]">®</span>
          </span>
          <span className="hidden md:inline-block text-xs uppercase tracking-widest text-neutral-500 font-mono pl-3 border-l border-neutral-800">
            AUTONOMOUS AI ENGINEERING AGENCY
          </span>
        </div>

        <div className="flex items-center gap-6">
          <button
            onClick={onEnterStudio}
            className="group relative px-6 py-2.5 bg-white text-black font-headline font-extrabold text-sm uppercase tracking-wider hover:bg-[#D4FF00] transition-colors duration-200 flex items-center gap-2"
          >
            <span>Enter Studio</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </button>
        </div>
      </header>

      {/* Hero Section (Bulletproof Style: Ultra-bold, stark, unapologetic) */}
      <main className="flex-1">
        <section className="px-6 lg:px-16 pt-16 pb-20 border-b border-neutral-800">
          <div className="max-w-7xl mx-auto">
            <div className="inline-flex items-center gap-2 px-3 py-1 border border-neutral-700 bg-neutral-900/80 text-[#D4FF00] font-mono text-xs uppercase tracking-widest mb-8">
              <Zap className="w-3.5 h-3.5" />
              <span>Next-Gen Multi-Agent Software Development</span>
            </div>

            <h1 className="font-headline text-5xl sm:text-7xl lg:text-9xl font-black uppercase tracking-tight leading-[0.88] text-white mb-8">
              CREATE.<br />
              SOFTWARE.<br />
              THROUGH.<br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#D4FF00] via-yellow-200 to-white">
                AUTONOMY.
              </span>
            </h1>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end pt-4">
              <p className="lg:col-span-8 text-xl sm:text-2xl text-neutral-300 font-normal leading-relaxed max-w-3xl">
                The world’s first autonomous AI engineering department. Hire an elite squad of AI employees—<strong className="text-white font-semibold">Manager, Developer, QA, and HR</strong>—to architect, build, verify, and ship production web applications from a single plain-language goal.
              </p>

              <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col gap-4">
                <button
                  onClick={onEnterStudio}
                  className="w-full py-4 px-8 bg-[#D4FF00] text-black font-headline font-black text-lg uppercase tracking-wider hover:bg-white transition-colors duration-200 text-center flex items-center justify-center gap-3 shadow-[0_0_30px_rgba(212,255,0,0.3)]"
                >
                  <span>Hire Your Team</span>
                  <ArrowRight className="w-5 h-5" />
                </button>
                <div className="text-xs font-mono text-neutral-400 text-center lg:text-left flex items-center justify-center lg:justify-start gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                  <span>BYOK Multi-Provider • Docker Sandboxed • Level 1-3 Autonomy</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Bulletproof-Style Kinetic Ticker Tape */}
        <div className="bg-[#D4FF00] text-black py-3.5 overflow-hidden font-headline font-black text-base sm:text-lg uppercase tracking-widest border-y border-black">
          <div className="animate-ticker whitespace-nowrap flex items-center">
            <span className="mx-6">★ 60% ZERO-TOUCH BUILDS</span>
            <span className="mx-6">★ AUTHORITATIVE DOCKER SANDBOX (EXIT CODE 0)</span>
            <span className="mx-6">★ $0.0015 / TASK COST ROUTING</span>
            <span className="mx-6">★ HR AGENT BAYESIAN BENCHMARKING</span>
            <span className="mx-6">★ INSTANT HUMAN TAKEOVER GATES</span>
            <span className="mx-6">★ 30-MINUTE LIVE WEB APP PREVIEW</span>
            {/* Repeated for seamless loop */}
            <span className="mx-6">★ 60% ZERO-TOUCH BUILDS</span>
            <span className="mx-6">★ AUTHORITATIVE DOCKER SANDBOX (EXIT CODE 0)</span>
            <span className="mx-6">★ $0.0015 / TASK COST ROUTING</span>
            <span className="mx-6">★ HR AGENT BAYESIAN BENCHMARKING</span>
            <span className="mx-6">★ INSTANT HUMAN TAKEOVER GATES</span>
            <span className="mx-6">★ 30-MINUTE LIVE WEB APP PREVIEW</span>
          </div>
        </div>

        {/* Agency Roster: The 4 Autonomous Employees */}
        <section className="px-6 lg:px-16 py-24 border-b border-neutral-800">
          <div className="max-w-7xl mx-auto">
            <div className="flex flex-col md:flex-row md:items-end justify-between mb-16 gap-6">
              <div>
                <span className="font-mono text-[#D4FF00] text-sm uppercase tracking-widest block mb-2">[ 01 — THE ROSTER ]</span>
                <h2 className="font-headline text-4xl sm:text-6xl font-black uppercase tracking-tight text-white">
                  Meet Your AI Department.
                </h2>
              </div>
              <p className="text-neutral-400 max-w-md text-base">
                Each agent is a specialized cognitive role with distinct toolsets, strict boundary enforcement, and human takeover overrides.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {/* Manager */}
              <div className="bg-neutral-900/60 border border-neutral-800 hover:border-[#D4FF00]/80 p-8 flex flex-col justify-between transition-all duration-300 group">
                <div>
                  <div className="flex justify-between items-start mb-6">
                    <span className="font-mono text-xs text-neutral-500 group-hover:text-[#D4FF00]">01 // LEAD</span>
                    <Layers className="w-6 h-6 text-neutral-400 group-hover:text-white" />
                  </div>
                  <h3 className="font-headline text-2xl font-black uppercase text-white mb-2">The Manager</h3>
                  <div className="text-xs font-mono text-[#D4FF00] mb-4">SPEC & TASK DAG PLANNING</div>
                  <p className="text-neutral-400 text-sm leading-relaxed mb-6">
                    Translates raw plain-language goals into structured specifications, acceptance criteria scenarios, and dependency-mapped task graphs.
                  </p>
                </div>
                <div className="pt-4 border-t border-neutral-800/80 text-xs font-mono text-neutral-500">
                  Tooling: Requirements Parser, DAG Validator, Interactive Q&A
                </div>
              </div>

              {/* Developer */}
              <div className="bg-neutral-900/60 border border-neutral-800 hover:border-[#D4FF00]/80 p-8 flex flex-col justify-between transition-all duration-300 group">
                <div>
                  <div className="flex justify-between items-start mb-6">
                    <span className="font-mono text-xs text-neutral-500 group-hover:text-[#D4FF00]">02 // ARCHITECT</span>
                    <Terminal className="w-6 h-6 text-neutral-400 group-hover:text-white" />
                  </div>
                  <h3 className="font-headline text-2xl font-black uppercase text-white mb-2">The Developer</h3>
                  <div className="text-xs font-mono text-[#D4FF00] mb-4">MODULAR CODE WRITER</div>
                  <p className="text-neutral-400 text-sm leading-relaxed mb-6">
                    Writes production-grade TypeScript/React code through structured file operations (Create, Update, Delete) with self-healing bug cycles.
                  </p>
                </div>
                <div className="pt-4 border-t border-neutral-800/80 text-xs font-mono text-neutral-500">
                  Tooling: Path-Sanitized Workspace, Shell Executor, File Diff Engine
                </div>
              </div>

              {/* QA */}
              <div className="bg-neutral-900/60 border border-neutral-800 hover:border-[#D4FF00]/80 p-8 flex flex-col justify-between transition-all duration-300 group">
                <div>
                  <div className="flex justify-between items-start mb-6">
                    <span className="font-mono text-xs text-neutral-500 group-hover:text-[#D4FF00]">03 // ADVERSARIAL</span>
                    <ShieldCheck className="w-6 h-6 text-neutral-400 group-hover:text-white" />
                  </div>
                  <h3 className="font-headline text-2xl font-black uppercase text-white mb-2">The QA Engineer</h3>
                  <div className="text-xs font-mono text-[#D4FF00] mb-4">CONTAINERIZED TESTING</div>
                  <p className="text-neutral-400 text-sm leading-relaxed mb-6">
                    Synthesizes real executable tests in air-gapped Docker sandboxes. The authoritative verdict is the process exit code (`0 = pass`), never model claims.
                  </p>
                </div>
                <div className="pt-4 border-t border-neutral-800/80 text-xs font-mono text-neutral-500">
                  Tooling: Docker Container API, Resource Quota Enforcer, Log Truncator
                </div>
              </div>

              {/* HR */}
              <div className="bg-neutral-900/60 border border-neutral-800 hover:border-[#D4FF00]/80 p-8 flex flex-col justify-between transition-all duration-300 group">
                <div>
                  <div className="flex justify-between items-start mb-6">
                    <span className="font-mono text-xs text-neutral-500 group-hover:text-[#D4FF00]">04 // GOVERNOR</span>
                    <Activity className="w-6 h-6 text-neutral-400 group-hover:text-white" />
                  </div>
                  <h3 className="font-headline text-2xl font-black uppercase text-white mb-2">The HR Director</h3>
                  <div className="text-xs font-mono text-[#D4FF00] mb-4">COST ROUTING & BENCHMARKING</div>
                  <p className="text-neutral-400 text-sm leading-relaxed mb-6">
                    Empirically tracks model performance using Bayesian smoothing. Routes tasks to the cheapest qualifying model, saving 25–40% on API costs.
                  </p>
                </div>
                <div className="pt-4 border-t border-neutral-800/80 text-xs font-mono text-neutral-500">
                  Tooling: Bayesian Scoring Math, Budget Circuit Breaker, Scoreboard Generator
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Selected Agency Deliverables / Case Studies */}
        <section className="px-6 lg:px-16 py-24 border-b border-neutral-800 bg-neutral-950/40">
          <div className="max-w-7xl mx-auto">
            <div className="flex flex-col md:flex-row md:items-end justify-between mb-16 gap-6">
              <div>
                <span className="font-mono text-[#D4FF00] text-sm uppercase tracking-widest block mb-2">[ 02 — WORK ]</span>
                <h2 className="font-headline text-4xl sm:text-6xl font-black uppercase tracking-tight text-white">
                  Built by TeamForge.
                </h2>
              </div>
              <p className="text-neutral-400 max-w-md text-base">
                Autonomous builds completed without human intervention, verified inside real sandboxes and delivered to owners.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {/* Project 1 */}
              <div className="border border-neutral-800 bg-neutral-900/50 p-6 flex flex-col justify-between hover:border-neutral-700 transition-colors">
                <div>
                  <div className="flex justify-between items-center text-xs font-mono text-neutral-500 mb-4">
                    <span>FINTECH / API</span>
                    <span className="text-emerald-400 flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> DELIVERED</span>
                  </div>
                  <h3 className="font-headline text-xl font-bold uppercase text-white mb-3">
                    Stripe Webhook Invoicing Engine
                  </h3>
                  <p className="text-neutral-400 text-sm mb-6">
                    Full payment verification service with signature validation, automated PDF receipts, and customer billing portal.
                  </p>
                </div>
                <div className="pt-4 border-t border-neutral-800 flex justify-between items-center text-xs font-mono">
                  <span className="text-neutral-500">Cost: $4.82 USD</span>
                  <span className="text-[#D4FF00]">12m Build Time</span>
                </div>
              </div>

              {/* Project 2 */}
              <div className="border border-neutral-800 bg-neutral-900/50 p-6 flex flex-col justify-between hover:border-neutral-700 transition-colors">
                <div>
                  <div className="flex justify-between items-center text-xs font-mono text-neutral-500 mb-4">
                    <span>COLLABORATION / WEB</span>
                    <span className="text-emerald-400 flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> DELIVERED</span>
                  </div>
                  <h3 className="font-headline text-xl font-bold uppercase text-white mb-3">
                    Real-Time Kanban Board
                  </h3>
                  <p className="text-neutral-400 text-sm mb-6">
                    Multi-tenant task board with drag-and-drop state machines, live presence sync via WebSockets, and audit trail logs.
                  </p>
                </div>
                <div className="pt-4 border-t border-neutral-800 flex justify-between items-center text-xs font-mono">
                  <span className="text-neutral-500">Cost: $6.15 USD</span>
                  <span className="text-[#D4FF00]">18m Build Time</span>
                </div>
              </div>

              {/* Project 3 */}
              <div className="border border-neutral-800 bg-neutral-900/50 p-6 flex flex-col justify-between hover:border-neutral-700 transition-colors">
                <div>
                  <div className="flex justify-between items-center text-xs font-mono text-neutral-500 mb-4">
                    <span>DEVTOOL / ANALYTICS</span>
                    <span className="text-emerald-400 flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> DELIVERED</span>
                  </div>
                  <h3 className="font-headline text-xl font-bold uppercase text-white mb-3">
                    Autonomous Model Scoreboard
                  </h3>
                  <p className="text-neutral-400 text-sm mb-6">
                    High-frequency latency & pass-rate telemetry dashboard with Bayesian smoothing curves and CSV export.
                  </p>
                </div>
                <div className="pt-4 border-t border-neutral-800 flex justify-between items-center text-xs font-mono">
                  <span className="text-neutral-500">Cost: $2.40 USD</span>
                  <span className="text-[#D4FF00]">8m Build Time</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Agency Manifesto / Bottom Call to Action */}
        <section className="px-6 lg:px-16 py-28 text-center bg-black">
          <div className="max-w-4xl mx-auto">
            <span className="font-mono text-[#D4FF00] text-sm uppercase tracking-widest block mb-4">[ 03 — ACTION ]</span>
            <h2 className="font-headline text-5xl sm:text-7xl font-black uppercase tracking-tight text-white mb-8">
              Stop Managing Code.<br />
              Start Directing Agencies.
            </h2>
            <p className="text-xl text-neutral-400 mb-10 max-w-2xl mx-auto">
              Bring your own API keys. Control autonomy from micro-approvals to full hands-off execution.
            </p>
            <button
              onClick={onEnterStudio}
              className="px-10 py-5 bg-[#D4FF00] text-black font-headline font-black text-xl uppercase tracking-wider hover:bg-white transition-all duration-200 inline-flex items-center gap-3 shadow-[0_0_40px_rgba(212,255,0,0.4)]"
            >
              <span>Launch Studio Environment</span>
              <ArrowRight className="w-6 h-6" />
            </button>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-neutral-800 px-6 lg:px-16 py-8 flex flex-col md:flex-row items-center justify-between text-xs font-mono text-neutral-500 gap-4">
        <div>
          © 2026 TEAMFORGE INC. ALL RIGHTS RESERVED. IEEE 29148 SPEC COMPLIANT.
        </div>
        <div className="flex gap-6">
          <span className="hover:text-white cursor-pointer">ARCHITECTURE</span>
          <span className="hover:text-white cursor-pointer">PRIVACY & DPDP</span>
          <span className="hover:text-white cursor-pointer">STATUS: ALL SYSTEMS NOMINAL</span>
        </div>
      </footer>
    </div>
  );
};
