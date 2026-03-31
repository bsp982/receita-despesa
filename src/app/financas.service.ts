import { Injectable, inject, signal } from '@angular/core';
import type { User } from '@supabase/supabase-js';
import { AuthService } from './auth.service';
import { SupabaseService } from './supabase.service';

export interface Receita {
  id: string;
  data: string;
  descricao: string;
  valor: number;
}

export interface Despesa {
  id: string;
  data: string;
  descricao: string;
  valor: number;
  tipo: string;
}

export interface FinancasStore {
  receitas: Receita[];
  despesas: Despesa[];
  tiposDespesa: string[];
}

export interface FechamentoMensal {
  totalReceitas: number;
  totalDespesas: number;
  saldo: number;
  porTipo: { tipo: string; valor: number; percentual: number }[];
}

export const DEFAULT_TIPOS = [
  'Moradia',
  'Alimentação',
  'Transporte',
  'Saúde',
  'Educação',
  'Lazer',
  'Assinaturas',
  'Impostos',
  'Outros',
];

@Injectable({ providedIn: 'root' })
export class FinancasService {
  private readonly supabase = inject(SupabaseService);
  private readonly auth = inject(AuthService);

  readonly receitas = signal<Receita[]>([]);
  readonly despesas = signal<Despesa[]>([]);
  readonly tiposDespesa = signal<string[]>([...DEFAULT_TIPOS]);

  readonly syncInProgress = signal(false);

  todayISO(): string {
    const t = new Date();
    const z = (n: number) => String(n).padStart(2, '0');
    return `${t.getFullYear()}-${z(t.getMonth() + 1)}-${z(t.getDate())}`;
  }

  currentMonthKey(): string {
    const t = new Date();
    const z = (n: number) => String(n).padStart(2, '0');
    return `${t.getFullYear()}-${z(t.getMonth() + 1)}`;
  }

  clear(): void {
    this.receitas.set([]);
    this.despesas.set([]);
    this.tiposDespesa.set([...DEFAULT_TIPOS]);
  }

  async syncForUser(user: User | null): Promise<void> {
    if (!user) {
      this.clear();
      return;
    }
    await this.loadFromSupabase(user.id);
  }

  private async loadFromSupabase(userId: string): Promise<void> {
    const sb = this.supabase.client;
    this.syncInProgress.set(true);
    try {
      const [recRes, desRes, tipRes] = await Promise.all([
        sb.from('receitas').select('id,data,descricao,valor').eq('user_id', userId),
        sb.from('despesas').select('id,data,descricao,valor,tipo').eq('user_id', userId),
        sb.from('tipos_despesa').select('nome').eq('user_id', userId),
      ]);
      if (recRes.error) raiseSupabaseError(recRes.error);
      if (desRes.error) raiseSupabaseError(desRes.error);
      if (tipRes.error) raiseSupabaseError(tipRes.error);

      const tiposSalvos = (tipRes.data ?? []).map((r) => String(r['nome']));
      this.tiposDespesa.set(mergeTipos(DEFAULT_TIPOS, tiposSalvos));

      this.receitas.set(
        (recRes.data ?? []).map((row) => ({
          id: String(row['id']),
          data: String(row['data']).slice(0, 10),
          descricao: String(row['descricao']),
          valor: toNum(row['valor']),
        })),
      );
      this.despesas.set(
        (desRes.data ?? []).map((row) => ({
          id: String(row['id']),
          data: String(row['data']).slice(0, 10),
          descricao: String(row['descricao']),
          valor: toNum(row['valor']),
          tipo: String(row['tipo']),
        })),
      );
    } finally {
      this.syncInProgress.set(false);
    }
  }

  async addReceita(data: string, descricao: string, valor: number): Promise<void> {
    const uid = this.auth.user()?.id;
    if (!uid) return;
    const desc = descricao.trim();
    const v = Math.max(0, valor);
    const { data: row, error } = await this.supabase.client
      .from('receitas')
      .insert({ user_id: uid, data, descricao: desc, valor: v })
      .select('id')
      .single();
    if (error) raiseSupabaseError(error);
    const id = String(row['id']);
    this.receitas.update((list) => [{ id, data, descricao: desc, valor: v }, ...list]);
  }

  async removeReceita(id: string): Promise<void> {
    const uid = this.auth.user()?.id;
    if (!uid) return;
    const { error } = await this.supabase.client.from('receitas').delete().eq('id', id).eq('user_id', uid);
    if (error) raiseSupabaseError(error);
    this.receitas.update((list) => list.filter((r) => r.id !== id));
  }

