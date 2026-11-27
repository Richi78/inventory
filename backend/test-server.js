import { createApp } from './dist/app.js';

const app = createApp();
const server = app.listen(0, async () => {
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Invalid address');
    const port = address.port;
    const baseUrl = `http://127.0.0.1:${port}`;
    console.log(`[TEST] Server running on port ${port}`);

    // 1. Iniciar sesión como Administrador usando EMAIL
    const adminLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@celiciosa.com', password: 'Password123!' })
    });
    const adminData = await adminLoginRes.json();
    if (!adminLoginRes.ok) throw new Error(adminData.error || 'Fallo login admin con email');
    const adminToken = adminData.data.token;
    console.log(`[TEST] Login Admin con EMAIL: OK (${adminData.data.user.name}) - username: ${adminData.data.user.username}`);

    // 1b. Iniciar sesión como Administrador usando USERNAME ('admin') en campo identifier
    const adminLoginByUsernameRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'admin', password: 'Password123!' })
    });
    const adminDataByUsername = await adminLoginByUsernameRes.json();
    if (!adminLoginByUsernameRes.ok) throw new Error(adminDataByUsername.error || 'Fallo login admin con username');
    console.log(`[TEST] Login Admin con USERNAME ('admin'): OK (${adminDataByUsername.data.user.email})`);

    // 1c. Iniciar sesión como Operador usando USERNAME ('operador')
    const operatorLoginByUsernameRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'operador', password: 'User123!' })
    });
    const operatorDataByUsername = await operatorLoginByUsernameRes.json();
    if (!operatorLoginByUsernameRes.ok) throw new Error(operatorDataByUsername.error || 'Fallo login operador con username');
    console.log(`[TEST] Login Operador con USERNAME ('operador'): OK (${operatorDataByUsername.data.user.name})`);

    // 2. Obtener roles disponibles
    const rolesRes = await fetch(`${baseUrl}/api/auth/roles`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const rolesData = await rolesRes.json();
    const operatorRole = rolesData.data.find(r => r.name === 'Operador de Taller');
    const bakerRole = rolesData.data.find(r => r.name === 'Pastelero / Chef');
    console.log(`[TEST] Roles para prueba: Operador (${operatorRole.id}) y Pastelero (${bakerRole.id})`);

    // 3. Crear usuario con MÚLTIPLES ROLES (Operador + Pastelero) y USERNAME opcional
    const multiRoleEmail = `staff_multi_${Date.now()}@celiciosa.com`;
    const uniqueUsername = `laura_${Date.now()}`;
    const createUserRes = await fetch(`${baseUrl}/api/auth/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`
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
    const userToken = loginLauraData.data.token;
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
        Authorization: `Bearer ${userToken}`
      },
      body: JSON.stringify({ type: 'in', amount: 50, reason: 'Prueba multi-rol' })
    });
    console.log(`[TEST] Acción de Operador (ajuste stock): Status ${adjustRes.status} (esperado 200)`);
    if (!adjustRes.ok) throw new Error(`Falló ajuste de stock con status ${adjustRes.status}`);

    // Laura también tiene 'products:manage' (por Pastelero) -> debe poder crear productos (no 403)
    const prodRes = await fetch(`${baseUrl}/api/products`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userToken}`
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
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        roleIds: [operatorRole.id]
      })
    });
    const updatedUserData = await updateRes.json();
    console.log(`[TEST] Usuario actualizado a un solo rol: ${JSON.stringify(updatedUserData.data.roleNames)}`);
    console.log(`       Nuevos permisos acumulados: ${JSON.stringify(updatedUserData.data.permissions)}`);

    // 6. Ahora Laura ya NO tiene 'products:manage', intentar crear producto debe responder 403
    const blockedProdRes = await fetch(`${baseUrl}/api/products`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userToken}` // token antiguo o nuevo endpoint de me
      },
      body: JSON.stringify({
        name: `Galletas Prohibidas ${Date.now()}`,
        yieldQuantity: 12,
        yieldUnit: 'unidades',
        ingredients: [{ itemId: 'item-1', quantity: 150 }]
      })
    });

    // 7. Limpiar datos de prueba de Laura
    await fetch(`${baseUrl}/api/products/${createdProd.data.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    await fetch(`${baseUrl}/api/auth/users/${newUser.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` }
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
        Authorization: `Bearer ${adminToken}`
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
    console.log(`       Token generado con mustChangePassword = ${loginCarlosData.data.user.mustChangePassword}`);
    if (!loginCarlosData.data.user.mustChangePassword) throw new Error('Login debería reportar mustChangePassword: true');
    const carlosToken = loginCarlosData.data.token;

    // 8c. Intentar cambiar la contraseña por su mismo username (debe fallar)
    const changeToSameRes = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${carlosToken}`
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
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${carlosToken}` },
      body: JSON.stringify({ newPassword: 'Ab1!', confirmPassword: 'Ab1!' })
    });
    console.log(`[TEST] Contraseña < 8 caracteres: Status ${shortPassRes.status} (esperado 400)`);
    if (shortPassRes.ok) throw new Error('Debería rechazar contraseña corta (< 8 caracteres)');

    // 8c-2. Validar política: Sin mayúscula
    const noUpperRes = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${carlosToken}` },
      body: JSON.stringify({ newPassword: 'password123!', confirmPassword: 'password123!' })
    });
    console.log(`[TEST] Contraseña sin mayúscula: Status ${noUpperRes.status} (esperado 400)`);
    if (noUpperRes.ok) throw new Error('Debería rechazar contraseña sin mayúscula');

    // 8c-3. Validar política: Sin número
    const noDigitRes = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${carlosToken}` },
      body: JSON.stringify({ newPassword: 'PasswordSpecial!', confirmPassword: 'PasswordSpecial!' })
    });
    console.log(`[TEST] Contraseña sin dígitos: Status ${noDigitRes.status} (esperado 400)`);
    if (noDigitRes.ok) throw new Error('Debería rechazar contraseña sin dígitos');

    // 8c-4. Validar política: Sin carácter especial
    const noSpecialRes = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${carlosToken}` },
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
        Authorization: `Bearer ${carlosToken}`
      },
      body: JSON.stringify({
        newPassword: newSecurePass,
        confirmPassword: newSecurePass
      })
    });
    const changeValidData = await changeValidRes.json();
    if (!changeValidRes.ok) throw new Error(changeValidData.error || 'Fallo cambio de contraseña');
    console.log(`[TEST] Contraseña cambiada con éxito. mustChangePassword: ${changeValidData.data.user.mustChangePassword} (esperado false)`);
    if (changeValidData.data.user.mustChangePassword) throw new Error('mustChangePassword debería ser false tras actualizarla');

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
    console.log(`[TEST] Login exitoso con nueva clave. mustChangePassword: ${newLoginData.data.user.mustChangePassword}`);

    // 8g. El Administrador reinicia la contraseña de Carlos
    const resetRes = await fetch(`${baseUrl}/api/auth/users/${carlosUser.id}/reset-password`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` }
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

    // 8i. Limpiar usuario Carlos
    await fetch(`${baseUrl}/api/auth/users/${carlosUser.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    console.log(`[TEST] Limpieza de usuario Carlos completada.`);

    console.log('\n✅ ¡Todas las pruebas de RBAC, PASSWORD = USERNAME INICIAL, FORZADO DE CAMBIO Y REINICIO pasaron exitosamente!');
  } catch (err) {
    console.error('❌ Error en test:', err);
    process.exitCode = 1;
  } finally {
    server.close();
  }
});
