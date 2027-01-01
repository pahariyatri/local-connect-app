// Run: npm run test:unit
// R5-RQ: the one-screen request form. Only What + Where are required; consent is the Send tap.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  requestProblem, buildRequestInput, canAutoSend, claimAutoSend, AUTO_SEND_KEY, normalizeDraft,
  showClientLabel, apiCategory, orderPlaces, WHAT_CHIPS, SEND_CONSENT_TEXT, datesAreOk,
} from '../../utils/requestForm.ts';
import { clientRequestFields, looksLikeContact, AGENT_CONSENT_TEXT } from '../../utils/requestStatus.ts';

const TODAY = '2027-01-10';
const base = () => ({
  what: 'stay', place: 'Tosh', locationId: null, startDate: '', endDate: '', flexibleDates: true, guests: 2, rooms: 1,
  from: '', to: '', tripType: 'one_way', notes: '', contactPreference: 'whatsapp',
});
const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('R5-RQ: only What and Where are required; dates are optional', () => {
  assert.equal(requestProblem(base(), TODAY, false), null);
  assert.equal(requestProblem({ ...base(), what: null }, TODAY, false), 'what');
  assert.equal(requestProblem({ ...base(), place: ' ' }, TODAY, false), 'where');
  assert.equal(requestProblem({ ...base(), place: 'T' }, TODAY, false), 'where');
  // no dates at all, and "Not sure yet" are both fine
  assert.equal(requestProblem({ ...base(), flexibleDates: false }, TODAY, false), null);
});

test('R5-RQ: picked dates must not be in the past or end before they start', () => {
  const picked = (startDate, endDate) => ({ ...base(), flexibleDates: false, startDate, endDate });
  assert.equal(requestProblem(picked('2027-01-12', '2027-01-15'), TODAY, false), null);
  assert.equal(requestProblem(picked('2027-01-05', '2027-01-15'), TODAY, false), 'dates');
  assert.equal(requestProblem(picked('2027-01-15', '2027-01-12'), TODAY, false), 'dates');
  assert.equal(datesAreOk('', '', TODAY), true);
});

test('R5-RQ: a phone number or email in notes or the client label blocks Send', () => {
  assert.equal(requestProblem(base(), TODAY, true), 'contact');
  assert.equal(looksLikeContact('Mehta 98765 43210'), true);
  assert.equal(looksLikeContact('Mehta family'), false);
});

test('R5-RQ: consent is sent as true only through the Send payload, never stored in the draft', () => {
  const input = buildRequestInput(base(), { source: 'explore_empty', idempotencyKey: 'k1' });
  assert.equal(input.consentShareWithVendors, true);
  assert.equal('consent' in base(), false);
  assert.equal(input.contactPreference, 'whatsapp');
  assert.equal(input.idempotencyKey, 'k1');
  assert.match(SEND_CONSENT_TEXT, /not your phone number/);
  assert.match(AGENT_CONSENT_TEXT, /client agreed/);
});

test('R5-RQ: payload — Not sure yet sends no dates; picked dates are sent; full trip is an "other" request', () => {
  const none = buildRequestInput(base(), { source: 's', idempotencyKey: 'k' });
  assert.equal(none.startDate, undefined);
  assert.equal(none.flexibleDates, true);
  const picked = buildRequestInput({ ...base(), flexibleDates: false, startDate: '2027-01-12', endDate: '2027-01-15' }, { source: 's', idempotencyKey: 'k' });
  assert.deepEqual([picked.startDate, picked.endDate, picked.flexibleDates], ['2027-01-12', '2027-01-15', false]);
  const trip = buildRequestInput({ ...base(), what: 'trip' }, { source: 's', idempotencyKey: 'k' });
  assert.equal(trip.category, 'other');
  assert.deepEqual(trip.details, { kind: 'full_trip' });
  assert.equal(apiCategory('transport'), 'transport');
  const cab = buildRequestInput({ ...base(), what: 'transport', from: ' Bhuntar ', to: 'Tosh' }, { source: 's', idempotencyKey: 'k' });
  assert.deepEqual(cab.details, { from: 'Bhuntar', to: 'Tosh', tripType: 'one_way' });
});

test('R5-RQ: the chips are Stay / Cab / Trek or activity / Full trip / Other, none chosen by default', () => {
  assert.deepEqual(WHAT_CHIPS.map((c) => c.label), ['Stay', 'Cab', 'Trek or activity', 'Full trip', 'Other']);
  const d = normalizeDraft({}, { ...base(), what: null });
  assert.equal(d.what, null);
});

test('R5-RQ: auto-send after sign-in fires exactly once', () => {
  const ok = { resume: true, signedIn: true, draftSendTapped: true, problem: null };
  assert.equal(canAutoSend(ok), true);
  for (const bad of [{ resume: false }, { signedIn: false }, { draftSendTapped: false }, { problem: 'what' }]) {
    assert.equal(canAutoSend({ ...ok, ...bad }), false, JSON.stringify(bad));
  }
  const s = store();
  assert.equal(claimAutoSend(s), true);
  assert.equal(claimAutoSend(s), false); // a re-render, StrictMode double effect or refresh cannot send twice
  assert.equal(s.getItem(AUTO_SEND_KEY), '1');
});

test('R5-RQ: an old saved draft (category/step/consent) becomes a valid new draft and never pre-sends consent', () => {
  const old = { step: 4, category: 'stay', place: 'Tosh', consent: true, guests: 3, contactPreference: 'in_app' };
  const d = normalizeDraft(old, base());
  assert.equal(d.what, 'stay');
  assert.equal(d.sendTapped, false);
  assert.equal(canAutoSend({ resume: true, signedIn: true, draftSendTapped: d.sendTapped, problem: null }), false);
  assert.equal(normalizeDraft({ what: 'bogus' }, base()).what, null);
  assert.equal(normalizeDraft({ what: 'trip', sendTapped: true }, base()).sendTapped, true);
});

test('R5-RQ: agent label — shown (optional) only on ?for=client, sent only when typed and never on a traveller request', () => {
  assert.equal(showClientLabel(true), true);
  assert.equal(showClientLabel(false), false);
  assert.deepEqual(clientRequestFields(''), { source: 'agent' });
  assert.deepEqual(clientRequestFields('  Mehta   family '), { source: 'agent', onBehalfOf: { clientLabel: 'Mehta family' } });
  // a request with no label still passes validation for an agent
  assert.equal(requestProblem(base(), TODAY, false), null);
});

test('R5-RQ: beachhead places come first in the "Where?" chips', () => {
  const names = ['Barshaini', 'Dharamshala', 'Kasauli', 'Kasol', 'Malana', 'Tosh'].map((name) => ({ name }));
  assert.deepEqual(orderPlaces(names).map((p) => p.name), ['Kasol', 'Tosh', 'Barshaini', 'Kasauli', 'Dharamshala', 'Malana']);
});
