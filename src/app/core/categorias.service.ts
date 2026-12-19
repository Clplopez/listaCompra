import { inject, Injectable, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Categoria } from './modelos';

@Injectable({ providedIn: 'root' })
export class CategoriasService {
  private readonly supabase = inject(SupabaseService).client;

  readonly categorias = signal<Categoria[]>([]);

  async cargar(listaId: string): Promise<void> {
    const { data, error } = await this.supabase
      .from('categorias').select('*').eq('lista_id', listaId).order('orden');
    if (error) throw error;
    this.categorias.set(data as Categoria[]);
  }
}