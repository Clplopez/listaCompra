import { Routes } from '@angular/router';
import { authGuard, invitadoGuard, irAUltimaLista } from './core/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [invitadoGuard],
    loadComponent: () => import('./pages/login/login').then((m) => m.Login),
  },
  {
    // Cada lista tiene su dirección: /lista/<id>
    path: 'lista/:id',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/lista/lista').then((m) => m.ListaPage),
  },
  {
    // "/" redirige a la última lista abierta (children vacío: no pinta nada).
    path: '',
    pathMatch: 'full',
    canActivate: [irAUltimaLista],
    children: [],
  },
  { path: '**', redirectTo: '' },
];
