import { Injectable } from '@angular/core';

export const COLOR_POR_DEFECTO = '#059669';

/** Cambia el color principal de la app en tiempo real. */
@Injectable({ providedIn: 'root' })
export class TemaService {
  aplicar(color: string = COLOR_POR_DEFECTO): void {
    // Todas las clases de Tailwind "primario" usan esta variable CSS.
    document.documentElement.style.setProperty('--color-primario', color);
    // Color de la barra de estado del móvil.
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
  }
}
