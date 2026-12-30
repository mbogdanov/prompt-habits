import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toTemplate } from '../src/index.js';

test('long numbers without hex letters stay plain numbers', () => {
  assert.equal(toTemplate('summarize ticket 1234567'), 'summarize ticket {number}');
  assert.equal(toTemplate('call 5551234567 now'), 'call {number} now');
  assert.equal(toTemplate('check 12345678901234567890'), 'check {number}');
});

test('real short git hashes with hex letters still count as commits', () => {
  assert.equal(toTemplate('revert a1b2c3d'), 'revert {commit}');
  assert.equal(toTemplate('show 9f8e7d6 and 7acbdef'), 'show {commit} and {commit2}');
  assert.equal(toTemplate('diff abcdef0 with 1234abc'), 'diff {commit} with {commit2}');
});
