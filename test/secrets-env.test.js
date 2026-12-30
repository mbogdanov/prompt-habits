import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseHistory } from '../src/index.js';

const isKept = (text) => parseHistory(JSON.stringify({ text, time: 1 }), (line) => line).length === 1;

test('skips secrets assigned to environment variables', () => {
  for (const text of [
    'set DB_PASSWORD=hunter2 in env',
    'use AWS_SECRET_ACCESS_KEY=abcd1234 now',
    'GITHUB_TOKEN=abc123 run it',
    'export API_KEY=abc123',
  ]) {
    assert.ok(!isKept(text), text);
  }
});

test('keeps ordinary prompts that mention secret words', () => {
  for (const text of [
    'explain password hashing',
    'read the token bucket docs',
    'compare DB_PASSWORD and GITHUB_TOKEN names',
  ]) {
    assert.ok(isKept(text), text);
  }
});
