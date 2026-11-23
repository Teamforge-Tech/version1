import { z } from 'zod';

export type ModelProvider = 'OPENAI' | 'ANTHROPIC' | 'GOOGLE';

export interface ModelCallRequest<T = any> {
  provider: ModelProvider;
  modelName: string;
  apiKey: string;
  systemPrompt?: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
  jsonSchema?: z.ZodType<T>;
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
}

export interface ModelPricing {
  inputCostPerMTokens: number; // in USD
  outputCostPerMTokens: number; // in USD
}
