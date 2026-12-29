import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { inspect } from 'node:util';
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm';

// Run the actual handlers with no network, host environment or live SDKs.
async function loadRoute(path, imports, logs = []) {
  const capture = (...args) => logs.push(inspect(args, { depth: null }));
  const context = createContext({
    URL,
    Response,
    process: { env: {} },
    console: { log: capture, error: capture, warn: capture, info: capture, debug: capture },
  });
  const source = readFileSync(new URL(`../app/api/${path}/route.js`, import.meta.url), 'utf8');
  const route = new SourceTextModule(source, { context });
  await route.link((name) => {
    const exports = imports[name];
    assert.ok(exports, `Unexpected import: ${name}`);
    return new SyntheticModule(
      Object.keys(exports),
      function () {
        for (const [key, value] of Object.entries(exports)) this.setExport(key, value);
      },
      { context }
    );
  });
  await route.evaluate();
  return route.namespace;
}

const input = {
  searchQuery: 'SYNTH_QUERY',
  goal: 'SYNTH_GOAL',
  difficulty: 'SYNTH_LEVEL',
  focusArea: 'SYNTH_FOCUS',
};
const composed = Object.values(input).join(' ');

for (const scenario of [
  'success',
  'anonymous',
  'empty',
  'setup',
  'parse',
  'provider',
  'bad length',
  'nonfinite',
  'no vector',
  'rpc throws',
  'rpc returns error',
]) {
  test(`search protects inputs: ${scenario}`, async () => {
    const logs = [];
    const failure = new Error(composed);
    const vector = Array(1536).fill(0);
    let embedded;
    let rpcCall;
    class MockOpenAI {
      embeddings = {
        create: async ({ input }) => {
          embedded = input;
          if (scenario === 'provider') throw failure;
          if (scenario === 'bad length') return { data: [{ embedding: { length: composed } }] };
          if (scenario === 'nonfinite') return { data: [{ embedding: [NaN] }] };
          if (scenario === 'no vector') return { data: [] };
          return { data: [{ embedding: vector }] };
        },
      };
    }
    const rpc = async (name, args) => {
      rpcCall = { name, args };
      if (scenario === 'rpc throws') throw failure;
      if (scenario === 'rpc returns error') return { error: { message: composed, details: input } };
      if (scenario === 'empty') return { data: [] };
      return { data: [{ id: 1, title: 'Synthetic workout', body: 'Example', similarity: 0.8 }] };
    };
    const { POST } = await loadRoute(
      'search-workouts',
      {
        'next/server': { NextResponse: Response },
        openai: { default: MockOpenAI },
        '@/utils/supabase/mobile': {
          createMobileCompatibleClient: async () => {
            if (scenario === 'setup') throw failure;
            const user = scenario === 'anonymous' ? null : { id: 'self' };
            return { rpc, auth: { getUser: async () => ({ data: { user } }) } };
          },
        },
      },
      logs
    );
    const response = await POST({
      async json() {
        if (scenario === 'parse') throw failure;
        return input;
      },
    });
    const text = await response.text();
    for (const marker of Object.values(input)) {
      assert.ok(!logs.join('\n').includes(marker));
      assert.ok(!text.includes(marker));
    }
    if (scenario === 'success') {
      assert.equal(embedded, composed);
      assert.equal(rpcCall.name, 'match_workouts_embedding');
      assert.deepEqual(rpcCall.args.query_embedding, vector);
      assert.equal(response.status, 200);
      assert.equal(JSON.parse(text).workouts[0].title, 'Synthetic workout');
      assert.deepEqual(JSON.parse(text).workouts[0].tags, []);
      assert.equal(JSON.parse(text).workouts[0].difficulty, 'intermediate');
    } else if (scenario === 'anonymous') {
      assert.equal(response.status, 401);
      assert.equal(embedded, undefined);
      assert.equal(rpcCall, undefined);
    } else if (scenario === 'empty') {
      assert.equal(response.status, 200);
      assert.deepEqual(JSON.parse(text), { workouts: [] });
    } else {
      if (!scenario.startsWith('rpc')) assert.equal(rpcCall, undefined);
      assert.equal(response.status, 500);
      assert.deepEqual(JSON.parse(text), { error: 'Failed to search for workouts' });
    }
  });
}

const own = {
  workout_id: 'session',
  user_id: 'self',
  rating: 'thumbs_up',
  notes: 'SYNTH_EDITABLE',
};
const other = { ...own, user_id: 'other', rating: 'thumbs_down', notes: 'SYNTH_OTHER_PRIVATE' };
const counts = { thumbs_up: 1, thumbs_down: 1, total: 2 };
const unavailable = { thumbs_up: null, thumbs_down: null, total: null };

