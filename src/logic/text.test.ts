import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fold, plural, sortModels, strip, toInt, toNum, tokens } from './text.ts';

test('fold uklanja dijakritike i mala/velika slova', () => {
  assert.equal(fold('Čćžšđ ČĆŽŠĐ'), fold('cczsd cczsd'));
  assert.equal(strip('1K0-615.301 AA'), '1K0615301AA');
});

test('tokens, brojevi i množina', () => {
  assert.deepEqual(tokens('  disk  kočnica '), ['disk', 'kočnica']);
  assert.equal(toInt('12'), 12);
  assert.equal(toInt(''), null);
  assert.equal(toNum('12,5'), 12.5);
  assert.equal(plural(1, 'dio', 'dijela', 'dijelova'), 'dio');
  assert.equal(plural(3, 'dio', 'dijela', 'dijelova'), 'dijela');
  assert.equal(plural(11, 'dio', 'dijela', 'dijelova'), 'dijelova');
  assert.equal(plural(21, 'dio', 'dijela', 'dijelova'), 'dio');
});

test('sortModels poreda generacije po godinama', () => {
  const r = sortModels([{ name: 'Golf VII', year_from: 2012 }, { name: 'Golf IV', year_from: 1997 }]);
  assert.equal(r[0].name, 'Golf IV');
});

