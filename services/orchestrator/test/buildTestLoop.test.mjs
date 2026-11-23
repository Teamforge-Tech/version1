import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { DeveloperAgent } from '../src/developer.ts';
import { QAAgent } from '../src/qa.ts';
import { BuildTestCoordinator } from '../src/buildTestLoop.ts';
import { WorkspaceManager } from '../../sandbox-runner/src/workspace.ts';
import { SandboxRunner } from '../../sandbox-runner/src/runner.ts';

const mockTask = {
  id: 'TASK-101',
  title: 'Implement Fibonacci Calculator',
  description: 'Write a utility function that computes fibonacci numbers',
  role: 'DEVELOPER',
  taskType: 'ALGORITHM',
  difficulty: 2,
  dependencies: [],
  acceptanceCriteriaIds: ['AC-1'],
};

const mockSpec = {
  summary: 'Fibonacci service',
  targetAudience: 'Developers',
  features: ['Fibonacci calculation'],
  technologyChoices: {
    frontend: 'React',
    backend: 'Node.js',
  },
  acceptanceCriteria: [
    {
      id: 'AC-1',
      description: 'fib(0)=0, fib(1)=1, fib(6)=8',
      testableScenario: 'Given n=6, When fib(6) is evaluated, Then it returns 8',
    },
  ],
};

test('FR-13: Developer Agent Output Validation', () => {
  const validDevOutput = {
    summary: 'Implemented fibonacci function',
    setupCommands: [],
    fileChanges: [
      {
        filePath: 'src/fib.mjs',
        action: 'CREATE',
        content: 'export function fib(n) { return n <= 1 ? n : fib(n-1) + fib(n-2); }',
      },
    ],
  };

  const validated = DeveloperAgent.validateOutput(validDevOutput);
  assert.equal(validated.fileChanges.length, 1);
  assert.equal(validated.fileChanges[0].action, 'CREATE');

  // Rejects invalid action
  assert.throws(() => {
    DeveloperAgent.validateOutput({
      summary: 'Bad',
      fileChanges: [{ filePath: 'src/a.js', action: 'INVALID_ACTION' }],
    });
  }, /Invalid file action/);
});

test('FR-15 & FR-17: QA Agent Validation & Bug Report Synthesis', () => {
  const validQaOutput = {
    testSummary: 'Unit tests for Fibonacci',
    testFiles: [
      {
        filePath: 'tests/fib.test.mjs',
        action: 'CREATE',
        content: 'import test from "node:test";',
      },
    ],
    testCommand: 'node --test tests/fib.test.mjs',
  };

  const validated = QAAgent.validateOutput(validQaOutput);
  assert.equal(validated.testCommand, 'node --test tests/fib.test.mjs');

  // Bug report synthesis from non-zero exit code (FR-16)
  const bugReport = QAAgent.synthesizeBugReport(mockTask, validated.testCommand, {
    exitCode: 1,
    stdout: '✖ fib(6) !== 8',
    stderr: 'AssertionError: Expected 8, got 0',
  });
  assert.equal(bugReport.exitCode, 1);
  assert.match(bugReport.failureSummary, /non-zero exit code: 1/);
});

test('FR-13, FR-15, FR-16: Build-Test Loop - Happy Path (Passes on Attempt 1)', async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tf-loop-happy-'));
  const workspace = new WorkspaceManager(tempDir);
  await workspace.init();
  const runner = new SandboxRunner();

  // Mock Developer outputs working code
  const devInvoker = async () => ({
    summary: 'Created math module',
    setupCommands: [],
    fileChanges: [
      {
        filePath: 'src/math.mjs',
        action: 'CREATE',
        content: 'export const add = (a, b) => a + b;',
      },
    ],
  });

  // Mock QA outputs passing test
  const qaInvoker = async () => ({
    testSummary: 'Math tests',
    testFiles: [
      {
        filePath: 'tests/math.test.mjs',
        action: 'CREATE',
        content: `
import test from 'node:test';
import assert from 'node:assert/strict';
import { add } from '../src/math.mjs';

test('adds numbers correctly', () => {
  assert.equal(add(2, 3), 5);
});`,
      },
    ],
    testCommand: 'node --test tests/math.test.mjs',
  });

  const result = await BuildTestCoordinator.executeTask({
    task: mockTask,
    spec: mockSpec,
    workspace,
    runner,
    workingDir: tempDir,
    initialModelName: 'gpt-4o-mini',
    devInvoker,
    qaInvoker,
    maxRetries: 3,
  });

  assert.equal(result.status, 'PASSED');
  assert.equal(result.attempts, 1);
  assert.equal(result.finalExitCode, 0);
  assert.equal(result.bugHistory.length, 0);

  await workspace.cleanup();
});

