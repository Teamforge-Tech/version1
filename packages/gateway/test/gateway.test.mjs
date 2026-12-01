import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { encryptApiKey, decryptApiKey, maskApiKey } from '../src/crypto.ts';
import { ModelGateway } from '../src/gateway.ts';

test('API Key Encryption and Decryption (AES-256-GCM)', () => {
  const masterKey = crypto.randomBytes(32).toString('hex');
  const secretKey = 'sk-ant-api03-testkey1234567890abcdef';

  const encrypted = encryptApiKey(secretKey, masterKey);
  assert.ok(encrypted.cipherText);
  assert.ok(encrypted.iv);
  assert.ok(encrypted.authTag);

  const decrypted = decryptApiKey(encrypted, masterKey);
  assert.equal(decrypted, secretKey);
});

test('API Key Masking (FR-3, FR-4)', () => {
  const secretKey = 'sk-proj-xyz123456789abcdef';
  const masked = maskApiKey(secretKey);
  assert.equal(masked, 'sk-...cdef');
});

test('Model Cost Calculation', () => {
  const gateway = new ModelGateway();
  const cost = gateway.calculateCost('claude-3-5-sonnet-20241022', 100_000, 20_000);
  assert.equal(cost, 0.6);
});

test('FR-23: OpenAI, Anthropic, and Google Gemini Adapter Dispatch', async (t) => {
  await t.test('OpenAI adapter formats request and parses usage', async () => {
    let capturedUrl = '';
    let capturedHeaders = {};
    const mockFetch = async (url, init) => {
      capturedUrl = url;
      capturedHeaders = init.headers;
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: '{"ok":true,"provider":"openai"}' } }],
          usage: { prompt_tokens: 1000, completion_tokens: 500, total_tokens: 1500 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const gateway = new ModelGateway({ fetchImpl: mockFetch, baseBackoffMs: 1 });
    const res = await gateway.executeCall({
      provider: 'OPENAI',
      modelName: 'gpt-4o-mini',
      apiKey: 'sk-live-test',
      userPrompt: 'Return ok',
      expectJson: true,
    });

    assert.equal(capturedUrl, 'https://api.openai.com/v1/chat/completions');
    assert.equal(capturedHeaders.Authorization, 'Bearer sk-live-test');
    assert.equal(res.error, undefined);
    assert.deepEqual(res.parsedJson, { ok: true, provider: 'openai' });
    assert.equal(res.usage.totalTokens, 1500);
    assert.ok(res.costUSD > 0);
  });

  await t.test('Anthropic adapter formats x-api-key and parses content blocks', async () => {
    let capturedHeaders = {};
    const mockFetch = async (_url, init) => {
      capturedHeaders = init.headers;
      return new Response(
        JSON.stringify({
          content: [{ type: 'text', text: '```json\n{"ok":true,"provider":"anthropic"}\n```' }],
          usage: { input_tokens: 2000, output_tokens: 1000 },
        }),
        { status: 200 }
      );
    };

    const gateway = new ModelGateway({ fetchImpl: mockFetch, baseBackoffMs: 1 });
    const res = await gateway.executeCall({
      provider: 'ANTHROPIC',
      modelName: 'claude-3-5-sonnet-20241022',
      apiKey: 'sk-ant-live-test',
      systemPrompt: 'You are helpful',
      userPrompt: 'Return ok',
      expectJson: true,
    });

    assert.equal(capturedHeaders['x-api-key'], 'sk-ant-live-test');
    assert.deepEqual(res.parsedJson, { ok: true, provider: 'anthropic' });
    assert.equal(res.usage.inputTokens, 2000);
    assert.equal(res.usage.outputTokens, 1000);
  });

  await t.test('Google Gemini adapter formats endpoint and parses candidates', async () => {
    let capturedUrl = '';
    const mockFetch = async (url) => {
      capturedUrl = url;
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: '{"ok":true,"provider":"google"}' }] } }],
          usageMetadata: { promptTokenCount: 500, candidatesTokenCount: 250, totalTokenCount: 750 },
        }),
        { status: 200 }
      );
    };

    const gateway = new ModelGateway({ fetchImpl: mockFetch, baseBackoffMs: 1 });
    const res = await gateway.executeCall({
      provider: 'GOOGLE',
      modelName: 'gemini-1.5-flash',
      apiKey: 'AIza-test-key',
      userPrompt: 'Return ok',
      expectJson: true,
    });

    assert.match(capturedUrl, /models\/gemini-1\.5-flash:generateContent$/);
    assert.deepEqual(res.parsedJson, { ok: true, provider: 'google' });
    assert.equal(res.usage.totalTokens, 750);
  });
});

