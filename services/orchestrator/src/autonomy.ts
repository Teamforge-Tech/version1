import type {
  ApprovalAction,
  ApprovalRecord,
  ApprovalStatus,
  AutonomyLevel,
} from './types.ts';

export type ProjectStatus =
  | 'DRAFT'
  | 'SPEC_REVIEW'
  | 'BUILDING'
  | 'FINAL_REVIEW'
  | 'DELIVERED'
  | 'PAUSED'
  | 'CANCELLED';

/**
 * Autonomy Policy Engine
 * FR-47 to FR-52: Manages Level 1-3 autonomy policies, approval gates, 7-day timeouts, and project state transitions.
 */
export class AutonomyPolicyEngine {
  public static readonly SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

  /**
   * Evaluates whether an action requires explicit owner approval (FR-48, FR-49, FR-50, FR-59).
   */
  public static requiresApproval(
    level: AutonomyLevel,
    action: ApprovalAction,
    isRoleInCoPilot: boolean = false
  ): boolean {
    // FR-59: Co-pilot mode overrides autonomy level: owner approves every output for this role
    if (isRoleInCoPilot) {
      return true;
    }

    switch (level) {
      case 'LEVEL_1':
        // FR-48: Owner approves spec, task batch, code change set, and final result
        return (
          action === 'SPEC_REVIEW' ||
          action === 'TASK_BATCH' ||
          action === 'CODE_CHANGES' ||
          action === 'FINAL_DELIVERY'
        );

      case 'LEVEL_2':
        // FR-49: Owner approves spec, final result, and any model swap
        return (
          action === 'SPEC_REVIEW' ||
          action === 'MODEL_SWAP' ||
          action === 'FINAL_DELIVERY'
        );

      case 'LEVEL_3':
        // FR-50: Owner approves ONLY final result. Model swaps and code batches are autonomous.
        return action === 'FINAL_DELIVERY';

      default:
        return true;
    }
  }

  /**
   * Creates a pending approval record with 7-day expiration (FR-51).
   */
  public static createApproval(
    projectId: string,
    action: ApprovalAction,
    payload: any,
    ttlMs: number = this.SEVEN_DAYS_MS
  ): ApprovalRecord {
    const now = new Date();
    return {
      id: `appr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      projectId,
      action,
      status: 'PENDING',
      payload,
      createdAt: now,
      expiresAt: new Date(now.getTime() + ttlMs),
    };
  }

  /**
   * Processes the owner's decision on a pending approval.
   */
  public static decideApproval(
    approval: ApprovalRecord,
    decision: 'APPROVED' | 'REJECTED',
    comments?: string
  ): ApprovalRecord {
    if (approval.status !== 'PENDING') {
      throw new Error(`Cannot decide approval: Current status is already ${approval.status}.`);
    }

    return {
      ...approval,
      status: decision,
      ownerComments: comments,
      decidedAt: new Date(),
    };
  }

  /**
   * FR-51: Evaluates if an approval is expired and flags that the project must be paused.
   */
  public static checkExpiration(
    approval: ApprovalRecord,
    now: Date = new Date()
  ): { isExpired: boolean; shouldPauseProject: boolean } {
    if (approval.status === 'PENDING' && now.getTime() > approval.expiresAt.getTime()) {
      return { isExpired: true, shouldPauseProject: true };
    }
    return { isExpired: false, shouldPauseProject: false };
  }

  /**
   * FR-52: Project pause handler (accessible at all autonomy levels).
   */
  public static pauseProject(
    currentStatus: ProjectStatus,
    reason: string
  ): { status: ProjectStatus; previousStatus: ProjectStatus; reason: string } {
    if (currentStatus === 'CANCELLED' || currentStatus === 'DELIVERED') {
      throw new Error(`Cannot pause a project with terminal status: ${currentStatus}`);
    }
    return {
      status: 'PAUSED',
      previousStatus: currentStatus,
      reason,
    };
  }

  /**
   * FR-52: Project resume handler.
   */
  public static resumeProject(previousStatus: ProjectStatus): ProjectStatus {
    return previousStatus;
  }

  /**
   * FR-52: Project cancel handler (accessible at all autonomy levels).
   */
  public static cancelProject(): ProjectStatus {
    return 'CANCELLED';
  }
}
