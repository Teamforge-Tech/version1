import type {
  AgentConfiguration,
  AgentOperatingMode,
  DeveloperOutput,
  HandBackSummary,
  HumanTaskItem,
  ManagerPlanningResult,
  QAOutput,
  Role,
} from './types.ts';
import { ManagerAgent } from './manager.ts';
import { DeveloperAgent } from './developer.ts';
import { QAAgent } from './qa.ts';

export class HumanTakeoverManager {
  private agentConfigs: Map<Role, AgentConfiguration> = new Map();
  private humanQueue: Map<string, HumanTaskItem> = new Map();

  constructor(initialRoles: Role[] = ['MANAGER', 'DEVELOPER', 'QA', 'HR']) {
    for (const role of initialRoles) {
      this.agentConfigs.set(role, {
        role,
        mode: 'AUTONOMOUS',
      });
    }
  }

  public getAgentConfig(role: Role): AgentConfiguration {
    const config = this.agentConfigs.get(role);
    if (!config) {
      throw new Error(`Role ${role} is not configured.`);
    }
    return config;
  }

  /**
   * FR-53 & FR-59: Change operating mode for an individual agent
   * (e.g. HUMAN_TAKEOVER, CO_PILOT, PAUSED, AUTONOMOUS).
   */
  public setAgentMode(role: Role, mode: AgentOperatingMode): void {
    const current = this.getAgentConfig(role);
    this.agentConfigs.set(role, { ...current, mode });
  }

  /**
   * FR-59: Edit custom instructions for a single agent on a project.
   */
  public setCustomInstructions(role: Role, customInstructions: string): void {
    const current = this.getAgentConfig(role);
    this.agentConfigs.set(role, { ...current, customInstructions });
  }

  /**
   * FR-54: Determines if the system should make model calls for this role.
   * Returns false if under human control or paused.
   */
  public canMakeModelCall(role: Role): boolean {
    const config = this.getAgentConfig(role);
    return config.mode === 'AUTONOMOUS' || config.mode === 'CO_PILOT';
  }

  /**
   * FR-54: Places an agent's task into the human task queue when under human control.
   */
  public enqueueHumanTask(
    projectId: string,
    role: Role,
    context: any,
    taskId?: string
  ): HumanTaskItem {
    const id = `htask-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const item: HumanTaskItem = {
      id,
      projectId,
      taskId,
      role,
      context,
      status: 'PENDING',
      createdAt: new Date(),
    };
    this.humanQueue.set(id, item);
    return item;
  }

  public getPendingTasks(role?: Role): HumanTaskItem[] {
    const all = Array.from(this.humanQueue.values());
    return all.filter((item) => item.status === 'PENDING' && (!role || item.role === role));
  }

  /**
   * FR-55 & FR-56: Validates human output against the exact same schemas as model output.
   */
  public validateHumanSubmission(
    role: Role,
    submission: any
  ): {
    managerPlan?: ManagerPlanningResult;
    developerOutput?: DeveloperOutput;
    qaOutput?: QAOutput;
    hrDecision?: any;
  } {
    switch (role) {
      case 'MANAGER': {
        const validated = ManagerAgent.validatePlan(submission);
        return { managerPlan: validated };
      }
      case 'DEVELOPER': {
        const validated = DeveloperAgent.validateOutput(submission);
        return { developerOutput: validated };
      }
      case 'QA': {
        const validated = QAAgent.validateOutput(submission);
        return { qaOutput: validated };
      }
      case 'HR': {
        if (!submission || !submission.status || !['KEEP', 'PROBATION', 'SWAP'].includes(submission.status)) {
          throw new Error('HR submission must specify status: KEEP, PROBATION, or SWAP.');
        }
        return { hrDecision: submission };
      }
      default:
        throw new Error(`Unsupported role for human submission: ${role}`);
    }
  }

  /**
   * Marks a human task resolved after schema validation.
   */
  public resolveHumanTask(humanTaskId: string, notes?: string): HumanTaskItem {
    const item = this.humanQueue.get(humanTaskId);
    if (!item) {
      throw new Error(`Human task ${humanTaskId} not found.`);
    }
    item.status = 'RESOLVED';
    item.resolutionNotes = notes;
    return item;
  }

  /**
   * FR-57: Hands control back to the AI agent, generating a summary of changes
   * to provide the resuming agent full context.
   */
  public handBackControl(
    role: Role,
    ownerNotes?: string,
    modifiedFiles: string[] = []
  ): HandBackSummary {
    this.setAgentMode(role, 'AUTONOMOUS');

    let summaryText = `Human takeover completed for ${role} role.`;
    if (ownerNotes) {
      summaryText += ` Notes from owner: "${ownerNotes}".`;
    }
    if (modifiedFiles.length > 0) {
      summaryText += ` Files modified during human control: ${modifiedFiles.join(', ')}.`;
    }

    return {
      role,
      ownerNotes,
      modifiedFiles,
      summaryText,
    };
  }

  /**
   * FR-58: Signals that an owner override occurred.
   * Model scoring must exclude human-performed runs, and overrides can be logged
   * as a negative quality signal for the model that originally attempted the task.
   */
  public recordOwnerOverride(taskId: string, displacedModelId: string): {
    excludeFromModelScoring: boolean;
    negativeQualitySignal: boolean;
    displacedModelId: string;
    taskId: string;
  } {
    return {
      excludeFromModelScoring: true,
      negativeQualitySignal: true,
      displacedModelId,
      taskId,
    };
  }
}
