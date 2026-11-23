import type {
  AcceptanceCriterion,
  ManagerPlanningResult,
  PlannedTask,
  StructuredSpecification,
} from './types.ts';

export class ManagerAgent {
  /**
   * System prompt establishing the Manager role's responsibilities.
   */
  public static getSystemPrompt(): string {
    return `You are the Engineering Project Manager for TeamForge, an autonomous software development agency.
Your role:
1. Translate raw user goals into a professional, precise, structured technical specification.
2. Formulate explicit, testable acceptance criteria with clear scenarios.
3. Decompose the specification into sequential and parallel engineering tasks.
4. Assign a difficulty rating (1: Simple/Boilerplate, 2: Standard CRUD/Feature, 3: Complex Logic/Algorithm) to each task.
5. Identify clear dependencies between tasks (ensuring a Directed Acyclic Graph with no circular loops).

If the goal is ambiguous or lacks critical requirements, specify clarifying questions. Otherwise, produce the finalized specification and task breakdown.`;
  }

  /**
   * Generates the prompt requesting either clarification or full spec & task plan.
   */
  public static buildPlanningPrompt(goal: string, ownerClarifications?: Record<string, string>): string {
    let prompt = `PROJECT GOAL: "${goal}"\n`;

    if (ownerClarifications && Object.keys(ownerClarifications).length > 0) {
      prompt += `\nOWNER CLARIFICATIONS:\n`;
      for (const [q, a] of Object.entries(ownerClarifications)) {
        prompt += `- Q: ${q}\n  A: ${a}\n`;
      }
    }

    prompt += `\nPlease respond strictly with JSON in the following schema:
{
  "needsClarification": boolean,
  "clarifyingQuestions": ["Question 1", ...],
  "specification": {
    "summary": "...",
    "targetAudience": "...",
    "features": ["Feature 1", ...],
    "technologyChoices": {
      "frontend": "React + Vite",
      "backend": "Node.js / Express",
      "database": "SQLite / In-Memory",
      "styling": "Tailwind CSS"
    },
    "acceptanceCriteria": [
      {
        "id": "AC-1",
        "description": "...",
        "testableScenario": "Given ... When ... Then ..."
      }
    ]
  },
  "tasks": [
    {
      "id": "TASK-1",
      "title": "...",
      "description": "...",
      "role": "DEVELOPER",
      "taskType": "SETUP",
      "difficulty": 1,
      "dependencies": [],
      "acceptanceCriteriaIds": ["AC-1"]
    }
  ]
}`;
    return prompt;
  }

  /**
   * Validates the structured output from the LLM to guarantee schema compliance,
   * difficulty rating validity (1 to 3), and DAG dependency consistency.
   */
  public static validatePlan(output: any): ManagerPlanningResult {
    if (!output || typeof output !== 'object') {
      throw new Error('Invalid Manager output: response must be a JSON object.');
    }

    if (output.needsClarification) {
      if (!Array.isArray(output.clarifyingQuestions) || output.clarifyingQuestions.length === 0) {
        throw new Error('Manager requested clarification but provided no clarifying questions.');
      }
      return {
        needsClarification: true,
        clarifyingQuestions: output.clarifyingQuestions,
      };
    }

    const spec = output.specification;
    if (!spec || !spec.summary || !Array.isArray(spec.features) || !Array.isArray(spec.acceptanceCriteria)) {
      throw new Error('Specification must contain summary, features, and acceptanceCriteria.');
    }

    if (spec.acceptanceCriteria.length === 0) {
      throw new Error('Specification must contain at least one testable acceptance criterion.');
    }

    const tasks: PlannedTask[] = output.tasks;
    if (!Array.isArray(tasks) || tasks.length === 0) {
      throw new Error('Manager must produce at least one planned task.');
    }

    const taskIds = new Set<string>();
    for (const task of tasks) {
      if (!task.id || !task.title || !task.role) {
        throw new Error(`Task missing mandatory fields: ${JSON.stringify(task)}`);
      }
      if (![1, 2, 3].includes(task.difficulty)) {
        throw new Error(`Task ${task.id} has invalid difficulty ${task.difficulty}. Must be 1, 2, or 3 (FR-10).`);
      }
      taskIds.add(task.id);
    }

    // Validate Task DAG dependencies
    for (const task of tasks) {
      if (Array.isArray(task.dependencies)) {
        for (const depId of task.dependencies) {
          if (!taskIds.has(depId)) {
            throw new Error(`Task ${task.id} depends on nonexistent task ID: ${depId}`);
          }
          if (depId === task.id) {
            throw new Error(`Circular dependency detected: Task ${task.id} depends on itself.`);
          }
        }
      }
    }

    return {
      needsClarification: false,
      specification: spec,
      tasks,
    };
  }
}
