// Run: npm run test:unit
// R4-WORDS: host screens use short, plain English (founder decision 1 Jan 2027: English, simple words).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const HOST_FILES = [
  'app/vendor/today/page.tsx',
  'app/vendor/bookings/page.tsx',
  'app/vendor/bookings/[id]/page.tsx',
  'app/vendor/services/page.tsx',
  'app/vendor/services/[id]/page.tsx',
  'app/vendor/services/[id]/edit/page.tsx',
  'app/vendor/services/new/page.tsx',
  'app/vendor/payouts/page.tsx',
  'app/vendor/components/PendingRequestCard.tsx',
  'app/vendor/components/PayoutBanner.tsx',
  'app/vendor/components/AnsweredNote.tsx',
  'app/vendor/onboarding/page.tsx',
];
// Words a host should never have to read.
const JARGON = /\b(inventory|units?|SKU|fulfil\w*|allocat\w*|listings?|scheduled|accommodate|onboarding|payouts?|matrix|rate|vertical|capacity)\b/i;

/** Text a person reads: JSX text between tags, and string literals that start with a capital letter. */
function visibleStrings(src) {
  const out = [];
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
  for (const m of code.matchAll(/>([^<>{}]*[A-Za-z][^<>{}]*)</g)) out.push(m[1].trim());
  for (const m of code.matchAll(/"([A-Z][^"]{3,})"/g)) out.push(m[1]);
  for (const m of code.matchAll(/`([A-Z][^`$]{3,})/g)) out.push(m[1]);
  // Skip code that only looks like text (generic type arguments, assignments).
  return out.filter((s) => s && !/^[A-Z_]+$/.test(s) && !/[;=\n]/.test(s));
}

test('R4-WORDS: no jargon in host screen text', () => {
  const hits = [];
  for (const f of HOST_FILES) {
    for (const s of visibleStrings(readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8'))) {
      if (JARGON.test(s)) hits.push(`${f}: ${s}`);
    }
  }
  assert.deepEqual(hits, []);
});
