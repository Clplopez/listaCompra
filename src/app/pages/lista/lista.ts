import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { ListaService } from '../../core/lista.service';
import { ProductosService } from '../../core/productos.service';
import { Lista, Producto } from '../../core/modelos';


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

  readonly lista = signal<Lista | null>(null);
  readonly error = signal<string | null>(null);
  readonly nuevo = signal('');
  readonly sugerencias = computed(() => this.productos.sugerencias(this.nuevo()));

  async ngOnInit(): Promise<void> {
    try {
      const lista = await this.listas.obtenerOCrear();
      this.lista.set(lista);
      await this.productos.cargar(lista.id);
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

