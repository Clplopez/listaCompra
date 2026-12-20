import { inject, Injectable, WritableSignal } from '@angular/core';
import { RealtimeChannel, RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { SupabaseService } from './supabase.service';
import { ProductosService } from './productos.service';
import { NotasService } from './notas.service';
import { CategoriasService } from './categorias.service';
import { Lista } from './modelos';

/**
 * Aplica a un signal de filas un cambio que llega de Supabase Realtime:
 * INSERT/UPDATE -> añade o sustituye la fila por su id; DELETE -> la quita.
 * Si el cambio lo hicimos nosotros, ya estaba aplicado y no pasa nada.
 */
function aplicarCambio<T extends { id: string }>(
  filas: WritableSignal<T[]>,
  cambio: RealtimePostgresChangesPayload<T>,
): void {
  if (cambio.eventType === 'DELETE') {
    const id = (cambio.old as Partial<T>).id;
    filas.update((lista) => lista.filter((f) => f.id !== id));
    return;
  }
  const fila = cambio.new;
  filas.update((lista) =>
    lista.some((f) => f.id === fila.id)
      ? lista.map((f) => (f.id === fila.id ? fila : f))
      : [...lista, fila],
  );
}

/**
 * Mantiene la lista al día en todos los dispositivos: escucha los cambios
 * de Supabase en tiempo real y recarga todo al volver a la app (por si el
 * móvil estuvo bloqueado y se perdió algún aviso).
 */
@Injectable({ providedIn: 'root' })
export class SincronizacionService {
  private readonly supabase = inject(SupabaseService).client;
  private readonly productos = inject(ProductosService);
  private readonly notas = inject(NotasService);
  private readonly categorias = inject(CategoriasService);

  private canal: RealtimeChannel | null = null;
  private listaId: string | null = null;

  /** Carga todos los datos de la lista. */
  async recargar(): Promise<void> {
    if (!this.listaId) return;
    await Promise.all([
      this.productos.cargar(this.listaId),
      this.notas.cargar(this.listaId),
      this.categorias.cargar(this.listaId),
    ]);
  }

  /**
   * @param alCambiarLista se llama cuando otro dispositivo cambia la lista
   *        (su nombre o su color).
   */
  async iniciar(listaId: string, alCambiarLista?: (lista: Lista) => void): Promise<void> {
    this.detener();
    this.listaId = listaId;
    await this.recargar();

    const filtro = `lista_id=eq.${listaId}`;
    this.canal = this.supabase
      .channel(`lista-${listaId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'productos', filter: filtro },
        (cambio) => aplicarCambio(this.productos.productos, cambio as any))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'productos', filter: filtro },
        (cambio) => aplicarCambio(this.productos.productos, cambio as any))
      // Los borrados no admiten filtro en Supabase: llegan solo con el id y
      // aplicarCambio ignora los que no son de nuestra lista.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'productos' },
        (cambio) => {
          aplicarCambio(this.productos.productos, cambio as any);
          // Sus notas también se han borrado en la base de datos.
          const id = (cambio.old as { id?: string }).id;
          this.notas.notas.update((lista) => lista.filter((n) => n.producto_id !== id));
        })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'categorias', filter: filtro },
        (cambio) => this.cambioCategoria(cambio))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'categorias', filter: filtro },
        (cambio) => this.cambioCategoria(cambio))
      // Igual que con productos: los borrados llegan sin filtro.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'categorias' },
        (cambio) => this.cambioCategoria(cambio))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'listas', filter: `id=eq.${listaId}` },
        (cambio) => alCambiarLista?.(cambio.new as Lista))
      // "notas" no tiene lista_id: Supabase solo nos envía las que permiten las reglas RLS.
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notas' },
        (cambio) => aplicarCambio(this.notas.notas, cambio as any))
      .subscribe();

    document.addEventListener('visibilitychange', this.alVolver);
  }

  /** Aplica el cambio y mantiene las categorías ordenadas. */
  private cambioCategoria(cambio: any): void {
    aplicarCambio(this.categorias.categorias, cambio);
    this.categorias.categorias.update((lista) => [...lista].sort((a, b) => a.orden - b.orden));
  }

  detener(): void {
    if (this.canal) {
      this.supabase.removeChannel(this.canal);
      this.canal = null;
    }
    document.removeEventListener('visibilitychange', this.alVolver);
  }

  /** Al volver a la app (desbloquear el móvil, cambiar de pestaña), recarga. */
  private readonly alVolver = () => {
    if (document.visibilityState === 'visible') {
      this.recargar().catch((e) => console.error(e));
    }
  };
}
