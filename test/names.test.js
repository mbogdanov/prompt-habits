import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toName } from '../src/names.js';

test('non-Latin commands keep their words instead of depending on menu order', () => {
  const taken = new Set();
  assert.equal(toName('Запусти тесты', taken), 'запусти-тесты');
  assert.equal(toName('运行测试', taken), '运行测试');
  assert.equal(toName('شغّل الاختبارات', taken), 'شغّل-الاختبارات');
  assert.equal(toName('запусти тесты', taken), 'запусти-тесты-2');
});

test('folds Latin accents without dropping marks in other scripts', () => {
  assert.equal(toName('Testleri çalıştır'), 'testleri-calistir');
  assert.equal(toName('Résumé: проверь файл'), 'resume-проверь-файл');
  assert.equal(toName('जाँच करें'), 'जाँच-करें');
  assert.equal(toName('...'), 'prompt');
});

test('the 48-character cut keeps whole code points', () => {
  assert.equal(toName('a'.repeat(47) + '𠀀文'), 'a'.repeat(47) + '𠀀');
});

test('a taken name gets its ending from the habit id, not the list order', () => {
  const first = toName('review this', new Set(['review-this']), 'review this error');
  const later = toName('review this', new Set(['review-this', 'review-this-3']), 'review this error');
  assert.match(first, /^review-this-[a-z0-9]+$/);
  assert.equal(later, first);
  const other = toName('review this', new Set(['review-this']), 'review this warning');
  assert.match(other, /^review-this-[a-z0-9]+$/);
  assert.notEqual(other, first);
});
