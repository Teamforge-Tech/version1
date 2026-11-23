import test from 'node:test';
import assert from 'node:assert/strict';
import { CostRouter, BudgetEnforcer } from '../src/router.ts';

const mockCandidates = [
  {
    modelId: 'gemini-1.5-flash',
    expectedCostUSD: 0.001,
    score: 0.65, // Meets difficulty 1 (0.55), but not difficulty 2 (0.70)
    totalRuns: 25,
  },
  {
    modelId: 'gpt-4o-mini',
    expectedCostUSD: 0.005,
    score: 0.78, // Meets difficulty 1 and 2, but not 3 (0.85)
    totalRuns: 30,
  },
  {
    modelId: 'claude-3-5-sonnet',
    expectedCostUSD: 0.040,
    score: 0.92, // Meets difficulty 1, 2, and 3
    totalRuns: 40,
  },
];

test('FR-40: Cost Router Selects Lowest-Cost Qualifying Model', () => {
  // Task Difficulty 1 (Threshold 0.55): All 3 qualify, should pick cheapest (gemini-1.5-flash)
  const decisionDiff1 = CostRouter.selectModel({
    taskId: 'TASK-1',
    difficulty: 1,
    remainingBudgetUSD: 10.0,
    totalBudgetUSD: 20.0,
    candidates: mockCandidates,
    explorationProbability: 0, // disable random exploration for deterministic test
  });

  assert.equal(decisionDiff1.selectedModelId, 'gemini-1.5-flash');
  assert.equal(decisionDiff1.candidates.find((c) => c.modelId === 'gemini-1.5-flash').qualified, true);

  // Task Difficulty 2 (Threshold 0.70): Flash fails (0.65 < 0.70). Next cheapest qualifier is gpt-4o-mini
  const decisionDiff2 = CostRouter.selectModel({
    taskId: 'TASK-2',
    difficulty: 2,
    remainingBudgetUSD: 10.0,
    totalBudgetUSD: 20.0,
    candidates: mockCandidates,
    explorationProbability: 0,
  });

  assert.equal(decisionDiff2.selectedModelId, 'gpt-4o-mini');

  // Task Difficulty 3 (Threshold 0.85): Only claude-3-5-sonnet qualifies
  const decisionDiff3 = CostRouter.selectModel({
    taskId: 'TASK-3',
    difficulty: 3,
    remainingBudgetUSD: 10.0,
    totalBudgetUSD: 20.0,
    candidates: mockCandidates,
    explorationProbability: 0,
  });

  assert.equal(decisionDiff3.selectedModelId, 'claude-3-5-sonnet');
});

test('FR-41: Fallback to Highest-Scoring Model When None Meet Threshold', () => {
  const lowScoringCandidates = [
    { modelId: 'model-a', expectedCostUSD: 0.001, score: 0.40, totalRuns: 10 },
    { modelId: 'model-b', expectedCostUSD: 0.002, score: 0.50, totalRuns: 10 },
  ];

  // Difficulty 3 requires 0.85, neither model qualifies.
  const decision = CostRouter.selectModel({
    taskId: 'TASK-FALLBACK',
    difficulty: 3,
    remainingBudgetUSD: 5.0,
    totalBudgetUSD: 10.0,
    candidates: lowScoringCandidates,
    explorationProbability: 0,
  });

  // Should fallback to highest scorer (model-b with score 0.50)
  assert.equal(decision.selectedModelId, 'model-b');
  assert.match(decision.reason, /Fallback: No model met quality threshold/);
});

test('FR-43: Respects Pinned Model by Project Owner', () => {
  const decision = CostRouter.selectModel({
    taskId: 'TASK-PINNED',
    difficulty: 1,
    remainingBudgetUSD: 10.0,
    totalBudgetUSD: 20.0,
    candidates: mockCandidates,
    pinnedModelId: 'claude-3-5-sonnet', // Even though it's most expensive for diff 1!
  });

  assert.equal(decision.selectedModelId, 'claude-3-5-sonnet');
  assert.match(decision.reason, /Pinned by project owner/);
});

test('NFR-3: Router Selects Model in < 200 ms', () => {
  const startTime = Date.now();
  CostRouter.selectModel({
    taskId: 'TASK-PERF',
    difficulty: 2,
    remainingBudgetUSD: 10.0,
    totalBudgetUSD: 20.0,
    candidates: mockCandidates,
  });
  const duration = Date.now() - startTime;
  assert.ok(duration < 200, `Routing took ${duration}ms, must be < 200ms (NFR-3)`);
});

test('FR-45 & FR-46: Budget Enforcer Circuit Breakers', () => {
  // FR-45: Budget limit reached pauses project
  const budgetCheckGood = BudgetEnforcer.checkProjectBudget(15.0, 20.0);
  assert.equal(budgetCheckGood.canProceed, true);
  assert.equal(budgetCheckGood.remainingUSD, 5.0);

  const budgetCheckDepleted = BudgetEnforcer.checkProjectBudget(20.0, 20.0);
  assert.equal(budgetCheckDepleted.canProceed, false);
  assert.match(budgetCheckDepleted.error, /Project budget limit reached/);

  // FR-46: Task cost exceeds 2x estimated cost
  assert.equal(BudgetEnforcer.isTaskCostOverrun(0.50, 0.20), true); // 0.50 > 2 * 0.20
  assert.equal(BudgetEnforcer.isTaskCostOverrun(0.35, 0.20), false);

  // FR-46: Task model calls limit (10)
  assert.equal(BudgetEnforcer.isCallLimitExceeded(9), false);
  assert.equal(BudgetEnforcer.isCallLimitExceeded(10), true);
  assert.equal(BudgetEnforcer.isCallLimitExceeded(12), true);
});
