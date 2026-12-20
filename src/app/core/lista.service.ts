import { inject, Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Lista } from './modelos';

/** Clave en localStorage para recordar la última lista abierta en este dispositivo. */
const ULTIMA_LISTA = 'ultimaLista';

@Injectable({ providedIn: 'root' })
export class ListaService {
  private readonly supabase = inject(SupabaseService).client;

  /** Todas mis listas, por orden de creación. */
  async listar(): Promise<Lista[]> {
    const { data, error } = await this.supabase.from('listas').select('*').order('created_at');
    if (error) throw error;
    return data as Lista[];
  }

  async obtener(id: string): Promise<Lista> {
    const { data, error } = await this.supabase.from('listas').select('*').eq('id', id).single();
    if (error) throw error;
    return data as Lista;
  }

  /** Crea una lista (con sus categorías por defecto) y te hace miembro. */
  async crear(nombre: string): Promise<Lista> {
    const { data, error } = await this.supabase.rpc('crear_lista', { p_nombre: nombre });
    if (error) throw error;
    return data as Lista;
  }

  async renombrar(id: string, nombre: string): Promise<void> {
    const limpio = nombre.trim();
    if (!limpio) return;
    const { error } = await this.supabase.from('listas').update({ nombre: limpio }).eq('id', id);
    if (error) throw error;
  }

  async borrar(id: string): Promise<void> {
    const { error } = await this.supabase.from('listas').delete().eq('id', id);
    if (error) throw error;
    if (localStorage.getItem(ULTIMA_LISTA) === id) localStorage.removeItem(ULTIMA_LISTA);
  }

  async cambiarColor(listaId: string, color: string): Promise<void> {
    const { error } = await this.supabase.from('listas').update({ color }).eq('id', listaId);
    if (error) throw error;
  }

  /** Guarda el nombre y/o la posición de "Otros" en esta lista. */
  async cambiarOtros(listaId: string, cambios: Partial<Pick<Lista, 'otros_nombre' | 'otros_posicion'>>): Promise<void> {
    const { error } = await this.supabase.from('listas').update(cambios).eq('id', listaId);
    if (error) throw error;
  }

  recordar(id: string): void {
    localStorage.setItem(ULTIMA_LISTA, id);
  }

  /**
   * Qué lista abrir al entrar: la última que abriste en este dispositivo,
   * o la primera que tengas, o una nueva si aún no tienes ninguna.
   */
  async idInicial(): Promise<string> {
    const mias = await this.listar();
    const ultima = localStorage.getItem(ULTIMA_LISTA);
    if (ultima && mias.some((l) => l.id === ultima)) return ultima;
    if (mias.length > 0) return mias[0].id;
    return (await this.crear('Mi lista')).id;
  }
}
