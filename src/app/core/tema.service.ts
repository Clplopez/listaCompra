import { Injectable } from '@angular/core';

export const COLOR_POR_DEFECTO = '#059669';

/** Cambia el color principal de la app en tiempo real. */
@Injectable({ providedIn: 'root' })
export class TemaService {
  aplicar(color: string = COLOR_POR_DEFECTO): void {
    // Todas las clases de Tailwind "primario" usan esta variable CSS.
    document.documentElement.style.setProperty('--color-primario', color);
    // Texto blanco sobre colores oscuros y casi negro sobre colores claros
    const estilo = document.documentElement.style;
    if (esClaro(color)) {
      estilo.setProperty('--color-sobre-primario', '#1e293b');
      // El "oscuro" de un color muy claro sigue siendo claro: usamos casi negro
      estilo.setProperty('--color-primario-oscuro', '#1e293b');
    } else {
      estilo.setProperty('--color-sobre-primario', '#ffffff');
      estilo.removeProperty('--color-primario-oscuro'); // vuelve al calculado en styles.css
    }
    // Color de la barra de estado del móvil.
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
  }
}

/**
 * ¿Es un color claro? Usa la luminancia relativa de la norma WCAG:
 * el verde "pesa" mucho más que el azul para el ojo humano.
 */
function esClaro(hex: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminancia = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Por encima de ~0.18, el texto oscuro contrasta más que el blanco
  return luminancia > 0.18;
}
