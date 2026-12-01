import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { createApiServer } from '../src/server.ts';

async function startInProcessApi() {
  const tempSandbox = await fs.mkdtemp(path.join(os.tmpdir(), 'tf-api-test-'));
  const { handler, store } = createApiServer({ sandboxBaseDir: tempSandbox });

  async function request(method, reqPath, opts = {}) {
    const bodyStr = opts.body ? JSON.stringify(opts.body) : '';
    const req = Readable.from(bodyStr ? [Buffer.from(bodyStr)] : []);
    req.method = method;
    req.url = reqPath;
    req.headers = {
      host: 'localhost:4000',
      ...(opts.headers || {}),
    };

    const chunks = [];
    let statusCode = 200;
    let headers = {};
    const resEmitter = new EventEmitter();

    let resolveFirstChunk;
    const firstChunkPromise = new Promise((r) => {
      resolveFirstChunk = r;
    });
    let resolveEnd;
    const endPromise = new Promise((r) => {
      resolveEnd = r;
    });

    const res = {
      writeHead(code, hdrs = {}) {
        statusCode = code;
        headers = Object.fromEntries(
          Object.entries(hdrs).map(([k, v]) => [k.toLowerCase(), v])
        );
      },
      write(chunk) {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
        chunks.push(buf);
        resolveFirstChunk(buf);
        return true;
      },
      end(chunk) {
        if (chunk) {
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
          chunks.push(buf);
          resolveFirstChunk(buf);
        }
        resolveEnd();
      },
      on: resEmitter.on.bind(resEmitter),
    };

    const handlerPromise = handler(req, res);

    if (opts.stream) {
      const firstBuf = await firstChunkPromise;
      req.emit('close');
      return {
        status: statusCode,
        headers,
        firstChunkText: firstBuf.toString('utf8'),
      };
    }

    await Promise.all([handlerPromise, endPromise]);
    const buffer = Buffer.concat(chunks);
    return {
      status: statusCode,
      headers,
      buffer,
      json() {
        return JSON.parse(buffer.toString('utf8'));
      },
    };
  }

  return {
    request,
    store,
    async close() {
      await fs.rm(tempSandbox, { recursive: true, force: true });
    },
  };
}

test('FR-1 to FR-4 & NFR-7: Auth, Isolated Workspaces, and Masked BYOK Keys', async (t) => {
  const api = await startInProcessApi();
  t.after(() => api.close());

  // User A logs in
  const loginA = await api.request('POST', '/api/auth/login', {
    body: { email: 'alice@teamforge.dev', name: 'Alice' },
  });
  assert.equal(loginA.status, 200);
  const sessA = loginA.json();
  assert.ok(sessA.token);
  assert.ok(sessA.workspace.id);

  // User B logs in (different workspace)
  const loginB = await api.request('POST', '/api/auth/login', {
    body: { email: 'bob@teamforge.dev', name: 'Bob' },
  });
  const sessB = loginB.json();
  assert.notEqual(sessA.workspace.id, sessB.workspace.id);

  // User A stores an OpenAI key -> returned masked only (FR-3, FR-4)
  const addKeyRes = await api.request('POST', '/api/keys', {
    headers: { authorization: `Bearer ${sessA.token}` },
    body: { provider: 'OPENAI', apiKey: 'sk-proj-secret123456789abcd' },
  });
  assert.equal(addKeyRes.status, 201);
  const addKeyBody = addKeyRes.json();
  assert.equal(addKeyBody.key.maskedKey, 'sk-...abcd');
  assert.equal(JSON.stringify(addKeyBody).includes('secret123456789abcd'), false);

  // User B cannot see User A's keys (NFR-7)
  const listBRes = await api.request('GET', '/api/keys', {
    headers: { authorization: `Bearer ${sessB.token}` },
  });
  const listBBody = listBRes.json();
  assert.equal(listBBody.keys.length, 0);

  // Security log recorded KEY_ADDED for User A (NFR-9)
  const secRes = await api.request('GET', '/api/security-logs', {
    headers: { authorization: `Bearer ${sessA.token}` },
  });
  const secBody = secRes.json();
  assert.ok(secBody.logs.some((l) => l.eventType === 'KEY_ADDED'));
});

