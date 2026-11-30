import { createApp } from './dist/app.js';

function extractAuthCookie(res) {
  const setCookies =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : [res.headers.get('set-cookie')].filter(Boolean);
  const authSetCookie = setCookies.find(c => c.startsWith('inventory_token='));
  if (!authSetCookie) {
    throw new Error('No se recibió la cookie HttpOnly inventory_token en Set-Cookie');
  }
  if (!/httponly/i.test(authSetCookie) || !/samesite=lax/i.test(authSetCookie)) {
    throw new Error(`La cookie debe incluir HttpOnly y SameSite=Lax: ${authSetCookie}`);
  }
  return authSetCookie.split(';')[0];
}

const app = createApp();
const server = app.listen(0, async () => {
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Invalid address');
    const port = address.port;
    const baseUrl = `http://127.0.0.1:${port}`;
    console.log(`[TEST] Server running on port ${port}`);

    // 1. Iniciar sesión como Administrador usando EMAIL (debe emitir cookie HttpOnly y no exponer token en JSON)
    const adminLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@celiciosa.com', password: 'Password123!' })
    });
    const adminData = await adminLoginRes.json();
    if (!adminLoginRes.ok) throw new Error(adminData.error || 'Fallo login admin con email');
    if (adminData.data.token !== undefined) {
      throw new Error('El JWT no debe exponerse en el cuerpo JSON de /api/auth/login');
    }
    const adminCookie = extractAuthCookie(adminLoginRes);
    console.log(`[TEST] Login Admin con EMAIL + cookie HttpOnly: OK (${adminData.data.user.name}) - username: ${adminData.data.user.username}`);

    // 1b. Iniciar sesión como Administrador usando USERNAME ('admin') en campo identifier
    const adminLoginByUsernameRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'admin', password: 'Password123!' })
    });
    const adminDataByUsername = await adminLoginByUsernameRes.json();
    if (!adminLoginByUsernameRes.ok) throw new Error(adminDataByUsername.error || 'Fallo login admin con username');
    console.log(`[TEST] Login Admin con USERNAME ('admin'): OK (${adminDataByUsername.data.user.email})`);

    // 2. Crear roles temporales aislados para pruebas RBAC (para no depender de cambios en roles existentes)
    const testOpRoleRes = await fetch(`${baseUrl}/api/auth/roles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        name: `TestOperador_${Date.now()}`,
        permissions: ['inventory:view', 'inventory:adjust']
      })
    });
    const operatorRole = (await testOpRoleRes.json()).data;

    const testBakerRoleRes = await fetch(`${baseUrl}/api/auth/roles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        name: `TestPastelero_${Date.now()}`,
        permissions: ['products:view', 'products:manage']
      })
    });
    const bakerRole = (await testBakerRoleRes.json()).data;
    console.log(`[TEST] Roles temporales para prueba: Operador (${operatorRole.id}) y Pastelero (${bakerRole.id})`);

    // 3. Crear usuario con MÚLTIPLES ROLES (Operador + Pastelero) y USERNAME opcional
    const multiRoleEmail = `staff_multi_${Date.now()}@celiciosa.com`;
    const uniqueUsername = `laura_${Date.now()}`;
    const createUserRes = await fetch(`${baseUrl}/api/auth/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie
      },
      body: JSON.stringify({
        name: 'Laura Pastelera y Operadora',
        email: multiRoleEmail,
        username: uniqueUsername,
        password: 'Password123!',
        roleIds: [operatorRole.id, bakerRole.id]
      })
    });
    const createdUserData = await createUserRes.json();
    if (!createUserRes.ok) throw new Error(createdUserData.error || 'Error al crear usuario multi-rol');
    const newUser = createdUserData.data;
    console.log(`[TEST] Usuario con múltiples roles y username creado: ${newUser.name} (@${newUser.username})`);
    console.log(`       Roles asignados: ${JSON.stringify(newUser.roleNames)}`);
    console.log(`       Permisos acumulados (${newUser.permissions.length}): ${JSON.stringify(newUser.permissions)}`);

    // 4. Iniciar sesión usando el USERNAME de Laura
    const loginLauraByUsernameRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: uniqueUsername, password: 'Password123!' })
    });
    const loginLauraData = await loginLauraByUsernameRes.json();
    if (!loginLauraByUsernameRes.ok) throw new Error(loginLauraData.error || 'Fallo login laura con username');
    const userCookie = extractAuthCookie(loginLauraByUsernameRes);
    console.log(`[TEST] Login exitoso de Laura usando su USERNAME ('${uniqueUsername}')`);

    // 4b. Iniciar sesión usando el EMAIL de Laura
    const loginLauraByEmailRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: multiRoleEmail, password: 'Password123!' })
    });
    if (!loginLauraByEmailRes.ok) throw new Error('Fallo login laura con email');
    console.log(`[TEST] Login exitoso de Laura usando su EMAIL ('${multiRoleEmail}')`);

    // Laura tiene 'inventory:adjust' (por Operador) -> debe poder ajustar stock (no 403)
    const adjustRes = await fetch(`${baseUrl}/api/items/item-1/adjust`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: userCookie
      },
      body: JSON.stringify({ type: 'in', amount: 50, reason: 'Prueba multi-rol' })
    });
    console.log(`[TEST] Acción de Operador (ajuste stock): Status ${adjustRes.status} (esperado 200)`);
    if (!adjustRes.ok) throw new Error(`Falló ajuste de stock con status ${adjustRes.status}`);
    await fetch(`${baseUrl}/api/items/item-1/adjust`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ type: 'out', amount: 50, reason: 'Revertir prueba multi-rol' })
    });

    // Laura también tiene 'products:manage' (por Pastelero) -> debe poder crear productos (no 403)
    const prodRes = await fetch(`${baseUrl}/api/products`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: userCookie
      },
      body: JSON.stringify({
        name: `Galletas Multirol ${Date.now()}`,
        yieldQuantity: 12,
        yieldUnit: 'unidades',
        ingredients: [{ itemId: 'item-1', quantity: 150 }]
      })
    });
    console.log(`[TEST] Acción de Pastelero (crear receta): Status ${prodRes.status} (esperado 201)`);
    if (!prodRes.ok) throw new Error(`Falló creación de producto con status ${prodRes.status}`);
    const createdProd = await prodRes.json();

    // 5. Modificar usuario: Quitar el rol Pastelero (dejar solo Operador)
    const updateRes = await fetch(`${baseUrl}/api/auth/users/${newUser.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie
      },
      body: JSON.stringify({
        roleIds: [operatorRole.id]
      })
    });
    const updatedUserData = await updateRes.json();
    console.log(`[TEST] Usuario actualizado a un solo rol: ${JSON.stringify(updatedUserData.data.roleNames)}`);
    console.log(`       Nuevos permisos acumulados: ${JSON.stringify(updatedUserData.data.permissions)}`);

    // 6. Con la MISMA cookie ya logeada (userCookie), Laura ya NO tiene 'products:manage' -> debe responder 403 al instante
    const blockedProdRes = await fetch(`${baseUrl}/api/products`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: userCookie
      },
      body: JSON.stringify({
        name: `Galletas Prohibidas ${Date.now()}`,
        yieldQuantity: 12,
        yieldUnit: 'unidades',
        ingredients: [{ itemId: 'item-1', quantity: 150 }]
      })
    });
    console.log(`[TEST] Cookie existente tras quitar rol Pastelero -> POST /api/products: Status ${blockedProdRes.status} (esperado 403)`);
    if (blockedProdRes.status !== 403) {
      throw new Error(`Esperado 403 con cookie existente tras remover rol, obtenido ${blockedProdRes.status}`);
    }

    // 6b. Verificar /api/auth/me con la misma userCookie refleja permisos actualizados
    const meAfterRemoveRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: userCookie }
    });
    const meAfterRemove = (await meAfterRemoveRes.json()).data;
    if (meAfterRemove.permissions.includes('products:manage')) {
      throw new Error('/api/auth/me sigue mostrando products:manage');
    }
    console.log(`[TEST] /api/auth/me refleja cambios en tiempo real (${meAfterRemove.permissions.length} permisos)`);

    // 6c. Probar edición directa de PERMISOS DE UN ROL mientras Laura ya está logueada
    const customRoleRes = await fetch(`${baseUrl}/api/auth/roles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        name: `RolDinamico_${Date.now()}`,
        description: 'Prueba actualización en vivo',
        permissions: ['inventory:view']
      })
    });
    const customRole = (await customRoleRes.json()).data;

    // Asignar ese rol dinámico a Laura
    await fetch(`${baseUrl}/api/auth/users/${newUser.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ roleIds: [customRole.id] })
    });

    // Ahora agregar 'products:manage' al rol dinámico SIN que Laura vuelva a iniciar sesión
    await fetch(`${baseUrl}/api/auth/roles/${customRole.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ permissions: ['inventory:view', 'products:manage'] })
    });

    const meAfterRoleEditRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: userCookie }
    });
    const meAfterRoleEdit = (await meAfterRoleEditRes.json()).data;
    console.log(`[TEST] Permisos de Laura tras editar su Rol en vivo (sin re-login): ${JSON.stringify(meAfterRoleEdit.permissions)}`);
    if (!meAfterRoleEdit.permissions.includes('products:manage')) {
      throw new Error('Los cambios al rol no se reflejaron en el usuario ya logeado');
    }

    // Quitar rol dinámico antes de borrarlo
    await fetch(`${baseUrl}/api/auth/users/${newUser.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ roleIds: [operatorRole.id] })
    });
    await fetch(`${baseUrl}/api/auth/roles/${customRole.id}`, {
      method: 'DELETE',
      headers: { Cookie: adminCookie }
    });

    // 7. Limpiar datos de prueba de Laura
    await fetch(`${baseUrl}/api/products/${createdProd.data.id}`, {
      method: 'DELETE',
      headers: { Cookie: adminCookie }
    });
    await fetch(`${baseUrl}/api/auth/users/${newUser.id}`, {
      method: 'DELETE',
      headers: { Cookie: adminCookie }
    });
    console.log(`[TEST] Limpieza de usuario temporal Laura completada.`);

    // =========================================================================
    // 8. PRUEBA DEL FLUJO: USERNAME COMO CONTRASEÑA INICIAL, CAMBIO OBLIGATORIO Y REINICIO
    // =========================================================================
    console.log('\n--- PRUEBA: USERNAME COMO PASSWORD INICIAL, CAMBIO FORZADO Y REINICIO POR ADMIN ---');
    const autoUserEmail = `carlos_${Date.now()}@celiciosa.com`;
    const autoUsername = `carlos_${Date.now()}`;

    // 8a. Crear cuenta SIN enviar contraseña (la contraseña inicial debe ser su username)
    const createAutoUserRes = await fetch(`${baseUrl}/api/auth/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie
      },
      body: JSON.stringify({
        name: 'Carlos Aprendiz',
        email: autoUserEmail,
        username: autoUsername,
        roleIds: [operatorRole.id]
      })
    });
    const createAutoUserData = await createAutoUserRes.json();
    if (!createAutoUserRes.ok) throw new Error(createAutoUserData.error || 'Error al crear usuario sin password');
    const carlosUser = createAutoUserData.data;
    console.log(`[TEST] Usuario creado sin contraseña manual: ${carlosUser.name} (@${carlosUser.username})`);
    console.log(`       Flag mustChangePassword inicial: ${carlosUser.mustChangePassword} (esperado true)`);
    if (!carlosUser.mustChangePassword) throw new Error('mustChangePassword debería ser true al nacer la cuenta');

    // 8b. Iniciar sesión usando su propio username como contraseña
    const loginCarlosRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: autoUsername, password: autoUsername })
    });
    const loginCarlosData = await loginCarlosRes.json();
    if (!loginCarlosRes.ok) throw new Error(loginCarlosData.error || 'Error al loguear con username como password');
    console.log(`[TEST] Login exitoso de Carlos usando su username '${autoUsername}' como contraseña`);
    console.log(`       Sesión generada con mustChangePassword = ${loginCarlosData.data.user.mustChangePassword}`);
    if (!loginCarlosData.data.user.mustChangePassword) throw new Error('Login debería reportar mustChangePassword: true');
    const carlosCookie = extractAuthCookie(loginCarlosRes);

    // 8c. Intentar cambiar la contraseña por su mismo username (debe fallar)
    const changeToSameRes = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: carlosCookie
      },
      body: JSON.stringify({
        newPassword: autoUsername,
        confirmPassword: autoUsername
      })
    });
    console.log(`[TEST] Intento de usar el mismo username como nueva contraseña: Status ${changeToSameRes.status} (esperado 400)`);
    if (changeToSameRes.ok) throw new Error('Debería rechazar nueva contraseña idéntica al username');

    // 8c-1. Validar política de contraseña segura: Menos de 8 caracteres
    const shortPassRes = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: carlosCookie },
      body: JSON.stringify({ newPassword: 'Ab1!', confirmPassword: 'Ab1!' })
    });
    console.log(`[TEST] Contraseña < 8 caracteres: Status ${shortPassRes.status} (esperado 400)`);
    if (shortPassRes.ok) throw new Error('Debería rechazar contraseña corta (< 8 caracteres)');

    // 8c-2. Validar política: Sin mayúscula
    const noUpperRes = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: carlosCookie },
      body: JSON.stringify({ newPassword: 'password123!', confirmPassword: 'password123!' })
    });
    console.log(`[TEST] Contraseña sin mayúscula: Status ${noUpperRes.status} (esperado 400)`);
    if (noUpperRes.ok) throw new Error('Debería rechazar contraseña sin mayúscula');

    // 8c-3. Validar política: Sin número
    const noDigitRes = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: carlosCookie },
      body: JSON.stringify({ newPassword: 'PasswordSpecial!', confirmPassword: 'PasswordSpecial!' })
    });
    console.log(`[TEST] Contraseña sin dígitos: Status ${noDigitRes.status} (esperado 400)`);
    if (noDigitRes.ok) throw new Error('Debería rechazar contraseña sin dígitos');

    // 8c-4. Validar política: Sin carácter especial
    const noSpecialRes = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: carlosCookie },
      body: JSON.stringify({ newPassword: 'Password1234', confirmPassword: 'Password1234' })
    });
    console.log(`[TEST] Contraseña sin carácter especial: Status ${noSpecialRes.status} (esperado 400)`);
    if (noSpecialRes.ok) throw new Error('Debería rechazar contraseña sin caracteres especiales');

    // 8d. Cambiar la contraseña a una nueva contraseña que SÍ cumple todos los requisitos
    const newSecurePass = 'ClaveSegura2026!';
    const changeValidRes = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: carlosCookie
      },
      body: JSON.stringify({
        newPassword: newSecurePass,
        confirmPassword: newSecurePass
      })
    });
    const changeValidData = await changeValidRes.json();
    if (!changeValidRes.ok) throw new Error(changeValidData.error || 'Fallo cambio de contraseña');
    if (changeValidData.data.token !== undefined) {
      throw new Error('El JWT no debe exponerse en /api/auth/change-password');
    }
    extractAuthCookie(changeValidRes);
    console.log(`[TEST] Contraseña cambiada con éxito. mustChangePassword: ${changeValidData.data.user.mustChangePassword} (esperado false)`);
    if (changeValidData.data.user.mustChangePassword) throw new Error('mustChangePassword debería ser false tras actualizarla');

    // Verificar que la cookie anterior (antes de cambiar contraseña) quedó revocada en servidor
    const oldCookieMeRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: carlosCookie }
    });
    if (oldCookieMeRes.status !== 401) {
      throw new Error(`Cookie antigua tras change-password debería devolver 401, devolvió ${oldCookieMeRes.status}`);
    }

    // 8e. Verificar que el password viejo (username) ya NO funciona
    const oldLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: autoUsername, password: autoUsername })
    });
    console.log(`[TEST] Intento de login con username anterior como password: Status ${oldLoginRes.status} (esperado 401)`);
    if (oldLoginRes.ok) throw new Error('El password antiguo no debería funcionar');

    // 8f. Verificar que el nuevo password funciona y entra con mustChangePassword = false
    const newLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: autoUsername, password: newSecurePass })
    });
    const newLoginData = await newLoginRes.json();
    if (!newLoginRes.ok) throw new Error(newLoginData.error || 'Fallo login con nueva clave');
    const carlosNewCookie = extractAuthCookie(newLoginRes);
    console.log(`[TEST] Login exitoso con nueva clave. mustChangePassword: ${newLoginData.data.user.mustChangePassword}`);

    // 8f-1. Verificar que POST /api/auth/logout limpia la cookie Y revoca el JWT en servidor
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: carlosNewCookie }
    });
    const logoutCookies =
      typeof logoutRes.headers.getSetCookie === 'function'
        ? logoutRes.headers.getSetCookie()
        : [logoutRes.headers.get('set-cookie')].filter(Boolean);
    if (!logoutRes.ok || !logoutCookies.some(c => c.startsWith('inventory_token=;'))) {
      throw new Error('POST /api/auth/logout no limpió la cookie inventory_token');
    }
    const revokedAfterLogoutRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: carlosNewCookie }
    });
    if (revokedAfterLogoutRes.status !== 401) {
      throw new Error(`Token tras logout debería ser rechazado con 401, devolvió ${revokedAfterLogoutRes.status}`);
    }
    console.log('[TEST] POST /api/auth/logout limpia la cookie HttpOnly y revoca el token en servidor.');

    // Verificar que POST /api/auth/register no es accesible sin ser Admin
    const publicRegRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Intruso', email: 'intruso@celiciosa.com', username: 'intruso' })
    });
    if (publicRegRes.status !== 401) {
      throw new Error(`POST /api/auth/register sin autenticación debe devolver 401, devolvió ${publicRegRes.status}`);
    }

    // 8g. El Administrador reinicia la contraseña de Carlos
    const resetRes = await fetch(`${baseUrl}/api/auth/users/${carlosUser.id}/reset-password`, {
      method: 'POST',
      headers: { Cookie: adminCookie }
    });
    const resetData = await resetRes.json();
    if (!resetRes.ok) throw new Error(resetData.error || 'Fallo al reiniciar contraseña');
    console.log(`[TEST] Admin reinició la contraseña: ${resetData.message}`);

    // 8h. Carlos inicia sesión con su username y nuevamente se le exige cambiar contraseña
    const postResetLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: autoUsername, password: autoUsername })
    });
    const postResetData = await postResetLoginRes.json();
    if (!postResetLoginRes.ok) throw new Error(postResetData.error || 'Fallo login tras reset');
    console.log(`[TEST] Login tras reset exitoso con username. mustChangePassword: ${postResetData.data.user.mustChangePassword} (esperado true)`);
    if (!postResetData.data.user.mustChangePassword) throw new Error('Tras reset mustChangePassword debe ser true');

    // 8i. Limpiar usuario Carlos y roles temporales
    await fetch(`${baseUrl}/api/auth/users/${carlosUser.id}`, {
      method: 'DELETE',
      headers: { Cookie: adminCookie }
    });
    await fetch(`${baseUrl}/api/auth/roles/${operatorRole.id}`, {
      method: 'DELETE',
      headers: { Cookie: adminCookie }
    });
    await fetch(`${baseUrl}/api/auth/roles/${bakerRole.id}`, {
      method: 'DELETE',
      headers: { Cookie: adminCookie }
    });
    console.log(`[TEST] Limpieza de usuario Carlos y roles temporales completada.`);

    // =========================================================================
    // 9. PRUEBA DE ORDEN DEL DÍA: MEDIAS RECETAS, DESCUENTO AL INVENTARIO, CONSUMO POR DÍA Y PAGINACIÓN
    // =========================================================================
    console.log('\n--- PRUEBA: HORNEADO POR FRACCIONES, DESCUENTO DE STOCK Y RESUMEN DIARIO PAGINADO ---');
    // Crear insumo temporal con stock 500 para no depender ni alterar el inventario real
    const testItemRes = await fetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        name: `Insumo Test ${Date.now()}`,
        category: 'Ingrediente',
        quantity: 500,
        unit: 'g',
        minThreshold: 50,
        maxThreshold: 300
      })
    });
    const testItem = (await testItemRes.json()).data;
    const initialQty = testItem.quantity;

    // Crear producto de prueba que usa 100 unidades de testItem por receta completa
    const testProdRes = await fetch(`${baseUrl}/api/products`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        name: `Panecillos Test ${Date.now()}`,
        yieldQuantity: 20,
        yieldUnit: 'piezas',
        ingredients: [{ itemId: testItem.id, quantity: 100 }]
      })
    });
    const testProd = (await testProdRes.json()).data;

    const testDate1 = '2099-01-10';
    const testDate2 = '2099-01-11';

    // Tanda 1 (2099-01-10): Media receta (0.5 -> descuenta 50) con outcome por defecto ('Horneado correcto')
    const ord1Res = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        date: testDate1,
        notes: 'Tanda mañana media receta',
        force: true,
        items: [{ productId: testProd.id, recipesCount: 0.5 }]
      })
    });
    const ord1 = (await ord1Res.json()).data;
    if (!ord1Res.ok) throw new Error('Error creando orden media receta');
    if (ord1.outcome !== 'Horneado correcto' || ord1.createdByUsername !== 'admin' || !ord1.createdByName) {
      throw new Error(`Metadatos por defecto en ord1 incorrectos: outcome=${ord1.outcome}, createdBy=${ord1.createdByName} (${ord1.createdByUsername})`);
    }
    if (ord1.items[0].yieldTotal !== 10 || ord1.items[0].usableYield !== 10) {
      throw new Error(`usableYield por defecto en ord1 incorrecto: yieldTotal=${ord1.items[0].yieldTotal}, usableYield=${ord1.items[0].usableYield}`);
    }
    console.log(`[TEST] Tanda 1 registrada por ${ord1.createdByName} (@${ord1.createdByUsername}) · Resultado: ${ord1.outcome}`);

    // Tanda 2 (2099-01-10): Un cuarto de receta (0.25 -> descuenta 25, esperado 5, aprovechable 4) con incidente y tags de cocina
    const ord2Res = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        date: testDate1,
        notes: 'Tanda tarde cuarto de receta',
        outcome: 'Se quemó',
        tags: ['Exceso de temperatura', 'Horno descalibrado'],
        force: true,
        items: [{ productId: testProd.id, recipesCount: 0.25, usableYield: 4 }]
      })
    });
    const ord2 = (await ord2Res.json()).data;
    if (!ord2Res.ok || ord2.outcome !== 'Se quemó' || ord2.tags.length !== 2 || ord2.items[0].usableYield !== 4) {
      throw new Error(`Resultado/tags/usableYield de ord2 incorrectos: outcome=${ord2?.outcome}, tags=${JSON.stringify(ord2?.tags)}, usableYield=${ord2?.items?.[0]?.usableYield}`);
    }

    // Tanda 3 (2099-01-11): Receta completa (1 -> descuenta 100, esperado 20, aprovechable 0) con merma total
    const ord3Res = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        date: testDate2,
        notes: 'Tanda completa día 2',
        outcome: 'Se echó a perder',
        tags: ['Ingrediente vencido'],
        force: true,
        items: [{ productId: testProd.id, recipesCount: 1, usableYield: 0 }]
      })
    });
    const ord3 = (await ord3Res.json()).data;
    if (!ord3Res.ok || ord3.outcome !== 'Se echó a perder' || ord3.items[0].usableYield !== 0) {
      throw new Error(`Resultado/usableYield de ord3 incorrecto: outcome=${ord3?.outcome}, usableYield=${ord3?.items?.[0]?.usableYield}`);
    }

    // Verificar que del inventario se restaron exactamente 50 + 25 + 100 = 175
    const itemAfterRes = await fetch(`${baseUrl}/api/items/${testItem.id}`, {
      headers: { Cookie: adminCookie }
    });
    const itemAfter = (await itemAfterRes.json()).data;
    const expectedAfter = Math.max(0, Math.round((initialQty - 175) * 100) / 100);
    console.log(`[TEST] Stock antes: ${initialQty} -> Stock después de 1.75 recetas: ${itemAfter.quantity} (esperado ${expectedAfter})`);
    if (Math.abs(itemAfter.quantity - expectedAfter) > 0.01) {
      throw new Error(`Descuento de inventario incorrecto: esperado ${expectedAfter}, obtenido ${itemAfter.quantity}`);
    }

    // Consultar consumo consolidado por fecha específica (2099-01-10 -> 0.75 recetas, 75 consumidos, 1 ok y 1 con novedad)
    const dailyFilterRes = await fetch(`${baseUrl}/api/orders/daily?date=${testDate1}&page=1&limit=5`, {
      headers: { Cookie: adminCookie }
    });
    const dailyFilterData = (await dailyFilterRes.json()).data;
    if (dailyFilterData.days.length !== 1) throw new Error('Debe devolver exactamente 1 día filtrado');
    const day1 = dailyFilterData.days[0];
    console.log(`[TEST] Resumen consolidado ${testDate1}: ${day1.ordersCount} tandas (${day1.okOrdersCount} ok / ${day1.issueOrdersCount} novedades), ${day1.totalRecipesBaked} recetas, consumo=${day1.consumptionsSummary[0].totalConsumed}`);
    if (
      day1.ordersCount !== 2 ||
      day1.okOrdersCount !== 1 ||
      day1.issueOrdersCount !== 1 ||
      Math.abs(day1.totalRecipesBaked - 0.75) > 0.01 ||
      Math.abs(day1.productsSummary[0].totalYield - 15) > 0.01 ||
      Math.abs(day1.productsSummary[0].totalUsableYield - 14) > 0.01 ||
      Math.abs(day1.consumptionsSummary[0].totalConsumed - 75) > 0.01
    ) {
      throw new Error('Consolidado diario por fecha no coincide');
    }

    // Verificar filtro por outcome en /api/orders/daily
    const outcomeFilterRes = await fetch(
      `${baseUrl}/api/orders/daily?date=${testDate1}&outcome=${encodeURIComponent('Se quemó')}`,
      { headers: { Cookie: adminCookie } }
    );
    const outcomeFilterData = (await outcomeFilterRes.json()).data;
    if (
      outcomeFilterData.days.length !== 1 ||
      outcomeFilterData.days[0].ordersCount !== 1 ||
      outcomeFilterData.days[0].orders[0].outcome !== 'Se quemó' ||
      outcomeFilterData.days[0].orders[0].createdByUsername !== 'admin'
    ) {
      throw new Error('Filtro por outcome en /api/orders/daily falló');
    }
    console.log('[TEST] Filtro por outcome ("Se quemó") y autor verificado correctamente.');

    // Probar paginación por día (limit=1 en rango testDate1..testDate2)
    const page1Res = await fetch(`${baseUrl}/api/orders/daily?fromDate=${testDate1}&toDate=${testDate2}&page=1&limit=1`, {
      headers: { Cookie: adminCookie }
    });
    const page1Data = (await page1Res.json()).data;
    console.log(`[TEST] Paginación diaria pág 1/2: totalDays=${page1Data.pagination.totalDays}, totalPages=${page1Data.pagination.totalPages}, fecha=${page1Data.days[0].date}`);
    if (page1Data.pagination.totalDays !== 2 || page1Data.pagination.totalPages !== 2 || page1Data.days[0].date !== testDate2) {
      throw new Error('Paginación de días falló en página 1');
    }

    // Probar reporte consolidado por rango de fechas (/api/orders/report) sin insumos
    const reportRes = await fetch(`${baseUrl}/api/orders/report?fromDate=${testDate1}&toDate=${testDate2}`, {
      headers: { Cookie: adminCookie }
    });
    const reportData = (await reportRes.json()).data;
    if (!reportRes.ok) throw new Error('Error consultando /api/orders/report');
    const repProd = reportData.products[0];
    console.log(
      `[TEST] Reporte ${testDate1}..${testDate2}: tandas=${reportData.totals.ordersCount}, recetas=${reportData.totals.totalRecipesBaked}, esperado=${repProd.totalExpectedYield}, aprovechable=${repProd.totalUsableYield}, merma=${repProd.totalLoss}`
    );
    if (
      reportData.totals.daysCount !== 2 ||
      reportData.totals.ordersCount !== 3 ||
      Math.abs(reportData.totals.totalRecipesBaked - 1.75) > 0.01 ||
      reportData.products.length !== 1 ||
      Math.abs(repProd.totalExpectedYield - 35) > 0.01 ||
      Math.abs(repProd.totalUsableYield - 14) > 0.01 ||
      Math.abs(repProd.totalLoss - 21) > 0.01 ||
      reportData.batches.length !== 3 ||
      reportData.batches[0].consumptions !== undefined
    ) {
      throw new Error('Datos de /api/orders/report no coinciden con lo esperado');
    }

    // Validar que rango invertido (fromDate > toDate) devuelva 400
    const badReportRes = await fetch(`${baseUrl}/api/orders/report?fromDate=${testDate2}&toDate=${testDate1}`, {
      headers: { Cookie: adminCookie }
    });
    if (badReportRes.status !== 400) {
      throw new Error(`Se esperaba status 400 para rango invertido en /api/orders/report, llegó ${badReportRes.status}`);
    }

    // RBAC de 'production:view': usuario con solo orders:view recibe 403; al darle 'production:view' recibe 200; al revocar recibe 403
    const permsListRes = await fetch(`${baseUrl}/api/auth/permissions`, {
      headers: { Cookie: adminCookie }
    });
    const permsList = (await permsListRes.json()).data;
    if (!permsList.some(p => p.id === 'production:view')) {
      throw new Error('Falta el permiso production:view en /api/auth/permissions');
    }

    const repRoleRes = await fetch(`${baseUrl}/api/auth/roles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        name: `TestProduccion_${Date.now()}`,
        permissions: ['orders:view']
      })
    });
    const repRole = (await repRoleRes.json()).data;
    const repUserUsername = `rep_user_${Date.now()}`;
    const repUserRes = await fetch(`${baseUrl}/api/auth/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        name: 'Supervisor de Producción',
        email: `${repUserUsername}@celiciosa.com`,
        username: repUserUsername,
        password: 'Password123!',
        mustChangePassword: false,
        role: 'user',
        roleIds: [repRole.id]
      })
    });
    const repUser = (await repUserRes.json()).data;
    const repLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: repUserUsername, password: 'Password123!' })
    });
    const repCookie = extractAuthCookie(repLoginRes);

    const opDeniedReportRes = await fetch(`${baseUrl}/api/orders/report?fromDate=${testDate1}&toDate=${testDate2}`, {
      headers: { Cookie: repCookie }
    });
    if (opDeniedReportRes.status !== 403) {
      throw new Error(`Usuario con solo orders:view debería recibir 403 en /api/orders/report, recibió ${opDeniedReportRes.status}`);
    }

    await fetch(`${baseUrl}/api/auth/roles/${repRole.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ permissions: ['orders:view', 'production:view'] })
    });

    const repAllowedRes = await fetch(`${baseUrl}/api/orders/report?fromDate=${testDate1}&toDate=${testDate2}`, {
      headers: { Cookie: repCookie }
    });
    if (repAllowedRes.status !== 200) {
      throw new Error(`Usuario con production:view debería recibir 200, recibió ${repAllowedRes.status}`);
    }

    // Revocar production:view del rol en vivo y verificar 403 inmediato
    await fetch(`${baseUrl}/api/auth/roles/${repRole.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ permissions: ['inventory:view'] })
    });
    const repRevokedRes = await fetch(`${baseUrl}/api/orders/report?fromDate=${testDate1}&toDate=${testDate2}`, {
      headers: { Cookie: repCookie }
    });
    if (repRevokedRes.status !== 403) {
      throw new Error(`Tras revocar production:view debería recibir 403, recibió ${repRevokedRes.status}`);
    }
    await fetch(`${baseUrl}/api/auth/users/${repUser.id}`, {
      method: 'DELETE',
      headers: { Cookie: adminCookie }
    });
    await fetch(`${baseUrl}/api/auth/roles/${repRole.id}`, {
      method: 'DELETE',
      headers: { Cookie: adminCookie }
    });
    console.log('[TEST] RBAC de production:view verificado (403 sin permiso, 200 con permiso, 403 al revocar).');

    // Limpiar y devolver insumos al inventario anulando las 3 órdenes
    await fetch(`${baseUrl}/api/orders/${ord1.id}/undo`, { method: 'DELETE', headers: { Cookie: adminCookie } });
    await fetch(`${baseUrl}/api/orders/${ord2.id}/undo`, { method: 'DELETE', headers: { Cookie: adminCookie } });
    await fetch(`${baseUrl}/api/orders/${ord3.id}/undo`, { method: 'DELETE', headers: { Cookie: adminCookie } });
    await fetch(`${baseUrl}/api/products/${testProd.id}`, { method: 'DELETE', headers: { Cookie: adminCookie } });

    const itemRestoredRes = await fetch(`${baseUrl}/api/items/${testItem.id}`, {
      headers: { Cookie: adminCookie }
    });
    const itemRestored = (await itemRestoredRes.json()).data;
    console.log(`[TEST] Stock restaurado tras anular órdenes de prueba: ${itemRestored.quantity} (esperado ${initialQty})`);
    if (Math.abs(itemRestored.quantity - initialQty) > 0.01) {
      throw new Error(`El stock restaurado no coincide: esperado ${initialQty}, obtenido ${itemRestored.quantity}`);
    }
    await fetch(`${baseUrl}/api/items/${testItem.id}`, { method: 'DELETE', headers: { Cookie: adminCookie } });

    console.log('\n✅ ¡Todas las pruebas de RBAC, SEGURIDAD, COOKIES HTTPONLY, HORNEADO FRACCIONADO, CONSUMO DIARIO Y PAGINACIÓN pasaron exitosamente!');
  } catch (err) {
    console.error('❌ Error en test:', err);
    process.exitCode = 1;
  } finally {
    server.close();
  }
});
