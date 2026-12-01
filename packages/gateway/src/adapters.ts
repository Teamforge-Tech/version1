import type {
  FetchLike,
  ModelCallRequest,
  ModelProvider,
  ProviderAdapter,
  ProviderRawResponse,
} from './types.ts';

/**
 * Error class distinguishing transient provider failures (429, 5xx, network)
 * from permanent client/auth failures (400, 401, 403).
 */
export class ProviderHttpError extends Error {
  public readonly status: number;
  public readonly transient: boolean;

  constructor(provider: string, status: number, message: string) {
    super(`[${provider}] HTTP ${status}: ${message}`);
    this.name = 'ProviderHttpError';
    this.status = status;
    this.transient = status === 429 || status >= 500;
  }
}

async function parseErrorBody(res: Response): Promise<string> {
  try {
    const text = await res.text();
    return text.slice(0, 400);
  } catch {
    return res.statusText || 'Unknown error';
  }
}

export const OpenAIAdapter: ProviderAdapter = {
  provider: 'OPENAI',
  async call(request: ModelCallRequest, fetchImpl: FetchLike): Promise<ProviderRawResponse> {
    const messages: Array<{ role: string; content: string }> = [];
    if (request.systemPrompt) {
      messages.push({ role: 'system', content: request.systemPrompt });
    }
    messages.push({ role: 'user', content: request.userPrompt });

    const body: Record<string, any> = {
      model: request.modelName,
      messages,
      temperature: request.temperature ?? 0.2,
    };
    if (request.maxTokens) {
      body.max_tokens = request.maxTokens;
    }
    if (request.expectJson || request.jsonSchema) {
      body.response_format = { type: 'json_object' };
    }

    const res = await fetchImpl('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${request.apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      throw new ProviderHttpError('OPENAI', res.status, await parseErrorBody(res));
    }

    const data: any = await res.json();
    const rawText = data?.choices?.[0]?.message?.content ?? '';
    const inputTokens = Number(data?.usage?.prompt_tokens ?? 0);
    const outputTokens = Number(data?.usage?.completion_tokens ?? 0);

    return {
      rawText,
      usage: {
        inputTokens,
        outputTokens,
        totalTokens: Number(data?.usage?.total_tokens ?? inputTokens + outputTokens),
      },
    };
  },
};

export const AnthropicAdapter: ProviderAdapter = {
  provider: 'ANTHROPIC',
  async call(request: ModelCallRequest, fetchImpl: FetchLike): Promise<ProviderRawResponse> {
    const body: Record<string, any> = {
      model: request.modelName,
      max_tokens: request.maxTokens ?? 4096,
      temperature: request.temperature ?? 0.2,
      messages: [{ role: 'user', content: request.userPrompt }],
    };
    if (request.systemPrompt) {
      body.system = request.systemPrompt;
    }

    const res = await fetchImpl('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': request.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      throw new ProviderHttpError('ANTHROPIC', res.status, await parseErrorBody(res));
    }

    const data: any = await res.json();
    const textBlocks = Array.isArray(data?.content)
      ? data.content.filter((b: any) => b?.type === 'text').map((b: any) => b.text)
      : [];
    const rawText = textBlocks.join('\n');
    const inputTokens = Number(data?.usage?.input_tokens ?? 0);
    const outputTokens = Number(data?.usage?.output_tokens ?? 0);

    return {
      rawText,
      usage: {
        inputTokens,
        outputTokens,
        totalTokens: inputTokens + outputTokens,
      },
    };
  },
};

export const GoogleGeminiAdapter: ProviderAdapter = {
  provider: 'GOOGLE',
  async call(request: ModelCallRequest, fetchImpl: FetchLike): Promise<ProviderRawResponse> {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      request.modelName
    )}:generateContent`;

    const generationConfig: Record<string, any> = {
      temperature: request.temperature ?? 0.2,
    };
    if (request.maxTokens) {
      generationConfig.maxOutputTokens = request.maxTokens;
    }
    if (request.expectJson || request.jsonSchema) {
      generationConfig.responseMimeType = 'application/json';
    }

    const body: Record<string, any> = {
      contents: [{ role: 'user', parts: [{ text: request.userPrompt }] }],
      generationConfig,
    };
    if (request.systemPrompt) {
      body.systemInstruction = { parts: [{ text: request.systemPrompt }] };
    }

    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': request.apiKey,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      throw new ProviderHttpError('GOOGLE', res.status, await parseErrorBody(res));
    }

    const data: any = await res.json();
    const parts = data?.candidates?.[0]?.content?.parts;
    const rawText = Array.isArray(parts)
      ? parts.map((p: any) => p?.text ?? '').join('')
      : '';
    const inputTokens = Number(data?.usageMetadata?.promptTokenCount ?? 0);
    const outputTokens = Number(data?.usageMetadata?.candidatesTokenCount ?? 0);

    return {
      rawText,
      usage: {
        inputTokens,
        outputTokens,
        totalTokens: Number(data?.usageMetadata?.totalTokenCount ?? inputTokens + outputTokens),
      },
    };
  },
};

export const DEFAULT_ADAPTERS: Record<string, ProviderAdapter> = {
  OPENAI: OpenAIAdapter,
  ANTHROPIC: AnthropicAdapter,
  GOOGLE: GoogleGeminiAdapter,
};
