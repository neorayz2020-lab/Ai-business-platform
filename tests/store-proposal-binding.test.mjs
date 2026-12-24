// Each store-edit approval must be tied to the specific proposal it was shown with.
// Two proposals share one `pending` plan in store-ai-editor.js, and the store bot keeps
// older "Approve" buttons in the chat scrollback. Without a per-proposal id, clicking an
// old button would apply the LATEST proposal. apply(id) must refuse a stale id, and the
// bot must pass the id of the proposal its button belongs to.
// Run: node tests/store-proposal-binding.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const editor = fs.readFileSync(new URL('../store-ai-editor.js', import.meta.url), 'utf8');
const bot = fs.readFileSync(new URL('../store-bot.js', import.meta.url), 'utf8');

test('every proposal gets its own id', () => {
  // showPreview stamps the plan with a fresh, increasing id.
  assert.match(editor, /proposalId\s*\+=\s*1\s*;\s*plan\.__pid\s*=\s*proposalId/);
  // propose() hands that id back to the caller.
  assert.match(editor, /propose\([^)]*\)\s*\{[\s\S]*?id:\s*pending\s*\?\s*pending\.__pid\s*:\s*0/);
});

test('apply() refuses a stale proposal id instead of applying the latest one', () => {
  assert.match(editor, /apply\(id\)\s*\{[\s\S]*?pending\.__pid\s*!==\s*id[\s\S]*?throw new Error/);
});

test('the bot approve button carries the id of its own proposal', () => {
  // The approve handler must pass the proposal id, not call apply() bare.
  assert.match(bot, /Approve and save'\),\s*async \(\) => \{ await editor\.apply\(r\.id\)/);
  assert.doesNotMatch(bot, /await editor\.apply\(\)\s*;/);
});
