import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
import { CategoriasService } from '../../../core/categorias.service';
import { ProductosService } from '../../../core/productos.service';
import { Categoria } from '../../../core/modelos';

/** Panel para añadir, renombrar, borrar y reordenar las categorías de una lista. */
@Component({
  selector: 'app-gestor-categorias',
  imports: [FormsModule, CdkDropList, CdkDrag, CdkDragHandle],
  templateUrl: './gestor-categorias.html',
})
export class GestorCategorias {
  protected readonly categorias = inject(CategoriasService);
  private readonly productos = inject(ProductosService);

  /** Lista a la que pertenecen las categorías. */
  readonly listaId = input.required<string>();
  /** Avisa al padre para que cierre el panel. */
  readonly cerrar = output<void>();

  readonly nueva = signal('');
  readonly error = signal<string | null>(null);

  async crear(): Promise<void> {
    await this.intentar(async () => {
      const ok = await this.categorias.crear(this.listaId(), this.nueva());
      if (!ok) return this.error.set(`Ya tienes la categoría "${this.nueva().trim()}".`);
      this.nueva.set('');
    }, 'No se pudo crear la categoría.');
  }

  /** Renombra desde el propio nombre. Si no se puede, el campo vuelve al nombre anterior. */
  async renombrar(categoria: Categoria, campo: HTMLInputElement): Promise<void> {
    const nombre = campo.value;
    await this.intentar(async () => {
      const ok = await this.categorias.renombrar(categoria, nombre);
      if (!ok) this.error.set(`Ya tienes la categoría "${nombre.trim()}".`);
      if (!ok || !nombre.trim()) campo.value = categoria.nombre;
    }, 'No se pudo renombrar la categoría.');
  }

  async borrar(categoria: Categoria): Promise<void> {
    if (!confirm(`¿Borrar la categoría "${categoria.nombre}"? Sus productos pasarán a "Otros".`)) return;
    await this.intentar(async () => {
      await this.categorias.borrar(categoria.id);
      // En la base de datos ya han pasado a "Otros"; lo reflejamos en pantalla.
      this.productos.productos.update((lista) =>
        lista.map((p) => (p.categoria_id === categoria.id ? { ...p, categoria_id: null } : p)),
      );
    }, 'No se pudo borrar la categoría.');
  }

  async soltar(evento: CdkDragDrop<Categoria[]>): Promise<void> {
    const ordenadas = [...this.categorias.categorias()];
    moveItemInArray(ordenadas, evento.previousIndex, evento.currentIndex);
    await this.intentar(() => this.categorias.reordenar(ordenadas), 'No se pudo guardar el orden.');
  }

  /** Ejecuta una acción mostrando un mensaje si falla. */
  private async intentar(accion: () => Promise<unknown>, mensaje: string): Promise<void> {
    this.error.set(null);
    try {
      await accion();
    } catch (e) {
      console.error(e);
      this.error.set(mensaje);
    }
  }
}
