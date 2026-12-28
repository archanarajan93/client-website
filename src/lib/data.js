import { useEffect, useState } from 'react';
import { supabase } from './supabase';

const byOrder = (query) => query.order('sort_order').order('created_at');

export function useSiteData() {
  const [state, setState] = useState({ loading: true, error: null, settings: null, people: [], films: [] });

  useEffect(() => {
    if (!supabase) {
      setState({ loading: false, error: 'not-configured', settings: null, people: [], films: [] });
      return;
    }
    Promise.all([
      supabase.from('site_settings').select('*').eq('id', 1).maybeSingle(),
      byOrder(supabase.from('people').select('*')),
      byOrder(supabase.from('films').select('*')),
    ]).then(([settings, people, films]) => {
      const error = settings.error || people.error || films.error;
      setState({
        loading: false,
        error: error ? error.message : null,
        settings: settings.data,
        people: people.data ?? [],
        films: films.data ?? [],
      });
    });
  }, []);

  return state;
}
