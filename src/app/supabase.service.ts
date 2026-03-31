import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../environments/environment';

/**
 * Cliente criado só quando URL e chave estão preenchidos.
 * createClient('', '') lança erro e impedia o bootstrap do Angular (tela preta).
 */
@Injectable({ providedIn: 'root' })
export class SupabaseService {
  private _client: SupabaseClient | null = null;

  isConfigured(): boolean {
    const url = environment.supabaseUrl?.trim() ?? '';
    const key = environment.supabaseAnonKey?.trim() ?? '';
    return url.length > 0 && url.startsWith('http') && key.length > 10;
  }

  get client(): SupabaseClient {
    if (!this.isConfigured()) {
      throw new Error(
        environment.production
          ? 'Supabase não está configurado nesta instalação (variáveis de ambiente em falta no deploy).'
          : 'Supabase não configurado: preencha supabaseUrl e supabaseAnonKey em src/environments/environment.ts',
      );
    }
    if (!this._client) {
      this._client = createClient(
        environment.supabaseUrl.trim(),
        environment.supabaseAnonKey.trim(),
        {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
          },
        },
      );
    }
    return this._client;
  }
}
