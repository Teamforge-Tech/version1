export type Role = 'MANAGER' | 'DEVELOPER' | 'QA' | 'HR';
export type AutonomyLevel = 'LEVEL_1' | 'LEVEL_2' | 'LEVEL_3';
export type AgentMode = 'AUTONOMOUS' | 'CO_PILOT' | 'PAUSED' | 'HUMAN_TAKEOVER';

export interface AgentState {
  role: Role;
  name: string;
  title: string;
  assignedModel: string;
  status: 'ACTIVE' | 'THINKING' | 'EXECUTING' | 'PAUSED' | 'HUMAN';
  mode: AgentMode;
  currentTask?: string;
  tasksCompleted: number;
  score: number;
}

export type TaskStatus = 'PENDING' | 'RUNNING' | 'TESTING' | 'PASSED' | 'FAILED' | 'ESCALATED';

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  role: Role;
  taskType: string;
  difficulty: 1 | 2 | 3;
  status: TaskStatus;
  dependencies: string[];
  actualCostUSD: number;
  exitCode?: number;
  filesModified?: string[];
}

export interface ProjectData {
  id: string;
  name: string;
  goal: string;
  autonomyLevel: AutonomyLevel;
  budgetLimitUSD: number;
  totalSpendUSD: number;
  status: 'BUILDING' | 'SPEC_REVIEW' | 'FINAL_REVIEW' | 'DELIVERED' | 'PAUSED';
  previewActive: boolean;
  previewExpiresInSec: number;
}

export interface EventLog {
  id: string;
  timestamp: string;
  type: 'MESSAGE' | 'DECISION' | 'ROUTING' | 'APPROVAL' | 'COST' | 'TEST' | 'ERROR';
  role?: Role;
  message: string;
  costUSD?: number;
}

export interface ScoreboardRow {
  modelId: string;
  role: Role;
  difficulty: number;
  score: number;
  passRatePercent: number;
  firstTryRatePercent: number;
  avgCostUSD: number;
  runCount: number;
  recommendation: 'KEEP' | 'PROBATION' | 'SWAP';
}
