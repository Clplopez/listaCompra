import { Component, computed, inject, linkedSignal, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { ListaService } from '../../core/lista.service';
import { ProductosService } from '../../core/productos.service';
import { NotasService } from '../../core/notas.service';
import { CategoriasService } from '../../core/categorias.service';
import { Lista, Nota, Producto } from '../../core/modelos';

/** Un grupo de la lista: una categoría (o "Sin categoría") con sus productos. */
interface Grupo {
  id: string | null;
  nombre: string;
  productos: Producto[];
}

@Component({
  selector: 'app-lista',
  imports: [FormsModule, CdkDropListGroup, CdkDropList, CdkDrag, CdkDragHandle],
  templateUrl: './lista.html',
})
export class ListaPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly listas = inject(ListaService);
  private readonly router = inject(Router);
  protected readonly productos = inject(ProductosService);
  protected readonly notas = inject(NotasService);
  protected readonly categorias = inject(CategoriasService);

  /**
   * Productos pendientes agrupados por categoría, en el orden de las
   * categorías, con "Sin categoría" al principio. Salen todos los grupos,
   * también los vacíos, para poder soltar productos en ellos.
   */
  readonly grupos = computed<Grupo[]>(() => {
    const pendientes = this.productos.pendientes();
    const grupos = [
      { id: null as string | null, nombre: 'Sin categoría' },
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
  /** Texto del campo "Añadir producto". Es un signal para que las sugerencias se recalculen al escribir. */
  readonly nuevo = signal('');
  /** Sugerencias visibles (se ocultan con Escape hasta que vuelvas a escribir). */
  readonly ocultarSugerencias = linkedSignal({ source: this.nuevo, computation: () => false });
  readonly sugerencias = computed(() =>
    this.ocultarSugerencias() ? [] : this.productos.sugerencias(this.nuevo()),
  );
  /** Posición de la sugerencia resaltada. Vuelve a 0 cada vez que cambian las sugerencias. */
  readonly resaltada = linkedSignal({ source: this.sugerencias, computation: () => 0 });

  /** Producto con las notas desplegadas (solo uno a la vez). */
  readonly notasAbiertas = signal<string | null>(null);
  readonly nuevaNota = signal('');

  async ngOnInit(): Promise<void> {
    try {
      const lista = await this.listas.obtenerOCrear();
      this.lista.set(lista);
      await Promise.all([
        this.productos.cargar(lista.id),
        this.notas.cargar(lista.id),
        this.categorias.cargar(lista.id),
      ]);
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo cargar la lista.');
    }
  }

  /** Añade lo escrito, o el nombre de la sugerencia pulsada. */
  async anadir(nombre: string = this.nuevo()): Promise<void> {
    const lista = this.lista();
    if (!lista || !nombre.trim()) return;
    try {
      await this.productos.anadir(lista.id, nombre);
      this.nuevo.set('');
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo añadir el producto.');
    }
  }

  async alternarComprado(producto: Producto): Promise<void> {
    try {
      await this.productos.alternarComprado(producto);
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo actualizar el producto.');
    }
  }

  async cambiarCantidad(producto: Producto, cambio: number): Promise<void> {
    try {
      await this.productos.cambiarCantidad(producto, cambio);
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

  async cambiarCategoria(producto: Producto, categoriaId: string | null): Promise<void> {
    try {
      await this.productos.actualizar(producto.id, { categoria_id: categoriaId });
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo cambiar la categoría.');
    }
  }

  /** Teclado en el campo de añadir: flechas para elegir, Intro para añadir, Escape para ocultar. */
  teclaEnCampo(evento: KeyboardEvent): void {
    const total = this.sugerencias().length;
    if (total === 0) return; // sin sugerencias: Intro envía el formulario normal

    switch (evento.key) {
      case 'ArrowDown':
        evento.preventDefault();
        this.resaltada.update((i) => (i + 1) % total);
        break;
      case 'ArrowUp':
        evento.preventDefault();
        this.resaltada.update((i) => (i - 1 + total) % total);
        break;
      case 'Enter':
        evento.preventDefault(); // evita que el formulario añada el texto tal cual
        this.anadir(this.sugerencias()[this.resaltada()].nombre);
        break;
      case 'Escape':
        this.ocultarSugerencias.set(true);
        break;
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

  async salir(): Promise<void> {
    await this.auth.salir();
    await this.router.navigateByUrl('/login');
  }
}