async function feedback(method, scenario) {
  const logs = [];
  const failure = new Error(other.notes);
  const rows = scenario === 'empty' ? [] : [other, own, { ...other, workout_id: 'different' }];
  if (scenario === 'capped') {
    for (let i = 0; i < 1200; i++) rows.push({ ...other, user_id: String(i) });
  }
  const user = scenario === 'anonymous' ? null : { id: scenario === 'missing' ? 'third' : 'self' };
  const filters = {};
  const queries = [];
  let saved;
  const client = {
    auth: {
      getUser: async () => ({
        data: { user },
        error: !user ? { name: 'AuthSessionMissingError' } : scenario === 'auth' ? failure : null,
      }),
    },
    from(table) {
      return {
        select() {
          return this;
        },
        eq(field, value) {
          filters[field] = value;
          return this;
        },
        async maybeSingle() {
          if (table === 'program_workouts') {
            if (scenario === 'lookup') return { error: failure };
            return { data: scenario === 'not found' ? null : { id: 'session', body: 'Synthetic' } };
          }
          if (scenario === 'personal') return { error: failure };
          return {
            data:
              rows.find((row) => Object.entries(filters).every(([k, v]) => row[k] === v)) ?? null,
          };
        },
      };
    },
  };
  const admin = {
    from(table) {
      return {
        upsert(row) {
          saved = row;
          return {
            select: () => ({
              single: async () => (scenario === 'write' ? { error: failure } : { data: own }),
            }),
          };
        },
        select(fields, options) {
          const where = {};
          queries.push({ table, fields, ...options, where });
          return {
            eq(field, value) {
              where[field] = value;
              return this;
            },
            // biome-ignore lint/suspicious/noThenProperty: Supabase query builders are thenable.
            then(resolve, reject) {
              if (where.rating === 'thumbs_down') {
                if (scenario === 'throws') return reject(failure);
                if (scenario === 'db') return resolve({ error: failure, count: 0 });
                if (scenario === 'no count') return resolve({ count: null });
              }
              const matches = rows.filter((row) =>
                Object.entries(where).every(([k, v]) => row[k] === v)
              );
              // Even an over-returning adapter must not leak notes or drive totals from page length.
              resolve({ data: matches.slice(0, 1000), count: matches.length });
            },
          };
        },
      };
    },
  };
  class Provider {
    embeddings = {
      create: async () => {
        if (scenario === 'provider') throw failure;
        return { data: [{ embedding: scenario === 'malformed' ? { length: other.notes } : [1] }] };
      },
    };
  }
  const route = await loadRoute(
    'workout-feedback/template',
    {
      '@supabase/supabase-js': { createClient: () => admin },
      openai: { default: Provider },
      '@/utils/supabase/mobile': {
        corsHeaders: () => ({}),
        createMobileCompatibleClient: async () => client,
      },
    },
    logs
  );
  const response = await route[method]({
    url: 'https://synthetic.invalid/?workoutId=session',
    json: async () => ({
      workoutId: 'session',
      rating: own.rating,
      notes: own.notes,
      user_id: 'other',
    }),
  });
  const text = await response.text();
  assert.ok(!text.includes(other.notes));
  assert.ok(!logs.join('\n').includes(other.notes));
  assert.ok(!logs.join('\n').includes(own.notes));
  if (method === 'GET' && scenario !== 'auth') {
    assert.deepEqual(filters, user ? { workout_id: 'session', user_id: user.id } : {});
  }
  if (queries.length) {
    assert.deepEqual(
      queries,
      ['thumbs_up', 'thumbs_down'].map((rating) => ({
        table: 'workout_template_feedback',
        fields: 'rating',
        head: true,
        count: 'exact',
        where: { workout_id: 'session', rating },
      }))
    );
  }
  return { status: response.status, data: JSON.parse(text), saved, queries };
}

for (const scenario of [
  'self',
  'missing',
  'anonymous',
  'empty',
  'capped',
  'personal',
  'auth',
  'db',
  'no count',
  'throws',
]) {
  test(`template GET: ${scenario}`, async () => {
    const { status, data, queries } = await feedback('GET', scenario);
    if (['personal', 'auth', 'db', 'no count', 'throws'].includes(scenario)) {
      assert.equal(status, 500);
      assert.deepEqual(data, { error: 'Failed to fetch feedback' });
      return;
    }
    if (scenario === 'anonymous') {
      assert.equal(status, 401);
      assert.equal(queries.length, 0);
      assert.deepEqual(Object.keys(data), ['error']);
      return;
    }
    assert.equal(status, 200);
    assert.equal(queries.length, 2);
    assert.deepEqual(data, {
      userFeedback: ['self', 'capped'].includes(scenario) ? own : null,
      stats:
        scenario === 'empty'
          ? { thumbs_up: 0, thumbs_down: 0, total: 0 }
          : scenario === 'capped'
            ? { thumbs_up: 1, thumbs_down: 1201, total: 1202 }
            : counts,
    });
  });
}

for (const scenario of [
  'self',
  'capped',
  'db',
  'throws',
  'no count',
  'provider',
  'malformed',
  'write',
  'anonymous',
  'lookup',
  'not found',
]) {
  test(`template POST: ${scenario}`, async () => {
    const { status, data, saved, queries } = await feedback('POST', scenario);
    const expected = { anonymous: 401, lookup: 500, 'not found': 404, write: 500 }[scenario];
    if (expected) {
      assert.equal(status, expected);
      assert.equal(queries.length, 0);
      if (scenario !== 'write') assert.equal(saved, undefined);
      assert.deepEqual(Object.keys(data), ['error']);
      return;
    }
    assert.equal(status, 200);
    assert.equal(saved.user_id, 'self');
    assert.equal(saved.notes, own.notes);
    assert.equal(queries.length, 2);
    if (['malformed', 'provider'].includes(scenario)) assert.equal(saved.embedding, null);
    else assert.equal(saved.embedding.length, 1536);
    assert.deepEqual(data, {
      success: true,
      feedback: own,
      stats: ['db', 'throws', 'no count'].includes(scenario)
        ? unavailable
        : scenario === 'capped'
          ? { thumbs_up: 1, thumbs_down: 1201, total: 1202 }
          : counts,
    });
  });
}
