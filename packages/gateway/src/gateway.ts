import { DEFAULT_ADAPTERS, ProviderHttpError } from './adapters.ts';
import type {
  FetchLike,
  ModelCallRequest,
  ModelCallResult,
  ModelPricing,
  ModelProvider,
  ProviderAdapter,
  ProviderRawResponse,
} from './types.ts';

// Default pricing table per million tokens in USD (NFR-17: configurable via DB/config)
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

export interface ModelGatewayOptions {
  customPricing?: Record<string, ModelPricing>;
  adapters?: Record<string, ProviderAdapter>;
  fetchImpl?: FetchLike;
  baseBackoffMs?: number;
}

class SchemaValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SchemaValidationError';
  }
}

export class ModelGateway {
  private pricingTable: Record<string, ModelPricing>;
  private adapters: Map<string, ProviderAdapter>;
  private fetchImpl: FetchLike;
  private baseBackoffMs: number;

  constructor(optionsOrPricing: ModelGatewayOptions | Record<string, ModelPricing> = {}) {
    const isOptions =
      'customPricing' in optionsOrPricing ||
      'adapters' in optionsOrPricing ||
      'fetchImpl' in optionsOrPricing ||
      'baseBackoffMs' in optionsOrPricing;

    const opts: ModelGatewayOptions = isOptions
      ? (optionsOrPricing as ModelGatewayOptions)
      : { customPricing: optionsOrPricing as Record<string, ModelPricing> };

    this.pricingTable = { ...DEFAULT_PRICING, ...opts.customPricing };
    this.adapters = new Map(
      Object.entries({ ...DEFAULT_ADAPTERS, ...opts.adapters }).map(([k, v]) => [k.toUpperCase(), v])
    );
    this.fetchImpl = opts.fetchImpl ?? globalThis.fetch;
    this.baseBackoffMs = opts.baseBackoffMs ?? 500;
  }

  /**
   * NFR-16: Register a new model provider adapter dynamically without changing orchestration logic.
   */
  public registerAdapter(adapter: ProviderAdapter): void {
    this.adapters.set(String(adapter.provider).toUpperCase(), adapter);
  }

  public getRegisteredProviders(): ModelProvider[] {
    return Array.from(this.adapters.keys());
  }

  /**
   * Calculates cost in USD for given token usage (stored with >= 4 decimal places per Section 4.3).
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
   * FR-23, FR-24, FR-26: Single interface for calling any enabled model.
   * Retries transient provider errors up to 3 attempts with exponential backoff,
   * and retries schema validation failures exactly once with the validation error.
   */
  public async executeCall<T = any>(request: ModelCallRequest<T>): Promise<ModelCallResult<T>> {
    const maxAttempts = 3;
    let lastError: Error | null = null;
    let totalLatencyMs = 0;
    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    let totalCostUSD = 0;
    let activePrompt = request.userPrompt;
    let schemaRetried = false;
    let attemptsMade = 0;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      attemptsMade = attempt;
      const startTime = Date.now();
      try {
        const rawResponse = await this.dispatchProviderCall({
          ...request,
          userPrompt: activePrompt,
        });
        const latencyMs = Date.now() - startTime;
        totalLatencyMs += latencyMs;
        totalInputTokens += rawResponse.usage.inputTokens;
        totalOutputTokens += rawResponse.usage.outputTokens;
        totalCostUSD += this.calculateCost(
          request.modelName,
          rawResponse.usage.inputTokens,
          rawResponse.usage.outputTokens
        );

        let parsedJson: T | undefined = undefined;
        if (request.jsonSchema || request.expectJson) {
          try {
            const cleanJsonText = this.extractJson(rawResponse.rawText);
            const parsed = JSON.parse(cleanJsonText);
            parsedJson = request.jsonSchema ? request.jsonSchema.parse(parsed) : (parsed as T);
          } catch (validationErr: any) {
            if (!schemaRetried) {
              schemaRetried = true;
              activePrompt = `${request.userPrompt}\n\n[SYSTEM WARNING: Your previous response failed schema validation with error: ${validationErr.message}. Reply with valid JSON matching the schema strictly.]`;
              throw new SchemaValidationError(validationErr.message);
            }
            throw new Error(`Schema validation failed: ${validationErr.message}`);
          }
        }

        return {
          provider: request.provider,
          modelName: request.modelName,
          rawText: rawResponse.rawText,
          parsedJson,
          usage: {
            inputTokens: totalInputTokens,
            outputTokens: totalOutputTokens,
            totalTokens: totalInputTokens + totalOutputTokens,
          },
          costUSD: Number(totalCostUSD.toFixed(6)),
          latencyMs: totalLatencyMs,
          attempts: attemptsMade,
        };
      } catch (err: any) {
        lastError = err;

        // Schema validation retries immediately once without treating it as a transient outage
        if (err instanceof SchemaValidationError) {
          continue;
        }

        // Permanent HTTP 4xx (except 429) should fail fast without wasting retries
        if (err instanceof ProviderHttpError && !err.transient) {
          break;
        }

        if (attempt < maxAttempts) {
          const delayMs = Math.pow(2, attempt - 1) * this.baseBackoffMs;
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }
    }

    return {
      provider: request.provider,
      modelName: request.modelName,
      rawText: '',
      usage: {
        inputTokens: totalInputTokens,
        outputTokens: totalOutputTokens,
        totalTokens: totalInputTokens + totalOutputTokens,
      },
      costUSD: Number(totalCostUSD.toFixed(6)),
      latencyMs: totalLatencyMs,
      error: lastError?.message || 'Unknown provider error after max retries',
      attempts: attemptsMade,
    };
  }

  /**
   * FR-27: If a provider fails after retries, fall back across ordered candidate requests.
   */
  public async executeWithFallback<T = any>(
    candidates: ModelCallRequest<T>[]
  ): Promise<ModelCallResult<T>> {
    if (candidates.length === 0) {
      throw new Error('executeWithFallback requires at least one candidate request.');
    }

    let lastResult: ModelCallResult<T> | null = null;
    for (const candidate of candidates) {
      const result = await this.executeCall(candidate);
      if (!result.error) {
        return result;
      }
      lastResult = result;
    }

    return lastResult!;
  }

  private async dispatchProviderCall(request: ModelCallRequest): Promise<ProviderRawResponse> {
    if (request.apiKey.startsWith('mock-')) {
      return {
        rawText: JSON.stringify({ message: 'Success from mock provider', tasks: [] }),
        usage: { inputTokens: 120, outputTokens: 45, totalTokens: 165 },
      };
    }

    const adapter = this.adapters.get(String(request.provider).toUpperCase());
    if (!adapter) {
      throw new Error(`No provider adapter registered for "${request.provider}".`);
    }

    return adapter.call(request, this.fetchImpl);
  }

  private extractJson(text: string): string {
    const trimmed = text.trim();
    const fencedMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    if (fencedMatch) {
      return fencedMatch[1];
    }
    return trimmed;
  }
}
