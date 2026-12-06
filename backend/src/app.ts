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

  // Configuración de CORS (permite cookies HttpOnly desde el frontend)
  const corsOrigin = process.env.CORS_ORIGIN || 'http://localhost:5173';
  app.use(cors({
    origin: corsOrigin === '*' ? true : corsOrigin.split(',').map(o => o.trim()),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  }));

  // Middlewares de parseo
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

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
