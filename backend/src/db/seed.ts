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

  // 3. Cargar Insumos del Taller (idempotente por id o nombre)
  const itemIdMap = new Map<string, string>();
  for (const item of seedItems) {
    const existingItem = await prisma.item.findFirst({
      where: {
        OR: [{ id: item.id }, { name: item.name }]
      }
    });

    if (existingItem) {
      itemIdMap.set(item.id, existingItem.id);
    } else {
      const created = await prisma.item.create({
        data: {
          id: item.id,
          name: item.name,
          category: item.category,
          quantity: item.quantity,
          unit: item.unit,
          minThreshold: item.minThreshold,
          maxThreshold: item.maxThreshold
        }
      });
      itemIdMap.set(item.id, created.id);
    }
  }
  console.log(`   🧁 ${seedItems.length} insumos de Celiciosa cargados en el inventario.`);

  // 4. Cargar Productos y Recetas (primero Recetas Base creando su StoredStock, luego Despacho)
  const orderedSeedProducts = [
    ...seedProducts.filter(p => p.type === 'base'),
    ...seedProducts.filter(p => p.type === 'dispatch')
  ];
  const storedStockIdMap = new Map<string, string>();

  for (const prod of orderedSeedProducts) {
    const existing = await prisma.product.findFirst({
      where: {
        OR: [{ id: prod.id }, { name: prod.name }]
      },
      include: {
        storedStock: true,
        ingredients: {
          include: { item: true }
        }
      }
    });

    if (!existing) {
      const createdProduct = await prisma.product.create({
        data: {
          id: prod.id,
          name: prod.name,
          type: prod.type,
          sellableDirectly: prod.type === 'base' ? prod.sellableDirectly : false,
          yieldQuantity: prod.yieldQuantity,
          yieldUnit: prod.yieldUnit,
          ingredients: {
            create: prod.ingredients.map(ing => ({
              itemId: ing.itemId ? (itemIdMap.get(ing.itemId) ?? ing.itemId) : null,
              storedStockId: ing.storedStockId
                ? (storedStockIdMap.get(ing.storedStockId) ?? ing.storedStockId)
                : null,
              quantity: ing.quantity
            }))
          },
          ...(prod.type === 'base'
            ? {
                storedStock: {
                  create: {
                    ...(prod.storedStockId ? { id: prod.storedStockId } : {}),
                    quantity: 0,
                    unit: prod.yieldUnit
                  }
                }
              }
            : {})
        },
        include: { storedStock: true }
      });

      if (prod.type === 'base' && prod.storedStockId && createdProduct.storedStock) {
        storedStockIdMap.set(prod.storedStockId, createdProduct.storedStock.id);
      }
      console.log(`   📦 Receta cargada [${prod.type}]: ${prod.name} (${prod.yieldQuantity} ${prod.yieldUnit})`);
    } else if (existing.type === 'base') {
      if (!existing.storedStock) {
        const createdStock = await prisma.storedStock.create({
          data: {
            ...(prod.storedStockId ? { id: prod.storedStockId } : {}),
            productId: existing.id,
            quantity: 0,
            unit: existing.yieldUnit
          }
        });
        if (prod.storedStockId) {
          storedStockIdMap.set(prod.storedStockId, createdStock.id);
        }
      } else if (prod.storedStockId) {
        storedStockIdMap.set(prod.storedStockId, existing.storedStock.id);
      }
    } else if (existing.type === 'dispatch') {
      const legacyIngredientIds = existing.ingredients
        .filter(ing => ing.item?.category === 'Elaborado')
        .map(ing => ing.id);
      const seedStoredIngredients = prod.ingredients.filter(ing => Boolean(ing.storedStockId));
      const missingStoredIngredients = seedStoredIngredients.filter(ing => {
        const resolvedId = storedStockIdMap.get(ing.storedStockId!) ?? ing.storedStockId!;
        return !existing.ingredients.some(exIng => exIng.storedStockId === resolvedId);
      });

      if (legacyIngredientIds.length > 0 || missingStoredIngredients.length > 0) {
        await prisma.$transaction(
          async tx => {
            if (legacyIngredientIds.length > 0) {
              await tx.productIngredient.deleteMany({
                where: { id: { in: legacyIngredientIds } }
              });
            }
            if (missingStoredIngredients.length > 0) {
              await tx.productIngredient.createMany({
                data: missingStoredIngredients.map(ing => ({
                  productId: existing.id,
                  storedStockId: storedStockIdMap.get(ing.storedStockId!) ?? ing.storedStockId!,
                  quantity: ing.quantity
                }))
              });
            }
          },
          { timeout: 20000 }
        );
        console.log(`   🔄 Receta de despacho sincronizada con StoredStock: ${existing.name}`);
      }
    }
  }

  // 5. Limpiar ítems heredados con categoría 'Elaborado' que ya no tienen referencias
  const removedLegacy = await prisma.item.deleteMany({
    where: {
      category: 'Elaborado',
      ingredients: { none: {} },
      consumptions: { none: {} },
      dispatchConsumptions: { none: {} }
    }
  });
  if (removedLegacy.count > 0) {
    console.log(`   🧹 ${removedLegacy.count} ítem(s) heredado(s) 'Elaborado' limpiados.`);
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
