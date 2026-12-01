import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import {
  decryptApiKey,
  encryptApiKey,
  maskApiKey,
  type EncryptedPayload,
  type ModelProvider,
} from '../../../packages/gateway/src/index.ts';
import {
  AutonomyPolicyEngine,
  HumanTakeoverManager,
  PerformanceScoringEngine,
  type ApprovalRecord,
  type AutonomyLevel,
  type PerformanceRecord,
  type ProjectStatus,
  type Role,
  type StructuredSpecification,
} from '../../../services/orchestrator/src/index.ts';

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  workspaceId: string;
  createdAt: string;
}

export interface WorkspaceRecord {
  id: string;
  ownerId: string;
  name: string;
  defaultAutonomyLevel: AutonomyLevel;
  dataSharingOptOut: boolean;
  createdAt: string;
}

export interface StoredProviderKey {
  id: string;
  workspaceId: string;
  provider: ModelProvider;
  encrypted: EncryptedPayload;
  maskedKey: string;
  createdAt: string;
}

export interface ProjectEvent {
  id: string;
  projectId: string;
  workspaceId: string;
  timestamp: string;
  type: 'MESSAGE' | 'DECISION' | 'ROUTING' | 'APPROVAL' | 'COST' | 'TEST' | 'ERROR';
  role?: Role;
  message: string;
  costUSD?: number;
  promptHidden?: string;
}

export interface ProjectTaskRecord {
  id: string;
  title: string;
  description: string;
  role: Role;
  taskType: string;
  difficulty: 1 | 2 | 3;
  status: 'PENDING' | 'RUNNING' | 'TESTING' | 'PASSED' | 'FAILED' | 'ESCALATED' | 'WAITING_ON_HUMAN';
  dependencies: string[];
  actualCostUSD: number;
  exitCode?: number;
  filesModified: string[];
}

export interface ProjectFileArtifact {
  filePath: string;
  content: string;
  updatedAt: string;
}

export interface ProjectRecord {
  id: string;
  workspaceId: string;
  name: string;
  goal: string;
  autonomyLevel: AutonomyLevel;
  budgetLimitUSD: number;
  totalSpendUSD: number;
  status: ProjectStatus;
  previousStatus?: ProjectStatus;
  specification?: StructuredSpecification;
  tasks: ProjectTaskRecord[];
  approvals: ApprovalRecord[];
  events: ProjectEvent[];
  artifacts: Map<string, ProjectFileArtifact>;
  takeoverManager: HumanTakeoverManager;
  pinnedModels: Partial<Record<Role, string>>;
  assignedModels: Record<Role, string>;
  previewExpiresAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SecurityAuditEntry {
  id: string;
  timestamp: string;
  workspaceId: string;
  userId: string;
  eventType: 'KEY_ADDED' | 'KEY_DELETED' | 'APPROVAL_DECIDED' | 'SANDBOX_VIOLATION' | 'DATA_DELETED';
  details: string;
}

/**
 * In-memory workspace-scoped store matching the Prisma schema (packages/db/prisma/schema.prisma).
 * Enforces NFR-7 (workspace scoping), NFR-5 (encrypted keys), NFR-8 (rate limits), and NFR-9 (security logs).
 */
export class TeamForgeStore {
  public readonly events = new EventEmitter();
  private readonly masterKeyHex: string;

  private users = new Map<string, UserRecord>();
  private usersByEmail = new Map<string, UserRecord>();
  private sessions = new Map<string, { userId: string; workspaceId: string }>();
  private workspaces = new Map<string, WorkspaceRecord>();
  private providerKeys = new Map<string, StoredProviderKey[]>();
  private projects = new Map<string, ProjectRecord>();
  private securityLogs: SecurityAuditEntry[] = [];
  private rateLimits = new Map<string, { count: number; resetAt: number }>();
  private performanceRecords = new Map<string, PerformanceRecord>();

  constructor(masterKeyHex?: string) {
    this.masterKeyHex =
      masterKeyHex ||
      process.env.TEAMFORGE_MASTER_KEY ||
      crypto.randomBytes(32).toString('hex');

    this.seedInitialMetrics();
  }

