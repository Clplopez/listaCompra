import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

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