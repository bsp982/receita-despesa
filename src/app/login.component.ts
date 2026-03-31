import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { environment } from '../environments/environment';
import { AuthService } from './auth.service';
import { SupabaseService } from './supabase.service';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly supabase = inject(SupabaseService);

  email = '';
  password = '';
  readonly mostrarSenha = signal(false);
  readonly loading = signal(false);
  /** Qual ação está em curso (para texto nos botões). */
  readonly acaoLoading = signal<'entrar' | 'criar' | null>(null);
  readonly erro = signal<string | null>(null);

  alternarVisibilidadeSenha(): void {
    this.mostrarSenha.update((v) => !v);
  }

  async entrar(): Promise<void> {
    if (!this.supabase.isConfigured()) {
      this.erro.set(
        environment.production
          ? 'Serviço indisponível: o ambiente de produção precisa das variáveis SUPABASE_URL e SUPABASE_ANON_KEY na hospedagem.'
          : 'Configure supabaseUrl e supabaseAnonKey em src/environments/environment.ts',
      );
      return;
    }
    this.erro.set(null);
    this.loading.set(true);
    this.acaoLoading.set('entrar');
    try {
      await this.auth.signInWithPassword(this.email.trim(), this.password);
    } catch (e) {
      this.erro.set(e instanceof Error ? e.message : 'Falha ao entrar');
    } finally {
      this.loading.set(false);
      this.acaoLoading.set(null);
    }
  }

  async criarConta(): Promise<void> {
    if (!this.supabase.isConfigured()) {
      this.erro.set(
        environment.production
          ? 'Serviço indisponível: o ambiente de produção precisa das variáveis SUPABASE_URL e SUPABASE_ANON_KEY na hospedagem.'
          : 'Configure supabaseUrl e supabaseAnonKey em src/environments/environment.ts',
      );
      return;
    }
    this.erro.set(null);
    this.loading.set(true);
    this.acaoLoading.set('criar');
    try {
      const { needsEmailConfirm } = await this.auth.signUpWithPassword(this.email.trim(), this.password);
      if (needsEmailConfirm) {
        this.erro.set(null);
        window.alert(
          'Conta criada. Se o projeto exige confirmação por e-mail, abra a caixa de entrada e confirme antes de entrar.',
        );
      }
    } catch (e) {
      this.erro.set(e instanceof Error ? e.message : 'Falha ao criar conta');
    } finally {
      this.loading.set(false);
      this.acaoLoading.set(null);
    }
  }
}
