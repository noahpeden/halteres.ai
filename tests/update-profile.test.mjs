import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SourceTextModule, SyntheticModule } from 'node:vm';

async function run(authorization, cookie = false) {
  const calls = [];
  const query = {
    update(data) { calls.push(['update', data]); return this; },
    eq(field, id) { calls.push(['eq', field, id]); return this; },
    select() { return this; },
    async single() { return { data: { id: 'synthetic' }, error: null }; },
  };
  const client = (kind) => ({
    auth: { async getUser(token) {
      calls.push(['auth', kind, token]);
      const id = kind === 'cookie' ? (cookie ? 'cookie-owner' : null) : (token === 'valid' ? 'mobile-owner' : null);
      return { data: { user: id ? { id } : null }, error: null };
    } },
    from(table) { calls.push(['from', table]); return query; },
  });
  const mocks = {
    '@supabase/ssr': { createServerClient: () => client('cookie') },
    'next/headers': { cookies: async () => ({}) },
    'next/server': { NextResponse: { json: (body, init) => Response.json(body, init) } },
    '@/utils/supabase/mobile': { createMobileCompatibleClient: async (request) => {
      calls.push(['helper', request.headers.get('Authorization')]); return client('bearer');
    } },
  };
  const source = readFileSync(new URL('../app/api/athlete/update-profile/route.js', import.meta.url), 'utf8');
  const route = new SourceTextModule(source);
  await route.link((specifier) => {
    const values = mocks[specifier];
    if (!values) throw new Error(`Unexpected import: ${specifier}`);
    return new SyntheticModule(Object.keys(values), function () {
      for (const [name, value] of Object.entries(values)) this.setExport(name, value);
    });
  });
  await route.evaluate();
  const headers = { 'Content-Type': 'application/json' };
  if (authorization !== null) headers.Authorization = authorization;
  const response = await route.namespace.POST(new Request('https://example.invalid', {
    method: 'POST', headers, body: JSON.stringify({ display_name: 'Synthetic', id: 'other', onboarding_completed: true }),
  }));
  return { status: response.status, body: await response.json(), calls };
}

test('reject missing, malformed and invalid credentials without updating', async () => {
  for (const [auth, cookie] of [[null, false], ['Basic x', true], ['Bearer ', true], ['Bearer invalid', true]]) {
    const result = await run(auth, cookie);
    assert.equal(result.status, 401);
    assert.equal(result.calls.some((call) => call[0] === 'update'), false);
  }
});
test('valid Bearer scopes the update to the verified user', async () => {
  const result = await run('Bearer valid', true);
  assert.equal(result.status, 200);
  assert.ok(result.calls.some((call) => call[0] === 'helper' && call[1] === 'Bearer valid'));
  assert.ok(result.calls.some((call) => call[0] === 'auth' && call[1] === 'bearer' && call[2] === 'valid'));
  assert.ok(result.calls.some((call) => call[0] === 'eq' && call[1] === 'id' && call[2] === 'mobile-owner'));
  const update = result.calls.find((call) => call[0] === 'update')[1];
  assert.equal(update.display_name, 'Synthetic');
  assert.equal(update.id, undefined);
});
test('cookie authentication remains available when Authorization is absent', async () => {
  const result = await run(null, true);
  assert.equal(result.status, 200);
  assert.ok(result.calls.some((call) => call[0] === 'auth' && call[1] === 'cookie' && call[2] === undefined));
  assert.ok(result.calls.some((call) => call[0] === 'eq' && call[1] === 'id' && call[2] === 'cookie-owner'));
  assert.equal(result.calls.some((call) => call[0] === 'helper'), false);
});
