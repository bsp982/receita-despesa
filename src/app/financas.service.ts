import { Injectable, signal } from '@angular/core';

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
  /** Quanto o total daquele tipo representa da receita do mês (0 se não houver receita). */
  porTipo: { tipo: string; valor: number; percentual: number }[];
}

const STORAGE_KEY = 'receita-despesa:v1';

const DEFAULT_TIPOS = [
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
  readonly receitas = signal<Receita[]>([]);
  readonly despesas = signal<Despesa[]>([]);
  readonly tiposDespesa = signal<string[]>([...DEFAULT_TIPOS]);

  constructor() {
    this.hydrateFromStorage();
  }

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

  addReceita(data: string, descricao: string, valor: number): void {
    const list = this.receitas();
    this.receitas.set([
      ...list,
      { id: crypto.randomUUID(), data, descricao: descricao.trim(), valor: Math.max(0, valor) },
    ]);
    this.persist();
  }

  removeReceita(id: string): void {
    this.receitas.set(this.receitas().filter((r) => r.id !== id));
    this.persist();
  }

  addDespesa(data: string, descricao: string, valor: number, tipo: string): void {
    const t = tipo.trim();
    this.ensureTipo(t);
    this.despesas.set([
      ...this.despesas(),
      {
        id: crypto.randomUUID(),
        data,
        descricao: descricao.trim(),
        valor: Math.max(0, valor),
        tipo: t,
      },
    ]);
    this.persist();
  }

  removeDespesa(id: string): void {
    this.despesas.set(this.despesas().filter((d) => d.id !== id));
    this.persist();
  }

  ensureTipo(nome: string): void {
    const n = nome.trim();
    if (!n) return;
    const tipos = this.tiposDespesa();
    if (!tipos.includes(n)) {
      this.tiposDespesa.set([...tipos, n].sort((a, b) => a.localeCompare(b, 'pt-BR')));
      this.persist();
    }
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

  importFromParsed(data: unknown): void {
    const normalized = normalizeStore(data);
    this.receitas.set(normalized.receitas);
    this.despesas.set(normalized.despesas);
    this.tiposDespesa.set(normalized.tiposDespesa);
    this.persist();
  }

  private hydrateFromStorage(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as unknown;
      const n = normalizeStore(parsed);
      this.receitas.set(n.receitas);
      this.despesas.set(n.despesas);
      this.tiposDespesa.set(n.tiposDespesa);
    } catch {
      /* ignora JSON inválido */
    }
  }

  private persist(): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.snapshot()));
  }

  private snapshot(): FinancasStore {
    return {
      receitas: this.receitas(),
      despesas: this.despesas(),
      tiposDespesa: this.tiposDespesa(),
    };
  }
}

function emptyStore(): FinancasStore {
  return {
    receitas: [],
    despesas: [],
    tiposDespesa: mergeTipos(DEFAULT_TIPOS, []),
  };
}

function mergeTipos(defaults: string[], saved: string[]): string[] {
  const set = new Set(defaults);
  saved.forEach((t) => set.add(t));
  return Array.from(set);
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
