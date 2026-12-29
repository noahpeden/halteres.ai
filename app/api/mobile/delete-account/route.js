import { createClient } from '@supabase/supabase-js';
import { stripe } from '@/utils/stripe';
import { createMobileCompatibleClient } from '@/utils/supabase/mobile';

export async function POST(request) {
  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) {
    return Response.json({ error: 'Sign in required' }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  if (body?.confirmation !== 'DELETE') {
    return Response.json({ error: 'Confirm account deletion' }, { status: 400 });
  }
  try {
    const client = await createMobileCompatibleClient(request);
    const {
      data: { user },
      error: authError,
    } = await client.auth.getUser(authorization.slice(7));
    if (authError || !user) {
      return Response.json({ error: 'Sign in required' }, { status: 401 });
    }
    const admin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      {
        auth: { persistSession: false, autoRefreshToken: false },
      }
    );
    const { data: profile, error: profileError } = await admin
      .from('profiles')
      .select('stripe_subscription_id, stripe_customer_id')
      .eq('id', user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    if (profile?.stripe_subscription_id) {
      const subscription = await stripe.subscriptions.retrieve(profile.stripe_subscription_id);
      if (!profile.stripe_customer_id || subscription.customer !== profile.stripe_customer_id) {
        return Response.json({ error: 'Unable to verify subscription' }, { status: 409 });
      }
      if (!['canceled', 'incomplete_expired'].includes(subscription.status)) {
        await stripe.subscriptions.cancel(subscription.id);
      }
    }
    // Only the service role may execute this function. The id comes from the verified session.
    const { error: cleanupError } = await admin.rpc('delete_user_data', {
      p_user_id: user.id,
    });
    if (cleanupError) throw cleanupError;
    const { error: deletionError } = await admin.auth.admin.deleteUser(user.id);
    if (deletionError) throw deletionError;
    return Response.json({ deleted: true });
  } catch {
    return Response.json(
      { error: 'Account deletion could not be completed. Please retry.' },
      { status: 500 }
    );
  }
}
