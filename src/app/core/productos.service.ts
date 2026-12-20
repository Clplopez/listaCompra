import { computed, inject, Injectable, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Producto } from './modelos';

/** Quita espacios y mayúsculas para comparar nombres ("Leche " == "leche"). */
export function normalizar(nombre: string): string {
  return nombre
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

/** Pone en mayúscula la primera letra: "leche entera" -> "Leche entera". */
export function capitalizar(nombre: string): string {
  const limpio = nombre.trim();
  return limpio.charAt(0).toLocaleUpperCase('es') + limpio.slice(1);
}

@Injectable({ providedIn: 'root' })
export class ProductosService {
  private readonly supabase = inject(SupabaseService).client;

  readonly productos = signal<Producto[]>([]);

  /** Los que faltan por comprar, el más reciente arriba. */
  readonly pendientes = computed(() =>
    this.productos()
      .filter((p) => !p.comprado)
      .sort((a, b) => a.orden - b.orden || b.updated_at.localeCompare(a.updated_at)),
  );

    readonly comprados = computed(() =>
    this.productos()
      .filter((p) => p.comprado)
      .sort((a, b) => (b.comprado_en ?? '').localeCompare(a.comprado_en ?? '')),
  );

    /** Productos tachados cuyo nombre contiene el texto escrito (máx. 5). */
  sugerencias(texto: string): Producto[] {
    const buscado = normalizar(texto);
    if (!buscado) return [];
    const coincide = (p: Producto) => normalizar(p.nombre).includes(buscado);
    return [...this.comprados().filter(coincide), ...this.pendientes().filter(coincide)].slice(0, 6);
  }
  
  async cargar(listaId: string): Promise<void> {
    const { data, error } = await this.supabase
      .from('productos').select('*').eq('lista_id', listaId);
    if (error) throw error;
    this.productos.set(data as Producto[]);
  }

  async anadir(listaId: string, nombre: string, categoriaId?: string | null): Promise<void> {
    const limpio = capitalizar(nombre);
    if (!limpio) return;
    // undefined = no tocar la categoría; null = "Otros"
    const conCategoria = categoriaId === undefined ? {} : { categoria_id: categoriaId };

    const existente = this.productos().find(
      (p) => normalizar(p.nombre) === normalizar(limpio),
    );

    if (existente) {
      if (existente.comprado) {
        await this.actualizar(existente.id, { comprado: false, cantidad: null, ...conCategoria });
      } else if (categoriaId !== undefined && existente.categoria_id !== categoriaId) {
        await this.actualizar(existente.id, conCategoria); // ya estaba: lo movemos aquí
      }
      return;
    }

    const { data, error } = await this.supabase
      .from('productos')
      .insert({ lista_id: listaId, nombre: limpio, ...conCategoria })
      .select()
      .single();
    if (error) throw error;
    this.productos.update((lista) => [...lista, data as Producto]);
  }

  /** Marca o desmarca un producto como comprado. */
  async alternarComprado(producto: Producto): Promise<void> {
    await this.actualizar(producto.id, { comprado: !producto.comprado });
  }

  /** Guarda la cantidad escrita; si se deja vacía, queda sin cantidad. */
  async cambiarCantidad(producto: Producto, texto: string): Promise<void> {
    const cantidad = texto.trim() || null;
    if (cantidad === producto.cantidad) return;
    await this.actualizar(producto.id, { cantidad });
  }

    async reordenar(productosOrdenados: Producto[], categoriaId: string | null): Promise<void> {
    const cambios = new Map(productosOrdenados.map((p, i) => [p.id, i]));
    this.productos.update((lista) =>
      lista.map((p) =>
        cambios.has(p.id) ? { ...p, orden: cambios.get(p.id)!, categoria_id: categoriaId } : p,
      ),
    );

    const resultados = await Promise.all(
      productosOrdenados.map((p, orden) =>
        this.supabase.from('productos').update({ orden, categoria_id: categoriaId }).eq('id', p.id),
      ),
    );
    const fallo = resultados.find((r) => r.error);
    if (fallo) throw fallo.error;
  }

  /**
   * Cambia el nombre de un producto. Devuelve false si ya hay otro producto
   * con ese nombre en la lista (la base de datos no permite duplicados).
   */
  async renombrar(producto: Producto, nombre: string): Promise<boolean> {
    const limpio = capitalizar(nombre);
    if (!limpio || limpio === producto.nombre) return true;

    const duplicado = this.productos().some(
      (p) => p.id !== producto.id && normalizar(p.nombre) === normalizar(limpio),
    );
    if (duplicado) return false;

    await this.actualizar(producto.id, { nombre: limpio });
    return true;
  }


  /** Borra un producto del todo (sus notas se borran solas en la base de datos). */
  async borrar(id: string): Promise<void> {
    const { error } = await this.supabase.from('productos').delete().eq('id', id);
    if (error) throw error;
    this.productos.update((lista) => lista.filter((p) => p.id !== id));
  }

  async actualizar(id: string, cambios: Partial<Producto>): Promise<void> {
    const { data, error } = await this.supabase
      .from('productos').update(cambios).eq('id', id).select().single();
    if (error) throw error;
    this.productos.update((lista) =>
      lista.map((p) => (p.id === id ? (data as Producto) : p)),
    );
  }
}