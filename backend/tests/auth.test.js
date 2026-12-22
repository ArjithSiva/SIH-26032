const test = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');
const { requireAuth } = require('../middleware/auth');
const { randomPassword, passwordProblem } = require('../utils/passwords');

process.env.JWT_SECRET = 'test-secret-test-secret-test-secret';

function run(mw, payload) {
  const req = { headers: { authorization: `Bearer ${jwt.sign(payload, process.env.JWT_SECRET)}` } };
  const res = { code: 200, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  let passed = false;
  mw(req, res, () => { passed = true; });
  return { passed, res };
}

test('a first-login token is blocked everywhere except password change', () => {
  const payload = { role: 'admin', mcp: true };
  const blocked = run(requireAuth(['admin']), payload);
  assert.strictEqual(blocked.res.body.code, 'PASSWORD_CHANGE_REQUIRED');
  assert.ok(run(requireAuth(['admin'], { allowPasswordChange: true }), payload).passed);
});

test('weak passwords are refused and generated ones pass', () => {
  for (const bad of ['short1', 'allletters', 'password1', 'centre1234']) assert.ok(passwordProblem(bad), bad);
  for (let i = 0; i < 20; i += 1) assert.strictEqual(passwordProblem(randomPassword()), '');
});
