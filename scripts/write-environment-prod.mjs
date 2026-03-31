/**
 * Gera src/environments/environment.prod.generated.ts a partir de variáveis de ambiente.
 * Na Vercel: defina SUPABASE_URL e SUPABASE_ANON_KEY em Settings → Environment Variables.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const outPath = join(root, 'src/environments/environment.prod.generated.ts');

const url = String(process.env.SUPABASE_URL || '').trim();
const key = String(process.env.SUPABASE_ANON_KEY || '').trim();

const isVercel = process.env.VERCEL === '1';

if (isVercel && (!url || !key)) {
  console.error(
    '\n[Vercel] Defina as variáveis de ambiente SUPABASE_URL e SUPABASE_ANON_KEY no projeto (Settings → Environment Variables) e faça um novo deploy.\n',
  );
  process.exit(1);
}

const content = `/* Gerado por scripts/write-environment-prod.mjs — não editar */
export const environment = {
  production: true,
  supabaseUrl: ${JSON.stringify(url)},
  supabaseAnonKey: ${JSON.stringify(key)},
};
`;

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, content, 'utf8');
if (url && key) {
  console.log('write-environment-prod: credenciais Supabase aplicadas ao build de produção.');
} else {
  console.log('write-environment-prod: supabaseUrl/supabaseAnonKey vazios (build local sem env).');
}