test('FR-17: Build-Test Loop - Auto-Fix Healing Cycle (Fixes Bug on Attempt 2)', async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tf-loop-autofix-'));
  const workspace = new WorkspaceManager(tempDir);
  await workspace.init();
  const runner = new SandboxRunner();

  let devCallCount = 0;

  // Developer: on attempt 1 produces buggy code, on attempt 2 fixes it after receiving bug report
  const devInvoker = async (prompt) => {
    devCallCount++;
    if (devCallCount === 1) {
      return {
        summary: 'Buggy initial code',
        setupCommands: [],
        fileChanges: [
          {
            filePath: 'src/calculator.mjs',
            action: 'CREATE',
            content: 'export const multiply = (a, b) => a + b; // BUG: used + instead of *',
          },
        ],
      };
    } else {
      // Confirms bug report was passed to developer prompt (FR-17)
      assert.match(prompt, /CRITICAL BUG REPORT FROM QA AGENT/);
      return {
        summary: 'Fixed multiplication logic',
        setupCommands: [],
        fileChanges: [
          {
            filePath: 'src/calculator.mjs',
            action: 'UPDATE',
            content: 'export const multiply = (a, b) => a * b; // FIXED',
          },
        ],
      };
    }
  };

  const qaInvoker = async () => ({
    testSummary: 'Calculator tests',
    testFiles: [
      {
        filePath: 'tests/calculator.test.mjs',
        action: 'CREATE',
        content: `
import test from 'node:test';
import assert from 'node:assert/strict';
import { multiply } from '../src/calculator.mjs';

test('multiplies numbers correctly', () => {
  assert.equal(multiply(3, 4), 12);
});`,
      },
    ],
    testCommand: 'node --test tests/calculator.test.mjs',
  });

  const result = await BuildTestCoordinator.executeTask({
    task: mockTask,
    spec: mockSpec,
    workspace,
    runner,
    workingDir: tempDir,
    initialModelName: 'gpt-4o-mini',
    devInvoker,
    qaInvoker,
    maxRetries: 3,
  });

  assert.equal(result.status, 'PASSED');
  assert.equal(result.attempts, 2); // Passed on attempt 2!
  assert.equal(result.finalExitCode, 0);
  assert.equal(result.bugHistory.length, 1); // 1 bug was detected and self-healed
  assert.equal(result.bugHistory[0].exitCode, 1);

  await workspace.cleanup();
});

test('FR-18: Build-Test Loop - Escalation Policy (Escalate Model -> Escalate Owner)', async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tf-loop-escalate-'));
  const workspace = new WorkspaceManager(tempDir);
  await workspace.init();
  const runner = new SandboxRunner();

  const modelsUsed = [];

  // Developer always outputs persistent failing code
  const devInvoker = async (_prompt, modelName) => {
    modelsUsed.push(modelName);
    return {
      summary: 'Still failing code',
      setupCommands: [],
      fileChanges: [
        {
          filePath: 'src/alwaysFail.mjs',
          action: 'CREATE',
          content: 'export const fail = () => false;',
        },
      ],
    };
  };

  const qaInvoker = async () => ({
    testSummary: 'Strict test that always fails for bad code',
    testFiles: [
      {
        filePath: 'tests/fail.test.mjs',
        action: 'CREATE',
        content: `
import test from 'node:test';
import assert from 'node:assert/strict';
import { fail } from '../src/alwaysFail.mjs';

test('demands true', () => {
  assert.equal(fail(), true);
});`,
      },
    ],
    testCommand: 'node --test tests/fail.test.mjs',
  });

  const result = await BuildTestCoordinator.executeTask({
    task: mockTask,
    spec: mockSpec,
    workspace,
    runner,
    workingDir: tempDir,
    initialModelName: 'gpt-4o-mini',
    escalatedModelName: 'claude-3-5-sonnet-20241022',
    devInvoker,
    qaInvoker,
    maxRetries: 2, // 2 retries on initial model
  });

  // Verify it escalated to the higher scoring model (FR-18)
  assert.equal(result.modelEscalated, true);
  assert.ok(modelsUsed.includes('claude-3-5-sonnet-20241022'));
  // And when that still fails, escalate to the owner (FR-18)
  assert.equal(result.status, 'ESCALATED_OWNER');
  assert.notEqual(result.finalExitCode, 0);

  await workspace.cleanup();
});
