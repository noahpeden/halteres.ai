import { NextResponse } from 'next/server';
import { createMobileCompatibleClient } from '@/utils/supabase/mobile';

// Upper bounds only reject typos and malformed input, not strong athletes.
const NUMERIC_LIMITS = {
  squat_1rm: 1000,
  deadlift_1rm: 1000,
  bench_1rm: 1000,
  weight_kg: 700,
  height_cm: 300,
};
const TEXT_LIMITS = { display_name: 100, mile_time: 20 };

function parseProfileUpdate(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const update = {};

  for (const [field, max] of Object.entries(NUMERIC_LIMITS)) {
    const value = body[field];
    if (value === undefined || value === '') continue;
    if (value === null) {
      update[field] = null;
      continue;
    }
    if (typeof value !== 'number' && typeof value !== 'string') return null;
    if (typeof value === 'string' && !value.trim()) continue;
    const number = Number(value);
    if (!Number.isFinite(number) || number <= 0 || number > max) return null;
    update[field] = number;
  }

  for (const [field, max] of Object.entries(TEXT_LIMITS)) {
    const value = body[field];
    if (value === undefined || value === '') continue;
    if (value !== null && (typeof value !== 'string' || value.trim().length > max)) return null;
    update[field] = value?.trim() || null;
  }

  if (body.onboarding_completed !== undefined) {
    if (typeof body.onboarding_completed !== 'boolean') return null;
    update.onboarding_completed = body.onboarding_completed;
  }

  return Object.keys(update).length ? update : null;
}

function failure(error, status) {
  return NextResponse.json({ success: false, error }, { status });
}

export async function POST(request) {
  try {
    // A malformed Authorization header must not fall back to cookie auth.
    const authorization = request.headers.get('Authorization');
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7).trim() : undefined;
    if (authorization !== null && !token) return failure('Not authenticated', 401);

    const supabase = await createMobileCompatibleClient(request);
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser(token);
    if (userError || !user) return failure('Not authenticated', 401);

    const update = parseProfileUpdate(await request.json().catch(() => null));
    if (!update) return failure('Check the values you entered and try again', 400);

    const { data, error } = await supabase
      .from('profiles')
      .update({ ...update, updated_at: new Date().toISOString() })
      .eq('id', user.id)
      .select('id')
      .single();
    if (error || !data) throw new Error('Update failed');

    return NextResponse.json({ success: true });
  } catch {
    // Database errors can echo profile values, so do not log them.
    console.error('Update profile failed');
    return failure('Failed to update profile', 500);
  }
}
