import express, { Express, RequestHandler } from 'express';
import cors from 'cors';
import * as helmetModule from 'helmet';
import authRoutes from './routes/auth.routes.js';
import healthRoutes from './routes/health.routes.js';
import inventoryRoutes from './routes/inventory.routes.js';
import productsRoutes from './routes/products.routes.js';
import ordersRoutes from './routes/orders.routes.js';
import dispatchesRoutes from './routes/dispatches.routes.js';
import storedStockRoutes from './routes/storedStock.routes.js';
import { requestLogger } from './middleware/logger.js';
import { notFoundHandler } from './middleware/notFoundHandler.js';
import { errorHandler } from './middleware/errorHandler.js';

export function createApp(): Express {
  const app = express();

  // Confiar en el primer proxy (necesario para cookies Secure y rate-limit detrás de HTTPS/Render/Railway/Nginx)
  app.set('trust proxy', 1);

  // Cabeceras de seguridad HTTP
  const helmetRaw = helmetModule as unknown as
    | (() => RequestHandler)
    | { default: () => RequestHandler };
  const helmetMiddleware = typeof helmetRaw === 'function' ? helmetRaw : helmetRaw.default;
  app.use(helmetMiddleware());

  // Configuración de CORS (permite cookies HttpOnly solo desde orígenes explícitos)
  const rawCorsOrigin = process.env.CORS_ORIGIN || 'http://localhost:5173';
  const parsedOrigins = rawCorsOrigin
    .split(',')
    .map(o => o.trim())
    .filter(o => o.length > 0 && o !== '*');
  if (rawCorsOrigin.includes('*')) {
    console.warn('[Security] CORS_ORIGIN="*" ignorado por seguridad con credentials:true; usa orígenes explícitos.');
  }
  const allowedOrigins = parsedOrigins.length > 0 ? parsedOrigins : ['http://localhost:5173'];
  const allowedOriginSet = new Set(allowedOrigins);

  app.use(cors({
    origin: (origin, callback) => {
      if (!origin || allowedOriginSet.has(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  }));

  // Protección CSRF basada en Origin/Referer para peticiones mutadoras desde navegador
  const mutatingMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
  app.use((req, res, next) => {
    if (!mutatingMethods.has(req.method)) {
      next();
      return;
    }

    const originHeader = req.headers.origin;
    if (originHeader) {
      if (!allowedOriginSet.has(originHeader)) {
        res.status(403).json({
          success: false,
          error: 'Acceso denegado: origen de petición no permitido'
        });
        return;
      }
      next();
      return;
    }

    const refererHeader = req.headers.referer;
    if (refererHeader) {
      try {
        const refOrigin = new URL(refererHeader).origin;
        if (!allowedOriginSet.has(refOrigin)) {
          res.status(403).json({
            success: false,
            error: 'Acceso denegado: referencia de petición no permitida'
          });
          return;
        }
      } catch {
        res.status(403).json({
          success: false,
          error: 'Acceso denegado: cabecera Referer inválida'
        });
        return;
      }
    }

    next();
  });

  // Middleware de parseo JSON (sin urlencoded para evitar CSRF vía formularios HTML)
  app.use(express.json());

  // Logger de peticiones
  app.use(requestLogger);

  // Ruta base informativa
  app.get('/', (_req, res) => {
    res.json({
      name: 'API de Inventario y Producción Celiciosa',
      version: '1.2.0',
      status: 'online',
      endpoints: {
        health: '/api/health',
        auth: '/api/auth',
        items: '/api/items',
        products: '/api/products',
        orders: '/api/orders',
        dispatches: '/api/dispatches',
        storedStock: '/api/stored-stock'
      }
    });
  });

  // Rutas de la API
  app.use('/api/auth', authRoutes);
  app.use('/api/health', healthRoutes);
  app.use('/api/items', inventoryRoutes);
  app.use('/api/products', productsRoutes);
  app.use('/api/orders', ordersRoutes);
  app.use('/api/dispatches', dispatchesRoutes);
  app.use('/api/stored-stock', storedStockRoutes);

  // Manejador 404 (rutas no encontradas)
  app.use(notFoundHandler);

  // Manejador global de errores
  app.use(errorHandler);

  return app;
}

export default createApp();
