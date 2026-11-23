import type {
  BugReport,
  FileChange,
  PlannedTask,
  QAOutput,
  StructuredSpecification,
} from './types.ts';

export class QAAgent {
  public static getSystemPrompt(): string {
    return `You are the Lead QA Automation Engineer for TeamForge, an autonomous software development agency.
Your responsibilities:
1. Synthesize executable automated tests based strictly on the acceptance criteria and implemented code.
2. Write tests using native, lightweight test frameworks (e.g., node:test, jest, vitest) that execute reliably in a container sandbox.
3. Assert both happy path and edge case scenarios (invalid inputs, boundary conditions).
4. Specify the exact shell command to execute the test suite (e.g., "node --test tests/auth.test.mjs").
5. The tests MUST exit with code 0 on success and a non-zero code on failure.`;
  }

  /**
   * Builds the prompt requesting executable tests for the implemented task (FR-15).
   */
  public static buildPrompt(
    task: PlannedTask,
    spec: StructuredSpecification,
    implementedFiles: FileChange[]
  ): string {
    const relevantCriteria = spec.acceptanceCriteria.filter((ac) =>
      task.acceptanceCriteriaIds.includes(ac.id)
    );

    let prompt = `TASK BEING TESTED:
- ID: ${task.id}
- Title: ${task.title}
- Description: ${task.description}

ACCEPTANCE CRITERIA TO VERIFY:
${relevantCriteria
  .map((ac) => `- [${ac.id}] ${ac.description}\n  Scenario: ${ac.testableScenario}`)
  .join('\n')}

IMPLEMENTED CODE CHANGES:
${implementedFiles
  .map(
    (f) =>
      `--- File: ${f.filePath} (${f.action}) ---\n${f.content || '(deleted)'}\n`
  )
  .join('\n')}

Please generate executable test files and the command to run them.
Respond strictly with JSON in this format:
{
  "testSummary": "Brief overview of what scenarios are covered",
  "testFiles": [
    {
      "filePath": "tests/task-test.test.mjs",
      "action": "CREATE",
      "content": "... executable test code ..."
    }
  ],
  "testCommand": "node --test tests/task-test.test.mjs"
}`;

    return prompt;
  }

  /**
   * Validates QA agent output to ensure executable test file and command are present (FR-15).
   */
  public static validateOutput(output: any): QAOutput {
    if (!output || typeof output !== 'object') {
      throw new Error('QA output must be a valid JSON object.');
    }

    if (!output.testCommand || typeof output.testCommand !== 'string') {
      throw new Error('QA output must specify a valid "testCommand" string.');
    }

    if (!Array.isArray(output.testFiles) || output.testFiles.length === 0) {
      throw new Error('QA output must contain at least one executable test file in "testFiles".');
    }

    for (const file of output.testFiles) {
      if (!file.filePath || !file.content) {
        throw new Error(`QA test file must have filePath and content: ${JSON.stringify(file)}`);
      }
    }

    return {
      testSummary: output.testSummary || 'Automated test suite',
      testFiles: output.testFiles,
      testCommand: output.testCommand,
    };
  }

  /**
   * FR-16 & FR-17: Formulates a structured Bug Report from sandbox test execution failure.
   */
  public static synthesizeBugReport(
    task: PlannedTask,
    testCommand: string,
    executionResult: { exitCode: number; stdout: string; stderr: string }
  ): BugReport {
    let failureSummary = `Test execution failed with non-zero exit code: ${executionResult.exitCode}`;

    if (executionResult.stderr && executionResult.stderr.trim().length > 0) {
      const firstLines = executionResult.stderr.trim().split('\n').slice(0, 3).join(' | ');
      failureSummary += ` - Stderr: ${firstLines}`;
    } else if (executionResult.stdout && executionResult.stdout.trim().length > 0) {
      const match = executionResult.stdout.match(/✖[^\n]+/);
      if (match) {
        failureSummary += ` - Details: ${match[0]}`;
      }
    }

    return {
      taskId: task.id,
      testCommand,
      exitCode: executionResult.exitCode,
      stdout: executionResult.stdout,
      stderr: executionResult.stderr,
      failureSummary,
    };
  }
}