  private seedInitialMetrics(): void {
    const seeds: PerformanceRecord[] = [
      {
        modelId: 'claude-3-5-sonnet-20241022',
        role: 'DEVELOPER',
        taskType: 'ALGORITHM',
        difficulty: 3,
        totalRuns: 45,
        passCount: 42,
        firstTryPassCount: 39,
        ownerApprovalCount: 43,
        totalCostUSD: 1.71,
        totalLatencyMs: 135_000,
      },
      {
        modelId: 'gpt-4o-mini',
        role: 'DEVELOPER',
        taskType: 'FEATURE_LOGIC',
        difficulty: 2,
        totalRuns: 50,
        passCount: 44,
        firstTryPassCount: 40,
        ownerApprovalCount: 45,
        totalCostUSD: 0.30,
        totalLatencyMs: 75_000,
      },
      {
        modelId: 'gemini-1.5-flash',
        role: 'MANAGER',
        taskType: 'SETUP',
        difficulty: 1,
        totalRuns: 60,
        passCount: 51,
        firstTryPassCount: 47,
        ownerApprovalCount: 53,
        totalCostUSD: 0.06,
        totalLatencyMs: 60_000,
      },
    ];

    for (const s of seeds) {
      const key = `${s.modelId}:${s.role}:${s.taskType}:${s.difficulty}`;
      this.performanceRecords.set(key, s);
    }
  }

