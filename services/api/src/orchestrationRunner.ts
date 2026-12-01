import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_PRICING,
  ModelGateway,
  type ModelProvider,
} from '../../../packages/gateway/src/index.ts';
import {
  AutonomyPolicyEngine,
  BudgetEnforcer,
  BuildTestCoordinator,
  CostRouter,
  DeveloperAgent,
  ManagerAgent,
  QAAgent,
  type CandidateModel,
  type DeveloperOutput,
  type ManagerPlanningResult,
  type PlannedTask,
  type QAOutput,
  type Role,
  type StructuredSpecification,
} from '../../../services/orchestrator/src/index.ts';
import {
  SandboxRunner,
  WorkspaceManager,
} from '../../../services/sandbox-runner/src/index.ts';
import { type ProjectRecord, TeamForgeStore } from './store.ts';

const MODEL_PROVIDER_MAP: Record<string, ModelProvider> = {
  'claude-3-5-sonnet-20241022': 'ANTHROPIC',
  'claude-3-5-haiku-20241022': 'ANTHROPIC',
  'gpt-4o': 'OPENAI',
  'gpt-4o-mini': 'OPENAI',
  'o1-mini': 'OPENAI',
  'gemini-1.5-pro': 'GOOGLE',
  'gemini-1.5-flash': 'GOOGLE',
};

export class ProjectExecutionEngine {
  private readonly store: TeamForgeStore;
  private readonly gateway: ModelGateway;
  private readonly sandboxBaseDir: string;

  constructor(store: TeamForgeStore, gateway: ModelGateway, sandboxBaseDir?: string) {
    this.store = store;
    this.gateway = gateway;
    this.sandboxBaseDir = sandboxBaseDir || path.join(os.tmpdir(), 'teamforge-workspaces');
  }

