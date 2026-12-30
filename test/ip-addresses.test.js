import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fillTemplate, toTemplate, variablesOf } from '../src/index.js';

test('an IPv4 address takes one argument', () => {
  assert.equal(toTemplate('ping 10.0.0.1 again'), 'ping {ip} again');
  assert.equal(toTemplate('allow 192.168.1.254 and 172.16.0.9'), 'allow {ip} and {ip2}');
  assert.deepEqual(variablesOf('allow {ip} and {ip2}'), ['ip', 'ip2']);
  assert.equal(fillTemplate('ping {ip}', { ip: '127.0.0.1' }), 'ping 127.0.0.1');
});

test('versions and other dotted numbers stay versions or numbers', () => {
  assert.equal(toTemplate('bump to 1.2.3'), 'bump to {version}');
  assert.equal(toTemplate('open 10.0.0.256'), 'open {number}.{number2}.{number3}.{number4}');
  assert.equal(toTemplate('read 1.2.3.256'), 'read {number}.{number2}.{number3}.{number4}');
});

test('addresses inside URLs or paths keep their outer argument', () => {
  assert.equal(toTemplate('open https://10.0.0.1/status'), 'open {url}');
  assert.equal(toTemplate('deploy 10.0.0.1.'), 'deploy {ip}.');
});
