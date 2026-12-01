/**
 * LifeDesk - Supabase Client Configuration
 * Reads public Vite environment variables safely, validates against template placeholders,
 * and initializes a singleton Supabase client without exposing privileged secret keys.
 */
import { createClient } from '@supabase/supabase-js';

const PLACEHOLDER_PATTERNS = [
  'your-project-id',
  'your-supabase-publishable',
  /<your-[^>]*>/i
];

function isRealValue(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;

  return !PLACEHOLDER_PATTERNS.some((pattern) =>
    typeof pattern === 'string' ? trimmed.includes(pattern) : pattern.test(trimmed)
  );
}

const env = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {};
const supabaseUrl = typeof env.VITE_SUPABASE_URL === 'string' ? env.VITE_SUPABASE_URL.trim() : '';
const supabasePublishableKey =
  typeof env.VITE_SUPABASE_PUBLISHABLE_KEY === 'string' ? env.VITE_SUPABASE_PUBLISHABLE_KEY.trim() : '';

export const isConfigured = isRealValue(supabaseUrl) && isRealValue(supabasePublishableKey);

const SINGLETON_KEY = Symbol.for('lifedesk.supabase.client');
const globalScope = typeof globalThis !== 'undefined' ? globalThis : {};

let client = isConfigured ? (globalScope[SINGLETON_KEY] ?? null) : null;

if (isConfigured && !client) {
  try {
    client = createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    });
    globalScope[SINGLETON_KEY] = client;
  } catch (err) {
    console.error('[LifeDesk] Failed to initialize Supabase client:', err);
    client = null;
  }
} else if (!isConfigured) {
  console.warn(
    '[LifeDesk Warning] Supabase credentials not found or still set to template placeholders.\n' +
    'Copy .env.example to .env (or .env.local) and set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.'
  );
}

export const supabase = client;
export default supabase;