test('FR-24 & FR-26 & FR-27: Exponential Backoff, Schema Self-Heal, and Provider Fallback', async (t) => {
  await t.test('FR-24: Retries transient 503 up to 3 attempts and succeeds', async () => {
    let calls = 0;
    const mockFetch = async () => {
      calls++;
      if (calls < 3) {
        return new Response('Service Unavailable', { status: 503 });
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Recovered!' } }],
          usage: { prompt_tokens: 10, completion_tokens: 5 },
        }),
        { status: 200 }
      );
    };

    const gateway = new ModelGateway({ fetchImpl: mockFetch, baseBackoffMs: 1 });
    const res = await gateway.executeCall({
      provider: 'OPENAI',
      modelName: 'gpt-4o-mini',
      apiKey: 'sk-live',
      userPrompt: 'Hello',
    });

    assert.equal(calls, 3);
    assert.equal(res.rawText, 'Recovered!');
    assert.equal(res.error, undefined);
  });

  await t.test('FR-26: Retries once with validation error when JSON schema fails', async () => {
    let calls = 0;
    let secondPrompt = '';
    const mockFetch = async (_url, init) => {
      calls++;
      const parsedBody = JSON.parse(init.body);
      if (calls === 1) {
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: 'NOT VALID JSON' } }],
            usage: { prompt_tokens: 10, completion_tokens: 5 },
          }),
          { status: 200 }
        );
      }
      secondPrompt = parsedBody.messages[0].content;
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: '{"count": 42}' } }],
          usage: { prompt_tokens: 20, completion_tokens: 10 },
        }),
        { status: 200 }
      );
    };

    const gateway = new ModelGateway({ fetchImpl: mockFetch, baseBackoffMs: 1 });
    const res = await gateway.executeCall({
      provider: 'OPENAI',
      modelName: 'gpt-4o-mini',
      apiKey: 'sk-live',
      userPrompt: 'Give count',
      jsonSchema: {
        parse(data) {
          if (typeof data?.count !== 'number') throw new Error('count must be a number');
          return data;
        },
      },
    });

    assert.equal(calls, 2);
    assert.match(secondPrompt, /SYSTEM WARNING: Your previous response failed schema validation/);
    assert.deepEqual(res.parsedJson, { count: 42 });
    assert.equal(res.usage.inputTokens, 30);
  });

  await t.test('FR-27: Falls back to next provider when primary fails after retries', async () => {
    const mockFetch = async (url) => {
      if (url.includes('openai.com')) {
        return new Response('Rate limited', { status: 429 });
      }
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'Fallback worked' }] } }],
          usageMetadata: { promptTokenCount: 15, candidatesTokenCount: 5 },
        }),
        { status: 200 }
      );
    };

    const gateway = new ModelGateway({ fetchImpl: mockFetch, baseBackoffMs: 1 });
    const res = await gateway.executeWithFallback([
      {
        provider: 'OPENAI',
        modelName: 'gpt-4o-mini',
        apiKey: 'sk-live',
        userPrompt: 'Hi',
      },
      {
        provider: 'GOOGLE',
        modelName: 'gemini-1.5-flash',
        apiKey: 'AIza-live',
        userPrompt: 'Hi',
      },
    ]);

    assert.equal(res.provider, 'GOOGLE');
    assert.equal(res.rawText, 'Fallback worked');
    assert.equal(res.error, undefined);
  });
});
