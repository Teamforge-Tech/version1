import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { encryptApiKey, decryptApiKey, maskApiKey } from '../dist/crypto.js';
import { ModelGateway, DEFAULT_PRICING } from '../dist/gateway.js';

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
  // 1M input tokens of claude-3-5-sonnet = $3.00, 1M output tokens = $15.00
  // Test with 100,000 input tokens ($0.30) and 20,000 output tokens ($0.30) = $0.60
  const cost = gateway.calculateCost('claude-3-5-sonnet-20241022', 100_000, 20_000);
  assert.equal(cost, 0.6);
});
