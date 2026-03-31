/**
 * Valores padrão vazios. Em `npm run build`, `scripts/write-environment-prod.mjs`
 * sobrescreve este ficheiro com SUPABASE_URL e SUPABASE_ANON_KEY (ex.: na Vercel).
 * Não commites este ficheiro com chaves reais.
 */
export const environment = {
  production: true,
  supabaseUrl: '',
  supabaseAnonKey: '',
};
