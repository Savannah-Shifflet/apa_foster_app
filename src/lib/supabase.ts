import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL ?? ''
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''

if (!supabaseUrl || !supabaseAnonKey) {
  // Warn in dev; in production a missing key is a deploy misconfiguration.
  console.warn(
    '[foster-tracker] Supabase not configured.\n' +
      'Copy .env.example → .env.local and set VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY.',
  )
}

// createClient throws synchronously when supabaseUrl is empty, which crashes
// the entire module and leaves a blank page. Fall back to a placeholder URL so
// the app can boot; all API calls will simply fail at runtime instead.
export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder',
)
