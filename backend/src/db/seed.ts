import { getPrisma, disconnectPrisma } from './index.js';
import { seedRoles, seedUsers } from '../data/seedUsers.js';
import { seedItems } from '../data/seedItems.js';
import { seedProducts } from '../data/seedProducts.js';

async function main() {
  const prisma = getPrisma();
  if (!prisma) {
    console.error('❌ DATABASE_URL no está configurada o no es válida.');
    process.exit(1);
  }

  console.log('🌱 Iniciando carga de datos iniciales en PostgreSQL...');

  // 1. Cargar Roles del Sistema (RBAC)
  for (const role of seedRoles) {
    await prisma.role.upsert({
      where: { name: role.name },
      update: {
        description: role.description,
        permissions: role.permissions,
        isSystem: role.isSystem
      },
      create: {
        id: role.id,
        name: role.name,
        description: role.description,
        permissions: role.permissions,
        isSystem: role.isSystem
      }
    });
    console.log(`   🛡️ Rol listo: ${role.name} (${role.permissions.length} permisos)`);
  }

  // 2. Cargar Usuarios vinculados a sus Roles
  for (const user of seedUsers) {
    const roleRecords = await prisma.role.findMany({
      where: {
        OR: [
          { id: { in: user.roleIds } },
          { name: { in: user.roleNames } }
        ]
      }
    });

    const isUserAdmin = user.role === 'admin' || roleRecords.some(r => r.name === 'Administrador');
    const accumulatedPermissions = isUserAdmin
      ? user.permissions
      : Array.from(new Set(roleRecords.flatMap(r => r.permissions)));

    await prisma.user.upsert({
      where: { email: user.email },
      update: {
        username: user.username,
        passwordHash: user.passwordHash,
        mustChangePassword: user.mustChangePassword,
        role: isUserAdmin ? 'admin' : 'user',
        permissions: accumulatedPermissions,
        roles: {
          set: roleRecords.map(r => ({ id: r.id }))
        }
      },
      create: {
        id: user.id,
        name: user.name,
        email: user.email,
        username: user.username,
        passwordHash: user.passwordHash,
        mustChangePassword: user.mustChangePassword,
        role: isUserAdmin ? 'admin' : 'user',
        permissions: accumulatedPermissions,
        roles: {
          connect: roleRecords.map(r => ({ id: r.id }))
        }
      }
    });
    console.log(`   👤 Usuario listo: ${user.name} (${user.email}) - Roles: ${roleRecords.map(r => r.name).join(', ')}`);
  }

  // 2. Cargar Insumos del Taller
  for (const item of seedItems) {
    await prisma.item.upsert({
      where: { id: item.id },
      update: {},
      create: {
        id: item.id,
        name: item.name,
        category: item.category,
        quantity: item.quantity,
        unit: item.unit,
        minThreshold: item.minThreshold,
        maxThreshold: item.maxThreshold
      }
    });
  }
  console.log(`   🧁 ${seedItems.length} insumos de Celiciosa cargados en el inventario.`);

  // 3. Cargar Productos y Recetas
  for (const prod of seedProducts) {
    const existing = await prisma.product.findUnique({ where: { id: prod.id } });
    if (!existing) {
      await prisma.product.create({
        data: {
          id: prod.id,
          name: prod.name,
          yieldQuantity: prod.yieldQuantity,
          yieldUnit: prod.yieldUnit,
          ingredients: {
            create: prod.ingredients.map(ing => ({
              itemId: ing.itemId,
              quantity: ing.quantity
            }))
          }
        }
      });
      console.log(`   📦 Receta cargada: ${prod.name} (${prod.yieldQuantity} ${prod.yieldUnit})`);
    }
  }

  console.log('✅ Base de datos inicializada con éxito.');
}

main()
  .catch((e) => {
    console.error('❌ Error durante el seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await disconnectPrisma();
  });
