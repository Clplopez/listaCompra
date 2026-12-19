import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  await auth.listo;
  return auth.autenticado() ? true : inject(Router).parseUrl('/login');
};

export const invitadoGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  await auth.listo;
  return auth.autenticado() ? inject(Router).parseUrl('/') : true;
};