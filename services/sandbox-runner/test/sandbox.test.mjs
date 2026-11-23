import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { WorkspaceManager } from '../src/workspace.ts';
import { SandboxRunner } from '../src/runner.ts';

test('FR-14: Workspace Path Traversal and Absolute Path Rejection', async (t) => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tf-test-ws-'));
  const ws = new WorkspaceManager(tempDir);
  await ws.init();

  await t.test('Rejects absolute paths', () => {
    const res = ws.validatePath('/etc/passwd');
    assert.equal(res.valid, false);
    assert.match(res.error, /Absolute paths are rejected/);
  });

  await t.test('Rejects parent directory traversal (..)', () => {
    const res = ws.validatePath('../../outside.txt');
    assert.equal(res.valid, false);
    assert.match(res.error, /Path traversal detected/);
  });

  await t.test('Rejects hidden parent traversal (src/../../outside.txt)', () => {
    const res = ws.validatePath('src/../../outside.txt');
    assert.equal(res.valid, false);
    assert.match(res.error, /Path traversal detected/);
  });

  await t.test('Accepts valid safe relative paths', () => {
    const res = ws.validatePath('src/components/Button.tsx');
    assert.equal(res.valid, true);
    assert.equal(res.sanitizedPath, path.join(tempDir, 'src/components/Button.tsx'));
  });

  await ws.cleanup();
});

test('FR-13 & FR-14: Safe File Operations (Create, Update, Read, Delete)', async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tf-test-ws-'));
  const ws = new WorkspaceManager(tempDir);
  await ws.init();

  // 1. CREATE
  await ws.applyChange({
    filePath: 'src/App.tsx',
    action: 'CREATE',
    content: 'export default function App() { return <h1>Hello</h1>; }',
  });
  let content = await ws.readFile('src/App.tsx');
  assert.equal(content, 'export default function App() { return <h1>Hello</h1>; }');

  // 2. UPDATE
  await ws.applyChange({
    filePath: 'src/App.tsx',
    action: 'UPDATE',
    content: 'export default function App() { return <h1>Updated</h1>; }',
  });
  content = await ws.readFile('src/App.tsx');
  assert.equal(content, 'export default function App() { return <h1>Updated</h1>; }');

  // 3. DELETE
  await ws.applyChange({
    filePath: 'src/App.tsx',
    action: 'DELETE',
  });
  await assert.rejects(async () => {
    await ws.readFile('src/App.tsx');
  });

  await ws.cleanup();
});

test('FR-16 & FR-31: Command Execution, Exit Codes & Truncation', async (t) => {
  const runner = new SandboxRunner();
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tf-test-run-'));
  t.after(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  await t.test('Authoritative exit code 0 on success', async () => {
    const res = await runner.execute({
      cwd: tempDir,
      command: 'node',
      args: ['-e', 'console.log("PASS"); process.exit(0);'],
    });
    assert.equal(res.exitCode, 0);
    assert.match(res.stdout, /PASS/);
    assert.equal(res.timedOut, false);
  });

  await t.test('Authoritative exit code != 0 on failure (FR-16)', async () => {
    const res = await runner.execute({
      cwd: tempDir,
      command: 'node',
      args: ['-e', 'console.error("FAIL TEST"); process.exit(42);'],
    });
    assert.equal(res.exitCode, 42);
    assert.match(res.stderr, /FAIL TEST/);
  });

  await t.test('Output truncation when exceeding byte limit (FR-31)', async () => {
    const res = await runner.execute({
      cwd: tempDir,
      command: 'node',
      args: ['-e', 'console.log("X".repeat(5000));'],
      limits: { maxOutputBytes: 100 }, // enforce 100 bytes limit
    });
    assert.equal(res.truncated, true);
    assert.equal(res.stdout.length, 100);
  });
});
