import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const rules = readFileSync(new URL('./firestore.rules', import.meta.url), 'utf-8');
const blueprint = JSON.parse(
  readFileSync(new URL('./firebase-blueprint.json', import.meta.url), 'utf-8')
) as {
  entities: Record<string, { properties: Record<string, { maxLength?: number }>; required?: string[] }>;
  firestore: Record<string, { schema: { $ref: string } }>;
};

test('firestore.rules starts with rules_version 2 and default-deny global safety net', () => {
  assert.match(rules, /rules_version\s*=\s*'2'/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

test('every collection in firebase-blueprint.json has an explicit match block', () => {
  for (const colPath of Object.keys(blueprint.firestore)) {
    const normalized = colPath.replace(/^\/conversations\/\{conversationId\}\//, '/');
    const regex = new RegExp(`match\\s+${normalized.replace(/[/{}$]/g, '\\$&')}`);
    assert.match(rules, regex, `Missing match block for blueprint path ${colPath}`);
  }
});

test('all user collections enforce strict userId == request.auth.uid on get, list, create, and update', () => {
  assert.match(rules, /match \/profiles\/\{profileId\}[\s\S]*existing\(\)\.userId == request\.auth\.uid/);
  assert.match(rules, /match \/conversations\/\{conversationId\}[\s\S]*existing\(\)\.userId == request\.auth\.uid/);
  assert.match(rules, /match \/messages\/\{messageId\}[\s\S]*existing\(\)\.userId == request\.auth\.uid/);
  assert.match(rules, /match \/memories\/\{memoryId\}[\s\S]*existing\(\)\.userId == request\.auth\.uid/);
  // Never allow blanket isSignedIn() list queries without resource ownership check
  assert.doesNotMatch(rules, /allow list:\s*if\s*isSignedIn\(\)\s*;/);
});

test('Dirty Dozen protections: email_verified gate, immutable userId, master gate, and schema size limits', () => {
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /incoming\(\)\.userId == existing\(\)\.userId/);
  assert.match(rules, /ownsActiveConversation\(/);
  assert.match(rules, /data\.content\.size\(\) <= 20000/);
  assert.match(rules, /data\.title\.size\(\) <= 160/);
  assert.match(rules, /data\.fullName\.size\(\) <= 120/);
  assert.match(rules, /isValidProfile\(incoming\(\)\)/);
  assert.match(rules, /isValidConversation\(incoming\(\)\)/);
  assert.match(rules, /isValidMessage\(incoming\(\)\)/);
  assert.match(rules, /isValidMemory\(incoming\(\)\)/);
});
