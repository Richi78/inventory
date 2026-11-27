import dotenv from 'dotenv';
import { createApp } from './app.js';
import { disconnectPrisma } from './db/index.js';

// Cargar variables de entorno
dotenv.config();

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 4000;
const app = createApp();

const server = app.listen(PORT, () => {
  console.log(`🚀 Servidor backend escuchando en http://localhost:${PORT}`);
  console.log(`📡 Endpoints disponibles:`);
  console.log(`   - GET  http://localhost:${PORT}/api/health`);
  console.log(`   - POST http://localhost:${PORT}/api/auth/login`);
  console.log(`   - GET  http://localhost:${PORT}/api/items`);
  console.log(`   - POST http://localhost:${PORT}/api/items`);
});

// Manejo de apagado graceful
const handleShutdown = async (signal: string) => {
  console.log(`\nRecibida señal ${signal}. Cerrando servidor HTTP y conexiones...`);
  server.close(async () => {
    await disconnectPrisma();
    console.log('Conexiones de Prisma cerradas con éxito.');
    process.exit(0);
  });
};

process.on('SIGINT', () => handleShutdown('SIGINT'));
process.on('SIGTERM', () => handleShutdown('SIGTERM'));
