import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fillTemplate, toTemplate, variablesOf } from '../src/index.js';

test('dotted and slash dates take one date argument', () => {
  assert.equal(toTemplate('convert 28.12.2026 to ISO'), 'convert {date} to ISO');
  assert.equal(toTemplate('plan for 12/28/2026'), 'plan for {date}');
  assert.equal(toTemplate('compare 01.02.2027 with 03/04/2027'), 'compare {date} with {date2}');
  assert.deepEqual(variablesOf('compare {date} with {date2}'), ['date', 'date2']);
  assert.equal(fillTemplate('plan for {date}', { date: '12/28/2026' }), 'plan for 12/28/2026');
});

test('ISO dates, versions and ordinary numbers keep their meaning', () => {
  assert.equal(toTemplate('summarize 2026-12-28'), 'summarize {date}');
  assert.equal(toTemplate('bump to 1.2.3'), 'bump to {version}');
  assert.equal(toTemplate('compare 10.12.30'), 'compare {version}');
  assert.equal(toTemplate('use 2/3 of it'), 'use {number}/{number2} of it');
  assert.equal(toTemplate('read 12/28/2026.md'), 'read {path}');
});

test('a date next to a slash or before a file extension stays a path', () => {
  assert.equal(toTemplate('open /logs/01/02/2026/app.log'), 'open {path}');
  assert.equal(toTemplate('open /img/28.12.2026.png'), 'open {path}');
  assert.equal(toTemplate('plan for 12/28/2026.'), 'plan for {date}.');
});