  // ---------------------------------------------------------------------------
  // Rate Limiting (NFR-8)
  // ---------------------------------------------------------------------------
  public checkRateLimit(userId: string, bucket: string, limit = 60, windowMs = 60_000): boolean {
    const key = `${userId}:${bucket}`;
    const now = Date.now();
    const entry = this.rateLimits.get(key);
    if (!entry || now > entry.resetAt) {
      this.rateLimits.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (entry.count >= limit) {
      return false;
    }
    entry.count++;
    return true;
  }

  // ---------------------------------------------------------------------------
  // Auth & Workspace Provisioning (FR-1, FR-2, FR-5, NFR-21)
  // ---------------------------------------------------------------------------
  public loginOrRegister(email: string, name?: string): {
    token: string;
    user: UserRecord;
    workspace: WorkspaceRecord;
  } {
    const normalizedEmail = email.trim().toLowerCase();
    let user = this.usersByEmail.get(normalizedEmail);

    if (!user) {
      const userId = `usr-${crypto.randomUUID()}`;
      const workspaceId = `ws-${crypto.randomUUID()}`;
      const now = new Date().toISOString();

      user = {
        id: userId,
        email: normalizedEmail,
        name: name || normalizedEmail.split('@')[0],
        workspaceId,
        createdAt: now,
      };

      const workspace: WorkspaceRecord = {
        id: workspaceId,
        ownerId: userId,
        name: `${user.name}'s Workspace`,
        defaultAutonomyLevel: 'LEVEL_2',
        dataSharingOptOut: false,
        createdAt: now,
      };

      this.users.set(userId, user);
      this.usersByEmail.set(normalizedEmail, user);
      this.workspaces.set(workspaceId, workspace);
      this.providerKeys.set(workspaceId, []);
    }

    const token = `tf_sess_${crypto.randomBytes(24).toString('hex')}`;
    this.sessions.set(token, { userId: user.id, workspaceId: user.workspaceId });

    return {
      token,
      user,
      workspace: this.workspaces.get(user.workspaceId)!,
    };
  }

  public authenticateToken(token: string): { userId: string; workspaceId: string } | null {
    return this.sessions.get(token) ?? null;
  }

  public getWorkspace(workspaceId: string): WorkspaceRecord {
    const ws = this.workspaces.get(workspaceId);
    if (!ws) throw new Error('Workspace not found');
    return ws;
  }

  public updateWorkspace(
    workspaceId: string,
    patch: { defaultAutonomyLevel?: AutonomyLevel; dataSharingOptOut?: boolean; name?: string }
  ): WorkspaceRecord {
    const ws = this.getWorkspace(workspaceId);
    if (patch.defaultAutonomyLevel) ws.defaultAutonomyLevel = patch.defaultAutonomyLevel;
    if (typeof patch.dataSharingOptOut === 'boolean') ws.dataSharingOptOut = patch.dataSharingOptOut;
    if (patch.name) ws.name = patch.name;
    return ws;
  }

  public exportWorkspaceData(workspaceId: string) {
    const ws = this.getWorkspace(workspaceId);
    const owner = this.users.get(ws.ownerId);
    const keys = this.listProviderKeys(workspaceId);
    const projects = this.listProjects(workspaceId).map((p) => this.serializeProject(p));
    return {
      exportedAt: new Date().toISOString(),
      workspace: ws,
      owner,
      providerKeys: keys, // Masked only (FR-4)
      projects,
    };
  }

  public deleteWorkspaceData(workspaceId: string, userId: string): void {
    const ws = this.getWorkspace(workspaceId);
    this.providerKeys.delete(workspaceId);
    for (const [id, proj] of this.projects.entries()) {
      if (proj.workspaceId === workspaceId) {
        this.projects.delete(id);
      }
    }
    this.workspaces.delete(workspaceId);
    const user = this.users.get(ws.ownerId);
    if (user) {
      this.usersByEmail.delete(user.email);
      this.users.delete(user.id);
    }
    for (const [tok, sess] of this.sessions.entries()) {
      if (sess.workspaceId === workspaceId) {
        this.sessions.delete(tok);
      }
    }
    this.recordSecurityEvent(workspaceId, userId, 'DATA_DELETED', 'Workspace and keys deleted by owner');
  }

  // ---------------------------------------------------------------------------
  // BYOK Provider Keys (FR-3, FR-4, NFR-5, NFR-9)
  // ---------------------------------------------------------------------------
  public addProviderKey(
    workspaceId: string,
    userId: string,
    provider: ModelProvider,
    rawApiKey: string
  ): { id: string; provider: ModelProvider; maskedKey: string; createdAt: string } {
    const normalizedProvider = String(provider).toUpperCase() as ModelProvider;
    const encrypted = encryptApiKey(rawApiKey, this.masterKeyHex);
    const maskedKey = maskApiKey(rawApiKey);
    const now = new Date().toISOString();

    const existing = this.providerKeys.get(workspaceId) || [];
    const filtered = existing.filter((k) => k.provider !== normalizedProvider);

    const record: StoredProviderKey = {
      id: `key-${crypto.randomUUID()}`,
      workspaceId,
      provider: normalizedProvider,
      encrypted,
      maskedKey,
      createdAt: now,
    };

    filtered.push(record);
    this.providerKeys.set(workspaceId, filtered);
    this.recordSecurityEvent(
      workspaceId,
      userId,
      'KEY_ADDED',
      `Added encrypted API key for ${normalizedProvider} (${maskedKey})`
    );

    return {
      id: record.id,
      provider: record.provider,
      maskedKey: record.maskedKey,
      createdAt: record.createdAt,
    };
  }

  public listProviderKeys(workspaceId: string) {
    const keys = this.providerKeys.get(workspaceId) || [];
    return keys.map((k) => ({
      id: k.id,
      provider: k.provider,
      maskedKey: k.maskedKey,
      createdAt: k.createdAt,
    }));
  }

  public deleteProviderKey(workspaceId: string, userId: string, provider: string): boolean {
    const normalized = provider.toUpperCase();
    const existing = this.providerKeys.get(workspaceId) || [];
    const next = existing.filter((k) => k.provider !== normalized);
    if (next.length === existing.length) return false;

    this.providerKeys.set(workspaceId, next);
    this.recordSecurityEvent(
      workspaceId,
      userId,
      'KEY_DELETED',
      `Deleted API key for ${normalized}`
    );
    return true;
  }

  public getDecryptedProviderKey(workspaceId: string, provider: ModelProvider): string | null {
    const keys = this.providerKeys.get(workspaceId) || [];
    const match = keys.find((k) => k.provider === String(provider).toUpperCase());
    if (!match) return null;
    return decryptApiKey(match.encrypted, this.masterKeyHex);
  }

  // ---------------------------------------------------------------------------
  // Projects (NFR-7: Workspace-Scoped)
  // ---------------------------------------------------------------------------
  public createProject(
    workspaceId: string,
    input: {
      name?: string;
      goal: string;
      autonomyLevel?: AutonomyLevel;
      budgetLimitUSD?: number;
      pinnedModels?: Partial<Record<Role, string>>;
    }
  ): ProjectRecord {
    const ws = this.getWorkspace(workspaceId);
    const now = new Date().toISOString();
    const id = `proj-${crypto.randomUUID().slice(0, 8)}`;

    const derivedName =
      input.name?.trim() ||
      input.goal
        .trim()
        .split(/\s+/)
        .slice(0, 5)
        .join(' ');

    const project: ProjectRecord = {
      id,
      workspaceId,
      name: derivedName || 'Untitled Project',
      goal: input.goal,
      autonomyLevel: input.autonomyLevel || ws.defaultAutonomyLevel,
      budgetLimitUSD: Number(input.budgetLimitUSD ?? 20.0),
      totalSpendUSD: 0,
      status: 'DRAFT',
      tasks: [],
      approvals: [],
      events: [],
      artifacts: new Map(),
      takeoverManager: new HumanTakeoverManager(),
      pinnedModels: input.pinnedModels || {},
      assignedModels: {
        MANAGER: input.pinnedModels?.MANAGER || 'gemini-1.5-flash',
        DEVELOPER: input.pinnedModels?.DEVELOPER || 'gpt-4o-mini',
        QA: input.pinnedModels?.QA || 'claude-3-5-haiku-20241022',
        HR: input.pinnedModels?.HR || 'gemini-1.5-flash',
      },
      createdAt: now,
      updatedAt: now,
    };

    this.projects.set(id, project);
    return project;
  }

  public listProjects(workspaceId: string): ProjectRecord[] {
    return Array.from(this.projects.values())
      .filter((p) => p.workspaceId === workspaceId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public getProjectScoped(workspaceId: string, projectId: string): ProjectRecord {
    const project = this.projects.get(projectId);
    if (!project || project.workspaceId !== workspaceId) {
      throw new Error('Project not found in caller workspace');
    }
    return project;
  }

  public appendProjectEvent(
    project: ProjectRecord,
    event: Omit<ProjectEvent, 'id' | 'projectId' | 'workspaceId' | 'timestamp'>
  ): ProjectEvent {
    const entry: ProjectEvent = {
      id: `ev-${crypto.randomUUID().slice(0, 8)}`,
      projectId: project.id,
      workspaceId: project.workspaceId,
      timestamp: new Date().toISOString(),
      ...event,
    };
    project.events.push(entry);
    if (typeof event.costUSD === 'number' && event.costUSD > 0) {
      project.totalSpendUSD = Number((project.totalSpendUSD + event.costUSD).toFixed(4));
    }
    project.updatedAt = entry.timestamp;
    this.events.emit(`project:${project.id}`, entry);
    return entry;
  }

  public serializeProject(project: ProjectRecord) {
    const roles: Role[] = ['MANAGER', 'DEVELOPER', 'QA', 'HR'];
    return {
      id: project.id,
      workspaceId: project.workspaceId,
      name: project.name,
      goal: project.goal,
      autonomyLevel: project.autonomyLevel,
      budgetLimitUSD: project.budgetLimitUSD,
      totalSpendUSD: project.totalSpendUSD,
      status: project.status,
      specification: project.specification,
      tasks: project.tasks,
      approvals: project.approvals,
      events: project.events.map(({ promptHidden: _hidden, ...rest }) => rest),
      files: Array.from(project.artifacts.values()),
      agents: roles.map((role) => {
        const cfg = project.takeoverManager.getAgentConfig(role);
        return {
          role,
          assignedModel: project.assignedModels[role],
          pinnedModelId: project.pinnedModels[role],
          mode: cfg.mode,
          customInstructions: cfg.customInstructions,
        };
      }),
      humanQueue: project.takeoverManager.getPendingTasks(),
      previewExpiresAt: project.previewExpiresAt,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    };
  }

  // ---------------------------------------------------------------------------
  // Security Audit Logs (NFR-9) & Scoreboard (FR-39)
  // ---------------------------------------------------------------------------
  public recordSecurityEvent(
    workspaceId: string,
    userId: string,
    eventType: SecurityAuditEntry['eventType'],
    details: string
  ): void {
    this.securityLogs.push({
      id: `sec-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      workspaceId,
      userId,
      eventType,
      details,
    });
  }

  public getSecurityLogs(workspaceId: string): SecurityAuditEntry[] {
    return this.securityLogs.filter((l) => l.workspaceId === workspaceId);
  }

  public recordModelOutcome(
    modelId: string,
    role: Role,
    taskType: string,
    difficulty: 1 | 2 | 3,
    outcome: { passed: boolean; firstTry: boolean; approved: boolean; costUSD: number; latencyMs: number }
  ): void {
    const key = `${modelId}:${role}:${taskType}:${difficulty}`;
    const existing: PerformanceRecord = this.performanceRecords.get(key) ?? {
      modelId,
      role,
      taskType,
      difficulty,
      totalRuns: 0,
      passCount: 0,
      firstTryPassCount: 0,
      ownerApprovalCount: 0,
      totalCostUSD: 0,
      totalLatencyMs: 0,
    };
    this.performanceRecords.set(key, PerformanceScoringEngine.updateRecord(existing, outcome));
  }

  public getComputedScores() {
    return Array.from(this.performanceRecords.values()).map((rec) =>
      PerformanceScoringEngine.computeScore(rec)
    );
  }

  public getApprovalPolicyHelper() {
    return AutonomyPolicyEngine;
  }
}
