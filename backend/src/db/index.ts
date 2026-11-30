import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';

dotenv.config();

const databaseUrl = process.env.DATABASE_URL || '';

export const isDatabaseConfigured = (): boolean => {
  return Boolean(
    databaseUrl &&
    databaseUrl.startsWith('postgres') &&
    !databaseUrl.includes('[password]') &&
    !databaseUrl.includes('[YOUR-PASSWORD]') &&
    !databaseUrl.includes('[tu-proyecto]')
  );
};

let prismaInstance: PrismaClient | null = null;

export function getPrisma(): PrismaClient | null {
  if (!isDatabaseConfigured()) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('DATABASE_URL no está configurada o no es válida en producción.');
    }
    return null;
  }

  if (!prismaInstance) {
    prismaInstance = new PrismaClient({
      log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error']
    });
  }

  return prismaInstance;
}

export async function disconnectPrisma(): Promise<void> {
  if (prismaInstance) {
    await prismaInstance.$disconnect();
  }
}
