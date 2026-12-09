import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rules = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

test('firestore.rules begins with rules_version 2 and default-deny catch-all', () => {
  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

test('firestore.rules enforces verified email and PII isolation on /users/{userId}', () => {
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /match \/users\/\{userId\}[\s\S]*?allow list:\s*if false;/);
  assert.match(rules, /data\.email == request\.auth\.token\.email/);
});

test('firestore.rules covers every collection declared in firebase-blueprint.json', () => {
  const expectedMatches = [
    'match /users/{userId}',
    'match /history/{videoId}',
    'match /liked/{videoId}',
    'match /watchLater/{videoId}',
    'match /subscriptions/{channelId}',
  ];
  assert.equal(Object.keys(blueprint.firestore).length, 5);
  for (const m of expectedMatches) {
    assert.ok(rules.includes(m), `Missing match block: ${m}`);
  }
});

test('firestore.rules enforces Master Gate parentUserExists and strict allow list without get()', () => {
  assert.match(rules, /function parentUserExists\(userId\)/);
  const listRules = rules.match(/allow list:[^;]+;/g) || [];
  assert.ok(listRules.length >= 5);
  for (const rule of listRules) {
    assert.ok(!rule.includes('get(') && !rule.includes('exists('), `allow list must not use get/exists: ${rule}`);
    if (!rule.includes('if false')) {
      assert.ok(rule.includes('resource.data.uid == request.auth.uid'), `allow list must bind resource.data.uid: ${rule}`);
    }
  }
});

test('firestore.rules enforces strict key allowlists, affectedKeys, and server timestamps', () => {
  assert.ok(rules.includes('data.keys().hasAll('));
  assert.ok(rules.includes('data.keys().hasOnly('));
  assert.ok(rules.includes('affectedKeys().hasOnly('));
  assert.ok(rules.includes('incoming().createdAt == request.time'));
  assert.ok(rules.includes('incoming().createdAt == existing().createdAt'));
  assert.ok(rules.includes('data.updatedAt == request.time'));
});
