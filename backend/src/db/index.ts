import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';

dotenv.config();

declare global {
  var __celiciosaPrisma: PrismaClient | undefined;
}

export const isDatabaseConfigured = (): boolean => {
  const databaseUrl = process.env.DATABASE_URL || '';
  return Boolean(
    databaseUrl &&
      databaseUrl.startsWith('postgres') &&
      !databaseUrl.includes('[password]') &&
      !databaseUrl.includes('[YOUR-PASSWORD]') &&
      !databaseUrl.includes('[tu-proyecto]')
  );
};

export function getPrisma(): PrismaClient | null {
  if (!isDatabaseConfigured()) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('DATABASE_URL no está configurada o no es válida en producción.');
    }
    return null;
  }

  if (!globalThis.__celiciosaPrisma) {
    globalThis.__celiciosaPrisma = new PrismaClient({
      log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error']
    });
  }

  return globalThis.__celiciosaPrisma;
}

export async function disconnectPrisma(): Promise<void> {
  if (globalThis.__celiciosaPrisma) {
    await globalThis.__celiciosaPrisma.$disconnect();
    globalThis.__celiciosaPrisma = undefined;
  }
}
