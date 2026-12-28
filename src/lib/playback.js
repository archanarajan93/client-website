import { supabase } from './supabase';

// Returns a link that expires after about an hour. Call it only when the visitor presses play.
export async function getPlayUrl(filmId) {
  const { data, error } = await supabase.functions.invoke('play-url', { body: { filmId } });
  if (error || !data?.url) throw new Error(error?.message || 'No video link returned');
  return data.url;
}
