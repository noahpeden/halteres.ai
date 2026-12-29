import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadModule } from './helpers.mjs';

async function run({ authorization = null, cookieUser = null, body = {}, dbError = null } = {}) {
  const calls = [];
  const logs = [];
  const client = {
    auth: {
      getUser: async (token) => {
        calls.push(['auth', token]);
        const id = token === undefined ? cookieUser : token === 'valid' ? 'mobile-owner' : null;
        return { data: { user: id ? { id } : null }, error: null };
      },
    },
    from: (table) => ({
      update(data) {
        calls.push(['update', table, { ...data }]);
        return this;
      },
      eq(field, id) {
        calls.push(['eq', field, id]);
        return this;
      },
      select() {
        return this;
      },
      single: async () => ({ data: dbError ? null : { id: 'row' }, error: dbError }),
    }),
  };
  const { POST } = await loadModule(
    'api/athlete/update-profile/route.js',
    {
      'next/server': { NextResponse: Response },
      '@/utils/supabase/mobile': { createMobileCompatibleClient: async () => client },
    },
    logs
  );
  const response = await POST({
    headers: { get: () => authorization },
    json: async () => {
      if (body === 'malformed') throw new Error('bad json');
      return body;
    },
  });
  const update = calls.find(([name]) => name === 'update')?.[2];
  const scope = calls.find(([name]) => name === 'eq');
  return { status: response.status, data: await response.json(), update, scope, logs };
}

test('rejects missing, malformed and invalid credentials without updating', async () => {
  const body = { display_name: 'Synthetic' };
  for (const [authorization, cookieUser] of [
    [null, null],
    ['Basic x', 'cookie-owner'],
    ['Bearer ', 'cookie-owner'],
    ['Bearer invalid', 'cookie-owner'],
  ]) {
    const result = await run({ authorization, cookieUser, body });
    assert.equal(result.status, 401);
    assert.equal(result.update, undefined);
  }
});

test('a bearer token scopes the update to the verified user', async () => {
  const result = await run({
    authorization: 'Bearer valid',
    cookieUser: 'cookie-owner',
    body: { display_name: ' Synthetic ', id: 'other', role: 'owner', onboarding_completed: true },
  });
  assert.equal(result.status, 200);
  assert.deepEqual(result.data, { success: true });
  assert.deepEqual(result.scope, ['eq', 'id', 'mobile-owner']);
  const { updated_at, ...fields } = result.update;
  assert.ok(updated_at);
  assert.deepEqual(fields, { display_name: 'Synthetic', onboarding_completed: true });
});

test('cookie authentication still works', async () => {
  const result = await run({ cookieUser: 'cookie-owner', body: { squat_1rm: '142.5' } });
  assert.equal(result.status, 200);
  assert.deepEqual(result.scope, ['eq', 'id', 'cookie-owner']);
  assert.equal(result.update.squat_1rm, 142.5);
});

test('blank fields are ignored and null clears a value', async () => {
  const result = await run({
    cookieUser: 'cookie-owner',
    body: { squat_1rm: '', bench_1rm: null, mile_time: '', onboarding_completed: true },
  });
  const { updated_at: _, ...fields } = result.update;
  assert.deepEqual(fields, { bench_1rm: null, onboarding_completed: true });
});

test('invalid values are rejected instead of silently cleared', async () => {
  for (const body of [
    { squat_1rm: 'abc' },
    { squat_1rm: '100kg' },
    { weight_kg: -1 },
    { height_cm: 9999 },
    { bench_1rm: true },
    { display_name: { nested: 1 } },
    { display_name: 'x'.repeat(101) },
    { onboarding_completed: 'yes' },
    { id: 'other' },
    {},
    [],
    null,
    'malformed',
  ]) {
    const result = await run({ cookieUser: 'cookie-owner', body });
    assert.equal(result.status, 400, JSON.stringify(body));
    assert.equal(result.update, undefined);
  }
});

test('database errors are neither returned nor logged', async () => {
  const result = await run({
    cookieUser: 'cookie-owner',
    body: { display_name: 'SECRET' },
    dbError: { message: 'SECRET' },
  });
  assert.equal(result.status, 500);
  assert.ok(!JSON.stringify(result.data).includes('SECRET'));
  assert.ok(!result.logs.join().includes('SECRET'));
});