test('UC-2 to UC-5, FR-22, FR-62: Full Project Lifecycle, Sandbox Execution, SSE & ZIP Download', async (t) => {
  const api = await startInProcessApi();
  t.after(() => api.close());

  const loginRes = await api.request('POST', '/api/auth/login', {
    body: { email: 'founder@teamforge.dev' },
  });
  const { token } = loginRes.json();
  const headers = { authorization: `Bearer ${token}` };

  // 1. Create project (Level 2 default -> stops at SPEC_REVIEW for approval)
  const createRes = await api.request('POST', '/api/projects', {
    headers,
    body: {
      name: 'Status Service',
      goal: 'Build a tiny Node.js status module with passing unit tests',
      budgetLimitUSD: 15,
    },
  });
  assert.equal(createRes.status, 201);
  const { project: created } = createRes.json();
  assert.equal(created.status, 'SPEC_REVIEW');
  assert.equal(created.approvals.length, 1);
  assert.equal(created.approvals[0].action, 'SPEC_REVIEW');

  // 2. Verify SSE stream emits initial snapshot
  const sseRes = await api.request('GET', `/api/projects/${created.id}/stream`, {
    headers,
    stream: true,
  });
  assert.equal(sseRes.status, 200);
  assert.match(sseRes.headers['content-type'] || '', /text\/event-stream/);
  assert.match(sseRes.firstChunkText, /event: snapshot/);

  // 3. Approve specification -> triggers real Sandbox Build & QA test loop
  const approvalId = created.approvals[0].id;
  const approveRes = await api.request(
    'POST',
    `/api/projects/${created.id}/approvals/${approvalId}`,
    {
      headers,
      body: { decision: 'APPROVED', comments: 'Proceed to build' },
    }
  );
  assert.equal(approveRes.status, 200);
  const { project: built } = approveRes.json();
  assert.equal(built.status, 'FINAL_REVIEW');
  assert.equal(built.tasks[0].status, 'PASSED');
  assert.equal(built.tasks[0].exitCode, 0);
  assert.ok(built.files.length >= 2);
  assert.ok(built.previewExpiresAt);

  // 4. Download project as ZIP archive (FR-22)
  const zipRes = await api.request('GET', `/api/projects/${created.id}/download`, {
    headers,
  });
  assert.equal(zipRes.status, 200);
  assert.equal(zipRes.headers['content-type'], 'application/zip');
  const zipBuf = zipRes.buffer;
  assert.equal(zipBuf.subarray(0, 4).toString('hex'), '504b0304');
  assert.ok(zipBuf.includes(Buffer.from('src/app.mjs')));

  // 5. Final owner review -> DELIVERED (FR-21)
  const reviewRes = await api.request('POST', `/api/projects/${created.id}/review`, {
    headers,
    body: { decision: 'APPROVE' },
  });
  const { project: delivered } = reviewRes.json();
  assert.equal(delivered.status, 'DELIVERED');
});

test('FR-53 to FR-58 & FR-39: Human Takeover Submission & Scoreboard API', async (t) => {
  const api = await startInProcessApi();
  t.after(() => api.close());

  const loginRes = await api.request('POST', '/api/auth/login', {
    body: { email: 'owner@teamforge.dev' },
  });
  const { token } = loginRes.json();
  const headers = { authorization: `Bearer ${token}` };

  const createRes = await api.request('POST', '/api/projects', {
    headers,
    body: { goal: 'Build calculator utility' },
  });
  const { project } = createRes.json();

  // Take over DEVELOPER role
  const modeRes = await api.request('POST', `/api/projects/${project.id}/agents/DEVELOPER/mode`, {
    headers,
    body: { mode: 'HUMAN_TAKEOVER' },
  });
  assert.equal(modeRes.status, 200);
  const { project: takenOver } = modeRes.json();
  const devAgent = takenOver.agents.find((a) => a.role === 'DEVELOPER');
  assert.equal(devAgent.mode, 'HUMAN_TAKEOVER');

  // Submit human code & hand back control
  const submitRes = await api.request(
    'POST',
    `/api/projects/${project.id}/agents/DEVELOPER/takeover-submit`,
    {
      headers,
      body: {
        notes: 'Manually implemented edge-case check',
        submission: {
          summary: 'Human fix',
          setupCommands: [],
          fileChanges: [
            { filePath: 'src/manual.js', action: 'CREATE', content: 'export const ok = true;' },
          ],
        },
      },
    }
  );
  assert.equal(submitRes.status, 200);
  const submitBody = submitRes.json();
  assert.equal(submitBody.overrideSignal.excludeFromModelScoring, true);
  assert.match(submitBody.handBack.summaryText, /Manually implemented edge-case check/);

  // Scoreboard API returns evaluated models (FR-39)
  const sbRes = await api.request('GET', '/api/scoreboard', { headers });
  assert.equal(sbRes.status, 200);
  const sbBody = sbRes.json();
  assert.ok(Array.isArray(sbBody.scoreboard));
  assert.ok(sbBody.scoreboard.length >= 3);
});
