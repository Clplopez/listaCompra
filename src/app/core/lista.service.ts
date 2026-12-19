import { inject, Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Lista } from './modelos';

@Injectable({ providedIn: 'root' })
export class ListaService {
  private readonly supabase = inject(SupabaseService).client;

  async obtenerOCrear(): Promise<Lista> {
    const { data, error } = await this.supabase
      .from('listas').select('*').order('created_at').limit(1);
    if (error) throw error;
    if (data.length > 0) return data[0] as Lista;

    const creada = await this.supabase.rpc('crear_lista', { p_nombre: 'Mi lista' });
    if (creada.error) throw creada.error;
    return creada.data as Lista;
  }
}