import { Component, computed, inject, linkedSignal, OnDestroy, OnInit, signal } from '@angular/core';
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
export class ListaPage implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly listas = inject(ListaService);
  private readonly router = inject(Router);
  protected readonly productos = inject(ProductosService);
  protected readonly notas = inject(NotasService);
  protected readonly categorias = inject(CategoriasService);
  private readonly sincronizacion = inject(SincronizacionService);

  /** Pendientes agrupados por categoría ("Sin categoría" primero), también los grupos vacíos. */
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
  readonly nuevo = signal('');
  readonly ocultarSugerencias = linkedSignal({ source: this.nuevo, computation: () => false });
  readonly sugerencias = computed(() =>
    this.ocultarSugerencias() ? [] : this.productos.sugerencias(this.nuevo()),
  );
  readonly resaltada = linkedSignal({ source: this.sugerencias, computation: () => 0 });

  readonly notasAbiertas = signal<string | null>(null);
  readonly nuevaNota = signal('');

    /** Categoría con el campo de añadir abierto (undefined = ninguna; null = "Otros"). */
  readonly grupoAbierto = signal<string | null | undefined>(undefined);
  readonly nuevoEnGrupo = signal('');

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

  alternarGrupo(grupo: Grupo, seccion: HTMLElement): void {
    if (this.grupoAbierto() === grupo.id) {
      this.grupoAbierto.set(undefined);
      return;
    }
    this.grupoAbierto.set(grupo.id);
    this.nuevoEnGrupo.set('');
    // Esperamos a que Angular pinte el campo antes de hacer scroll y enfocarlo.
    setTimeout(() => {
      seccion.scrollIntoView({ behavior: 'smooth', block: 'start' });
      seccion.querySelector<HTMLInputElement>('input[name=nuevoEnGrupo]')?.focus();
    });
  }

  async anadirEnGrupo(grupo: Grupo): Promise<void> {
    const lista = this.lista();
    const nombre = this.nuevoEnGrupo();
    if (!lista || !nombre.trim()) return;
    try {
      await this.productos.anadir(lista.id, nombre, grupo.id);
      this.nuevoEnGrupo.set(''); // el campo sigue abierto para añadir más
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

  async cambiarCantidad(producto: Producto, texto: string): Promise<void> {
    try {
      await this.productos.cambiarCantidad(producto, texto);
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo cambiar la cantidad.');
    }
  }



  async soltar(evento: CdkDragDrop<Grupo>): Promise<void> {
    const producto: Producto = evento.item.data;
    const destino = evento.container.data;
    const ordenados = destino.productos.filter((p) => p.id !== producto.id);
    ordenados.splice(evento.currentIndex, 0, producto);
    try {
      await this.productos.reordenar(ordenados, destino.id);
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo mover el producto.');
    }
  }



  /** Tachado: vuelve a la lista. Ya en la lista: abre su detalle. */
  async elegirSugerencia(producto: Producto): Promise<void> {
    if (producto.comprado) {
      await this.anadir(producto.nombre);
    } else {
      this.nuevo.set('');
      this.notasAbiertas.set(producto.id);
    }
  }

  teclaEnCampo(evento: KeyboardEvent): void {
    const total = this.sugerencias().length;
    if (total === 0) return;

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
        evento.preventDefault();
        this.anadir(this.sugerencias()[this.resaltada()].nombre);
        this.elegirSugerencia(this.sugerencias()[this.resaltada()]);
        break;
      case 'Escape':
        this.ocultarSugerencias.set(true);
        break;
    }
  }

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