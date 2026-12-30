import assert from 'node:assert/strict';
import { appendFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadHistory } from '../src/index.js';
import { createHistoryLoader } from '../src/history.js';

const log = (type, message, extra = {}) => ({
  sessionId: 's1', messageId: 1, timestamp: '2026-12-30T10:00:00.000Z', type, message, ...extra,
});

test('reads the user messages Gemini CLI logs for each project', async (t) => {
  const home = await mkdtemp(join(tmpdir(), 'prompt-habits-gemini-'));
  t.after(() => rm(home, { recursive: true }));
  const one = join(home, '.gemini', 'tmp', 'hash-one');
  const two = join(home, '.gemini', 'tmp', 'hash-two');
  await mkdir(one, { recursive: true });
  await mkdir(two, { recursive: true });
  await writeFile(join(one, 'logs.json'), JSON.stringify([
    log('user', 'review the tests'),
    log('gemini', 'Here is the review'),
    log('user', 'deploy with token=abc123secret'),
    log('user', '/clear'),
    log('user', '   '),
    { ...log('user', 'no timestamp'), timestamp: 'not a date' },
  ]));
  await writeFile(join(two, 'logs.json'), JSON.stringify([
    log('user', 'write the changelog', { sessionId: 's2', timestamp: '2026-12-29T09:30:00.000Z' }),
  ]));

  const entries = await loadHistory({ home });

  assert.deepEqual(entries.map((entry) => entry.text), ['review the tests', 'write the changelog']);
  assert.equal(entries[0].time, Date.parse('2026-12-30T10:00:00.000Z'));
  assert.equal(entries[0].session, 's1');
  assert.equal(entries[1].session, 's2');
});

test('skips a Gemini log file it cannot parse or read and uses the rest', async (t) => {
  const home = await mkdtemp(join(tmpdir(), 'prompt-habits-gemini-bad-'));
  t.after(() => rm(home, { recursive: true }));
  const tmp = join(home, '.gemini', 'tmp');
  await mkdir(join(tmp, 'broken-json'), { recursive: true });
  await mkdir(join(tmp, 'not-a-list'), { recursive: true });
  await mkdir(join(tmp, 'unreadable', 'logs.json'), { recursive: true });
  await mkdir(join(tmp, 'good'), { recursive: true });
  await mkdir(join(tmp, 'empty'), { recursive: true });
  await writeFile(join(tmp, 'broken-json', 'logs.json'), '{broken');
  await writeFile(join(tmp, 'not-a-list', 'logs.json'), JSON.stringify({ type: 'user', message: 'wrong shape' }));
  await writeFile(join(tmp, 'good', 'logs.json'), JSON.stringify([log('user', 'run the tests')]));
  const warn = t.mock.method(console, 'error', () => {});

  const entries = await loadHistory({ home });

  assert.deepEqual(entries.map((entry) => entry.text), ['run the tests']);
  assert.equal(warn.mock.callCount(), 1);
  assert.ok(warn.mock.calls[0].arguments[0].includes(join(tmp, 'unreadable', 'logs.json')));
});

test('Gemini logs refresh when a file changes without restarting MCP', async (t) => {
  const home = await mkdtemp(join(tmpdir(), 'prompt-habits-gemini-cache-'));
  t.after(() => rm(home, { recursive: true }));
  const dir = join(home, '.gemini', 'tmp', 'project');
  await mkdir(dir, { recursive: true });
  const file = join(dir, 'logs.json');
  await writeFile(file, JSON.stringify([log('user', 'review the tests')]));
  const load = createHistoryLoader({ home });

  const first = await load();
  const second = await load();
  assert.deepEqual(second.map((entry) => entry.text), ['review the tests']);
  assert.equal(second[0], first[0]);

  await appendFile(file, '');
  const logs = JSON.parse(JSON.stringify([log('user', 'review the tests'), log('user', 'check formatting', { messageId: 2 })]));
  await writeFile(file, JSON.stringify(logs));
  const updated = await load();
  assert.deepEqual(updated.map((entry) => entry.text), ['review the tests', 'check formatting']);
});

test('a home without a Gemini directory gives no warning', async (t) => {
  const home = await mkdtemp(join(tmpdir(), 'prompt-habits-gemini-none-'));
  t.after(() => rm(home, { recursive: true }));
  const warn = t.mock.method(console, 'error', () => {});

  assert.deepEqual(await loadHistory({ home }), []);
  assert.equal(warn.mock.callCount(), 0);
});
