import type { ComputedScore } from './scoring.ts';
import type { Role } from './types.ts';

export type HRRecommendationStatus = 'KEEP' | 'PROBATION' | 'SWAP';

export interface HRRecommendation {
  modelId: string;
  role: Role;
  status: HRRecommendationStatus;
  summary: string;
  suggestedPromptFix?: string;
  suggestedAlternativeModelId?: string;
}

export interface ScoreboardRow {
  modelId: string;
  role: Role;
  taskType: string;
  difficulty: number;
  score: number;
  passRatePercent: number;
  firstTryPassRatePercent: number;
  avgCostUSD: number;
  runCount: number;
  recommendation: HRRecommendationStatus;
}

/**
 * HR Agent
 * FR-37: Plain-language scoreboard summaries and recommendations (keep, probation, swap) + suggested prompt fixes.
 * FR-38: Strictly read-only access to performance metrics and logs. Never alters project code.
 * FR-39: Scoreboard generator by role and task type.
 */
export class HRAgent {
  /**
   * System prompt enforcing read-only role and HR evaluation guidelines.
   */
  public static getSystemPrompt(): string {
    return `You are the HR Director Agent for TeamForge.
Your responsibilities:
1. Conduct empirical performance evaluations of each AI model assigned to project roles.
2. Produce transparent, plain-language recommendations: KEEP (top performers), PROBATION (inconsistent performers), or SWAP (failing performers).
3. Diagnose recurring failure patterns and propose prompt adjustments or role reassignments.
4. You have strictly READ-ONLY permissions. You never modify application source code.`;
  }

  /**
   * Evaluates computed scores and generates actionable recommendations (FR-37).
   */
  public static evaluateModel(score: ComputedScore, availableModels?: string[]): HRRecommendation {
    const { modelId, role, smoothedScore, passRate, totalRuns, avgLatencyMs } = score;

    // Default to keep if very few runs
    if (totalRuns < 2) {
      return {
        modelId,
        role,
        status: 'KEEP',
        summary: `${modelId} has only ${totalRuns} run(s). Insufficient data; keep active to collect benchmark samples.`,
      };
    }

    // SWAP: Unsatisfactory performance
    if (smoothedScore < 0.55 || passRate < 0.40) {
      const alternative = availableModels?.find((m) => m !== modelId) || 'claude-3-5-sonnet-20241022';
      return {
        modelId,
        role,
        status: 'SWAP',
        summary: `Underperforming: ${modelId} has a low score (${smoothedScore}) and a ${(passRate * 100).toFixed(0)}% pass rate across ${totalRuns} tasks. Recommend swapping to a more capable model.`,
        suggestedAlternativeModelId: alternative,
        suggestedPromptFix: `Add explicit schema assertions and step-by-step reasoning constraints to the ${role} agent prompt.`,
      };
    }

    // PROBATION: Moderate performance or high latency
    if (smoothedScore < 0.72 || avgLatencyMs > 40_000) {
      return {
        modelId,
        role,
        status: 'PROBATION',
        summary: `Inconsistent: ${modelId} achieved a ${(passRate * 100).toFixed(0)}% pass rate, but exhibits elevated latency (${Math.round(avgLatencyMs / 1000)}s) or edge-case failures.`,
        suggestedPromptFix: `Narrow the task scope and provide minimal code reproduction examples in the prompt to reduce output length and latency.`,
      };
    }

    // KEEP: High performer
    return {
      modelId,
      role,
      status: 'KEEP',
      summary: `High performer: ${modelId} has an exceptional ${(passRate * 100).toFixed(0)}% pass rate and composite score of ${smoothedScore}. Retain as primary recommendation for difficulty ${score.difficulty}.`,
    };
  }

  /**
   * FR-39: Displays scoreboard of models by role and task type.
   */
  public static generateScoreboard(scores: ComputedScore[]): ScoreboardRow[] {
    return scores.map((s) => {
      const rec = this.evaluateModel(s);
      return {
        modelId: s.modelId,
        role: s.role,
        taskType: s.taskType,
        difficulty: s.difficulty,
        score: s.smoothedScore,
        passRatePercent: Number((s.passRate * 100).toFixed(1)),
        firstTryPassRatePercent: Number((s.firstTryPassRate * 100).toFixed(1)),
        avgCostUSD: s.avgCostUSD,
        runCount: s.totalRuns,
        recommendation: rec.status,
      };
    });
  }
}
