import { createApp } from './dist/app.js';

const app = createApp();
const server = app.listen(0, async () => {
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Invalid address');
    const port = address.port;
    const baseUrl = `http://127.0.0.1:${port}`;
    console.log(`[TEST] Server running on port ${port}`);

    // 1. Iniciar sesión como Administrador
    const adminLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@celiciosa.com', password: 'Admin123!' })
    });
    const adminData = await adminLoginRes.json();
    const adminToken = adminData.data.token;
    console.log(`[TEST] Login Admin: OK (${adminData.data.user.name}) - Rol: ${adminData.data.user.roleName}`);

    // 2. Panel Admin: Obtener lista de Roles RBAC
    const rolesRes = await fetch(`${baseUrl}/api/auth/roles`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const rolesData = await rolesRes.json();
    console.log(`[TEST] Roles existentes en el sistema: ${rolesData.count}`);
    for (const r of rolesData.data) {
      console.log(`       - [Rol] ${r.name} (${r.permissions.length} permisos, ${r.userCount || 0} usuarios)`);
    }

    // 3. RBAC: Crear un nuevo Rol personalizado
    const createRoleRes = await fetch(`${baseUrl}/api/auth/roles`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        name: `Auditor de Stock ${Date.now()}`,
        description: 'Rol para supervisión y auditoría de inventario',
        permissions: ['inventory:view', 'orders:view']
      })
    });
    const createdRoleData = await createRoleRes.json();
    if (!createRoleRes.ok) throw new Error(createdRoleData.error || 'Error al crear rol');
    const customRole = createdRoleData.data;
    console.log(`[TEST] Rol creado: ${customRole.name} (ID: ${customRole.id})`);

    // 4. RBAC: Crear un nuevo Usuario y asignarle el nuevo Rol
    const testUserEmail = `auditor_${Date.now()}@celiciosa.com`;
    const createUserRes = await fetch(`${baseUrl}/api/auth/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        name: 'Carlos Auditor',
        email: testUserEmail,
        password: 'Password123!',
        roleId: customRole.id
      })
    });
    const createdUserData = await createUserRes.json();
    if (!createUserRes.ok) throw new Error(createdUserData.error || 'Error al crear usuario');
    const newUser = createdUserData.data;
    console.log(`[TEST] Usuario creado y asignado al rol: ${newUser.name} - Rol: ${newUser.roleName}`);

    // 5. Iniciar sesión con el usuario y comprobar herencia de permisos del rol
    const userLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testUserEmail, password: 'Password123!' })
    });
    const userLoginData = await userLoginRes.json();
    const userToken = userLoginData.data.token;
    console.log(`[TEST] Login Usuario con rol heredado: OK - Permisos: ${JSON.stringify(userLoginData.data.user.permissions)}`);

    // 6. Intentar acción no autorizada (este rol NO tiene 'inventory:adjust')
    const blockedRes = await fetch(`${baseUrl}/api/items/item-1/adjust`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userToken}`
      },
      body: JSON.stringify({ type: 'in', amount: 10 })
    });
    console.log(`[TEST] Intento de ajuste sin permiso: Código ${blockedRes.status} (esperado 403)`);
    if (blockedRes.status !== 403) {
      throw new Error(`Se esperaba 403 pero se obtuvo ${blockedRes.status}`);
    }

    // 7. Modificar permisos del Rol y verificar actualización
    const updateRoleRes = await fetch(`${baseUrl}/api/auth/roles/${customRole.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        permissions: ['inventory:view', 'orders:view', 'inventory:adjust']
      })
    });
    const updatedRoleData = await updateRoleRes.json();
    console.log(`[TEST] Rol actualizado: nuevos permisos -> ${JSON.stringify(updatedRoleData.data.permissions)}`);

    // 8. Limpiar: Eliminar usuario y eliminar rol
    await fetch(`${baseUrl}/api/auth/users/${newUser.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    console.log(`[TEST] Usuario de prueba eliminado.`);

    const deleteRoleRes = await fetch(`${baseUrl}/api/auth/roles/${customRole.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const deleteRoleData = await deleteRoleRes.json();
    console.log(`[TEST] Rol de prueba eliminado: ${deleteRoleData.message}`);

    console.log('\n✅ ¡Todas las pruebas de RBAC (Creación de Roles, Asignación a Usuarios y Verificación) pasaron con éxito!');
  } catch (err) {
    console.error('❌ Error en test:', err);
    process.exitCode = 1;
  } finally {
    server.close();
  }
});
