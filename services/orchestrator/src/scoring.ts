import type { Role, TaskDifficulty } from './types.ts';

export interface PerformanceRecord {
  modelId: string;
  role: Role;
  taskType: string;
  difficulty: TaskDifficulty; // 1 to 3
  totalRuns: number;
  passCount: number;
  firstTryPassCount: number;
  ownerApprovalCount: number;
  totalCostUSD: number;
  totalLatencyMs: number;
}

export interface ComputedScore {
  modelId: string;
  role: Role;
  taskType: string;
  difficulty: TaskDifficulty;
  totalRuns: number;
  smoothedScore: number;       // 0.0 to 1.0 (FR-32, FR-33)
  passRate: number;
  firstTryPassRate: number;
  approvalRate: number;
  avgCostUSD: number;
  avgLatencyMs: number;
}

/**
 * HR Performance Scoring Engine
 * FR-32: Compute score for (model, role, task type, difficulty) from pass rate, first-try pass rate, approval rate, cost, latency.
 * FR-33: Laplace/Bayesian smoothing so models with few runs are not over-rated.
 * FR-34 & NFR-20: Pure metric aggregation without prompts, code, goals, or file contents.
 */
export class PerformanceScoringEngine {
  // Bayesian prior parameters (equivalent to observing 5 pseudo-runs with a 60% baseline pass rate)
  private static readonly PRIOR_ALPHA = 3.0; // Pseudo passes
  private static readonly PRIOR_BETA = 2.0;  // Pseudo failures
  private static readonly PRIOR_WEIGHT = 5.0; // Total pseudo runs

  /**
   * Computes a smoothed composite score between 0.0000 and 1.0000.
   */
  public static computeScore(record: PerformanceRecord): ComputedScore {
    const runs = record.totalRuns;

    if (runs === 0) {
      // Prior baseline before any real runs
      const baselineScore = this.PRIOR_ALPHA / (this.PRIOR_ALPHA + this.PRIOR_BETA);
      return {
        modelId: record.modelId,
        role: record.role,
        taskType: record.taskType,
        difficulty: record.difficulty,
        totalRuns: 0,
        smoothedScore: Number(baselineScore.toFixed(4)),
        passRate: 0,
        firstTryPassRate: 0,
        approvalRate: 0,
        avgCostUSD: 0,
        avgLatencyMs: 0,
      };
    }

    const rawPassRate = record.passCount / runs;
    const rawFirstTryPassRate = record.firstTryPassCount / runs;
    const rawApprovalRate = record.ownerApprovalCount / runs;
    const avgCostUSD = record.totalCostUSD / runs;
    const avgLatencyMs = record.totalLatencyMs / runs;

    // FR-33: Bayesian smoothing applied to pass rate
    // Smoothed = (passes + alpha) / (totalRuns + alpha + beta)
    const smoothedPassRate =
      (record.passCount + this.PRIOR_ALPHA) / (runs + this.PRIOR_ALPHA + this.PRIOR_BETA);

    const smoothedFirstTryRate =
      (record.firstTryPassCount + 1.0) / (runs + 2.0);

    const smoothedApprovalRate =
      (record.ownerApprovalCount + 1.5) / (runs + 2.0);

    // Weighted composite quality calculation:
    // 50% Pass Rate + 25% First-Try Pass Rate + 25% Owner Approval Rate
    const qualityScore =
      0.50 * smoothedPassRate +
      0.25 * smoothedFirstTryRate +
      0.25 * smoothedApprovalRate;

    // Latency penalty: penalize models averaging > 30 seconds (30,000ms)
    let latencyFactor = 1.0;
    if (avgLatencyMs > 30_000) {
      latencyFactor = Math.max(0.7, 1.0 - ((avgLatencyMs - 30_000) / 100_000));
    }

    const finalScore = Math.min(1.0, Math.max(0.0, qualityScore * latencyFactor));

    return {
      modelId: record.modelId,
      role: record.role,
      taskType: record.taskType,
      difficulty: record.difficulty,
      totalRuns: runs,
      smoothedScore: Number(finalScore.toFixed(4)),
      passRate: Number(rawPassRate.toFixed(4)),
      firstTryPassRate: Number(rawFirstTryPassRate.toFixed(4)),
      approvalRate: Number(rawApprovalRate.toFixed(4)),
      avgCostUSD: Number(avgCostUSD.toFixed(4)),
      avgLatencyMs: Math.round(avgLatencyMs),
    };
  }

  /**
   * Updates an existing record with a new run outcome.
   * FR-58: Owner overrides of model output can be recorded with passed=false, approved=false.
   */
  public static updateRecord(
    current: PerformanceRecord,
    outcome: {
      passed: boolean;
      firstTry: boolean;
      approved: boolean;
      costUSD: number;
      latencyMs: number;
    }
  ): PerformanceRecord {
    return {
      modelId: current.modelId,
      role: current.role,
      taskType: current.taskType,
      difficulty: current.difficulty,
      totalRuns: current.totalRuns + 1,
      passCount: current.passCount + (outcome.passed ? 1 : 0),
      firstTryPassCount: current.firstTryPassCount + (outcome.firstTry ? 1 : 0),
      ownerApprovalCount: current.ownerApprovalCount + (outcome.approved ? 1 : 0),
      totalCostUSD: Number((current.totalCostUSD + outcome.costUSD).toFixed(6)),
      totalLatencyMs: current.totalLatencyMs + outcome.latencyMs,
    };
  }
}
