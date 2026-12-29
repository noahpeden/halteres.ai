import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SourceTextModule, SyntheticModule } from 'node:vm';

async function run({
  token = 'valid',
  confirmation = 'DELETE',
  cleanupError = null,
  deletionError = null,
  profile = null,
  subscription = null,
  cancelError = null,
} = {}) {
  const calls = [];
  const profileQuery = {
    select: () => profileQuery,
    eq: () => profileQuery,
    maybeSingle: async () => ({ data: profile }),
  };
  const admin = {
    from: () => profileQuery,
    rpc: async (name, args) => {
      calls.push([name, args.p_user_id]);
      return { error: cleanupError };
    },
    auth: {
      admin: {
        deleteUser: async (id) => {
          calls.push(['delete', id]);
          return { error: deletionError };
        },
      },
    },
  };
  const client = {
    auth: {
      getUser: async (value) => ({
        data: { user: value === 'valid' ? { id: 'owner' } : null },
      }),
    },
    // The live function is executable by the service role only.
    rpc: async () => ({ error: { code: '42501' } }),
  };
  const mocks = {
    createClient: () => admin,
    createMobileCompatibleClient: async () => client,
    stripe: {
      subscriptions: {
        retrieve: async (id) => {
          calls.push(['retrieve', id]);
          return subscription;
        },
        cancel: async (id) => {
          calls.push(['cancel', id]);
          if (cancelError) throw new Error('cancel failed');
        },
      },
    },
  };
  const route = new SourceTextModule(
    readFileSync(
      new URL('../app/api/mobile/delete-account/route.js', import.meta.url),
      'utf8',
    ),
  );
  await route.link(
    () =>
      new SyntheticModule(Object.keys(mocks), function () {
        for (const [key, value] of Object.entries(mocks))
          this.setExport(key, value);
      }),
  );
  await route.evaluate();
  const response = await route.namespace.POST(
    new Request('https://example.invalid', {
      method: 'POST',
      headers: token ? { Authorization: 'Bearer ' + token } : {},
      body: JSON.stringify({ confirmation, userId: 'other' }),
    }),
  );
  return { calls, status: response.status, body: await response.json() };
}
test('Never delete on missing authentication, invalid session or missing confirmation', async () => {
  for (const input of [
    { token: '' },
    { token: 'invalid' },
    { confirmation: 'no' },
  ]) {
    const response = await run(input);
    assert.deepEqual(response.calls, []);
    assert.ok([400, 401].includes(response.status));
  }
});
test('Use the authenticated account only', async () => {
  const response = await run();
  assert.deepEqual(response.calls, [
    ['delete_user_data', 'owner'],
    ['delete', 'owner'],
  ]);
  assert.equal(response.body.deleted, true);
});
test('Never report deletion if cleanup or auth removal fails', async () => {
  const failedCleanup = await run({ cleanupError: true });
  assert.equal(failedCleanup.calls.length, 1);
  assert.equal(failedCleanup.status, 500);
  assert.equal((await run({ deletionError: true })).status, 500);
});
const paidProfile = {
  stripe_subscription_id: 'sub_test',
  stripe_customer_id: 'cus_owner',
};
test('Refuse a subscription belonging to another customer', async () => {
  const r = await run({
    profile: paidProfile,
    subscription: { id: 'sub_test', customer: 'cus_other', status: 'active' },
  });
  assert.equal(r.status, 409);
  assert.deepEqual(r.calls, [['retrieve', 'sub_test']]);
});
test('Cancel a verified active subscription before account cleanup', async () => {
  const r = await run({
    profile: paidProfile,
    subscription: { id: 'sub_test', customer: 'cus_owner', status: 'active' },
  });
  assert.equal(r.status, 200);
  assert.deepEqual(r.calls, [
    ['retrieve', 'sub_test'],
    ['cancel', 'sub_test'],
    ['delete_user_data', 'owner'],
    ['delete', 'owner'],
  ]);
});
test('Do not delete the account if cancellation fails', async () => {
  const r = await run({
    profile: paidProfile,
    subscription: { id: 'sub_test', customer: 'cus_owner', status: 'active' },
    cancelError: true,
  });
  assert.equal(r.status, 500);
  assert.deepEqual(r.calls, [
    ['retrieve', 'sub_test'],
    ['cancel', 'sub_test'],
  ]);
});
test('Skip cancellation for already ended subscriptions', async () => {
  for (const status of ['canceled', 'incomplete_expired']) {
    const r = await run({
      profile: paidProfile,
      subscription: { id: 'sub_test', customer: 'cus_owner', status },
    });
    assert.equal(r.status, 200);
    assert.deepEqual(r.calls, [
      ['retrieve', 'sub_test'],
      ['delete_user_data', 'owner'],
      ['delete', 'owner'],
    ]);
  }
});
