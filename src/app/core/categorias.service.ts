import { inject, Injectable, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Categoria } from './modelos';

@Injectable({ providedIn: 'root' })
export class CategoriasService {
  private readonly supabase = inject(SupabaseService).client;

  /** Categorías de la lista, ya ordenadas. */
  readonly categorias = signal<Categoria[]>([]);

  async cargar(listaId: string): Promise<void> {
    const { data, error } = await this.supabase
      .from('categorias')
      .select('*')
      .eq('lista_id', listaId)
      .order('orden');
    if (error) throw error;
    this.categorias.set(data as Categoria[]);
  }

  /** Crea una categoría al final. Devuelve false si ya existe una con ese nombre. */
  async crear(listaId: string, nombre: string): Promise<boolean> {
    const limpio = nombre.trim();
    if (!limpio) return true;
    if (this.existe(limpio)) return false;

    const orden = Math.max(0, ...this.categorias().map((c) => c.orden)) + 1;
    const { data, error } = await this.supabase
      .from('categorias')
      .insert({ lista_id: listaId, nombre: limpio, orden })
      .select()
      .single();
    if (error) throw error;
    this.categorias.update((lista) => [...lista, data as Categoria]);
    return true;
  }

  /** Cambia el nombre. Devuelve false si ya existe otra con ese nombre. */
  async renombrar(categoria: Categoria, nombre: string): Promise<boolean> {
    const limpio = nombre.trim();
    if (!limpio || limpio === categoria.nombre) return true;
    if (this.existe(limpio, categoria.id)) return false;

    const { error } = await this.supabase.from('categorias').update({ nombre: limpio }).eq('id', categoria.id);
    if (error) throw error;
    this.categorias.update((lista) =>
      lista.map((c) => (c.id === categoria.id ? { ...c, nombre: limpio } : c)),
    );
    return true;
  }

  /** Borra una categoría. Sus productos pasan solos a "Otros" (on delete set null). */
  async borrar(id: string): Promise<void> {
    const { error } = await this.supabase.from('categorias').delete().eq('id', id);
    if (error) throw error;
    this.categorias.update((lista) => lista.filter((c) => c.id !== id));
  }

  /** Guarda el nuevo orden tras arrastrar: primero en pantalla y luego en Supabase. */
  async reordenar(ordenadas: Categoria[]): Promise<void> {
    this.categorias.set(ordenadas.map((c, i) => ({ ...c, orden: i + 1 })));
    const resultados = await Promise.all(
      ordenadas.map((c, i) => this.supabase.from('categorias').update({ orden: i + 1 }).eq('id', c.id)),
    );
    const fallo = resultados.find((r) => r.error);
    if (fallo) throw fallo.error;
  }

  /** ¿Hay ya una categoría con ese nombre (sin contar mayúsculas)? */
  private existe(nombre: string, excepto?: string): boolean {
    const buscado = nombre.trim().toLowerCase();
    return this.categorias().some((c) => c.id !== excepto && c.nombre.trim().toLowerCase() === buscado);
  }
}
