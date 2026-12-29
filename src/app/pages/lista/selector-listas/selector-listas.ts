import { Component, inject, input, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ListaService } from '../../../core/lista.service';
import { Lista } from '../../../core/modelos';

/** Panel para cambiar de lista, crear, renombrar y borrar listas. */
@Component({
  selector: 'app-selector-listas',
  imports: [FormsModule],
  templateUrl: './selector-listas.html',
})
export class SelectorListas implements OnInit {
  private readonly listas = inject(ListaService);
  private readonly router = inject(Router);

  /** La lista que está abierta ahora. */
  readonly actual = input.required<Lista>();
  /** Avisa al padre para que cierre el panel. */
  readonly cerrar = output<void>();
  /** Pide al padre que abra el panel de categorías. */
  readonly categorias = output<void>();
  /** Avisa al padre de que ha cambiado el fondo (para pintarlo ya). */
  readonly fondoCambiado = output<string | null>();
  /** Mientras se sube la imagen, para desactivar el botón. */
  readonly subiendo = signal(false);

  readonly mias = signal<Lista[]>([]);
  readonly nueva = signal('');
  readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    await this.recargar();
  }

  private async recargar(): Promise<void> {
    try {
      this.mias.set(await this.listas.listar());
    } catch (e) {
      console.error(e);
      this.error.set('No se pudieron cargar tus listas.');
    }
  }

  async abrir(lista: Lista): Promise<void> {
    this.cerrar.emit();
    await this.router.navigate(['/lista', lista.id]);
  }

  async crear(): Promise<void> {
    if (!this.nueva().trim()) return;
    try {
      const creada = await this.listas.crear(this.nueva());
      this.nueva.set('');
      await this.abrir(creada);
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo crear la lista.');
    }
  }

  async renombrar(lista: Lista): Promise<void> {
    const nombre = prompt('Nuevo nombre de la lista', lista.nombre);
    if (!nombre?.trim()) return;
    try {
      await this.listas.renombrar(lista.id, nombre);
      await this.recargar();
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo renombrar la lista.');
    }
  }

  /** Al elegir una foto en el input de tipo file. */
  async elegirFondo(campo: HTMLInputElement): Promise<void> {
    const archivo = campo.files?.[0];
    campo.value = ''; // para poder elegir la misma foto otra vez
    if (!archivo) return;
    this.subiendo.set(true);
    this.error.set(null);
    try {
      const ruta = await this.listas.cambiarFondo(this.actual(), archivo);
      this.fondoCambiado.emit(ruta);
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo subir la imagen.');
    } finally {
      this.subiendo.set(false);
    }
  }

  async quitarFondo(): Promise<void> {
    try {
      await this.listas.quitarFondo(this.actual());
      this.fondoCambiado.emit(null);
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo quitar el fondo.');
    }
  }

  async borrar(lista: Lista): Promise<void> {
    if (!confirm(`¿Borrar la lista "${lista.nombre}" con todos sus productos? No se puede deshacer.`)) return;
    try {
      await this.listas.borrar(lista.id);
      if (lista.id === this.actual().id) {
        // Era la que tenías abierta: "/" te lleva a otra (o crea una nueva).
        this.cerrar.emit();
        await this.router.navigateByUrl('/');
      } else {
        await this.recargar();
      }
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo borrar la lista.');
    }
  }
}
