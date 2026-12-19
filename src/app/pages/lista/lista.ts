import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { ListaService } from '../../core/lista.service';
import { ProductosService } from '../../core/productos.service';
import { NotasService } from '../../core/notas.service';
import { CategoriasService } from '../../core/categorias.service';
import { SincronizacionService } from '../../core/sincronizacion.service';
import { Lista, Nota, Producto } from '../../core/modelos';
import { CampoAnadir } from './campo-anadir/campo-anadir';

/** Un grupo de la lista: una categoría (o "Otros") con sus productos. */
interface Grupo {
  id: string | null;
  nombre: string;
  productos: Producto[];
}

@Component({
  selector: 'app-lista',
  imports: [FormsModule, CdkDropListGroup, CdkDropList, CdkDrag, CdkDragHandle, CampoAnadir],
  templateUrl: './lista.html',
})
export class ListaPage implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly listas = inject(ListaService);
  private readonly router = inject(Router);
  protected readonly productos = inject(ProductosService);
  protected readonly notas = inject(NotasService);
  protected readonly categorias = inject(CategoriasService);
  private readonly sincronizacion = inject(SincronizacionService);

  /**
   * Productos pendientes agrupados por categoría, en el orden de las
   * categorías, con "Otros" al principio. Salen todos los grupos,
   * también los vacíos, para poder soltar productos en ellos.
   */
  readonly grupos = computed<Grupo[]>(() => {
    const pendientes = this.productos.pendientes();
    const grupos = [
      { id: null as string | null, nombre: 'Otros' },
      ...this.categorias.categorias(),
    ].map((categoria) => ({
      ...categoria,
      productos: pendientes.filter((p) => p.categoria_id === categoria.id),
    }));
    return grupos;
  });

  readonly hayPendientes = computed(() => this.productos.pendientes().length > 0);

  readonly lista = signal<Lista | null>(null);
  readonly error = signal<string | null>(null);
  /** Producto con las notas desplegadas (solo uno a la vez). */
  readonly notasAbiertas = signal<string | null>(null);

  /** Categoría con el campo de añadir abierto (undefined = ninguna; null = "Otros"). */
  readonly grupoAbierto = signal<string | null | undefined>(undefined);
  readonly nuevaNota = signal('');

  async ngOnInit(): Promise<void> {
    try {
      const lista = await this.listas.obtenerOCrear();
      this.lista.set(lista);
      // Carga los datos y empieza a escuchar cambios de otros dispositivos.
      await this.sincronizacion.iniciar(lista.id);
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo cargar la lista.');
    }
  }

  /** Añade lo escrito en el campo de arriba. */
  async anadir(nombre: string): Promise<void> {
    const lista = this.lista();
    if (!lista) return;
    try {
      await this.productos.anadir(lista.id, nombre);
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo añadir el producto.');
    }
  }

  /**
   * Al pulsar el título de una categoría: abre (o cierra) su campo de añadir,
   * la sube arriba de la pantalla y pone el cursor en el campo.
   */
  alternarGrupo(grupo: Grupo, seccion: HTMLElement): void {
    if (this.grupoAbierto() === grupo.id) {
      this.grupoAbierto.set(undefined);
      return;
    }
    this.grupoAbierto.set(grupo.id);
    // Esperamos a que Angular pinte el campo antes de hacer scroll y enfocarlo.
    setTimeout(() => {
      seccion.scrollIntoView({ behavior: 'smooth', block: 'start' });
      seccion.querySelector<HTMLInputElement>('app-campo-anadir input')?.focus();
    });
  }

  /** Añade lo escrito en el campo de una categoría, directamente a ella. */
  async anadirEnGrupo(grupo: Grupo, nombre: string): Promise<void> {
    const lista = this.lista();
    if (!lista) return;
    try {
      await this.productos.anadir(lista.id, nombre, grupo.id);
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo añadir el producto.');
    }
  }

  /**
   * Sugerencia elegida dentro de una categoría: si ya está en esta categoría
   * abrimos sus notas; si no (tachado o en otra), lo traemos aquí.
   */
  async elegirEnGrupo(grupo: Grupo, producto: Producto): Promise<void> {
    if (!producto.comprado && producto.categoria_id === grupo.id) {
      this.notasAbiertas.set(producto.id);
      return;
    }
    await this.anadirEnGrupo(grupo, producto.nombre);
  }


  async alternarComprado(producto: Producto): Promise<void> {
    try {
      await this.productos.alternarComprado(producto);
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo actualizar el producto.');
    }
  }

  async cambiarCantidad(producto: Producto, texto: string): Promise<void> {
    try {
      await this.productos.cambiarCantidad(producto, texto);
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo cambiar la cantidad.');
    }
  }



  /** Se llama al soltar un producto arrastrado, en su grupo o en otro. */
  async soltar(evento: CdkDragDrop<Grupo>): Promise<void> {
    const producto: Producto = evento.item.data;
    const destino = evento.container.data;

    // Lista del grupo de destino sin el producto, y lo metemos en su nueva posición.
    const ordenados = destino.productos.filter((p) => p.id !== producto.id);
    ordenados.splice(evento.currentIndex, 0, producto);

    try {
      await this.productos.reordenar(ordenados, destino.id);
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo mover el producto.');
    }
  }

  /**
   * Al elegir una sugerencia: si estaba tachada, vuelve a la lista; si ya
   * estaba en la lista, abrimos su detalle para que cambies la cantidad.
   */
  async elegirSugerencia(producto: Producto): Promise<void> {
    if (producto.comprado) {
      await this.anadir(producto.nombre);
    } else {
      this.notasAbiertas.set(producto.id);
    }
  }

  /** Abre las notas de un producto, o las cierra si ya estaban abiertas. */
  alternarNotas(producto: Producto): void {
    this.notasAbiertas.update((id) => (id === producto.id ? null : producto.id));
    this.nuevaNota.set('');
  }

  async anadirNota(producto: Producto): Promise<void> {
    try {
      await this.notas.anadir(producto.id, this.nuevaNota());
      this.nuevaNota.set('');
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo guardar la nota.');
    }
  }

  async borrarNota(nota: Nota): Promise<void> {
    try {
      await this.notas.borrar(nota.id);
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo borrar la nota.');
    }
  }

  async borrarProducto(producto: Producto): Promise<void> {
    if (!confirm(`¿Borrar "${producto.nombre}" y sus notas? No saldrá en las sugerencias.`)) return;
    try {
      await this.productos.borrar(producto.id);
      this.notas.notas.update((lista) => lista.filter((n) => n.producto_id !== producto.id));
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo borrar el producto.');
    }
  }

  ngOnDestroy(): void {
    this.sincronizacion.detener();
  }

  async salir(): Promise<void> {
    this.sincronizacion.detener();
    await this.auth.salir();
    await this.router.navigateByUrl('/login');
  }
}
