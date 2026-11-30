import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Cliente de Supabase a partir de las variables públicas de Vite.
 * La clave publicable es pública por diseño: la seguridad la ponen las políticas RLS.
 * Sin variables (tests, Docker sin configurar) devuelve null y la app usa los datos locales.
 */
export function createSupabaseFromEnv(env: ImportMetaEnv = import.meta.env): SupabaseClient | null {
  const url = env.VITE_SUPABASE_URL;
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
