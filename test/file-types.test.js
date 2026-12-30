import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toTemplate } from '../src/index.js';

test('recognizes more file types without a folder as {path}', () => {
  assert.equal(toTemplate('fix main.scss'), 'fix {path}');
  assert.equal(toTemplate('open App.svelte'), 'open {path}');
  assert.equal(toTemplate('validate data.xml'), 'validate {path}');
  assert.equal(toTemplate('optimize logo.svg'), 'optimize {path}');
  assert.equal(toTemplate('print report.pdf'), 'print {path}');
  assert.equal(toTemplate('run a.lua'), 'run {path}');
});

test('keeps ordinary words with dots as text', () => {
  assert.equal(toTemplate('read the docs. Then explain'), 'read the docs. Then explain');
  assert.equal(toTemplate('check e.g. this'), 'check e.g. this');
});
