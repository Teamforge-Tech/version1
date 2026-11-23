import test from 'node:test';
import assert from 'node:assert/strict';
import { AutonomyPolicyEngine } from '../src/autonomy.ts';

test('FR-48, FR-49, FR-50: Autonomy Policy Evaluation Across Levels', () => {
  // LEVEL 1 (Suggest Only): Approvals required for spec, tasks, code, and final
  assert.equal(AutonomyPolicyEngine.requiresApproval('LEVEL_1', 'SPEC_REVIEW'), true);
  assert.equal(AutonomyPolicyEngine.requiresApproval('LEVEL_1', 'TASK_BATCH'), true);
  assert.equal(AutonomyPolicyEngine.requiresApproval('LEVEL_1', 'CODE_CHANGES'), true);
  assert.equal(AutonomyPolicyEngine.requiresApproval('LEVEL_1', 'FINAL_DELIVERY'), true);

  // LEVEL 2 (Act with Approval - Default): Approvals for spec, model swap, final; code & tasks autonomous
  assert.equal(AutonomyPolicyEngine.requiresApproval('LEVEL_2', 'SPEC_REVIEW'), true);
  assert.equal(AutonomyPolicyEngine.requiresApproval('LEVEL_2', 'MODEL_SWAP'), true);
  assert.equal(AutonomyPolicyEngine.requiresApproval('LEVEL_2', 'FINAL_DELIVERY'), true);
  assert.equal(AutonomyPolicyEngine.requiresApproval('LEVEL_2', 'CODE_CHANGES'), false);
  assert.equal(AutonomyPolicyEngine.requiresApproval('LEVEL_2', 'TASK_BATCH'), false);

  // LEVEL 3 (Autonomous): ONLY final delivery requires approval
  assert.equal(AutonomyPolicyEngine.requiresApproval('LEVEL_3', 'FINAL_DELIVERY'), true);
  assert.equal(AutonomyPolicyEngine.requiresApproval('LEVEL_3', 'SPEC_REVIEW'), false);
  assert.equal(AutonomyPolicyEngine.requiresApproval('LEVEL_3', 'MODEL_SWAP'), false);
  assert.equal(AutonomyPolicyEngine.requiresApproval('LEVEL_3', 'CODE_CHANGES'), false);
});

test('FR-59: Co-Pilot Mode Overrides Autonomy Level', () => {
  // In Level 3, CODE_CHANGES does not require approval normally
  assert.equal(AutonomyPolicyEngine.requiresApproval('LEVEL_3', 'CODE_CHANGES', false), false);
  // But if Developer role is set to Co-Pilot mode, approval IS required
  assert.equal(AutonomyPolicyEngine.requiresApproval('LEVEL_3', 'CODE_CHANGES', true), true);
});

test('FR-51: Approval Lifecycle & 7-Day Expiration Handling', () => {
  const approval = AutonomyPolicyEngine.createApproval('proj-123', 'SPEC_REVIEW', { specId: 'spec-1' });
  assert.equal(approval.status, 'PENDING');
  assert.ok(approval.expiresAt > approval.createdAt);

  // Approve decision
  const approved = AutonomyPolicyEngine.decideApproval(approval, 'APPROVED', 'Looks good to me!');
  assert.equal(approved.status, 'APPROVED');
  assert.equal(approved.ownerComments, 'Looks good to me!');
  assert.ok(approved.decidedAt);

  // Expiration check: Future date beyond 7 days
  const futureDate = new Date(Date.now() + 8 * 24 * 60 * 60 * 1000);
  const expirationResult = AutonomyPolicyEngine.checkExpiration(approval, futureDate);
  assert.equal(expirationResult.isExpired, true);
  assert.equal(expirationResult.shouldPauseProject, true);
});

test('FR-52: Project Pause, Resume, and Cancellation Controls', () => {
  const paused = AutonomyPolicyEngine.pauseProject('BUILDING', 'Owner requested pause');
  assert.equal(paused.status, 'PAUSED');
  assert.equal(paused.previousStatus, 'BUILDING');

  const resumed = AutonomyPolicyEngine.resumeProject(paused.previousStatus);
  assert.equal(resumed, 'BUILDING');

  const cancelled = AutonomyPolicyEngine.cancelProject();
  assert.equal(cancelled, 'CANCELLED');
});
