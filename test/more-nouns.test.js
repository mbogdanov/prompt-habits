import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keyOf } from '../src/index.js';

test('more Turkish and English nouns match across the languages', () => {
  assert.equal(keyOf('show this image'), keyOf('bu resmi göster'));
  assert.equal(keyOf('explain this variable'), keyOf('bu değişkeni açıkla'));
  assert.equal(keyOf('update this component'), keyOf('bu bileşeni güncelle'));
  assert.equal(keyOf('close this window'), keyOf('bu pencereyi kapat'));
  assert.equal(keyOf('check this package'), keyOf('bu paketi kontrol et'));
  assert.equal(keyOf('open the menu'), keyOf('menüyü aç'));
});

test('the new nouns do not merge different requests', () => {
  assert.notEqual(keyOf('close this window'), keyOf('close this package'));
  assert.notEqual(keyOf('bu pencereyi kapat'), keyOf('bu paketi kapat'));
});
