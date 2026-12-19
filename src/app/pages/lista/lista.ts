import { Component, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { ListaService } from '../../core/lista.service';
import { Lista } from '../../core/modelos';

@Component({
  selector: 'app-lista',
  templateUrl: './lista.html',
})
export class ListaPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly listas = inject(ListaService);
  private readonly router = inject(Router);

  readonly lista = signal<Lista | null>(null);
  readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      this.lista.set(await this.listas.obtenerOCrear());
    } catch (e) {
      console.error(e);
      this.error.set('No se pudo cargar la lista.');
    }
  }

  async salir(): Promise<void> {
    await this.auth.salir();
    await this.router.navigateByUrl('/login');
  }
}