  async addDespesa(data: string, descricao: string, valor: number, tipo: string): Promise<void> {
    const uid = this.auth.user()?.id;
    if (!uid) return;
    const t = tipo.trim();
    const desc = descricao.trim();
    const v = Math.max(0, valor);
    await this.ensureTipoRemote(uid, t);
    const { data: row, error } = await this.supabase.client
      .from('despesas')
      .insert({ user_id: uid, data, descricao: desc, valor: v, tipo: t })
      .select('id')
      .single();
    if (error) raiseSupabaseError(error);
    const id = String(row['id']);
    this.despesas.update((list) => [{ id, data, descricao: desc, valor: v, tipo: t }, ...list]);
  }

  async removeDespesa(id: string): Promise<void> {
    const uid = this.auth.user()?.id;
    if (!uid) return;
    const { error } = await this.supabase.client.from('despesas').delete().eq('id', id).eq('user_id', uid);
    if (error) raiseSupabaseError(error);
    this.despesas.update((list) => list.filter((d) => d.id !== id));
  }

  async ensureTipo(nome: string): Promise<void> {
    const uid = this.auth.user()?.id;
    if (!uid) return;
    const n = nome.trim();
    if (!n) return;
    await this.ensureTipoRemote(uid, n);
    const tipos = this.tiposDespesa();
    if (!tipos.includes(n)) {
      this.tiposDespesa.set([...tipos, n].sort((a, b) => a.localeCompare(b, 'pt-BR')));
    }
  }

  private async ensureTipoRemote(userId: string, nome: string): Promise<void> {
    const n = nome.trim();
    if (!n) return;
    const tipos = this.tiposDespesa();
    if (tipos.includes(n)) return;
    const { error } = await this.supabase.client
      .from('tipos_despesa')
      .upsert({ user_id: userId, nome: n }, { onConflict: 'user_id,nome' });
    if (error) raiseSupabaseError(error);
    this.tiposDespesa.set([...tipos, n].sort((a, b) => a.localeCompare(b, 'pt-BR')));
  }

