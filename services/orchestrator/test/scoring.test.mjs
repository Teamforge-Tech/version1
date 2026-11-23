import test from 'node:test';
import assert from 'node:assert/strict';
import { PerformanceScoringEngine } from '../src/scoring.ts';
import { HRAgent } from '../src/hrAgent.ts';

test('FR-32 & FR-33: Bayesian Smoothing Prevents Over-Rating Few Runs', () => {
  // Model A has only 1 run and passed (raw pass rate = 100%)
  const modelA = {
    modelId: 'gpt-4o-mini',
    role: 'DEVELOPER',
    taskType: 'SETUP',
    difficulty: 1,
    totalRuns: 1,
    passCount: 1,
    firstTryPassCount: 1,
    ownerApprovalCount: 1,
    totalCostUSD: 0.005,
    totalLatencyMs: 1200,
  };

  const scoreA = PerformanceScoringEngine.computeScore(modelA);
  // With smoothing, 1 pass out of 1 run should NOT give 1.0000!
  assert.ok(scoreA.smoothedScore < 0.85);
  assert.ok(scoreA.smoothedScore > 0.60);

  // Model B has 20 runs and 19 passes (proven high performance)
  const modelB = {
    modelId: 'claude-3-5-sonnet-20241022',
    role: 'DEVELOPER',
    taskType: 'SETUP',
    difficulty: 1,
    totalRuns: 20,
    passCount: 19,
    firstTryPassCount: 18,
    ownerApprovalCount: 19,
    totalCostUSD: 0.20,
    totalLatencyMs: 2500,
  };

  const scoreB = PerformanceScoringEngine.computeScore(modelB);
  // Proven model should score higher than the 1-run model
  assert.ok(scoreB.smoothedScore > scoreA.smoothedScore);
  assert.ok(scoreB.smoothedScore >= 0.85);
});

test('FR-32: Latency Penalties Reduce Score For Slow Models', () => {
  const fastModel = {
    modelId: 'fast-model',
    role: 'DEVELOPER',
    taskType: 'API',
    difficulty: 2,
    totalRuns: 10,
    passCount: 9,
    firstTryPassCount: 8,
    ownerApprovalCount: 9,
    totalCostUSD: 0.10,
    totalLatencyMs: 20_000, // 2s average
  };

  const slowModel = {
    ...fastModel,
    modelId: 'slow-model',
    totalLatencyMs: 600_000, // 60s average (exceeds 30s threshold)
  };

  const fastScore = PerformanceScoringEngine.computeScore(fastModel);
  const slowScore = PerformanceScoringEngine.computeScore(slowModel);

  assert.ok(fastScore.smoothedScore > slowScore.smoothedScore);
});

test('FR-37, FR-38, FR-39: HR Agent Recommendations and Scoreboard', () => {
  const topPerformer = PerformanceScoringEngine.computeScore({
    modelId: 'claude-3-5-sonnet',
    role: 'DEVELOPER',
    taskType: 'ALGORITHM',
    difficulty: 3,
    totalRuns: 15,
    passCount: 14,
    firstTryPassCount: 13,
    ownerApprovalCount: 14,
    totalCostUSD: 0.50,
    totalLatencyMs: 30_000,
  });

  const underPerformer = PerformanceScoringEngine.computeScore({
    modelId: 'weak-model',
    role: 'DEVELOPER',
    taskType: 'ALGORITHM',
    difficulty: 3,
    totalRuns: 10,
    passCount: 2, // 20% pass rate
    firstTryPassCount: 1,
    ownerApprovalCount: 2,
    totalCostUSD: 0.05,
    totalLatencyMs: 15_000,
  });

  // Top performer recommendation: KEEP
  const recTop = HRAgent.evaluateModel(topPerformer);
  assert.equal(recTop.status, 'KEEP');

  // Underperformer recommendation: SWAP
  const recUnder = HRAgent.evaluateModel(underPerformer, ['claude-3-5-sonnet']);
  assert.equal(recUnder.status, 'SWAP');
  assert.equal(recUnder.suggestedAlternativeModelId, 'claude-3-5-sonnet');
  assert.ok(recUnder.suggestedPromptFix);

  // Scoreboard generation (FR-39)
  const scoreboard = HRAgent.generateScoreboard([topPerformer, underPerformer]);
  assert.equal(scoreboard.length, 2);
  assert.equal(scoreboard[0].recommendation, 'KEEP');
  assert.equal(scoreboard[1].recommendation, 'SWAP');
});
