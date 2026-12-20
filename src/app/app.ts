import { Component, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
})
export class App {
  private readonly swUpdate = inject(SwUpdate);

  /** true cuando el service worker ya ha descargado una versión nueva. */
  readonly hayVersionNueva = signal(false);

  constructor() {
    // En desarrollo (ng serve) el service worker está desactivado.
    if (!this.swUpdate.isEnabled) return;

    // Avisa cuando la versión nueva ya está descargada y lista para usarse.
    this.swUpdate.versionUpdates.subscribe((evento) => {
      if (evento.type === 'VERSION_READY') this.hayVersionNueva.set(true);
    });

    // Al volver a la app (p. ej. desbloquear el móvil), pregunta si hay versión nueva.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        this.swUpdate.checkForUpdate().catch((e) => console.error(e));
      }
    });
  }

  /** Activa la versión nueva y recarga la página para usarla. */
  async actualizar(): Promise<void> {
    await this.swUpdate.activateUpdate();
    document.location.reload();
  }
}
