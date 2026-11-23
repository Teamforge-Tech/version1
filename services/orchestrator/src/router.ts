import type { TaskDifficulty } from './types.ts';

export interface CandidateModel {
  modelId: string;
  expectedCostUSD: number;
  score: number;           // Smoothed quality score (0.0 to 1.0)
  totalRuns: number;
}

export interface RoutingRequest {
  taskId: string;
  difficulty: TaskDifficulty;     // 1 to 3
  remainingBudgetUSD: number;
  totalBudgetUSD: number;
  pinnedModelId?: string;         // FR-43: Pinned by owner
  candidates: CandidateModel[];
  explorationProbability?: number;// Default 0.15 (15% on difficulty 1)
}

export interface RoutingDecision {
  selectedModelId: string;
  reason: string;
  difficulty: TaskDifficulty;
  candidates: {
    modelId: string;
    expectedCostUSD: number;
    score: number;
    totalRuns: number;
    qualified: boolean;
  }[];
  isExploration: boolean;
  timestamp: string;
}

/**
 * Cost-Aware Model Router & Budget Enforcer
 * FR-40: Lowest expected-cost qualifying model.
 * FR-41: Fallback to highest-scoring model if none qualify.
 * FR-42: Exploration of less-evaluated models on difficulty 1 when budget is healthy.
 * FR-43: Pinned model precedence.
 * FR-44: Full audit logging of decision, candidates, and reason.
 * FR-45 & FR-46: Project budget & task circuit breakers.
 */
export class CostRouter {
  // Minimum quality thresholds per difficulty level (FR-40)
  public static readonly DIFFICULTY_THRESHOLDS: Record<TaskDifficulty, number> = {
    1: 0.55, // Low difficulty: boilerplate, basic configs
    2: 0.70, // Medium difficulty: standard feature logic, CRUD
    3: 0.85, // High difficulty: system design, complex algorithms
  };

  /**
   * Evaluates candidates and chooses the optimal model in <200ms (NFR-3).
   */
  public static selectModel(request: RoutingRequest): RoutingDecision {
    const timestamp = new Date().toISOString();
    const threshold = this.DIFFICULTY_THRESHOLDS[request.difficulty];

    // 1. FR-43: Check if the owner pinned a specific model
    if (request.pinnedModelId) {
      const pinned = request.candidates.find((c) => c.modelId === request.pinnedModelId);
      if (pinned) {
        return {
          selectedModelId: pinned.modelId,
          reason: `Pinned by project owner (FR-43)`,
          difficulty: request.difficulty,
          isExploration: false,
          candidates: request.candidates.map((c) => ({
            ...c,
            qualified: c.modelId === pinned.modelId,
          })),
          timestamp,
        };
      }
    }

    if (request.candidates.length === 0) {
      throw new Error(`Routing failed: No candidate models available for task ${request.taskId}.`);
    }

    // 2. FR-42: Exploration policy (try less-evaluated models on difficulty 1)
    // Only if budget is healthy (>20% remaining)
    const budgetRatio = request.totalBudgetUSD > 0 ? request.remainingBudgetUSD / request.totalBudgetUSD : 1;
    const isBudgetHealthy = budgetRatio > 0.20;
    const explorationProb = request.explorationProbability ?? 0.15;

    if (request.difficulty === 1 && isBudgetHealthy && Math.random() < explorationProb) {
      // Find candidate with low run count (< 10 runs)
      const underEvaluated = request.candidates.filter((c) => c.totalRuns < 10);
      if (underEvaluated.length > 0) {
        // Pick the cheapest among under-evaluated
        const explorationChoice = [...underEvaluated].sort(
          (a, b) => a.expectedCostUSD - b.expectedCostUSD
        )[0];

        return {
          selectedModelId: explorationChoice.modelId,
          reason: `Exploration: evaluating low-run model on low-difficulty task (FR-42)`,
          difficulty: request.difficulty,
          isExploration: true,
          candidates: request.candidates.map((c) => ({
            ...c,
            qualified: c.modelId === explorationChoice.modelId,
          })),
          timestamp,
        };
      }
    }

    // 3. FR-40: Filter candidates that meet the difficulty quality threshold
    const candidatesWithQualification = request.candidates.map((c) => ({
      ...c,
      qualified: c.score >= threshold,
    }));

    const qualifying = candidatesWithQualification.filter((c) => c.qualified);

    // If qualifying candidates exist, pick the lowest expected-cost model (FR-40)
    if (qualifying.length > 0) {
      // Sort primarily by cost (lowest first), secondarily by score (highest first)
      const sorted = [...qualifying].sort((a, b) => {
        if (a.expectedCostUSD !== b.expectedCostUSD) {
          return a.expectedCostUSD - b.expectedCostUSD;
        }
        return b.score - a.score;
      });

      const selected = sorted[0];
      return {
        selectedModelId: selected.modelId,
        reason: `Lowest expected cost ($${selected.expectedCostUSD.toFixed(4)}) meeting difficulty ${request.difficulty} threshold (${threshold})`,
        difficulty: request.difficulty,
        isExploration: false,
        candidates: candidatesWithQualification,
        timestamp,
      };
    }

    // 4. FR-41: If no model meets the threshold, choose the highest-scoring model
    const highestScorer = [...request.candidates].sort((a, b) => b.score - a.score)[0];
    return {
      selectedModelId: highestScorer.modelId,
      reason: `Fallback: No model met quality threshold (${threshold}). Selected highest-scoring candidate (score: ${highestScorer.score.toFixed(4)}) (FR-41)`,
      difficulty: request.difficulty,
      isExploration: false,
      candidates: candidatesWithQualification,
      timestamp,
    };
  }
}

/**
 * Project and Task Budget Guardrails (FR-45 & FR-46)
 */
export class BudgetEnforcer {
  /**
   * FR-45: Enforces project budget limit.
   * Throws Error / pauses work when spending reaches limit.
   */
  public static checkProjectBudget(totalSpendUSD: number, budgetLimitUSD: number): {
    canProceed: boolean;
    remainingUSD: number;
    error?: string;
  } {
    const remaining = budgetLimitUSD - totalSpendUSD;
    if (remaining <= 0) {
      return {
        canProceed: false,
        remainingUSD: 0,
        error: `Project budget limit reached ($${budgetLimitUSD.toFixed(2)} USD). Work paused for owner review (FR-45).`,
      };
    }
    return {
      canProceed: true,
      remainingUSD: Number(remaining.toFixed(4)),
    };
  }

  /**
   * FR-46: Circuit breaker for tasks.
   * Pauses task if cost exceeds twice its estimate.
   */
  public static isTaskCostOverrun(actualCostUSD: number, estimatedCostUSD: number): boolean {
    if (estimatedCostUSD <= 0) return false;
    return actualCostUSD > estimatedCostUSD * 2.0;
  }

  /**
   * FR-46: Hard circuit breaker.
   * Stops task that exceeds 10 model calls.
   */
  public static isCallLimitExceeded(modelCallsCount: number): boolean {
    return modelCallsCount >= 10;
  }
}
