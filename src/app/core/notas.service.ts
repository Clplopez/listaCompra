import { inject, Injectable, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Nota } from './modelos';

@Injectable({ providedIn: 'root' })
export class NotasService {
  private readonly supabase = inject(SupabaseService).client;

  readonly notas = signal<Nota[]>([]);

  async cargar(listaId: string): Promise<void> {
    const { data, error } = await this.supabase
      .from('notas')
      .select('id, producto_id, texto, created_at, productos!inner(lista_id)')
      .eq('productos.lista_id', listaId)
      .order('created_at');
    if (error) throw error;
    // Quitamos el campo "productos", que solo usamos para filtrar.
    this.notas.set(data.map(({ productos, ...nota }) => nota as Nota));
  }

  deProducto(productoId: string): Nota[] {
    return this.notas().filter((n) => n.producto_id === productoId);
  }

  async anadir(productoId: string, texto: string): Promise<void> {
    const limpio = texto.trim();
    if (!limpio) return;
    const { data, error } = await this.supabase
      .from('notas')
      .insert({ producto_id: productoId, texto: limpio })
      .select()
      .single();
    if (error) throw error;
    this.notas.update((lista) => [...lista, data as Nota]);
  }

  async borrar(id: string): Promise<void> {
    const { error } = await this.supabase.from('notas').delete().eq('id', id);
    if (error) throw error;
    this.notas.update((lista) => lista.filter((n) => n.id !== id));
  }
}