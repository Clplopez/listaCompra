import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ProductosService } from '../../../core/productos.service';
import { Producto } from '../../../core/modelos';

/**
 * Campo para añadir productos con sugerencias. Se usa arriba del todo y
 * dentro de cada categoría. No guarda nada por sí mismo: avisa al padre con
 * dos eventos y el padre decide qué hacer.
 */
@Component({
  selector: 'app-campo-anadir',
  imports: [FormsModule],
  templateUrl: './campo-anadir.html',
})
export class CampoAnadir {
  private readonly productos = inject(ProductosService);

  /** Texto gris del campo, p. ej. "Añadir a Fruta y verdura…". */
  readonly placeholder = input('Añadir producto…');

  /** Se escribió un nombre y se pulsó Añadir (o Intro sin sugerencias). */
  readonly anadir = output<string>();
  /** Se eligió una de las sugerencias. */
  readonly elegir = output<Producto>();

  readonly texto = signal('');
  /** Se ocultan con Escape hasta que vuelvas a escribir. */
  readonly ocultarSugerencias = linkedSignal({ source: this.texto, computation: () => false });
  readonly sugerencias = computed(() =>
    this.ocultarSugerencias() ? [] : this.productos.sugerencias(this.texto()),
  );
  /** Sugerencia resaltada. Vuelve a 0 cada vez que cambian las sugerencias. */
  readonly resaltada = linkedSignal({ source: this.sugerencias, computation: () => 0 });

  enviar(): void {
    if (!this.texto().trim()) return;
    this.anadir.emit(this.texto());
    this.texto.set('');
  }

  elegirSugerencia(producto: Producto): void {
    this.elegir.emit(producto);
    this.texto.set('');
  }

  /** Flechas para elegir sugerencia, Intro para añadirla, Escape para ocultarlas. */
  tecla(evento: KeyboardEvent): void {
    const total = this.sugerencias().length;
    if (total === 0) return; // sin sugerencias, Intro envía el formulario normal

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
        this.elegirSugerencia(this.sugerencias()[this.resaltada()]);
        break;
      case 'Escape':
        this.ocultarSugerencias.set(true);
        break;
    }
  }
}
