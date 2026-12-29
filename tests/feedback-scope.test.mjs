import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadModule } from './helpers.mjs';

test('generation context uses only the requester’s own ratings and no notes', async () => {
  const { getFeedbackContextForGeneration } = await loadModule('utils/feedback/feedbackUtils.js');
  const calls = [];
  const client = {
    from(table) {
      calls.push(['from', table]);
      return this;
    },
    select(fields) {
      calls.push(['select', fields]);
      return this;
    },
    eq(field, value) {
      calls.push(['eq', field, value]);
      return this;
    },
    order() {
      return this;
    },
    limit: async () => ({
      data: [
        { rating: 'thumbs_up', notes: 'PRIVATE', workout: { title: 'Liked', body: 'Row' } },
        { rating: 'thumbs_down', notes: 'PRIVATE', workout: { title: 'Disliked', body: 'Run' } },
        { rating: 'thumbs_up', workout: null },
      ],
    }),
  };
  const context = await getFeedbackContextForGeneration(client, { userId: 'self' });
  assert.deepEqual(calls, [
    ['from', 'workout_template_feedback'],
    ['select', 'rating, workout:program_workouts (title, body)'],
    ['eq', 'user_id', 'self'],
  ]);
  assert.match(context.ragFeedbackWorkoutsContent, /Liked/);
  assert.match(context.feedbackPatternsContent, /Disliked/);
  assert.ok(!JSON.stringify(context).includes('PRIVATE'));

  calls.length = 0;
  const anonymous = await getFeedbackContextForGeneration(client, {});
  assert.equal(anonymous.hasFeedbackContext, false);
  assert.deepEqual(calls, []);
});

async function reviewResult(userId, { gymId = 'gym', membership = [] } = {}) {
  let saved;
  const filters = {};
  const admin = {
    from(table) {
      return {
        select() {
          return this;
        },
        eq(field, value) {
          if (table === 'gym_memberships') filters[field] = value;
          return this;
        },
        in(field, value) {
          filters[field] = [...value];
          return this;
        },
        limit: async () => ({ data: membership }),
        single: async () => ({ data: { id: 'result', user_id: 'athlete', gym_id: gymId } }),
        upsert(row) {
          saved = row;
          return { select: () => ({ single: async () => ({ data: { id: 'feedback' } }) }) };
        },
      };
    },
  };
  class Provider {
    embeddings = { create: async () => ({ data: [{ embedding: [1] }] }) };
  }
  const { POST } = await loadModule('api/workout-feedback/result/route.js', {
    '@supabase/supabase-js': { createClient: () => admin },
    openai: { default: Provider },
    '@/utils/supabase/mobile': {
      corsHeaders: () => ({}),
      createMobileCompatibleClient: async () => ({
        auth: { getUser: async () => ({ data: { user: { id: userId } } }) },
      }),
    },
  });
  const response = await POST({
    json: async () => ({
      workoutResultId: 'result',
      rating: 'thumbs_up',
      notes: 'Synthetic',
      gymId: 'attacker-gym',
      feedbackType: 'coach_to_athlete',
    }),
  });
  return { status: response.status, saved, filters };
}

test('strangers cannot post feedback on someone else’s result', async () => {
  for (const options of [{}, { gymId: null }]) {
    const { status, saved } = await reviewResult('stranger', options);
    assert.equal(status, 404);
    assert.equal(saved, undefined);
  }
});

test('coaches of the result’s gym and the athlete can post feedback', async () => {
  const coach = await reviewResult('coach', { membership: [{ role: 'coach' }] });
  assert.equal(coach.status, 200);
  assert.equal(coach.saved.feedback_type, 'coach_to_athlete');
  assert.equal(coach.saved.gym_id, 'gym');
  assert.deepEqual(coach.filters, {
    gym_id: 'gym',
    user_id: 'coach',
    status: 'active',
    role: ['owner', 'coach'],
  });
  const self = await reviewResult('athlete');
  assert.equal(self.status, 200);
  assert.equal(self.saved.feedback_type, 'self_assessment');
});
