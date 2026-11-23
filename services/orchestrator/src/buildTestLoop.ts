import type {
  BugReport,
  DeveloperOutput,
  FileChange,
  LoopResult,
  PlannedTask,
  QAOutput,
  StructuredSpecification,
} from './types.ts';
import { DeveloperAgent } from './developer.ts';
import { QAAgent } from './qa.ts';

export interface WorkspaceAdapter {
  applyBatch(changes: FileChange[]): Promise<void>;
  readFile(filePath: string): Promise<string>;
}

export interface RunnerAdapter {
  execute(options: {
    cwd: string;
    command: string;
    args?: string[];
  }): Promise<{ exitCode: number; stdout: string; stderr: string; timedOut: boolean }>;
}

export type ModelInvoker<T> = (prompt: string, modelName: string) => Promise<T>;

export interface LoopExecutionOptions {
  task: PlannedTask;
  spec: StructuredSpecification;
  workspace: WorkspaceAdapter;
  runner: RunnerAdapter;
  workingDir: string;
  initialModelName: string;
  escalatedModelName?: string;
  devInvoker: ModelInvoker<DeveloperOutput>;
  qaInvoker: ModelInvoker<QAOutput>;
  maxRetries?: number; // default 3 (FR-18)
}

export class BuildTestCoordinator {
  /**
   * Executes the full Build & Test loop for a task according to FR-13 through FR-18.
   */
  public static async executeTask(options: LoopExecutionOptions): Promise<LoopResult> {
    const maxRetries = options.maxRetries ?? 3;
    let currentModelName = options.initialModelName;
    let attempts = 0;
    let modelEscalated = false;
    const bugHistory: BugReport[] = [];
    let lastExitCode = 1;

    let currentBugReport: BugReport | undefined = undefined;

    // Hard cap: maximum 10 model calls per task (FR-46)
    const MAX_TOTAL_CALLS = 10;
    let totalModelCalls = 0;

    while (totalModelCalls < MAX_TOTAL_CALLS) {
      attempts++;
      totalModelCalls += 2; // 1 Dev call + 1 QA call

      // 1. Developer generates code (FR-13, FR-17)
      const devPrompt = DeveloperAgent.buildPrompt(
        options.task,
        options.spec,
        undefined,
        currentBugReport
      );

      const devOutput = await options.devInvoker(devPrompt, currentModelName);
      const validatedDev = DeveloperAgent.validateOutput(devOutput);

      // 2. Apply Developer code changes to sandbox workspace (FR-13, FR-14)
      await options.workspace.applyBatch(validatedDev.fileChanges);

      // 3. QA Agent generates executable tests (FR-15)
      const qaPrompt = QAAgent.buildPrompt(
        options.task,
        options.spec,
        validatedDev.fileChanges
      );

      const qaOutput = await options.qaInvoker(qaPrompt, currentModelName);
      const validatedQa = QAAgent.validateOutput(qaOutput);

      // 4. Write test files to workspace
      await options.workspace.applyBatch(validatedQa.testFiles);

      // 5. Run tests inside isolated sandbox (FR-15)
      const [cmd, ...args] = validatedQa.testCommand.split(' ');
      const testExecResult = await options.runner.execute({
        cwd: options.workingDir,
        command: cmd,
        args,
      });

      lastExitCode = testExecResult.exitCode;

      // 6. Check authoritative test exit code (FR-16)
      if (testExecResult.exitCode === 0) {
        // Success: Acceptance criteria met!
        return {
          status: 'PASSED',
          attempts,
          finalExitCode: 0,
          bugHistory,
          modelEscalated,
        };
      }

      // Test Failed: Generate bug report (FR-17)
      currentBugReport = QAAgent.synthesizeBugReport(
        options.task,
        validatedQa.testCommand,
        testExecResult
      );
      bugHistory.push(currentBugReport);

      // 7. Check retry limits & escalation policy (FR-18)
      if (attempts >= maxRetries) {
        // Limit reached: Escalate once to a higher-scoring model if available
        if (!modelEscalated && options.escalatedModelName) {
          modelEscalated = true;
          currentModelName = options.escalatedModelName;
          // Give the escalated model one final attempt
          continue;
        }

        // If escalated model also failed (or no escalation model), escalate to owner
        return {
          status: 'ESCALATED_OWNER',
          attempts,
          finalExitCode: lastExitCode,
          bugHistory,
          modelEscalated,
        };
      }
    }

    // Hit hard stop of 10 model calls (FR-46)
    return {
      status: 'FAILED',
      attempts,
      finalExitCode: lastExitCode,
      bugHistory,
      modelEscalated,
    };
  }
}
