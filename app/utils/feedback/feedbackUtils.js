/**
 * Feedback context for program generation.
 *
 * Only the requesting user's own ratings are used. Ratings, notes and workouts
 * from other people must never reach a prompt, and written notes are left out
 * even for the user's own ratings.
 */

const MAX_WORKOUTS_PER_RATING = 5;
const MAX_BODY_LENGTH = 600;

const EMPTY_CONTEXT = {
  feedbackPatternsContent: '',
  ragFeedbackWorkoutsContent: '',
  hasFeedbackContext: false,
};

function formatWorkouts(workouts) {
  return workouts
    .slice(0, MAX_WORKOUTS_PER_RATING)
    .map((workout, index) => {
      const body = workout.body || '';
      const preview =
        body.length > MAX_BODY_LENGTH ? `${body.substring(0, MAX_BODY_LENGTH)}...` : body;
      return `
Reference ${index + 1}: ${workout.title || 'Workout'}
${preview}
---`;
    })
    .join('\n');
}

export async function getFeedbackContextForGeneration(supabase, { userId }) {
  if (!userId) return EMPTY_CONTEXT;

  const { data, error } = await supabase
    .from('workout_template_feedback')
    .select('rating, workout:program_workouts (title, body)')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(40);
  if (error || !data?.length) return EMPTY_CONTEXT;

  const rated = (rating) =>
    data.filter((row) => row.rating === rating && row.workout).map((row) => row.workout);
  const liked = rated('thumbs_up');
  const disliked = rated('thumbs_down');

  const ragFeedbackWorkoutsContent = liked.length
    ? `
<highly_rated_reference_workouts>
The athlete rated these past workouts positively. Draw inspiration from their structure and approach:
${formatWorkouts(liked)}
</highly_rated_reference_workouts>`
    : '';
  const feedbackPatternsContent = disliked.length
    ? `
<historical_feedback_patterns>
The athlete rated these past workouts negatively. Avoid repeating their structure:
${formatWorkouts(disliked)}
</historical_feedback_patterns>`
    : '';

  return {
    feedbackPatternsContent,
    ragFeedbackWorkoutsContent,
    hasFeedbackContext: Boolean(feedbackPatternsContent || ragFeedbackWorkoutsContent),
  };
}
