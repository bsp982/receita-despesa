import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from './auth.service';
import { FinancasService } from './financas.service';
import { LoginComponent } from './login.component';

@Component({
  selector: 'app-root',
  imports: [FormsModule, LoginComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent {
  readonly auth = inject(AuthService);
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

    effect(() => {
      if (!this.auth.initialized()) return;
      const u = this.auth.user();
      void this.financas.syncForUser(u);
    });
  }

  async submeterReceita(): Promise<void> {
    const v = this.receitaValor;
    if (!this.receitaData || !this.receitaDescricao.trim() || v == null || v < 0) return;
    try {
      await this.financas.addReceita(this.receitaData, this.receitaDescricao, v);
      this.receitaDescricao = '';
      this.receitaValor = null;
      this.receitaData = this.financas.todayISO();
    } catch (e) {
      window.alert(this.msgErro(e));
    }
  }

  async submeterDespesa(): Promise<void> {
    const v = this.despesaValor;
    let tipo = this.despesaTipo?.trim() ?? '';
    const extra = this.novoTipo.trim();
    try {
      if (extra) {
        await this.financas.ensureTipo(extra);
        tipo = extra;
        this.novoTipo = '';
      }
      if (!this.despesaData || !this.despesaDescricao.trim() || !tipo || v == null || v < 0) return;
      await this.financas.addDespesa(this.despesaData, this.despesaDescricao, v, tipo);
      this.despesaDescricao = '';
      this.despesaValor = null;
      this.despesaData = this.financas.todayISO();
      this.despesaTipo = tipo;
    } catch (e) {
      window.alert(this.msgErro(e));
    }
  }

  async onNovoTipoEnter(event: Event): Promise<void> {
    const ke = event as KeyboardEvent;
    if (ke.key !== 'Enter') return;
    ke.preventDefault();
    const t = this.novoTipo.trim();
    if (!t) return;
    try {
      await this.financas.ensureTipo(t);
      this.despesaTipo = t;
      this.novoTipo = '';
    } catch (e) {
      window.alert(this.msgErro(e));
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

  async excluirReceita(id: string): Promise<void> {
    try {
      await this.financas.removeReceita(id);
    } catch (e) {
      window.alert(this.msgErro(e));
    }
  }

  async excluirDespesa(id: string): Promise<void> {
    try {
      await this.financas.removeDespesa(id);
    } catch (e) {
      window.alert(this.msgErro(e));
    }
  }

  async sair(): Promise<void> {
    try {
      await this.auth.signOut();
    } catch (e) {
      window.alert(this.msgErro(e));
    }
  }

  onArquivoImportado(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      void (async () => {
        try {
          const text = String(reader.result ?? '');
          const parsed = JSON.parse(text) as unknown;
          if (
            !window.confirm(
              'Substituir todos os dados na nuvem (desta conta) pelo conteúdo do arquivo? Os lançamentos atuais serão apagados.',
            )
          ) {
            return;
          }
          await this.financas.importFromParsed(parsed);
          const t = this.tipos();
          this.despesaTipo = t.includes(this.despesaTipo) ? this.despesaTipo : (t[0] ?? '');
        } catch (e) {
          window.alert(
            e instanceof Error ? e.message : 'Arquivo inválido ou falha ao importar. Verifique o JSON.',
          );
        }
      })();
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

  private msgErro(e: unknown): string {
    return e instanceof Error ? e.message : 'Ocorreu um erro.';
  }
}
