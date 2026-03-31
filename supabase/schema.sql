-- Executar no SQL Editor do Supabase (Database → SQL Editor → New query).
-- Obrigatório antes de usar a app: sem isto o POST /receitas devolve 404.
-- Depois: Authentication → Providers → habilite Email; ajuste "Confirm email" se quiser login imediato em dev.

create table if not exists public.receitas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  data date not null,
  descricao text not null,
  valor numeric(14, 2) not null check (valor >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.despesas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  data date not null,
  descricao text not null,
  valor numeric(14, 2) not null check (valor >= 0),
  tipo text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.tipos_despesa (
  user_id uuid not null references auth.users (id) on delete cascade,
  nome text not null,
  primary key (user_id, nome)
);

create index if not exists idx_receitas_user_data on public.receitas (user_id, data desc);
create index if not exists idx_despesas_user_data on public.despesas (user_id, data desc);

alter table public.receitas enable row level security;
alter table public.despesas enable row level security;
alter table public.tipos_despesa enable row level security;

drop policy if exists "receitas_select_own" on public.receitas;
drop policy if exists "receitas_insert_own" on public.receitas;
drop policy if exists "receitas_update_own" on public.receitas;
drop policy if exists "receitas_delete_own" on public.receitas;
create policy "receitas_select_own" on public.receitas for select using (auth.uid() = user_id);
create policy "receitas_insert_own" on public.receitas for insert with check (auth.uid() = user_id);
create policy "receitas_update_own" on public.receitas for update using (auth.uid() = user_id);
create policy "receitas_delete_own" on public.receitas for delete using (auth.uid() = user_id);

drop policy if exists "despesas_select_own" on public.despesas;
drop policy if exists "despesas_insert_own" on public.despesas;
drop policy if exists "despesas_update_own" on public.despesas;
drop policy if exists "despesas_delete_own" on public.despesas;
create policy "despesas_select_own" on public.despesas for select using (auth.uid() = user_id);
create policy "despesas_insert_own" on public.despesas for insert with check (auth.uid() = user_id);
create policy "despesas_update_own" on public.despesas for update using (auth.uid() = user_id);
create policy "despesas_delete_own" on public.despesas for delete using (auth.uid() = user_id);

drop policy if exists "tipos_select_own" on public.tipos_despesa;
drop policy if exists "tipos_insert_own" on public.tipos_despesa;
drop policy if exists "tipos_update_own" on public.tipos_despesa;
drop policy if exists "tipos_delete_own" on public.tipos_despesa;
create policy "tipos_select_own" on public.tipos_despesa for select using (auth.uid() = user_id);
create policy "tipos_insert_own" on public.tipos_despesa for insert with check (auth.uid() = user_id);
create policy "tipos_update_own" on public.tipos_despesa for update using (auth.uid() = user_id);
create policy "tipos_delete_own" on public.tipos_despesa for delete using (auth.uid() = user_id);
