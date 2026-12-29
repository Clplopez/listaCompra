import { Component, computed, effect, inject, OnDestroy, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList, CdkDropListGroup, moveItemInArray } from '@angular/cdk/drag-drop';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { ListaService } from '../../core/lista.service';
import { ProductosService } from '../../core/productos.service';
import { NotasService } from '../../core/notas.service';
import { CategoriasService } from '../../core/categorias.service';
import { SincronizacionService } from '../../core/sincronizacion.service';
import { TemaService } from '../../core/tema.service';
import { Lista, Nota, Producto } from '../../core/modelos';
import { CampoAnadir } from './campo-anadir/campo-anadir';
import { SelectorListas } from './selector-listas/selector-listas';
import { GestorCategorias } from './gestor-categorias/gestor-categorias';

/** Un grupo de la lista: una categoría (o "Otros") con sus productos. */
interface Grupo {
  id: string | null;
  nombre: string;
  productos: Producto[];
}

@Component({
  selector: 'app-lista',
  imports: [FormsModule, CdkDropListGroup, CdkDropList, CdkDrag, CdkDragHandle, CampoAnadir, SelectorListas, GestorCategorias],
  templateUrl: './lista.html',
  // Escucha las teclas en toda la página (para el atajo "/")
  host: { '(document:keydown)': 'atajo($event)' },
})
export class ListaPage implements OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly listas = inject(ListaService);
  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute);
  protected readonly productos = inject(ProductosService);
  protected readonly notas = inject(NotasService);
  protected readonly categorias = inject(CategoriasService);
  private readonly sincronizacion = inject(SincronizacionService);
  private readonly tema = inject(TemaService);

  /** Cada vez que cambia la lista (o su color), se pinta la app con su color. */
  private readonly aplicarColor = effect(() => this.tema.aplicar(this.lista()?.color));

  /**
   * Productos pendientes agrupados por categoría, en el orden de las
   * categorías, con "Otros" en la posición que tenga guardada. Salen todos los grupos,
   * también los vacíos, para poder soltar productos en ellos.
   */
  readonly grupos = computed<Grupo[]>(() => {
    const pendientes = this.productos.pendientes();
    const lista = this.lista();
    const categorias: { id: string | null; nombre: string }[] = [...this.categorias.categorias()];
    // Metemos "Otros" en su sitio (si la posición se pasa, va al final)
    const posicion = Math.min(lista?.otros_posicion ?? 0, categorias.length);
    categorias.splice(posicion, 0, { id: null, nombre: lista?.otros_nombre ?? 'Otros' });
    const grupos = categorias.map((categoria) => ({
      ...categoria,
      productos: pendientes.filter((p) => p.categoria_id === categoria.id),
    }));
    // Primero las que tienen productos y al fondo las vacías.
    // filter no cambia el orden, así que dentro de cada parte se respeta el tuyo.
    const conProductos = grupos.filter((g) => g.productos.length > 0);
    const vacias = grupos.filter((g) => g.productos.length === 0);
    return [...conProductos, ...vacias];
  });

  /** URL de la imagen de fondo de esta lista (null si no tiene). */
  readonly urlFondo = computed(() => this.listas.urlFondo(this.lista()?.fondo));

  readonly hayPendientes = computed(() => this.productos.pendientes().length > 0);

  readonly lista = signal<Lista | null>(null);
  readonly error = signal<string | null>(null);
  /** Producto con las notas desplegadas (solo uno a la vez). */
  readonly notasAbiertas = signal<string | null>(null);

  /** Categoría con el campo de añadir abierto (undefined = ninguna; null = "Otros"). */
  readonly grupoAbierto = signal<string | null | undefined>(undefined);
  readonly nuevaNota = signal('');
  /** Panel de "mis listas" abierto o cerrado. */
  readonly selectorAbierto = signal(false);
  /** Panel de categorías abierto o cerrado. */
  readonly gestorAbierto = signal(false);

  constructor() {
    // Cada vez que cambia el :id de la dirección (al cambiar de lista), la abrimos.
    // El mismo componente se reutiliza, por eso escuchamos los cambios.
    this.ruta.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const id = params.get('id');
      if (id) this.abrirLista(id);
    });
  }

  private async abrirLista(id: string): Promise<void> {
    this.error.set(null);
    this.notasAbiertas.set(null);
    this.grupoAbierto.set(undefined);
    this.gestorAbierto.set(false);
    try {
      const lista = await this.listas.obtener(id);
      this.lista.set(lista);
      this.listas.recordar(id);
      // Carga los datos y empieza a escuchar cambios de otros dispositivos.
      await this.sincronizacion.iniciar(lista.id, (cambiada) => this.lista.set(cambiada));
    } catch (e) {
      // Lista borrada o que no es tuya: vamos a otra.
      console.error(e);
      await this.router.navigateByUrl('/');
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
      // Sin animación si el sistema tiene activado "reducir movimiento"
      const suave = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      seccion.scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'start' });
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
  /** Al soltar una categoría (u "Otros") arrastrada. */
  soltarCategoria(evento: CdkDragDrop<unknown>): Promise<void> {
    return this.ordenarCategorias(evento.previousIndex, evento.currentIndex);
  }

  /** Con el teclado: flecha arriba (-1) o abajo (+1) sobre el ⠿ de una categoría. */
  moverCategoria(grupo: Grupo, salto: number): Promise<void> {
    const desde = this.grupos().findIndex((g) => g.id === grupo.id);
    return this.ordenarCategorias(desde, desde + salto, true);
  }

  /** Mueve la categoría de la posición "desde" a "hasta" y guarda el orden. */
  private async ordenarCategorias(desde: number, hasta: number, conTeclado = false): Promise<void> {
    const lista = this.lista();
    const total = this.grupos().length;
    if (!lista || desde === hasta || hasta < 0 || hasta >= total) return;

    // Orden de los grupos tal y como quedan en pantalla
    const ids = this.grupos().map((g) => g.id);
    const movida = ids[desde];
    moveItemInArray(ids, desde, hasta);

    // "Otros" se guarda en la lista; el resto, como orden de categorías
    const otrosPosicion = ids.indexOf(null);
    const ordenadas = ids
      .filter((id) => id !== null)
      .map((id) => this.categorias.categorias().find((c) => c.id === id)!);

    this.lista.set({ ...lista, otros_posicion: otrosPosicion });
    // Al mover con flechas, Angular vuelve a pintar: devolvemos el foco al ⠿
    if (conTeclado) this.enfocarAsa(`Mover la categoría ${this.grupos().find((g) => g.id === movida)?.nombre} `);
    try {
      await Promise.all([
        this.categorias.reordenar(ordenadas),
        otrosPosicion !== lista.otros_posicion
          ? this.listas.cambiarOtros(lista.id, { otros_posicion: otrosPosicion })
          : Promise.resolve(),
      ]);
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo guardar el orden de las categorías.');
    }
  }

  /** Con el teclado: flecha arriba (-1) o abajo (+1) sobre el ⠿ de un producto. */
  async moverProducto(grupo: Grupo, producto: Producto, salto: number): Promise<void> {
    const desde = grupo.productos.findIndex((p) => p.id === producto.id);
    const hasta = desde + salto;
    if (hasta < 0 || hasta >= grupo.productos.length) return;
    const ordenados = [...grupo.productos];
    moveItemInArray(ordenados, desde, hasta);
    const guardado = this.productos.reordenar(ordenados, grupo.id);
    this.enfocarAsa(`Mover ${producto.nombre} `);
    try {
      await guardado;
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo mover el producto.');
    }
  }

  /** Tras repintar, vuelve a poner el foco en el ⠿ cuyo aria-label empieza así. */
  private enfocarAsa(inicioEtiqueta: string): void {
    setTimeout(() =>
      [...document.querySelectorAll<HTMLElement>('[cdkDragHandle]')]
        .find((b) => b.getAttribute('aria-label')?.startsWith(inicioEtiqueta))
        ?.focus(),
    );
  }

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

  /** Renombra desde el propio nombre. Si no se puede, el campo vuelve al nombre anterior. */
  async renombrar(producto: Producto, campo: HTMLInputElement): Promise<void> {
    const nombre = campo.value;
    try {
      const ok = await this.productos.renombrar(producto, nombre);
      if (!ok) {
        this.error.set(`Ya tienes un producto llamado "${nombre.trim()}" en la lista.`);
        campo.value = producto.nombre;
        return;
      }
      this.error.set(null);
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo renombrar el producto.');
      campo.value = producto.nombre;
    }
  }

  /** Igual, para el nombre de una categoría. */
  async renombrarCategoria(grupo: Grupo, campo: HTMLInputElement): Promise<void> {
    if (!grupo.id) return this.renombrarOtros(campo);
    const categoria = this.categorias.categorias().find((c) => c.id === grupo.id);
    if (!categoria) return;
    const nombre = campo.value;
    try {
      const ok = await this.categorias.renombrar(categoria, nombre);
      if (!ok) {
        this.error.set(`Ya tienes la categoría "${nombre.trim()}".`);
        campo.value = categoria.nombre;
        return;
      }
      if (!nombre.trim()) campo.value = categoria.nombre; // vacío: no se cambia
      this.error.set(null);
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo renombrar la categoría.');
      campo.value = categoria.nombre;
    }
  }

  /** "Otros" se renombra guardando su nombre en la lista. */
  private async renombrarOtros(campo: HTMLInputElement): Promise<void> {
    const lista = this.lista();
    if (!lista) return;
    const nombre = campo.value.trim();
    const repetido = this.categorias
      .categorias()
      .some((c) => c.nombre.trim().toLowerCase() === nombre.toLowerCase());
    if (!nombre || repetido) {
      if (repetido) this.error.set(`Ya tienes la categoría "${nombre}".`);
      campo.value = lista.otros_nombre;
      return;
    }
    this.lista.set({ ...lista, otros_nombre: nombre });
    try {
      await this.listas.cambiarOtros(lista.id, { otros_nombre: nombre });
      this.error.set(null);
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo renombrar.');
      this.lista.set(lista);
      campo.value = lista.otros_nombre;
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

  /** Mientras mueves el selector: solo se ve el color, sin guardar. */
  probarColor(color: string): void {
    this.tema.aplicar(color);
  }

  /** Al cerrar el selector: se guarda en la lista y lo verán los demás dispositivos. */
  async guardarColor(color: string): Promise<void> {
    const lista = this.lista();
    if (!lista) return;
    this.lista.set({ ...lista, color });
    try {
      await this.listas.cambiarColor(lista.id, color);
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo guardar el color.');
      this.lista.set(lista); // volvemos al color anterior
    }
  }

  /** El panel de listas avisa de que el fondo ha cambiado. */
  ponerFondo(ruta: string | null): void {
    const lista = this.lista();
    if (lista) this.lista.set({ ...lista, fondo: ruta });
  }

  /** Atajo de teclado: "/" lleva al campo de añadir (si no estás ya escribiendo). */
  atajo(evento: KeyboardEvent): void {
    const destino = evento.target as HTMLElement;
    const escribiendo = destino.closest('input, textarea, select, [contenteditable]');
    if (evento.key !== '/' || escribiendo) return;
    evento.preventDefault();
    document.querySelector<HTMLInputElement>('#anadir-principal input')?.focus();
  }

  ngOnDestroy(): void {
    this.tema.aplicar(); // al salir de la lista, color por defecto
    this.sincronizacion.detener();
  }

  async salir(): Promise<void> {
    this.sincronizacion.detener();
    await this.auth.salir();
    await this.router.navigateByUrl('/login');
  }
}
