import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing Supabase env. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local.'
  );
}

const SUPABASE_URL_PATTERN = /^https?:\/\/[a-z0-9-]+\.supabase\.co\/?$/i;
if (!SUPABASE_URL_PATTERN.test(supabaseUrl)) {
  throw new Error('VITE_SUPABASE_URL must be a Supabase project URL.');
}

if (!/^[A-Za-z0-9_.-]{20,}$/.test(supabaseAnonKey)) {
  throw new Error('VITE_SUPABASE_ANON_KEY appears malformed.');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'pkce',
    storageKey: 'sliceme-auth',
    storage: typeof window !== 'undefined' ? window.localStorage : undefined
  }
});

export const SUPABASE_STORAGE_KEY = 'sliceme-auth';
