// Run: npm run test:unit
// P5: every status value the API can send has a plain label.
// The API enums are read from the API source when it is next to this repo
// (LC_API_DIR, ../local-connect-api, or a sibling worktree); otherwise the
// pinned copy below (API 4d9fd6b) is used, so CI without the API still runs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BOOKING_STATUS_LABEL,
  BOOKING_ITEM_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  VENDOR_VERIFICATION_LABEL,
  SERVICE_REVIEW_LABEL,
  EXTERNAL_DELIVERY_LABEL,
  bookingStatusLabel,
  paymentStatusLabel,
  bookingItemStatusLabel,
  externalDeliveryLabel,
  humanizeCode,
  expiredBookingMessage,
} from '../../lib/status-labels.ts';

const PINNED = {
  BookingStatus: ['CREATED', 'REPLACEMENT_REQUIRED', 'VENDOR_REJECTED', 'VENDOR_ACCEPTED', 'PAYMENT_PENDING', 'PAYMENT_FAILED', 'CONFIRMED', 'TRAVEL_IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'EXPIRED', 'REFUNDED', 'ABANDONED'],
  BookingItemStatus: ['PENDING', 'ACCEPTED', 'REJECTED', 'REPLACED', 'REMOVED'],
  PaymentStatus: ['PENDING', 'PROCESSING', 'SUCCESS', 'FAILED', 'CANCELLED', 'EXPIRED', 'REFUNDED', 'REFUND_PENDING', 'REFUND_FAILED'],
  VerificationStatus: ['UNVERIFIED', 'PENDING', 'VERIFIED', 'REJECTED', 'SUSPENDED'],
  ServiceReviewStatus: ['DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED'],
  ExternalDeliveryStatus: ['NOT_ATTEMPTED', 'QUEUED', 'NOT_CONFIGURED', 'SENT', 'FAILED'],
};

const SOURCES = {
  BookingStatus: 'src/feature/booking/entities/booking.entity.ts',
  BookingItemStatus: 'src/feature/booking/entities/booking-item.entity.ts',
  PaymentStatus: 'src/feature/payment/entities/payment.entity.ts',
  VerificationStatus: 'src/feature/vendor/enums/verification-status.ts',
  ServiceReviewStatus: 'src/feature/service/entities/service.entity.ts',
  ExternalDeliveryStatus: 'src/feature/notification/entities/in-app-notification.entity.ts',
};

const MAPS = {
  BookingStatus: BOOKING_STATUS_LABEL,
  BookingItemStatus: BOOKING_ITEM_STATUS_LABEL,
  PaymentStatus: PAYMENT_STATUS_LABEL,
  VerificationStatus: VENDOR_VERIFICATION_LABEL,
  ServiceReviewStatus: SERVICE_REVIEW_LABEL,
  ExternalDeliveryStatus: EXTERNAL_DELIVERY_LABEL,
};

function findApiDir() {
  const here = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  const parent = resolve(here, '..');
  const candidates = [process.env.LC_API_DIR, join(parent, 'local-connect-api')];
  try {
    for (const d of readdirSync(parent)) if (d.startsWith('api-')) candidates.push(join(parent, d));
  } catch { /* no parent listing */ }
  return candidates.find((d) => d && existsSync(join(d, SOURCES.BookingStatus)));
}

/** Values of `export enum Name { A = 'A', ... }` in a TS file. */
function enumValues(file, name) {
  const src = readFileSync(file, 'utf8');
  const m = src.match(new RegExp(`export enum ${name}\\s*\\{([\\s\\S]*?)\\n\\}`));
  assert.ok(m, `enum ${name} not found in ${file}`);
  return [...m[1].replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').matchAll(/=\s*'([^']+)'/g)].map((x) => x[1]);
}

const apiDir = findApiDir();

for (const [name, map] of Object.entries(MAPS)) {
  test(`every ${name} value has a plain label`, () => {
    const values = apiDir ? enumValues(join(apiDir, SOURCES[name]), name) : PINNED[name];
    assert.ok(values.length > 0);
    for (const v of values) {
      assert.ok(map[v], `${name}.${v} has no label in lib/status-labels.ts`);
      assert.notEqual(map[v], v, `${name}.${v} label is the raw code`);
      assert.doesNotMatch(map[v], /^[A-Z_]+$/, `${name}.${v} label looks like a code`);
    }
  });
}

test('pinned copy matches the API source when it is available', { skip: !apiDir && 'API source not found' }, () => {
  for (const name of Object.keys(PINNED)) {
    assert.deepEqual(enumValues(join(apiDir, SOURCES[name]), name).sort(), [...PINNED[name]].sort(), `${name} changed in the API: update PINNED and the labels`);
  }
});

test('the codes from the UX audit read as plain words', () => {
  assert.equal(bookingStatusLabel('PAYMENT_PENDING'), 'Payment due');
  assert.equal(bookingStatusLabel('VENDOR_ACCEPTED'), 'Host accepted, fee due');
  assert.equal(bookingStatusLabel('REPLACEMENT_REQUIRED'), 'Host declined, pick another');
  assert.equal(paymentStatusLabel('REFUND_PENDING'), 'Refund in progress');
  assert.equal(paymentStatusLabel('REFUND_FAILED'), 'Refund failed');
  assert.equal(paymentStatusLabel('NONE'), 'No payment yet');
  assert.equal(bookingItemStatusLabel('PENDING'), 'Waiting for host');
});

test('P3: external delivery says plainly what happened', () => {
  assert.equal(externalDeliveryLabel('NOT_CONFIGURED'), 'SMS/WhatsApp not set up yet (in-app only)');
  assert.equal(externalDeliveryLabel('NOT_ATTEMPTED'), 'No phone number on file (in-app only)');
});

test('unknown codes fall back to words, never blank', () => {
  assert.equal(bookingStatusLabel('SOME_NEW_STATE'), 'Some new state');
  assert.equal(bookingStatusLabel(null), '—');
  assert.equal(humanizeCode(''), '—');
  assert.equal(bookingStatusLabel('confirmed'), 'Confirmed');
});

test('P4: expired message follows metadata.closeReason', () => {
  assert.equal(expiredBookingMessage('PAYMENT_NOT_COMPLETED'), 'The reservation fee was not paid in time. No money was taken.');
  assert.equal(expiredBookingMessage('NO_REPLACEMENT_CHOSEN'), 'A host declined and no replacement was chosen.');
  assert.equal(expiredBookingMessage('NO_HOST_RESPONSE'), 'The host did not reply in time.');
  assert.equal(expiredBookingMessage(undefined), 'Local partners did not respond in time.');
  assert.equal(expiredBookingMessage('SOMETHING_ELSE'), 'Local partners did not respond in time.');
});
