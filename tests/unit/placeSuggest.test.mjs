// Run: npm run test:unit — T11 typo suggestion and places with listings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { suggestPlace, placesWithSupply, editDistance } from '../../utils/placeSuggest.ts';

const NAMES = ['Kasol', 'Tosh', 'Kalga', 'Pulga', 'Barshaini', 'Shimla', 'Kasauli', 'Manikaran'];

test('typos map to the real place name', () => {
  assert.equal(suggestPlace('kasoll', NAMES), 'Kasol');
  assert.equal(suggestPlace('shimal', NAMES), 'Shimla');
  assert.equal(suggestPlace('barsheni', NAMES), 'Barshaini');
  assert.equal(editDistance('kasol', 'Kasol'), 0);
});

test('no suggestion for exact names, short or unrelated queries', () => {
  assert.equal(suggestPlace('Kasol', NAMES), null);
  assert.equal(suggestPlace('ka', NAMES), null);
  assert.equal(suggestPlace('goa beach', NAMES), null);
  assert.equal(suggestPlace('tosj', NAMES), 'Tosh');
  assert.equal(suggestPlace('tsoj', NAMES), null); // 2 edits on a 4-letter word is too loose
});

test('places with listings: only real supply, searched place excluded, nearest first when known', () => {
  const places = [
    { name: 'Kasol', count: 8, lat: 32.01, lng: 77.31 },
    { name: 'Tosh', count: 1, lat: 32.03, lng: 77.45 },
    { name: 'Shimla', count: 1, lat: 31.1, lng: 77.17 },
    { name: 'Kalga', count: 0, lat: 32.0, lng: 77.4 },
  ];
  assert.deepEqual(placesWithSupply(places, null, 'Barshaini').map((p) => p.name), ['Kasol', 'Shimla', 'Tosh']);
  assert.deepEqual(placesWithSupply(places, { lat: 32.04, lng: 77.47 }, 'Pulga').map((p) => p.name), ['Tosh', 'Kasol', 'Shimla']);
  assert.deepEqual(placesWithSupply(places, null, 'kasol').map((p) => p.name), ['Shimla', 'Tosh']);
});
