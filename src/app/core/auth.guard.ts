import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { ListaService } from './lista.service';

// Importante: inject() solo funciona ANTES del primer await.

/** Solo deja pasar si hay sesión; si no, manda al login. */
export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.listo;
  return auth.autenticado() ? true : router.parseUrl('/login');
};

/** El login solo tiene sentido si NO hay sesión. */
export const invitadoGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.listo;
  return auth.autenticado() ? router.parseUrl('/') : true;
};

/** En "/" no hay nada que ver: te lleva a tu última lista (o al login). */
export const irAUltimaLista: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const listas = inject(ListaService);
  const router = inject(Router);
  await auth.listo;
  if (!auth.autenticado()) return router.parseUrl('/login');
  return router.parseUrl(`/lista/${await listas.idInicial()}`);
};
