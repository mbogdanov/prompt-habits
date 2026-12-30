import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keyOf } from '../src/index.js';

test('German filler words are ignored', () => {
  assert.equal(keyOf('bitte führe die Tests aus'), keyOf('führe die Tests aus'));
  assert.equal(keyOf('führe die Tests mal aus'), keyOf('führe die Tests aus'));
  assert.equal(keyOf('führe die Tests jetzt aus'), keyOf('führe die Tests aus'));
});

test('German filler words do not merge different requests', () => {
  assert.notEqual(keyOf('bitte führe die Tests aus'), keyOf('bitte prüfe die Tests'));
});