  computeMonthlyClosing(mes: string): FechamentoMensal {
    const key = mes.slice(0, 7);
    const recs = this.receitas().filter((r) => r.data.slice(0, 7) === key);
    const desps = this.despesas().filter((d) => d.data.slice(0, 7) === key);
    const totalReceitas = recs.reduce((s, r) => s + r.valor, 0);
    const totalDespesas = desps.reduce((s, d) => s + d.valor, 0);
    const saldo = totalReceitas - totalDespesas;
    const byTipo = new Map<string, number>();
    desps.forEach((d) => byTipo.set(d.tipo, (byTipo.get(d.tipo) ?? 0) + d.valor));
    const porTipo = [...byTipo.entries()]
      .map(([tipo, valor]) => ({
        tipo,
        valor,
        percentual:
          totalReceitas > 0 ? Math.round((valor / totalReceitas) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.valor - a.valor);
    return { totalReceitas, totalDespesas, saldo, porTipo };
  }

  exportJsonFile(): void {
    const store = this.snapshot();
    const blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `receita-despesa-backup-${this.currentMonthKey()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async importFromParsed(data: unknown): Promise<void> {
    const uid = this.auth.user()?.id;
    if (!uid) throw new Error('Sem sessão');
    const normalized = normalizeStore(data);
    const sb = this.supabase.client;

    const { error: e1 } = await sb.from('despesas').delete().eq('user_id', uid);
    if (e1) raiseSupabaseError(e1);
    const { error: e2 } = await sb.from('receitas').delete().eq('user_id', uid);
    if (e2) raiseSupabaseError(e2);
    const { error: e3 } = await sb.from('tipos_despesa').delete().eq('user_id', uid);
    if (e3) raiseSupabaseError(e3);

    const tiposExtras = [
      ...new Set(normalized.tiposDespesa.filter((t) => !DEFAULT_TIPOS.includes(t))),
    ];
    if (tiposExtras.length) {
      const { error: e4 } = await sb.from('tipos_despesa').insert(
        tiposExtras.map((nome) => ({ user_id: uid, nome })),
      );
      if (e4) raiseSupabaseError(e4);
    }

    if (normalized.receitas.length) {
      const { error: e5 } = await sb.from('receitas').insert(
        normalized.receitas.map((r) => ({
          user_id: uid,
          data: r.data,
          descricao: r.descricao,
          valor: r.valor,
        })),
      );
      if (e5) raiseSupabaseError(e5);
    }

    if (normalized.despesas.length) {
      const { error: e6 } = await sb.from('despesas').insert(
        normalized.despesas.map((d) => ({
          user_id: uid,
          data: d.data,
          descricao: d.descricao,
          valor: d.valor,
          tipo: d.tipo,
        })),
      );
      if (e6) raiseSupabaseError(e6);
    }

    await this.loadFromSupabase(uid);
  }

  private snapshot(): FinancasStore {
    return {
      receitas: this.receitas(),
      despesas: this.despesas(),
      tiposDespesa: this.tiposDespesa(),
    };
  }
}

/**
 * 404 / PGRST205: recurso REST não encontrado — em geral tabelas ainda não criadas (rodar schema.sql).
 */
function raiseSupabaseError(error: { message?: string; code?: string }): never {
  const raw = error.message ?? '';
  const msg = raw.toLowerCase();
  const code = error.code ?? '';
  const tabelaEmFalta =
    code === 'PGRST205' ||
    code === 'PGRST301' ||
    msg.includes('schema cache') ||
    msg.includes('could not find the table') ||
    (msg.includes('relation') && msg.includes('does not exist')) ||
    raw.includes('404');
  if (tabelaEmFalta) {
    throw new Error(
      'As tabelas ainda não existem neste projeto. No Supabase: Database → SQL Editor → cola e executa o ficheiro supabase/schema.sql (completo) → Run. Recarrega a app e tenta de novo.',
    );
  }
  throw new Error(raw || 'Erro ao aceder à base de dados.');
}

function toNum(v: unknown): number {
  if (typeof v === 'number') return v;
  if (typeof v === 'string') return Math.max(0, Number(v) || 0);
  return 0;
}

function mergeTipos(defaults: string[], saved: string[]): string[] {
  const set = new Set(defaults);
  saved.forEach((t) => set.add(t));
  return Array.from(set);
}

function emptyStore(): FinancasStore {
  return {
    receitas: [],
    despesas: [],
    tiposDespesa: mergeTipos(DEFAULT_TIPOS, []),
  };
}

function normalizeStore(data: unknown): FinancasStore {
  const base = emptyStore();
  if (!data || typeof data !== 'object') return base;
  const o = data as Record<string, unknown>;
  if (Array.isArray(o['receitas'])) {
    base.receitas = o['receitas'].filter(isReceita).map(sanitizeReceita);
  }
  if (Array.isArray(o['despesas'])) {
    base.despesas = o['despesas'].filter(isDespesa).map(sanitizeDespesa);
  }
  if (Array.isArray(o['tiposDespesa'])) {
    const tipos = o['tiposDespesa'].filter((t): t is string => typeof t === 'string' && !!t.trim());
    base.tiposDespesa = mergeTipos(DEFAULT_TIPOS, tipos.map((t) => t.trim()));
  }
  return base;
}

function isReceita(x: unknown): x is Receita {
  if (!x || typeof x !== 'object') return false;
  const r = x as Record<string, unknown>;
  return (
    typeof r['data'] === 'string' &&
    typeof r['descricao'] === 'string' &&
    typeof r['valor'] === 'number'
  );
}

function isDespesa(x: unknown): x is Despesa {
  if (!x || typeof x !== 'object') return false;
  const d = x as Record<string, unknown>;
  return (
    typeof d['data'] === 'string' &&
    typeof d['descricao'] === 'string' &&
    typeof d['valor'] === 'number' &&
    typeof d['tipo'] === 'string'
  );
}

function sanitizeReceita(r: Receita): Receita {
  return {
    id: typeof r.id === 'string' ? r.id : crypto.randomUUID(),
    data: String(r.data).slice(0, 10),
    descricao: String(r.descricao).slice(0, 120),
    valor: Math.max(0, Number(r.valor) || 0),
  };
}

function sanitizeDespesa(d: Despesa): Despesa {
  return {
    id: typeof d.id === 'string' ? d.id : crypto.randomUUID(),
    data: String(d.data).slice(0, 10),
    descricao: String(d.descricao).slice(0, 120),
    valor: Math.max(0, Number(d.valor) || 0),
    tipo: String(d.tipo).slice(0, 40),
  };
}
