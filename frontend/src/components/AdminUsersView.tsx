import React, { useState, useEffect, useMemo } from 'react';
import type { UserDetail, RoleDTO, CreateUserFormData, UpdateUserFormData, CreateRoleFormData, UpdateRoleFormData } from '../types/index.js';
import { APP_PERMISSIONS } from '../types/index.js';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';
import { UserModal } from './UserModal.js';
import { RoleModal } from './RoleModal.js';
import { ConfirmModal } from './ConfirmModal.js';

type AdminTab = 'users' | 'roles';

export const AdminUsersView: React.FC = () => {
  const { user: currentUser, refreshUser } = useAuth();
  const [adminTab, setAdminTab] = useState<AdminTab>('users');

  const [users, setUsers] = useState<UserDetail[]>([]);
  const [roles, setRoles] = useState<RoleDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  // Modales de Usuario
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserDetail | null>(null);
  const [userToDelete, setUserToDelete] = useState<UserDetail | null>(null);

  // Modales de Rol
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleDTO | null>(null);
  const [roleToDelete, setRoleToDelete] = useState<RoleDTO | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [usersData, rolesData] = await Promise.all([
        api.users.getAll(),
        api.roles.getAll()
      ]);
      setUsers(usersData);
      setRoles(rolesData);
    } catch (err: any) {
      setError(err.message || 'Error al cargar los datos de administración');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Handlers para Usuarios
  const handleOpenNewUser = () => {
    setEditingUser(null);
    setIsUserModalOpen(true);
  };

  const handleOpenEditUser = (u: UserDetail) => {
    setEditingUser(u);
    setIsUserModalOpen(true);
  };

  const handleSaveUser = async (data: CreateUserFormData | UpdateUserFormData) => {
    if (editingUser) {
      await api.users.update(editingUser.id, data as UpdateUserFormData);
      if (editingUser.id === currentUser?.id) {
        await refreshUser();
      }
    } else {
      await api.users.create(data as CreateUserFormData);
    }
    await fetchData();
  };

  const confirmDeleteUser = async () => {
    if (!userToDelete) return;
    await api.users.delete(userToDelete.id);
    await fetchData();
  };

  // Handlers para Roles
  const handleOpenNewRole = () => {
    setEditingRole(null);
    setIsRoleModalOpen(true);
  };

  const handleOpenEditRole = (r: RoleDTO) => {
    setEditingRole(r);
    setIsRoleModalOpen(true);
  };

  const handleSaveRole = async (data: CreateRoleFormData | UpdateRoleFormData) => {
    if (editingRole) {
      await api.roles.update(editingRole.id, data as UpdateRoleFormData);
      await refreshUser();
    } else {
      await api.roles.create(data as CreateRoleFormData);
    }
    await fetchData();
  };

  const confirmDeleteRole = async () => {
    if (!roleToDelete) return;
    await api.roles.delete(roleToDelete.id);
    await fetchData();
  };

  const filteredUsers = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return users;
    return users.filter(
      u =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.roleName && u.roleName.toLowerCase().includes(q))
    );
  }, [users, search]);

  const adminCount = users.filter(u => u.role === 'admin').length;
  const operatorCount = users.filter(u => u.role === 'user').length;

  if (loading && users.length === 0 && roles.length === 0) {
    return <p className="m">Cargando panel de control y sistema RBAC...</p>;
  }

  return (
    <div>
      {error && <div className="general-error">{error}</div>}

      {/* Cabecera del Panel */}
      <div className="bar" style={{ marginBottom: '14px' }}>
        <div>
          <h2 style={{ margin: '0 0 4px', fontSize: '18px' }}>
            👑 Panel de Control de Acceso Basado en Roles (RBAC)
          </h2>
          <p className="m" style={{ margin: 0, fontSize: '13px' }}>
            Gestiona los roles con sus respectivos permisos y asigna cada usuario a su rol correspondiente.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          {adminTab === 'users' ? (
            <button type="button" className="pri" onClick={handleOpenNewUser}>
              + Crear usuario
            </button>
          ) : (
            <button type="button" className="pri" onClick={handleOpenNewRole}>
              + Crear nuevo rol
            </button>
          )}
        </div>
      </div>

      {/* Selector de sub-pestañas: Usuarios vs Roles */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', borderBottom: '1px solid var(--bd)', paddingBottom: '8px' }}>
        <button
          type="button"
          className={adminTab === 'users' ? 'pri' : 'sec'}
          style={{ fontSize: '14px' }}
          onClick={() => setAdminTab('users')}
        >
          👥 Usuarios ({users.length})
        </button>
        <button
          type="button"
          className={adminTab === 'roles' ? 'pri' : 'sec'}
          style={{ fontSize: '14px' }}
          onClick={() => setAdminTab('roles')}
        >
          🛡️ Roles y Permisos ({roles.length})
        </button>
      </div>

      {/* PESTAÑA 1: GESTIÓN DE USUARIOS */}
      {adminTab === 'users' && (
        <>
          {/* Métricas de usuarios */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '16px' }}>
            <div className="card" style={{ padding: '10px 14px', margin: 0 }}>
              <span className="m" style={{ fontSize: '12px' }}>Total de Usuarios</span>
              <b style={{ fontSize: '18px', display: 'block', marginTop: '2px' }}>{users.length}</b>
            </div>
            <div className="card" style={{ padding: '10px 14px', margin: 0 }}>
              <span className="m" style={{ fontSize: '12px' }}>Administradores</span>
              <b style={{ fontSize: '18px', display: 'block', marginTop: '2px', color: 'var(--af)' }}>
                👑 {adminCount}
              </b>
            </div>
            <div className="card" style={{ padding: '10px 14px', margin: 0 }}>
              <span className="m" style={{ fontSize: '12px' }}>Operadores del Taller</span>
              <b style={{ fontSize: '18px', display: 'block', marginTop: '2px' }}>
                👤 {operatorCount}
              </b>
            </div>
          </div>

          <div style={{ marginBottom: '12px' }}>
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar por nombre, correo o rol..."
              style={{ width: '100%', maxWidth: '340px' }}
            />
          </div>

          <div className="wrap">
            <table>
              <thead>
                <tr>
                  <th>Usuario</th>
                  <th>Rol Asignado (RBAC)</th>
                  <th>Permisos Heredados</th>
                  <th className="a">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', padding: '24px' }}>
                      <p className="m" style={{ margin: 0 }}>
                        {search ? 'No se encontraron usuarios.' : 'No hay usuarios registrados.'}
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map(u => {
                    const isCurrent = u.id === currentUser?.id;
                    const isAdmin = u.role === 'admin';

                    return (
                      <tr key={u.id}>
                        <td>
                          <b>{u.name}</b>
                          {isCurrent && (
                            <span className="b sub" style={{ marginLeft: '6px', fontSize: '11px', background: 'var(--ab)', color: 'var(--af)' }}>
                              Tú
                            </span>
                          )}
                          <div className="m" style={{ fontSize: '12px' }}>
                            {u.email}
                          </div>
                        </td>

                        <td>
                          <span className={`b ${isAdmin ? 'sub' : 'ok'}`} style={{ fontSize: '12px' }}>
                            {isAdmin ? '👑 ' : '🛡️ '}
                            {u.roleName || (isAdmin ? 'Administrador' : 'Operador de Taller')}
                          </span>
                        </td>

                        <td style={{ maxWidth: '380px' }}>
                          {isAdmin ? (
                            <span className="m" style={{ fontSize: '13px' }}>
                              ✨ Acceso total de Administrador
                            </span>
                          ) : (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                              {u.permissions.length === 0 ? (
                                <span className="m" style={{ fontSize: '12px', fontStyle: 'italic' }}>
                                  Sin permisos activos
                                </span>
                              ) : (
                                u.permissions.map(permId => {
                                  const permMeta = APP_PERMISSIONS.find(p => p.id === permId);
                                  return (
                                    <span
                                      key={permId}
                                      className="chip"
                                      style={{ fontSize: '11px', padding: '2px 8px' }}
                                      title={permMeta?.label || permId}
                                    >
                                      {permMeta ? `${permMeta.module}: ${permMeta.label.split(' ')[0]}` : permId}
                                    </span>
                                  );
                                })
                              )}
                            </div>
                          )}
                        </td>

                        <td className="a">
                          <button
                            type="button"
                            className="sec"
                            onClick={() => handleOpenEditUser(u)}
                            title="Modificar usuario o cambiar rol asignado"
                          >
                            ✎ Editar
                          </button>
                          <button
                            type="button"
                            className="danger"
                            disabled={isCurrent}
                            onClick={() => setUserToDelete(u)}
                            title={isCurrent ? 'No puedes eliminar tu propia cuenta' : 'Eliminar usuario'}
                            style={{ opacity: isCurrent ? 0.4 : 1, cursor: isCurrent ? 'not-allowed' : 'pointer' }}
                          >
                            🗑️ Eliminar
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* PESTAÑA 2: GESTIÓN DE ROLES (RBAC) */}
      {adminTab === 'roles' && (
        <div>
          <p className="m" style={{ fontSize: '13px', marginTop: 0, marginBottom: '16px' }}>
            Los roles definen qué acciones pueden realizar los usuarios. Al modificar los permisos de un rol, todos los usuarios que tengan ese rol heredarán los cambios inmediatamente.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {roles.map(r => {
              const isSystem = r.isSystem;
              const hasUsers = (r.userCount || 0) > 0;

              return (
                <div key={r.id} className="card" style={{ margin: 0, padding: '16px' }}>
                  <div className="row" style={{ alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <b style={{ fontSize: '16px' }}>
                          {r.name === 'Administrador' ? '👑' : '🛡️'} {r.name}
                        </b>
                        {isSystem && (
                          <span className="b sub" style={{ fontSize: '11px' }} title="Rol predefinido del sistema">
                            🔒 Sistema
                          </span>
                        )}
                        <span className="b ok" style={{ fontSize: '11px' }}>
                          👤 {r.userCount || 0} usuario(s)
                        </span>
                      </div>

                      {r.description && (
                        <p className="m" style={{ margin: '4px 0 10px', fontSize: '13px' }}>
                          {r.description}
                        </p>
                      )}
                    </div>

                    <span className="sp" />

                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        className="sec"
                        onClick={() => handleOpenEditRole(r)}
                        title="Modificar nombre, descripción o permisos del rol"
                      >
                        ✎ Editar permisos
                      </button>

                      <button
                        type="button"
                        className="danger"
                        disabled={isSystem || hasUsers}
                        onClick={() => setRoleToDelete(r)}
                        title={
                          isSystem
                            ? 'Los roles protegidos del sistema no se pueden eliminar'
                            : hasUsers
                            ? 'No se puede eliminar un rol que tiene usuarios asignados'
                            : 'Eliminar rol'
                        }
                        style={{
                          opacity: isSystem || hasUsers ? 0.35 : 1,
                          cursor: isSystem || hasUsers ? 'not-allowed' : 'pointer'
                        }}
                      >
                        🗑️ Eliminar
                      </button>
                    </div>
                  </div>

                  {/* Permisos que otorga el rol */}
                  <div style={{ marginTop: '8px', borderTop: '1px solid var(--bd)', paddingTop: '10px' }}>
                    <span className="m" style={{ fontSize: '12px', fontWeight: 600, display: 'block', marginBottom: '6px' }}>
                      Permisos otorgados ({r.permissions.length}):
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {r.permissions.length === 0 ? (
                        <span className="m" style={{ fontSize: '12px', fontStyle: 'italic' }}>
                          Este rol no tiene permisos asignados actualmente.
                        </span>
                      ) : (
                        r.permissions.map(permId => {
                          const meta = APP_PERMISSIONS.find(p => p.id === permId);
                          return (
                            <span key={permId} className="chip on" style={{ fontSize: '12px', padding: '3px 10px' }}>
                              <b>{meta?.module}:</b> {meta?.label || permId}
                            </span>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal de Crear / Editar Usuario (Asignando Rol) */}
      {isUserModalOpen && (
        <UserModal
          user={editingUser}
          roles={roles}
          onClose={() => setIsUserModalOpen(false)}
          onSave={handleSaveUser}
        />
      )}

      {/* Modal de Crear / Editar Rol (RBAC) */}
      {isRoleModalOpen && (
        <RoleModal
          role={editingRole}
          onClose={() => setIsRoleModalOpen(false)}
          onSave={handleSaveRole}
        />
      )}

      {/* Modal de confirmación para eliminar usuario */}
      {userToDelete && (
        <ConfirmModal
          title="Eliminar usuario"
          message={`¿Estás seguro de que deseas eliminar permanentemente la cuenta de '${userToDelete.name}' (${userToDelete.email})?`}
          confirmText="Eliminar cuenta"
          isDanger
          onConfirm={confirmDeleteUser}
          onClose={() => setUserToDelete(null)}
        />
      )}

      {/* Modal de confirmación para eliminar rol */}
      {roleToDelete && (
        <ConfirmModal
          title="Eliminar rol"
          message={`¿Estás seguro de que deseas eliminar permanentemente el rol '${roleToDelete.name}'?`}
          confirmText="Eliminar rol"
          isDanger
          onConfirm={confirmDeleteRole}
          onClose={() => setRoleToDelete(null)}
        />
      )}
    </div>
  );
};
