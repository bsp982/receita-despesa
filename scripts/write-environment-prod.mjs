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

// Na Vercel costuma ser "1".
const onVercel = process.env.VERCEL === '1' || process.env.VERCEL === 'true';

if (onVercel && (!url || !key)) {
  console.error(
    '\n[Vercel] Defina SUPABASE_URL e SUPABASE_ANON_KEY em Settings → Environment Variables (Production).\n' +
      'O comando de build tem de ser npm run build (já definido em vercel.json com framework "Other").\n',
  );
  process.exit(1);
}

// Fora da Vercel, sem env: mantém o ficheiro do repo (evita diff após cada build local).
if (!onVercel && (!url || !key)) {
  console.log('write-environment-prod: sem SUPABASE_* — usa environment.prod.generated.ts do repositório.');
  process.exit(0);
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
console.log('write-environment-prod: credenciais Supabase aplicadas ao build de produção.');
