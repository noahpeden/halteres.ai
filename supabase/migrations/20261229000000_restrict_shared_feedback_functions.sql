-- Generation now reads only the requester's own ratings, so these aggregate
-- functions no longer need to be callable by app users.
REVOKE EXECUTE ON FUNCTION public.match_feedback_workouts(vector, public.feedback_rating, double precision, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_feedback_aggregation(uuid, text) FROM PUBLIC, anon, authenticated;
