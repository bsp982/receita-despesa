import { Injectable, inject, signal } from '@angular/core';
import type { User } from '@supabase/supabase-js';
import { environment } from '../environments/environment';
import { SupabaseService } from './supabase.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly supabase = inject(SupabaseService);

  readonly user = signal<User | null>(null);
  readonly initialized = signal(false);

  constructor() {
    void this.bootstrap();
  }

  private async bootstrap(): Promise<void> {
    try {
      if (!this.supabase.isConfigured()) {
        this.user.set(null);
        return;
      }
      const { data } = await this.supabase.client.auth.getSession();
      this.user.set(data.session?.user ?? null);
      this.supabase.client.auth.onAuthStateChange((_event, session) => {
        this.user.set(session?.user ?? null);
      });
    } finally {
      this.initialized.set(true);
    }
  }

  async signInWithPassword(email: string, password: string): Promise<void> {
    if (!this.supabase.isConfigured()) {
      throw new Error(
        environment.production
          ? 'Supabase não configurado no deploy (SUPABASE_URL e SUPABASE_ANON_KEY).'
          : 'Configure o Supabase em environment.ts antes de entrar.',
      );
    }
    const { error } = await this.supabase.client.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }

  async signUpWithPassword(email: string, password: string): Promise<{ needsEmailConfirm: boolean }> {
    if (!this.supabase.isConfigured()) {
      throw new Error(
        environment.production
          ? 'Supabase não configurado no deploy (SUPABASE_URL e SUPABASE_ANON_KEY).'
          : 'Configure o Supabase em environment.ts antes de criar conta.',
      );
    }
    const { data, error } = await this.supabase.client.auth.signUp({ email, password });
    if (error) throw error;
    return { needsEmailConfirm: !!data.user && !data.session };
  }

  async signOut(): Promise<void> {
    if (!this.supabase.isConfigured()) return;
    const { error } = await this.supabase.client.auth.signOut();
    if (error) throw error;
  }
}
