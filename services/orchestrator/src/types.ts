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
