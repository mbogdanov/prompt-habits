import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keyOf } from '../src/index.js';

test('more Turkish and English verbs match across the languages', () => {
  assert.equal(keyOf('copy this file'), keyOf('bu dosyayı kopyala'));
  assert.equal(keyOf('move this file'), keyOf('bu dosyayı taşı'));
  assert.equal(keyOf('save this file'), keyOf('bu dosyayı kaydet'));
  assert.equal(keyOf('convert this file'), keyOf('bu dosyayı dönüştür'));
  assert.equal(keyOf('install this file'), keyOf('bu dosyayı kur'));
  assert.equal(keyOf('install this file'), keyOf('bu dosyayı yükle'));
});

test('the new verbs do not merge different requests', () => {
  assert.notEqual(keyOf('copy this file'), keyOf('move this file'));
  assert.notEqual(keyOf('bu dosyayı kopyala'), keyOf('bu dosyayı sil'));
});
