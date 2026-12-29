import { NextResponse } from 'next/server';
import OpenAI from 'openai';
import { createMobileCompatibleClient } from '@/utils/supabase/mobile';

async function generateSearchEmbedding(searchText) {
  const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });

  const response = await openai.embeddings.create({
    model: 'text-embedding-3-small',
    input: searchText,
    encoding_format: 'float',
  });

  const embedding = response.data[0].embedding;

  if (!Array.isArray(embedding) || !embedding.length || !embedding.every(Number.isFinite)) {
    throw new Error('Invalid embedding');
  }

  // Ensure the embedding is exactly 1536 dimensions
  if (embedding.length > 1536) {
    return embedding.slice(0, 1536); // Take only the first 1536 dimensions
  } else if (embedding.length < 1536) {
    return [...embedding, ...Array(1536 - embedding.length).fill(0)]; // Pad with zeros
  }

  return embedding;
}

export async function POST(request) {
  try {
    const supabaseClient = await createMobileCompatibleClient(request);
    const {
      data: { user },
      error: authError,
    } = await supabaseClient.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const { goal, difficulty, focusArea, searchQuery } = await request.json();

    // Generate embedding for the search query
    const queryTextForEmbeddings = searchQuery
      ? `${searchQuery} ${goal || ''} ${difficulty || ''} ${focusArea || ''}`.trim()
      : `${goal || ''} ${difficulty || ''} ${focusArea || ''}`.trim();

    const queryEmbedding = await generateSearchEmbedding(queryTextForEmbeddings);

    // Search for similar workouts using the new function
    const searchResponse = await supabaseClient.rpc('match_workouts_embedding', {
      query_embedding: queryEmbedding,
      match_threshold: 0.3,
      match_count: 10,
    });

    if (searchResponse.error) throw new Error('Search unavailable');

    const workouts = searchResponse.data.map((workout) => ({
      id: workout.id,
      title: workout.title || 'Untitled Workout',
      body: workout.body || '',
      tags: workout.tags || [],
      difficulty: workout.difficulty || 'intermediate',
      similarity: workout.similarity,
      source: 'New Embedding Search',
    }));

    return NextResponse.json({ workouts });
  } catch {
    // Provider and database errors can contain the original search text.
    console.error('Workout search failed');
    return NextResponse.json({ error: 'Failed to search for workouts' }, { status: 500 });
  }
}
