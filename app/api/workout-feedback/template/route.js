import { createClient } from '@supabase/supabase-js';
import OpenAI from 'openai';
import { corsHeaders, createMobileCompatibleClient } from '@/utils/supabase/mobile';

// Service role client for embedding operations
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// Handle OPTIONS for CORS preflight
export async function OPTIONS() {
  return new Response(null, {
    status: 200,
    headers: corsHeaders(),
  });
}

/**
 * Generate embedding for feedback text
 */
async function generateFeedbackEmbedding(workoutBody, notes, context) {
  try {
    // Combine workout content + feedback notes + context for embedding
    const textToEmbed = [
      workoutBody || '',
      notes || '',
      context?.workout_type ? `Workout type: ${context.workout_type}` : '',
      context?.methodology ? `Methodology: ${context.methodology}` : '',
      context?.difficulty ? `Difficulty: ${context.difficulty}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    if (!textToEmbed.trim()) {
      return null;
    }

    const response = await openai.embeddings.create({
      model: 'text-embedding-3-small',
      input: textToEmbed,
      encoding_format: 'float',
    });

    const embedding = response.data[0].embedding;

    if (!Array.isArray(embedding) || !embedding.length || !embedding.every(Number.isFinite)) {
      return null;
    }

    // Ensure 1536 dimensions
    if (embedding.length > 1536) {
      return embedding.slice(0, 1536);
    } else if (embedding.length < 1536) {
      return [...embedding, ...Array(1536 - embedding.length).fill(0)];
    }

    return embedding;
  } catch {
    console.error('Error generating feedback embedding');
    return null;
  }
}

// The feedback_rating enum contains exactly these two values. HEAD avoids
// transferring feedback rows and the API row limit does not cap exact counts.
async function getStats(workoutId) {
  async function countRating(rating) {
    const { count, error } = await supabaseAdmin
      .from('workout_template_feedback')
      .select('rating', { count: 'exact', head: true })
      .eq('workout_id', workoutId)
      .eq('rating', rating);
    if (error || !Number.isSafeInteger(count) || count < 0) throw new Error('Count unavailable');
    return count;
  }

  const [thumbs_up, thumbs_down] = await Promise.all([
    countRating('thumbs_up'),
    countRating('thumbs_down'),
  ]);
  return { thumbs_up, thumbs_down, total: thumbs_up + thumbs_down };
}

/**
 * POST - Create or update template feedback
 */
export async function POST(request) {
  try {
    const supabase = await createMobileCompatibleClient(request);
    const body = await request.json();

    const { workoutId, rating, notes, gymId } = body;

    if (!workoutId || !rating) {
      return Response.json(
        { error: 'Missing workoutId or rating' },
        { status: 400, headers: corsHeaders() }
      );
    }

    if (!['thumbs_up', 'thumbs_down'].includes(rating)) {
      return Response.json(
        { error: 'Invalid rating. Must be thumbs_up or thumbs_down' },
        { status: 400, headers: corsHeaders() }
      );
    }

    // Get authenticated user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401, headers: corsHeaders() });
    }

    // Fetch workout details for context and embedding
    const { data: workout, error: workoutError } = await supabase
      .from('program_workouts')
      .select(
        `
        id,
        title,
        body,
        tags,
        difficulty,
        program:programs (
          id,
          training_methodology,
          focus_area
        )
      `
      )
      .eq('id', workoutId)
      .maybeSingle();

    if (workoutError) throw new Error('Workout lookup failed');
    if (!workout) {
      return Response.json({ error: 'Workout not found' }, { status: 404, headers: corsHeaders() });
    }

    // Build feedback context
    const feedbackContext = {
      workout_type: workout.tags?.workout_type || null,
      methodology: workout.program?.training_methodology || null,
      difficulty: workout.difficulty || null,
      focus_area: workout.program?.focus_area || null,
    };

    const embedding = await generateFeedbackEmbedding(workout.body, notes, feedbackContext);

    // Upsert feedback (insert or update if exists)
    const { data: feedback, error: upsertError } = await supabaseAdmin
      .from('workout_template_feedback')
      .upsert(
        {
          workout_id: workoutId,
          user_id: user.id,
          gym_id: gymId || null,
          rating,
          notes: notes || null,
          feedback_context: feedbackContext,
          embedding,
        },
        {
          onConflict: 'workout_id,user_id',
        }
      )
      .select()
      .single();

    if (upsertError) {
      console.error('Error upserting feedback');
      return Response.json(
        { error: 'Failed to save feedback' },
        { status: 500, headers: corsHeaders() }
      );
    }

    // The upsert has committed. Keep the object shape for older clients
    // that read stats.total directly, without inventing zero counts.
    let stats;
    try {
      stats = await getStats(workoutId);
    } catch {
      console.error('Saved feedback counts unavailable');
      stats = { thumbs_up: null, thumbs_down: null, total: null };
    }
    return Response.json({ success: true, feedback, stats }, { headers: corsHeaders() });
  } catch {
    console.error('Template feedback error');
    return Response.json(
      { error: 'Failed to process feedback' },
      { status: 500, headers: corsHeaders() }
    );
  }
}

/**
 * GET - Get feedback for a workout
 */
export async function GET(request) {
  try {
    const supabase = await createMobileCompatibleClient(request);
    const { searchParams } = new URL(request.url);
    const workoutId = searchParams.get('workoutId');

    if (!workoutId) {
      return Response.json({ error: 'Missing workoutId' }, { status: 400, headers: corsHeaders() });
    }

    // Get authenticated user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError && authError.name !== 'AuthSessionMissingError') {
      throw new Error('Unable to verify session');
    }

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401, headers: corsHeaders() });
    }

    // Get the user's own feedback for this workout
    const { data: ownFeedback, error: feedbackError } = await supabase
      .from('workout_template_feedback')
      .select('*')
      .eq('workout_id', workoutId)
      .eq('user_id', user.id)
      .maybeSingle();
    if (feedbackError) throw new Error('Personal feedback unavailable');

    const stats = await getStats(workoutId);

    return Response.json(
      {
        userFeedback: ownFeedback ?? null,
        stats,
      },
      { headers: corsHeaders() }
    );
  } catch {
    console.error('Error fetching template feedback');
    return Response.json(
      { error: 'Failed to fetch feedback' },
      { status: 500, headers: corsHeaders() }
    );
  }
}

/**
 * DELETE - Remove user's feedback
 */
export async function DELETE(request) {
  try {
    const supabase = await createMobileCompatibleClient(request);
    const { searchParams } = new URL(request.url);
    const workoutId = searchParams.get('workoutId');

    if (!workoutId) {
      return Response.json({ error: 'Missing workoutId' }, { status: 400, headers: corsHeaders() });
    }

    // Get authenticated user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401, headers: corsHeaders() });
    }

    // Delete user's feedback
    const { error: deleteError } = await supabase
      .from('workout_template_feedback')
      .delete()
      .eq('workout_id', workoutId)
      .eq('user_id', user.id);

    if (deleteError) {
      console.error('Error deleting feedback');
      return Response.json(
        { error: 'Failed to delete feedback' },
        { status: 500, headers: corsHeaders() }
      );
    }

    return Response.json({ success: true }, { headers: corsHeaders() });
  } catch {
    console.error('Error deleting template feedback');
    return Response.json(
      { error: 'Failed to delete feedback' },
      { status: 500, headers: corsHeaders() }
    );
  }
}
