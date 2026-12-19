import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { ListaService } from '../../core/lista.service';
import { ProductosService } from '../../core/productos.service';
import { Lista, Nota, Producto } from '../../core/modelos';
import { NotasService } from '../../core/notas.service';


@Component({
  selector: 'app-lista',
  imports: [FormsModule],
  templateUrl: './lista.html',
})
export class ListaPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly listas = inject(ListaService);
  private readonly router = inject(Router);
  protected readonly productos = inject(ProductosService);
  protected readonly notas = inject(NotasService);

  readonly lista = signal<Lista | null>(null);
  readonly error = signal<string | null>(null);
  readonly nuevo = signal('');
  readonly sugerencias = computed(() => this.productos.sugerencias(this.nuevo()));
    /** Producto con las notas desplegadas (solo uno a la vez). */
  readonly notasAbiertas = signal<string | null>(null);
  readonly nuevaNota = signal('');

  async ngOnInit(): Promise<void> {
    try {
      const lista = await this.listas.obtenerOCrear();
      this.lista.set(lista);
      await Promise.all([this.productos.cargar(lista.id), this.notas.cargar(lista.id)]);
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
}

