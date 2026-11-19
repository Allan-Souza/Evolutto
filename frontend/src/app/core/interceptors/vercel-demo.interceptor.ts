import { HttpInterceptorFn } from '@angular/common/http';

/**
 * Em produção na Vercel (hostname !== localhost), redireciona as chamadas de
 * http://localhost:8080/api/v1/... para a Vercel Serverless Function /api/v1/...
 * conectada ao banco compartilhado Neon PostgreSQL (evolutto-db).
 */
export const vercelDemoInterceptor: HttpInterceptorFn = (req, next) => {
  const isLocal =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  if (!isLocal && req.url.startsWith('http://localhost:8080/api/v1')) {
    const cloudReq = req.clone({
      url: req.url.replace('http://localhost:8080/api/v1', '/api/v1')
    });
    return next(cloudReq);
  }

  return next(req);
};
