// RelayUI.appId(): PC とスマホで同じに使えるアプリ番号(スマホでは kintone.app.getId() が null)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const SRC = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'tools', 'assets', 'relay-ui.js'), 'utf8');

function load(kintone) {
  const window = {};
  const ctx = { window, kintone, document: { getElementById: () => null } };
  vm.runInNewContext(SRC, ctx);
  return window.RelayUI;
}

test('appId: スマホの画面では kintone.mobile.app.getId() を使う', () => {
  const ui = load({ app: { getId: () => null }, mobile: { app: { getId: () => 7 } } });
  assert.equal(ui.appId(), 7);
});

test('appId: PC の画面では kintone.app.getId()', () => {
  assert.equal(load({ app: { getId: () => 42 } }).appId(), 42);
  assert.equal(load({ app: { getId: () => 42 }, mobile: { app: { getId: () => null } } }).appId(), 42);
});

test('appId: どちらも取れない・投げる時は null(例外を投げない)', () => {
  assert.equal(load({ app: { getId: () => null } }).appId(), null);
  assert.equal(load({ app: { getId: () => { throw new Error('x'); } }, mobile: { app: { getId: () => { throw new Error('y'); } } } }).appId(), null);
});

test('版は 0.5.1', () => {
  assert.equal(load({ app: { getId: () => 1 } }).version, '0.5.1');
});
