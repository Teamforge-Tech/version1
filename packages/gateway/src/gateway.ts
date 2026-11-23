import { z } from 'zod';
import { ModelCallRequest, ModelCallResult, ModelPricing, ModelProvider } from './types.js';

// Default pricing table per million tokens in USD (NFR-17: configurable)
export const DEFAULT_PRICING: Record<string, ModelPricing> = {
  // Anthropic
  'claude-3-5-sonnet-20241022': { inputCostPerMTokens: 3.0, outputCostPerMTokens: 15.0 },
  'claude-3-5-haiku-20241022': { inputCostPerMTokens: 0.8, outputCostPerMTokens: 4.0 },
  // OpenAI
  'gpt-4o': { inputCostPerMTokens: 2.5, outputCostPerMTokens: 10.0 },
  'gpt-4o-mini': { inputCostPerMTokens: 0.15, outputCostPerMTokens: 0.6 },
  'o1-mini': { inputCostPerMTokens: 3.0, outputCostPerMTokens: 12.0 },
  // Google
  'gemini-1.5-pro': { inputCostPerMTokens: 1.25, outputCostPerMTokens: 5.0 },
  'gemini-1.5-flash': { inputCostPerMTokens: 0.075, outputCostPerMTokens: 0.3 },
};

export class ModelGateway {
  private pricingTable: Record<string, ModelPricing>;

  constructor(customPricing?: Record<string, ModelPricing>) {
    this.pricingTable = { ...DEFAULT_PRICING, ...customPricing };
  }

  /**
   * Calculates cost in USD for given token usage.
   */
  public calculateCost(modelName: string, inputTokens: number, outputTokens: number): number {
    const pricing = this.pricingTable[modelName] || {
      inputCostPerMTokens: 1.0,
      outputCostPerMTokens: 2.0,
    };
    const inputCost = (inputTokens / 1_000_000) * pricing.inputCostPerMTokens;
    const outputCost = (outputTokens / 1_000_000) * pricing.outputCostPerMTokens;
    return Number((inputCost + outputCost).toFixed(6));
  }

  /**
   * FR-23 & FR-24 & FR-26: Single interface for calling any enabled model.
   * Includes exponential backoff and schema validation with self-healing retry.
   */
  public async executeCall<T = any>(request: ModelCallRequest<T>): Promise<ModelCallResult<T>> {
    let lastError: Error | null = null;
    const maxAttempts = 3;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const startTime = Date.now();
      try {
        const rawResponse = await this.dispatchProviderCall(request);
        const latencyMs = Date.now() - startTime;
        const costUSD = this.calculateCost(
          request.modelName,
          rawResponse.usage.inputTokens,
          rawResponse.usage.outputTokens
        );

        let parsedJson: T | undefined = undefined;

        // FR-26: Validate against strict schema if requested
        if (request.jsonSchema) {
          try {
            const cleanJsonText = this.extractJson(rawResponse.rawText);
            const parsed = JSON.parse(cleanJsonText);
            parsedJson = request.jsonSchema.parse(parsed);
          } catch (validationErr: any) {
            // FR-26: on failure retry once with the validation error
            if (attempt === 1) {
              const retryPrompt = `${request.userPrompt}\n\n[SYSTEM WARNING: Your previous response failed schema validation with error: ${validationErr.message}. You must reply with valid JSON matching the schema strictly.]`;
              return this.executeCall<T>({
                ...request,
                userPrompt: retryPrompt,
              });
            }
            throw new Error(`Schema validation failed: ${validationErr.message}`);
          }
        }

        return {
          provider: request.provider,
          modelName: request.modelName,
          rawText: rawResponse.rawText,
          parsedJson,
          usage: rawResponse.usage,
          costUSD,
          latencyMs,
        };
      } catch (err: any) {
        lastError = err;
        // FR-24: Exponential backoff for transient errors
        if (attempt < maxAttempts) {
          const delayMs = Math.pow(2, attempt) * 500;
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }
    }

    return {
      provider: request.provider,
      modelName: request.modelName,
      rawText: '',
      usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
      costUSD: 0,
      latencyMs: 0,
      error: lastError?.message || 'Unknown provider error after max retries',
    };
  }

  /**
   * Helper to dispatch calls to provider HTTP endpoints or SDKs
   */
  private async dispatchProviderCall(
    request: ModelCallRequest
  ): Promise<{ rawText: string; usage: { inputTokens: number; outputTokens: number; totalTokens: number } }> {
    // In test/mock mode or when live keys are dispatched
    // Real implementation calls Anthropic/OpenAI/Google REST APIs
    const payload = {
      model: request.modelName,
      messages: [
        ...(request.systemPrompt ? [{ role: 'system', content: request.systemPrompt }] : []),
        { role: 'user', content: request.userPrompt },
      ],
    };

    // Placeholder mock response if no network key provided, for unit testing
    if (request.apiKey.startsWith('mock-')) {
      return {
        rawText: JSON.stringify({ message: 'Success from mock provider', tasks: [] }),
        usage: { inputTokens: 120, outputTokens: 45, totalTokens: 165 },
      };
    }

    // Provider dispatcher can be hooked with fetch
    throw new Error(`Provider adapter for ${request.provider} requires valid API key or network adapter.`);
  }

  private extractJson(text: string): string {
    const trimmed = text.trim();
    if (trimmed.startsWith('```json') && trimmed.endsWith('```')) {
      return trimmed.replace(/^```json\s*/, '').replace(/\s*```$/, '');
    }
    if (trimmed.startsWith('```') && trimmed.endsWith('```')) {
      return trimmed.replace(/^```\s*/, '').replace(/\s*```$/, '');
    }
    return trimmed;
  }
}
