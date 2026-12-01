import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import { pathToFileURL } from 'node:url';
import { ModelGateway } from '../../../packages/gateway/src/index.ts';
import {
  AutonomyPolicyEngine,
  HRAgent,
  type AutonomyLevel,
  type Role,
} from '../../../services/orchestrator/src/index.ts';
import { ProjectExecutionEngine } from './orchestrationRunner.ts';
import { type ProjectEvent, TeamForgeStore } from './store.ts';
import { buildZipArchive } from './zip.ts';

function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  });
  res.end(payload);
}

async function readJsonBody(req: IncomingMessage): Promise<any> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) return {};
  return JSON.parse(text);
}

function getBearerToken(req: IncomingMessage, url: URL): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice('Bearer '.length).trim();
  }
  return url.searchParams.get('token');
}

export function createApiServer(options?: {
  store?: TeamForgeStore;
  gateway?: ModelGateway;
  sandboxBaseDir?: string;
}) {
  const store = options?.store ?? new TeamForgeStore();
  const gateway = options?.gateway ?? new ModelGateway();
  const engine = new ProjectExecutionEngine(store, gateway, options?.sandboxBaseDir);

  const handler = async (req: IncomingMessage, res: ServerResponse) => {
    try {
      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        });
        res.end();
        return;
      }

      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const pathname = url.pathname;
      const method = req.method || 'GET';

      // Health check
      if (method === 'GET' && pathname === '/health') {
        sendJson(res, 200, { status: 'ok', service: '@teamforge/api' });
        return;
      }

      // FR-1 & FR-2: Auth login / register + workspace provisioning
      if (method === 'POST' && pathname === '/api/auth/login') {
        const body = await readJsonBody(req);
        if (!body.email || typeof body.email !== 'string') {
          sendJson(res, 400, { error: 'Please provide a valid email address.' });
          return;
        }
        const session = store.loginOrRegister(body.email, body.name);
        sendJson(res, 200, session);
        return;
      }

      // Authenticate all subsequent /api/* routes
      const token = getBearerToken(req, url);
      const auth = token ? store.authenticateToken(token) : null;
      if (!auth) {
        sendJson(res, 401, { error: 'Unauthorized. Please sign in to obtain a workspace session.' });
        return;
      }

      // NFR-8: Per-user rate limit
      if (!store.checkRateLimit(auth.userId, `${method}:${pathname}`, 120, 60_000)) {
        sendJson(res, 429, { error: 'Rate limit exceeded. Please wait before retrying.' });
        return;
      }

      // Workspace settings & data export/delete (FR-5, NFR-21)
      if (method === 'GET' && pathname === '/api/workspace') {
        sendJson(res, 200, store.getWorkspace(auth.workspaceId));
        return;
      }
      if (method === 'PATCH' && pathname === '/api/workspace') {
        const body = await readJsonBody(req);
        const updated = store.updateWorkspace(auth.workspaceId, body);
        sendJson(res, 200, updated);
        return;
      }
      if (method === 'GET' && pathname === '/api/workspace/export') {
        sendJson(res, 200, store.exportWorkspaceData(auth.workspaceId));
        return;
      }
      if (method === 'DELETE' && pathname === '/api/workspace') {
        store.deleteWorkspaceData(auth.workspaceId, auth.userId);
        sendJson(res, 200, { deleted: true });
        return;
      }

      // BYOK Provider Keys (FR-3, FR-4, NFR-5)
      if (method === 'GET' && pathname === '/api/keys') {
        sendJson(res, 200, { keys: store.listProviderKeys(auth.workspaceId) });
        return;
      }
      if (method === 'POST' && pathname === '/api/keys') {
        const body = await readJsonBody(req);
        if (!body.provider || !body.apiKey) {
          sendJson(res, 400, { error: 'Both provider and apiKey are required.' });
          return;
        }
        const saved = store.addProviderKey(
          auth.workspaceId,
          auth.userId,
          body.provider,
          body.apiKey
        );
        sendJson(res, 201, { key: saved });
        return;
      }
      const deleteKeyMatch = pathname.match(/^\/api\/keys\/([^/]+)$/);
      if (method === 'DELETE' && deleteKeyMatch) {
        const removed = store.deleteProviderKey(
          auth.workspaceId,
          auth.userId,
          decodeURIComponent(deleteKeyMatch[1])
        );
        sendJson(res, removed ? 200 : 404, { deleted: removed });
        return;
      }

      // Scoreboard & Security Audit Logs (FR-39, NFR-9)
      if (method === 'GET' && pathname === '/api/scoreboard') {
        const scores = store.getComputedScores();
        sendJson(res, 200, {
          scoreboard: HRAgent.generateScoreboard(scores),
        });
        return;
      }
      if (method === 'GET' && pathname === '/api/security-logs') {
        sendJson(res, 200, { logs: store.getSecurityLogs(auth.workspaceId) });
        return;
      }

      // Projects List & Creation (FR-7, FR-60)
      if (method === 'GET' && pathname === '/api/projects') {
        const list = store.listProjects(auth.workspaceId).map((p) => ({
          id: p.id,
          name: p.name,
          goal: p.goal,
          status: p.status,
          autonomyLevel: p.autonomyLevel,
          totalSpendUSD: p.totalSpendUSD,
          budgetLimitUSD: p.budgetLimitUSD,
          pendingApprovals: p.approvals.filter((a) => a.status === 'PENDING').length,
          createdAt: p.createdAt,
        }));
        sendJson(res, 200, { projects: list });
        return;
      }

      if (method === 'POST' && pathname === '/api/projects') {
        if (!store.checkRateLimit(auth.userId, 'create_project', 20, 60_000)) {
          sendJson(res, 429, { error: 'Project creation rate limit exceeded.' });
          return;
        }
        const body = await readJsonBody(req);
        if (!body.goal || typeof body.goal !== 'string' || !body.goal.trim()) {
          sendJson(res, 400, { error: 'Project goal in plain text is required (FR-7).' });
          return;
        }
        const project = store.createProject(auth.workspaceId, {
          name: body.name,
          goal: body.goal,
          autonomyLevel: body.autonomyLevel as AutonomyLevel | undefined,
          budgetLimitUSD: body.budgetLimitUSD,
          pinnedModels: body.pinnedModels,
        });

        await engine.startPlanning(project);
        sendJson(res, 201, { project: store.serializeProject(project) });
        return;
      }

      // Project-scoped endpoints (NFR-7 enforced via getProjectScoped)
      const projectMatch = pathname.match(/^\/api\/projects\/([^/]+)(.*)$/);
      if (projectMatch) {
        const projectId = decodeURIComponent(projectMatch[1]);
        const subPath = projectMatch[2] || '';
        const project = store.getProjectScoped(auth.workspaceId, projectId);

        if (method === 'GET' && subPath === '') {
          sendJson(res, 200, { project: store.serializeProject(project) });
          return;
        }

        // FR-62: Real-time SSE stream
        if (method === 'GET' && subPath === '/stream') {
          res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            Connection: 'keep-alive',
            'Access-Control-Allow-Origin': '*',
          });
          res.write(
            `event: snapshot\ndata: ${JSON.stringify(store.serializeProject(project))}\n\n`
          );

          const listener = (ev: ProjectEvent) => {
            const { promptHidden: _hidden, ...publicEv } = ev;
            res.write(`event: project_event\ndata: ${JSON.stringify(publicEv)}\n\n`);
          };
          store.events.on(`project:${project.id}`, listener);

          req.on('close', () => {
            store.events.off(`project:${project.id}`, listener);
          });
          return;
        }

        // FR-62 & FR-64: Polling fallback & replay event history
        if (method === 'GET' && subPath === '/events') {
          const includePrompts = url.searchParams.get('includePrompts') === 'true';
          const events = project.events.map((ev) =>
            includePrompts ? ev : (({ promptHidden: _h, ...rest }) => rest)(ev)
          );
          sendJson(res, 200, { events });
          return;
        }

        // FR-22: Download finished project as zip archive
        if (method === 'GET' && subPath === '/download') {
          const entries = Array.from(project.artifacts.values()).map((a) => ({
            filePath: a.filePath,
            content: a.content,
          }));
          const zipBuffer = buildZipArchive(entries);
          res.writeHead(200, {
            'Content-Type': 'application/zip',
            'Content-Disposition': `attachment; filename="${project.id}.zip"`,
            'Content-Length': zipBuffer.length,
            'Access-Control-Allow-Origin': '*',
          });
          res.end(zipBuffer);
          return;
        }

        // FR-52: Pause / Resume / Cancel
        if (method === 'POST' && subPath === '/pause') {
          const paused = AutonomyPolicyEngine.pauseProject(project.status as any, 'Paused by owner');
          project.previousStatus = paused.previousStatus as any;
          project.status = 'PAUSED';
          store.appendProjectEvent(project, { type: 'DECISION', message: 'Project paused by owner.' });
          sendJson(res, 200, { project: store.serializeProject(project) });
          return;
        }
        if (method === 'POST' && subPath === '/resume') {
          project.status = AutonomyPolicyEngine.resumeProject((project.previousStatus || 'BUILDING') as any) as any;
          store.appendProjectEvent(project, { type: 'DECISION', message: 'Project resumed by owner.' });
          if (project.status === 'BUILDING') {
            await engine.runBuildPipeline(project);
          }
          sendJson(res, 200, { project: store.serializeProject(project) });
          return;
        }
        if (method === 'POST' && subPath === '/cancel') {
          project.status = AutonomyPolicyEngine.cancelProject() as any;
          store.appendProjectEvent(project, { type: 'DECISION', message: 'Project cancelled by owner.' });
          sendJson(res, 200, { project: store.serializeProject(project) });
          return;
        }

        if (method === 'PATCH' && subPath === '/autonomy') {
          const body = await readJsonBody(req);
          if (!['LEVEL_1', 'LEVEL_2', 'LEVEL_3'].includes(body.autonomyLevel)) {
            sendJson(res, 400, { error: 'autonomyLevel must be LEVEL_1, LEVEL_2, or LEVEL_3.' });
            return;
          }
          project.autonomyLevel = body.autonomyLevel;
          sendJson(res, 200, { project: store.serializeProject(project) });
          return;
        }

        // Approval decisions (FR-48, FR-49, FR-51)
        const approvalMatch = subPath.match(/^\/approvals\/([^/]+)$/);
        if (method === 'POST' && approvalMatch) {
          const approvalId = decodeURIComponent(approvalMatch[1]);
          const body = await readJsonBody(req);
          const idx = project.approvals.findIndex((a) => a.id === approvalId);
          if (idx === -1) {
            sendJson(res, 404, { error: 'Approval request not found.' });
            return;
          }
          const decided = AutonomyPolicyEngine.decideApproval(
            project.approvals[idx],
            body.decision,
            body.comments
          );
          project.approvals[idx] = decided;
          store.recordSecurityEvent(
            auth.workspaceId,
            auth.userId,
            'APPROVAL_DECIDED',
            `Approval ${approvalId} (${decided.action}) marked ${decided.status}`
          );
          store.appendProjectEvent(project, {
            type: 'APPROVAL',
            message: `Owner ${decided.status.toLowerCase()} ${decided.action}.`,
          });

          if (decided.status === 'APPROVED') {
            if (decided.action === 'SPEC_REVIEW') {
              await engine.runBuildPipeline(project);
            } else if (decided.action === 'FINAL_DELIVERY') {
              project.status = 'DELIVERED';
            }
          }
          sendJson(res, 200, { project: store.serializeProject(project) });
          return;
        }

        // FR-21: Final Review (Approve / Request Changes / Reject)
        if (method === 'POST' && subPath === '/review') {
          const body = await readJsonBody(req);
          if (body.decision === 'APPROVE') {
            project.status = 'DELIVERED';
            store.appendProjectEvent(project, { type: 'APPROVAL', message: 'Owner approved final delivery.' });
          } else if (body.decision === 'REQUEST_CHANGES') {
            project.tasks.push({
              id: `TASK-FIX-${project.tasks.length + 1}`,
              title: 'Owner requested changes',
              description: body.comments || 'Apply requested changes',
              role: 'DEVELOPER',
              taskType: 'BUG_FIX',
              difficulty: 2,
              status: 'PENDING',
              dependencies: [],
              actualCostUSD: 0,
              filesModified: [],
            });
            await engine.runBuildPipeline(project);
          } else if (body.decision === 'REJECT') {
            project.status = 'CANCELLED';
            store.appendProjectEvent(project, { type: 'DECISION', message: 'Owner rejected final result.' });
          }
          sendJson(res, 200, { project: store.serializeProject(project) });
          return;
        }

        // Human Takeover & Agent Mode Controls (FR-53 to FR-59)
        const agentModeMatch = subPath.match(/^\/agents\/([^/]+)\/mode$/);
        if (method === 'POST' && agentModeMatch) {
          const role = decodeURIComponent(agentModeMatch[1]).toUpperCase() as Role;
          const body = await readJsonBody(req);
          if (body.mode) {
            project.takeoverManager.setAgentMode(role, body.mode);
          }
          if (typeof body.customInstructions === 'string') {
            project.takeoverManager.setCustomInstructions(role, body.customInstructions);
          }
          if (body.pinnedModelId) {
            project.pinnedModels[role] = body.pinnedModelId;
            project.assignedModels[role] = body.pinnedModelId;
          }
          store.appendProjectEvent(project, {
            type: 'DECISION',
            role,
            message: `Agent ${role} updated (mode=${project.takeoverManager.getAgentConfig(role).mode}).`,
          });
          sendJson(res, 200, { project: store.serializeProject(project) });
          return;
        }

        const takeoverSubmitMatch = subPath.match(/^\/agents\/([^/]+)\/takeover-submit$/);
        if (method === 'POST' && takeoverSubmitMatch) {
          const role = decodeURIComponent(takeoverSubmitMatch[1]).toUpperCase() as Role;
          const body = await readJsonBody(req);
          const validated = project.takeoverManager.validateHumanSubmission(role, body.submission);
          const modifiedFiles: string[] = [];

          if (validated.developerOutput) {
            const now = new Date().toISOString();
            for (const c of validated.developerOutput.fileChanges) {
              if (c.action === 'DELETE') {
                project.artifacts.delete(c.filePath);
              } else {
                project.artifacts.set(c.filePath, {
                  filePath: c.filePath,
                  content: c.content || '',
                  updatedAt: now,
                });
              }
              modifiedFiles.push(c.filePath);
            }
          }

          if (body.humanTaskId) {
            project.takeoverManager.resolveHumanTask(body.humanTaskId, body.notes);
          }

          // FR-58: Record override & exclude human run from model scoring
          const overrideSignal = project.takeoverManager.recordOwnerOverride(
            body.taskId || project.id,
            project.assignedModels[role]
          );

          // FR-57: Hand back control with summary
          const handBack = project.takeoverManager.handBackControl(role, body.notes, modifiedFiles);
          store.appendProjectEvent(project, {
            type: 'MESSAGE',
            role,
            message: handBack.summaryText,
          });

          sendJson(res, 200, {
            handBack,
            overrideSignal,
            project: store.serializeProject(project),
          });
          return;
        }
      }

      sendJson(res, 404, { error: `Route not found: ${method} ${pathname}` });
    } catch (err: any) {
      const status = err?.message?.includes('not found') ? 404 : 400;
      sendJson(res, status, { error: err?.message || 'Internal server error' });
    }
  };

  const server = http.createServer(handler);
  return { server, handler, store, gateway, engine };
}

const isMainModule =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMainModule) {
  const port = Number(process.env.PORT || 4000);
  const { server } = createApiServer();
  server.listen(port, () => {
    console.log(`⚡ TeamForge API Server listening on http://localhost:${port}`);
  });
}