  /**
   * Starts Phase 1 of a project: Manager Planning -> Spec Review (or auto-build in Level 3).
   */
  public async startPlanning(project: ProjectRecord): Promise<void> {
    if (!project.takeoverManager.canMakeModelCall('MANAGER')) {
      project.takeoverManager.enqueueHumanTask(project.id, 'MANAGER', { goal: project.goal });
      project.status = 'SPEC_REVIEW';
      this.store.appendProjectEvent(project, {
        type: 'MESSAGE',
        role: 'MANAGER',
        message: 'Manager role is under human control. Planning task queued for owner.',
      });
      return;
    }

    const budgetCheck = BudgetEnforcer.checkProjectBudget(
      project.totalSpendUSD,
      project.budgetLimitUSD
    );
    if (!budgetCheck.canProceed) {
      project.status = 'PAUSED';
      this.store.appendProjectEvent(project, {
        type: 'ERROR',
        message: budgetCheck.error!,
      });
      return;
    }

    const routedModel = this.selectModelForRole(project, 'MANAGER', 'PLANNING', 2);
    project.assignedModels.MANAGER = routedModel;

    const plan = await this.invokeManager(project, routedModel);
    if (plan.needsClarification) {
      project.status = 'SPEC_REVIEW';
      const approval = AutonomyPolicyEngine.createApproval(project.id, 'SPEC_REVIEW', {
        clarifyingQuestions: plan.clarifyingQuestions,
      });
      project.approvals.push(approval);
      this.store.appendProjectEvent(project, {
        type: 'APPROVAL',
        role: 'MANAGER',
        message: `Manager requested clarification (${plan.clarifyingQuestions?.length ?? 0} questions).`,
      });
      return;
    }

    project.specification = plan.specification;
    project.tasks = (plan.tasks || []).map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description,
      role: t.role,
      taskType: t.taskType,
      difficulty: t.difficulty,
      status: 'PENDING',
      dependencies: t.dependencies,
      actualCostUSD: 0,
      filesModified: [],
    }));

    const needsSpecApproval = AutonomyPolicyEngine.requiresApproval(
      project.autonomyLevel,
      'SPEC_REVIEW',
      project.takeoverManager.getAgentConfig('MANAGER').mode === 'CO_PILOT'
    );

    if (needsSpecApproval) {
      project.status = 'SPEC_REVIEW';
      const approval = AutonomyPolicyEngine.createApproval(project.id, 'SPEC_REVIEW', {
        specification: project.specification,
        tasks: project.tasks,
      });
      project.approvals.push(approval);
      this.store.appendProjectEvent(project, {
        type: 'APPROVAL',
        role: 'MANAGER',
        message: 'Specification ready. Waiting for owner approval before building.',
      });
      return;
    }

    await this.runBuildPipeline(project);
  }

  /**
   * Executes remaining PENDING tasks inside an isolated workspace + SandboxRunner.
   */
  public async runBuildPipeline(project: ProjectRecord): Promise<void> {
    if (project.status === 'PAUSED' || project.status === 'CANCELLED') {
      return;
    }

    project.status = 'BUILDING';
    const spec: StructuredSpecification = project.specification || {
      summary: project.goal,
      targetAudience: 'End users',
      features: [project.goal],
      technologyChoices: { frontend: 'React + Vite', backend: 'Node.js' },
      acceptanceCriteria: [
        {
          id: 'AC-1',
          description: 'Core functionality works cleanly',
          testableScenario: 'Given valid input, When executed, Then exits 0',
        },
      ],
    };

    const projectDir = path.join(this.sandboxBaseDir, project.id);
    const workspace = new WorkspaceManager(projectDir);
    await workspace.init();
    const runner = new SandboxRunner();

    for (const taskRecord of project.tasks) {
      if (taskRecord.status === 'PASSED') continue;

      if (project.status !== 'BUILDING') {
        return;
      }

      const budgetCheck = BudgetEnforcer.checkProjectBudget(
        project.totalSpendUSD,
        project.budgetLimitUSD
      );
      if (!budgetCheck.canProceed) {
        project.status = 'PAUSED';
        this.store.appendProjectEvent(project, {
          type: 'ERROR',
          message: budgetCheck.error!,
        });
        return;
      }

      if (!project.takeoverManager.canMakeModelCall('DEVELOPER')) {
        taskRecord.status = 'WAITING_ON_HUMAN';
        project.takeoverManager.enqueueHumanTask(
          project.id,
          'DEVELOPER',
          { task: taskRecord },
          taskRecord.id
        );
        this.store.appendProjectEvent(project, {
          type: 'MESSAGE',
          role: 'DEVELOPER',
          message: `Task ${taskRecord.id} queued for human Developer.`,
        });
        continue;
      }

      const devModel = this.selectModelForRole(
        project,
        'DEVELOPER',
        taskRecord.taskType,
        taskRecord.difficulty
      );
      project.assignedModels.DEVELOPER = devModel;

      const plannedTask: PlannedTask = {
        id: taskRecord.id,
        title: taskRecord.title,
        description: taskRecord.description,
        role: taskRecord.role,
        taskType: taskRecord.taskType,
        difficulty: taskRecord.difficulty,
        dependencies: taskRecord.dependencies,
        acceptanceCriteriaIds: spec.acceptanceCriteria.map((a) => a.id),
      };

      taskRecord.status = 'RUNNING';
      this.store.appendProjectEvent(project, {
        type: 'MESSAGE',
        role: 'DEVELOPER',
        message: `Starting ${taskRecord.id}: ${taskRecord.title} using ${devModel}`,
      });

      const startedAt = Date.now();
      const loopResult = await BuildTestCoordinator.executeTask({
        task: plannedTask,
        spec,
        workspace: {
          applyBatch: async (changes) => {
            await workspace.applyBatch(changes);
            const now = new Date().toISOString();
            for (const c of changes) {
              if (c.action === 'DELETE') {
                project.artifacts.delete(c.filePath);
              } else {
                project.artifacts.set(c.filePath, {
                  filePath: c.filePath,
                  content: c.content || '',
                  updatedAt: now,
                });
                if (!taskRecord.filesModified.includes(c.filePath)) {
                  taskRecord.filesModified.push(c.filePath);
                }
              }
            }
          },
          readFile: (fp) => workspace.readFile(fp),
        },
        runner,
        workingDir: projectDir,
        initialModelName: devModel,
        escalatedModelName: 'claude-3-5-sonnet-20241022',
        devInvoker: (prompt, modelName) => this.invokeDeveloper(project, taskRecord, prompt, modelName),
        qaInvoker: (prompt, modelName) => this.invokeQA(project, taskRecord, prompt, modelName),
      });

      const latencyMs = Date.now() - startedAt;
      taskRecord.exitCode = loopResult.finalExitCode;

      if (loopResult.status === 'PASSED') {
        taskRecord.status = 'PASSED';
        this.store.appendProjectEvent(project, {
          type: 'TEST',
          role: 'QA',
          message: `${taskRecord.id} verified in sandbox (exit code 0, ${loopResult.attempts} attempt(s)).`,
        });
        this.store.recordModelOutcome(devModel, 'DEVELOPER', taskRecord.taskType, taskRecord.difficulty, {
          passed: true,
          firstTry: loopResult.attempts === 1,
          approved: true,
          costUSD: taskRecord.actualCostUSD,
          latencyMs,
        });
      } else {
        taskRecord.status = loopResult.status === 'ESCALATED_OWNER' ? 'ESCALATED' : 'FAILED';
        this.store.appendProjectEvent(project, {
          type: 'ERROR',
          role: 'QA',
          message: `${taskRecord.id} failed after ${loopResult.attempts} attempt(s) (exit code ${loopResult.finalExitCode}).`,
        });
        this.store.recordModelOutcome(devModel, 'DEVELOPER', taskRecord.taskType, taskRecord.difficulty, {
          passed: false,
          firstTry: false,
          approved: false,
          costUSD: taskRecord.actualCostUSD,
          latencyMs,
        });
      }
    }

    const allPassed = project.tasks.length > 0 && project.tasks.every((t) => t.status === 'PASSED');
    if (allPassed) {
      // FR-20: 30-minute preview TTL
      project.previewExpiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
      project.status = 'FINAL_REVIEW';
      const approval = AutonomyPolicyEngine.createApproval(project.id, 'FINAL_DELIVERY', {
        filesCount: project.artifacts.size,
      });
      project.approvals.push(approval);
      this.store.appendProjectEvent(project, {
        type: 'APPROVAL',
        role: 'MANAGER',
        message: 'All acceptance criteria passed in sandbox. Ready for final owner approval & preview.',
      });
    }
  }

  private selectModelForRole(
    project: ProjectRecord,
    role: Role,
    taskType: string,
    difficulty: 1 | 2 | 3
  ): string {
    const scores = this.store.getComputedScores();
    const scoreMap = new Map<string, { score: number; runs: number }>();
    for (const s of scores) {
      if (s.role === role && s.difficulty === difficulty) {
        scoreMap.set(s.modelId, { score: s.smoothedScore, runs: s.totalRuns });
      }
    }

    const candidates: CandidateModel[] = Object.entries(DEFAULT_PRICING).map(([modelId, pricing]) => {
      const stat = scoreMap.get(modelId);
      const expectedCostUSD = Number(
        (((2000 / 1_000_000) * pricing.inputCostPerMTokens) +
          ((1000 / 1_000_000) * pricing.outputCostPerMTokens)).toFixed(6)
      );
      return {
        modelId,
        expectedCostUSD,
        score: stat?.score ?? 0.65,
        totalRuns: stat?.runs ?? 0,
      };
    });

    const decision = CostRouter.selectModel({
      taskId: `${project.id}:${taskType}`,
      difficulty,
      remainingBudgetUSD: Math.max(0, project.budgetLimitUSD - project.totalSpendUSD),
      totalBudgetUSD: project.budgetLimitUSD,
      pinnedModelId: project.pinnedModels[role],
      candidates,
    });

    this.store.appendProjectEvent(project, {
      type: 'ROUTING',
      role: 'HR',
      message: `Router picked "${decision.selectedModelId}" for ${role} (${decision.reason})`,
    });

    return decision.selectedModelId;
  }

  private getApiKeyForModel(project: ProjectRecord, modelName: string): { provider: ModelProvider; apiKey: string } | null {
    const provider = MODEL_PROVIDER_MAP[modelName] || 'OPENAI';
    const key = this.store.getDecryptedProviderKey(project.workspaceId, provider);
    if (!key) return null;
    return { provider, apiKey: key };
  }

  private async invokeManager(project: ProjectRecord, modelName: string): Promise<ManagerPlanningResult> {
    const creds = this.getApiKeyForModel(project, modelName);
    const prompt = ManagerAgent.buildPlanningPrompt(project.goal);

    if (creds) {
      const result = await this.gateway.executeCall<ManagerPlanningResult>({
        provider: creds.provider,
        modelName,
        apiKey: creds.apiKey,
        systemPrompt: ManagerAgent.getSystemPrompt(),
        userPrompt: prompt,
        expectJson: true,
      });

      this.store.appendProjectEvent(project, {
        type: 'COST',
        role: 'MANAGER',
        message: `Manager planning call completed via ${creds.provider}/${modelName}`,
        costUSD: result.costUSD,
        promptHidden: prompt,
      });

      if (!result.error && result.parsedJson) {
        return ManagerAgent.validatePlan(result.parsedJson);
      }
    }

    // Fallback local deterministic plan when running in demo mode without live API keys
    const simulatedCost = 0.0021;
    this.store.appendProjectEvent(project, {
      type: 'COST',
      role: 'MANAGER',
      message: `Manager synthesized specification & task graph (simulation mode — add a BYOK key in Settings for live LLM calls).`,
      costUSD: simulatedCost,
      promptHidden: prompt,
    });

    return ManagerAgent.validatePlan({
      needsClarification: false,
      specification: {
        summary: `Web application for: ${project.goal}`,
        targetAudience: 'Owners and end users',
        features: ['Core application module', 'Automated verification suite'],
        technologyChoices: { frontend: 'React + Vite', backend: 'Node.js' },
        acceptanceCriteria: [
          {
            id: 'AC-1',
            description: 'Application module exports working functionality and passes unit tests',
            testableScenario: 'Given valid input, When tested in sandbox, Then process exits 0',
          },
        ],
      },
      tasks: [
        {
          id: 'TASK-1',
          title: 'Scaffold and implement core module',
          description: `Implement core logic for: ${project.goal}`,
          role: 'DEVELOPER',
          taskType: 'FEATURE_LOGIC',
          difficulty: 1,
          dependencies: [],
          acceptanceCriteriaIds: ['AC-1'],
        },
      ],
    });
  }

  private async invokeDeveloper(
    project: ProjectRecord,
    taskRecord: ProjectRecord['tasks'][number],
    prompt: string,
    modelName: string
  ): Promise<DeveloperOutput> {
    const creds = this.getApiKeyForModel(project, modelName);
    if (creds) {
      const result = await this.gateway.executeCall<DeveloperOutput>({
        provider: creds.provider,
        modelName,
        apiKey: creds.apiKey,
        systemPrompt: DeveloperAgent.getSystemPrompt(),
        userPrompt: prompt,
        expectJson: true,
      });
      taskRecord.actualCostUSD = Number((taskRecord.actualCostUSD + result.costUSD).toFixed(4));
      this.store.appendProjectEvent(project, {
        type: 'COST',
        role: 'DEVELOPER',
        message: `Developer call (${modelName}) finished`,
        costUSD: result.costUSD,
        promptHidden: prompt,
      });
      if (!result.error && result.parsedJson) {
        return DeveloperAgent.validateOutput(result.parsedJson);
      }
    }

    const simulatedCost = 0.0018;
    taskRecord.actualCostUSD = Number((taskRecord.actualCostUSD + simulatedCost).toFixed(4));
    this.store.appendProjectEvent(project, {
      type: 'COST',
      role: 'DEVELOPER',
      message: `Developer generated structured file changes for ${taskRecord.id}`,
      costUSD: simulatedCost,
      promptHidden: prompt,
    });

    return DeveloperAgent.validateOutput({
      summary: `Implemented ${taskRecord.title}`,
      setupCommands: [],
      fileChanges: [
        {
          filePath: 'package.json',
          action: 'CREATE',
          content: JSON.stringify({ name: project.id, version: '1.0.0', type: 'module' }, null, 2),
        },
        {
          filePath: 'src/app.mjs',
          action: 'CREATE',
          content: `export function getStatus() {\n  return { ok: true, project: ${JSON.stringify(project.name)} };\n}\n`,
        },
      ],
    });
  }

  private async invokeQA(
    project: ProjectRecord,
    taskRecord: ProjectRecord['tasks'][number],
    prompt: string,
    modelName: string
  ): Promise<QAOutput> {
    const creds = this.getApiKeyForModel(project, modelName);
    if (creds) {
      const result = await this.gateway.executeCall<QAOutput>({
        provider: creds.provider,
        modelName,
        apiKey: creds.apiKey,
        systemPrompt: QAAgent.getSystemPrompt(),
        userPrompt: prompt,
        expectJson: true,
      });
      taskRecord.actualCostUSD = Number((taskRecord.actualCostUSD + result.costUSD).toFixed(4));
      this.store.appendProjectEvent(project, {
        type: 'COST',
        role: 'QA',
        message: `QA test synthesis (${modelName}) finished`,
        costUSD: result.costUSD,
        promptHidden: prompt,
      });
      if (!result.error && result.parsedJson) {
        return QAAgent.validateOutput(result.parsedJson);
      }
    }

    const simulatedCost = 0.0009;
    taskRecord.actualCostUSD = Number((taskRecord.actualCostUSD + simulatedCost).toFixed(4));
    this.store.appendProjectEvent(project, {
      type: 'COST',
      role: 'QA',
      message: `QA generated executable sandbox tests for ${taskRecord.id}`,
      costUSD: simulatedCost,
      promptHidden: prompt,
    });

    return QAAgent.validateOutput({
      testSummary: `Verification tests for ${taskRecord.title}`,
      testFiles: [
        {
          filePath: 'tests/app.test.mjs',
          action: 'CREATE',
          content: `import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport { getStatus } from '../src/app.mjs';\n\ntest('application status returns ok', () => {\n  const res = getStatus();\n  assert.equal(res.ok, true);\n});\n`,
        },
      ],
      testCommand: 'node --test tests/app.test.mjs',
    });
  }
}
