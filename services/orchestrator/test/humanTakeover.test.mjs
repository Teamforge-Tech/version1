import test from 'node:test';
import assert from 'node:assert/strict';
import { HumanTakeoverManager } from '../src/humanTakeover.ts';

test('FR-53 & FR-54: Single Agent Takeover and Model Call Halting', () => {
  const manager = new HumanTakeoverManager();

  // Initially all agents are autonomous
  assert.equal(manager.canMakeModelCall('DEVELOPER'), true);
  assert.equal(manager.canMakeModelCall('QA'), true);

  // Owner takes over Developer role only (FR-53)
  manager.setAgentMode('DEVELOPER', 'HUMAN_TAKEOVER');

  // Developer model calls are halted, but QA continues (FR-53, FR-54)
  assert.equal(manager.canMakeModelCall('DEVELOPER'), false);
  assert.equal(manager.canMakeModelCall('QA'), true);

  // Enqueue a task for human Developer
  const taskItem = manager.enqueueHumanTask('proj-1', 'DEVELOPER', { description: 'Fix CSS button padding' });
  assert.equal(taskItem.role, 'DEVELOPER');
  assert.equal(taskItem.status, 'PENDING');

  const pending = manager.getPendingTasks('DEVELOPER');
  assert.equal(pending.length, 1);
  assert.equal(pending[0].id, taskItem.id);
});

test('FR-55 & FR-56: Human Output Validated Against Same Schemas as Model', () => {
  const manager = new HumanTakeoverManager();

  // Valid human code submission
  const validSubmission = {
    summary: 'Updated primary button style',
    setupCommands: [],
    fileChanges: [
      {
        filePath: 'src/Button.tsx',
        action: 'UPDATE',
        content: 'export const Button = () => <button className="p-4">Click</button>;',
      },
    ],
  };

  const validationResult = manager.validateHumanSubmission('DEVELOPER', validSubmission);
  assert.ok(validationResult.developerOutput);
  assert.equal(validationResult.developerOutput.fileChanges[0].filePath, 'src/Button.tsx');

  // Invalid human submission: missing file action
  assert.throws(() => {
    manager.validateHumanSubmission('DEVELOPER', {
      summary: 'Bad submission',
      fileChanges: [{ filePath: 'src/Button.tsx', action: 'INVALID' }],
    });
  }, /Invalid file action/);
});

test('FR-57: Handing Control Back with Change Summary', () => {
  const manager = new HumanTakeoverManager();
  manager.setAgentMode('DEVELOPER', 'HUMAN_TAKEOVER');

  const summary = manager.handBackControl(
    'DEVELOPER',
    'Refactored the button component and fixed mobile responsiveness.',
    ['src/Button.tsx', 'src/Button.test.tsx']
  );

  assert.equal(summary.role, 'DEVELOPER');
  assert.equal(summary.modifiedFiles.length, 2);
  assert.match(summary.summaryText, /Refactored the button component/);

  // Verify Developer agent is restored to autonomous mode
  assert.equal(manager.getAgentConfig('DEVELOPER').mode, 'AUTONOMOUS');
  assert.equal(manager.canMakeModelCall('DEVELOPER'), true);
});

test('FR-58: Owner Overrides Trigger Scoring Exclusion & Quality Signal', () => {
  const manager = new HumanTakeoverManager();
  const override = manager.recordOwnerOverride('TASK-102', 'gpt-4o-mini');

  assert.equal(override.excludeFromModelScoring, true);
  assert.equal(override.negativeQualitySignal, true);
  assert.equal(override.displacedModelId, 'gpt-4o-mini');
});

test('FR-59: Custom Instructions Editing & Agent Pause', () => {
  const manager = new HumanTakeoverManager();

  // Edit custom instructions for QA agent
  manager.setCustomInstructions('QA', 'Always assert accessibility roles and focus outlines.');
  assert.equal(
    manager.getAgentConfig('QA').customInstructions,
    'Always assert accessibility roles and focus outlines.'
  );

  // Pause QA agent
  manager.setAgentMode('QA', 'PAUSED');
  assert.equal(manager.canMakeModelCall('QA'), false);
});
