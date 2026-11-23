export type Role = 'MANAGER' | 'DEVELOPER' | 'QA' | 'HR';

export type TaskDifficulty = 1 | 2 | 3;

export type FileAction = 'CREATE' | 'UPDATE' | 'DELETE';

export interface FileChange {
  filePath: string;
  action: FileAction;
  content?: string;
}

export interface AcceptanceCriterion {
  id: string;
  description: string;
  testableScenario: string;
}

export interface StructuredSpecification {
  summary: string;
  targetAudience: string;
  features: string[];
  technologyChoices: {
    frontend: string;
    backend: string;
    database?: string;
    styling?: string;
  };
  acceptanceCriteria: AcceptanceCriterion[];
}

export interface PlannedTask {
  id: string;
  title: string;
  description: string;
  role: Role;
  taskType: string;               // e.g. 'SETUP', 'API', 'UI_COMPONENT', 'TEST'
  difficulty: TaskDifficulty;     // 1 to 3 (FR-10)
  dependencies: string[];         // task IDs this task depends on
  acceptanceCriteriaIds: string[];
}

export interface ManagerPlanningResult {
  needsClarification: boolean;
  clarifyingQuestions?: string[];
  specification?: StructuredSpecification;
  tasks?: PlannedTask[];
}

export interface DeveloperOutput {
  summary: string;
  setupCommands: string[];        // setup and installation commands (FR-13)
  fileChanges: FileChange[];      // structured file modifications (FR-13)
}

export interface BugReport {
  taskId: string;
  testCommand: string;
  exitCode: number;
  stdout: string;
  stderr: string;
  failureSummary: string;
}

export interface QAOutput {
  testSummary: string;
  testFiles: FileChange[];        // executable tests (FR-15)
  testCommand: string;            // command to run tests in sandbox (e.g. 'node --test')
}

export type TaskLoopStatus = 'PASSED' | 'FAILED' | 'ESCALATED_MODEL' | 'ESCALATED_OWNER';

export interface LoopResult {
  status: TaskLoopStatus;
  attempts: number;
  finalExitCode: number;
  bugHistory: BugReport[];
  modelEscalated: boolean;
}

// -------------------------------------------------------------
// Autonomy & Approval Types (FR-47 to FR-52)
// -------------------------------------------------------------
export type AutonomyLevel = 'LEVEL_1' | 'LEVEL_2' | 'LEVEL_3';

export type ApprovalAction =
  | 'SPEC_REVIEW'
  | 'TASK_BATCH'
  | 'CODE_CHANGES'
  | 'MODEL_SWAP'
  | 'FINAL_DELIVERY';

export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED';

export interface ApprovalRecord {
  id: string;
  projectId: string;
  action: ApprovalAction;
  status: ApprovalStatus;
  payload: any;
  ownerComments?: string;
  expiresAt: Date;
  decidedAt?: Date;
  createdAt: Date;
}

// -------------------------------------------------------------
// Human Takeover & Agent Modes (FR-53 to FR-59)
// -------------------------------------------------------------
export type AgentOperatingMode = 'AUTONOMOUS' | 'CO_PILOT' | 'PAUSED' | 'HUMAN_TAKEOVER';

export interface AgentConfiguration {
  role: Role;
  mode: AgentOperatingMode;
  customInstructions?: string; // FR-59
  pinnedModelId?: string;
}

export interface HumanTaskItem {
  id: string;
  projectId: string;
  taskId?: string;
  role: Role;
  context: any;
  status: 'PENDING' | 'RESOLVED';
  resolutionNotes?: string;
  createdAt: Date;
}

export interface HandBackSummary {
  role: Role;
  ownerNotes?: string;
  modifiedFiles: string[];
  summaryText: string;
}
