/**
 * Valores vazios: o build de produção usa `environment.prod.generated.ts`
 * (gerado por `scripts/write-environment-prod.mjs` a partir de SUPABASE_URL e SUPABASE_ANON_KEY).
 */
export const environment = {
  production: true,
  supabaseUrl: '',
  supabaseAnonKey: '',
};
