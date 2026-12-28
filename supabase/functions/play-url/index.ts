// Hands out a short-lived link to one film's video in the private `film-videos` bucket.
// Supabase injects SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY automatically.
import { createClient } from 'npm:@supabase/supabase-js@2';

const LINK_SECONDS = 60 * 60;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const corsHeaders = {
  'Access-Control-Allow-Origin': Deno.env.get('SITE_ORIGIN') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);

  try {
    const { filmId } = await req.json();
    if (typeof filmId !== 'string' || !UUID.test(filmId)) return reply({ error: 'Invalid film' }, 400);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    // Only films listed on the site can be played, so the bucket itself can never be browsed.
    const { data: film, error: filmError } = await admin
      .from('films')
      .select('video_path')
      .eq('id', filmId)
      .maybeSingle();
    if (filmError) throw filmError;
    if (!film?.video_path) return reply({ error: 'Video not found' }, 404);

    const { data, error } = await admin.storage.from('film-videos').createSignedUrl(film.video_path, LINK_SECONDS);
    if (error) throw error;

    return reply({ url: data.signedUrl, expiresIn: LINK_SECONDS });
  } catch (_err) {
    return reply({ error: 'Could not load the video' }, 500);
  }
});
