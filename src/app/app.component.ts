import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FinancasService } from './financas.service';

@Component({
  selector: 'app-root',
  imports: [FormsModule],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent {
  readonly financas = inject(FinancasService);

  receitaData = this.financas.todayISO();
  receitaDescricao = '';
  receitaValor: number | null = null;

  despesaData = this.financas.todayISO();
  despesaDescricao = '';
  despesaValor: number | null = null;
  despesaTipo = '';
  novoTipo = '';

  mesFechamento = signal(this.financas.currentMonthKey());

  readonly receitasOrdenadas = computed(() =>
    [...this.financas.receitas()].slice().sort((a, b) => b.data.localeCompare(a.data)).slice(0, 50),
  );

  readonly despesasOrdenadas = computed(() =>
    [...this.financas.despesas()].slice().sort((a, b) => b.data.localeCompare(a.data)).slice(0, 50),
  );

  readonly fechamento = computed(() => this.financas.computeMonthlyClosing(this.mesFechamento()));

  readonly tipos = this.financas.tiposDespesa;

  readonly temLancamentosNoMes = computed(() => {
    const key = this.mesFechamento().slice(0, 7);
    const anyR = this.financas.receitas().some((r) => r.data.slice(0, 7) === key);
    const anyD = this.financas.despesas().some((d) => d.data.slice(0, 7) === key);
    return anyR || anyD;
  });

  constructor() {
    const tipos = this.financas.tiposDespesa();
    if (tipos.length) {
      this.despesaTipo = tipos[0];
    }
  }

  submeterReceita(): void {
    const v = this.receitaValor;
    if (!this.receitaData || !this.receitaDescricao.trim() || v == null || v < 0) return;
    this.financas.addReceita(this.receitaData, this.receitaDescricao, v);
    this.receitaDescricao = '';
    this.receitaValor = null;
    this.receitaData = this.financas.todayISO();
  }

  submeterDespesa(): void {
    const v = this.despesaValor;
    let tipo = this.despesaTipo?.trim() ?? '';
    const extra = this.novoTipo.trim();
    if (extra) {
      this.financas.ensureTipo(extra);
      tipo = extra;
      this.novoTipo = '';
    }
    if (!this.despesaData || !this.despesaDescricao.trim() || !tipo || v == null || v < 0) return;
    this.financas.addDespesa(this.despesaData, this.despesaDescricao, v, tipo);
    this.despesaDescricao = '';
    this.despesaValor = null;
    this.despesaData = this.financas.todayISO();
    this.despesaTipo = tipo;
  }

  onNovoTipoEnter(event: Event): void {
    const ke = event as KeyboardEvent;
    if (ke.key !== 'Enter') return;
    ke.preventDefault();
    const t = this.novoTipo.trim();
    if (t) {
      this.financas.ensureTipo(t);
      this.despesaTipo = t;
      this.novoTipo = '';
    }
  }

  mesAtual(): void {
    this.mesFechamento.set(this.financas.currentMonthKey());
  }

  exportar(): void {
    this.financas.exportJsonFile();
  }

  acionarImportacao(input: HTMLInputElement): void {
    input.click();
  }

  onArquivoImportado(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result ?? '');
        const parsed = JSON.parse(text) as unknown;
        if (
          !window.confirm(
            'Substituir todos os dados deste navegador pelos do arquivo? Esta ação não pode ser desfeita.',
          )
        ) {
          return;
        }
        this.financas.importFromParsed(parsed);
        const t = this.tipos();
        this.despesaTipo = t.includes(this.despesaTipo) ? this.despesaTipo : (t[0] ?? '');
      } catch {
        window.alert('Arquivo inválido. Use um JSON exportado por esta aplicação.');
      }
    };
    reader.readAsText(file, 'UTF-8');
  }

  formatMoney(n: number): string {
    return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  formatDateBR(iso: string): string {
    const [y, m, d] = iso.split('-');
    if (!y || !m || !d) return iso;
    return `${d}/${m}/${y}`;
  }
}
