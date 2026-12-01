export type ModelProvider = 'OPENAI' | 'ANTHROPIC' | 'GOOGLE' | (string & {});

export interface SchemaValidator<T = any> {
  parse: (data: unknown) => T;
}

export interface ModelCallRequest<T = any> {
  provider: ModelProvider;
  modelName: string;
  apiKey: string;
  systemPrompt?: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
  jsonSchema?: SchemaValidator<T>;
  expectJson?: boolean;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface ModelCallResult<T = any> {
  provider: ModelProvider;
  modelName: string;
  rawText: string;
  parsedJson?: T;
  usage: TokenUsage;
  costUSD: number;
  latencyMs: number;
  error?: string;
  attempts?: number;
}

export interface ModelPricing {
  inputCostPerMTokens: number; // in USD
  outputCostPerMTokens: number; // in USD
}

export interface ProviderRawResponse {
  rawText: string;
  usage: TokenUsage;
}

export type FetchLike = typeof fetch;

export interface ProviderAdapter {
  readonly provider: ModelProvider;
  call(request: ModelCallRequest, fetchImpl: FetchLike): Promise<ProviderRawResponse>;
}
