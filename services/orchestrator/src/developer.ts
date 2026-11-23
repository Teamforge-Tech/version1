import type {
  BugReport,
  DeveloperOutput,
  PlannedTask,
  StructuredSpecification,
} from './types.ts';

export class DeveloperAgent {
  public static getSystemPrompt(): string {
    return `You are the Lead Developer agent for TeamForge, an autonomous software development agency.
Your responsibilities:
1. Implement the requested task according to the technical specification and acceptance criteria.
2. Output code strictly as structured file modifications (CREATE, UPDATE, DELETE).
3. Specify any setup or dependency commands required.
4. Ensure code is complete, correct, properly typed, and has no mock placeholders (TODOs).
5. If addressing a bug report from the QA agent, examine the failure logs, root-cause the defect, and generate the necessary fixes.`;
  }

  /**
   * Formulates the prompt for code generation or bug-fix iteration (FR-13, FR-17).
   */
  public static buildPrompt(
    task: PlannedTask,
    spec: StructuredSpecification,
    existingFilesSummary?: string,
    bugReport?: BugReport
  ): string {
    let prompt = `TASK DETAILS:
- ID: ${task.id}
- Title: ${task.title}
- Description: ${task.description}
- Type: ${task.taskType}
- Target Tech Stack: Frontend: ${spec.technologyChoices.frontend}, Backend: ${spec.technologyChoices.backend}
`;

    if (existingFilesSummary) {
      prompt += `\nCURRENT WORKSPACE FILES:\n${existingFilesSummary}\n`;
    }

    if (bugReport) {
      prompt += `\n🚨 CRITICAL BUG REPORT FROM QA AGENT (Attempt Failed):
- Test Command: ${bugReport.testCommand}
- Exit Code: ${bugReport.exitCode} (Failed)
- Failure Summary: ${bugReport.failureSummary}
- Test Logs / Stack Trace:
${bugReport.stderr || bugReport.stdout}

Please analyze the root cause and provide updated file changes to fix the issue.\n`;
    }

    prompt += `\nPlease respond strictly with JSON matching this schema:
{
  "summary": "Brief explanation of changes and implementation approach",
  "setupCommands": ["npm install ...", ...],
  "fileChanges": [
    {
      "filePath": "src/path/to/file.ts",
      "action": "CREATE" | "UPDATE" | "DELETE",
      "content": "... full file content ..."
    }
  ]
}`;

    return prompt;
  }

  /**
   * Validates the developer model output to ensure schema compliance (FR-13).
   */
  public static validateOutput(output: any): DeveloperOutput {
    if (!output || typeof output !== 'object') {
      throw new Error('Developer output must be a valid JSON object.');
    }

    if (!output.summary || typeof output.summary !== 'string') {
      throw new Error('Developer output missing summary description.');
    }

    const setupCommands = Array.isArray(output.setupCommands) ? output.setupCommands : [];
    const fileChanges = output.fileChanges;

    if (!Array.isArray(fileChanges)) {
      throw new Error('Developer output must contain a "fileChanges" array.');
    }

    for (const change of fileChanges) {
      if (!change.filePath || typeof change.filePath !== 'string') {
        throw new Error(`File change missing valid filePath: ${JSON.stringify(change)}`);
      }
      if (!['CREATE', 'UPDATE', 'DELETE'].includes(change.action)) {
        throw new Error(`Invalid file action "${change.action}". Must be CREATE, UPDATE, or DELETE.`);
      }
      if (change.action !== 'DELETE' && typeof change.content !== 'string') {
        throw new Error(`File change for "${change.filePath}" with action "${change.action}" must have string content.`);
      }
    }

    return {
      summary: output.summary,
      setupCommands,
      fileChanges,
    };
  }
}
