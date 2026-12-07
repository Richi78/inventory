import React, { useState, useEffect, useMemo } from 'react';
import type { UserDetail, RoleDTO, CreateUserFormData, UpdateUserFormData, CreateRoleFormData, UpdateRoleFormData } from '../types/index.js';
import { APP_PERMISSIONS } from '../types/index.js';
import { api } from '../services/api.js';
import { useAuth } from '../context/useAuth.js';
import { UserModal } from './UserModal.js';
import { RoleModal } from './RoleModal.js';
import { ConfirmModal } from './ConfirmModal.js';
import { Pagination } from './Pagination.js';
import { PastryLoading } from './PastryLoading.js';
import {
  IconAdmin,
  IconAlert,
  IconClose,
  IconEdit,
  IconKey,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconTrash,
  IconUsers
} from './Icons.js';

type AdminTab = 'users' | 'roles';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export const AdminUsersView: React.FC = () => {
  const { user: currentUser, refreshUser } = useAuth();
  const [adminTab, setAdminTab] = useState<AdminTab>('users');

  const [users, setUsers] = useState<UserDetail[]>([]);
  const [roles, setRoles] = useState<RoleDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [userPage, setUserPage] = useState(1);
  const [userPageSize, setUserPageSize] = useState(10);

  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserDetail | null>(null);
  const [userToDelete, setUserToDelete] = useState<UserDetail | null>(null);
  const [userToReset, setUserToReset] = useState<UserDetail | null>(null);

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
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al cargar los datos de administración');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.users.getAll(), api.roles.getAll()])
      .then(([usersData, rolesData]) => {
        if (cancelled) return;
        setUsers(usersData);
        setRoles(rolesData);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Error al cargar los datos de administración');
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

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

  const confirmResetUserPassword = async () => {
    if (!userToReset) return;
    await api.users.resetPassword(userToReset.id);
    await fetchData();
  };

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
        (u.username && u.username.toLowerCase().includes(q)) ||
        (u.roleNames && u.roleNames.some(rn => rn.toLowerCase().includes(q)))
    );
  }, [users, search]);

  const userTotalPages = Math.max(1, Math.ceil(filteredUsers.length / userPageSize));
  const safeUserPage = Math.min(userPage, userTotalPages);
  const paginatedUsers = useMemo(() => {
    const start = (safeUserPage - 1) * userPageSize;
    return filteredUsers.slice(start, start + userPageSize);
  }, [filteredUsers, safeUserPage, userPageSize]);

  const adminCount = users.filter(u => u.role === 'admin').length;
  const operatorCount = users.filter(u => u.role === 'user').length;

  if (loading && users.length === 0 && roles.length === 0) {
    return (
      <PastryLoading
        message="Cargando panel de control RBAC..."
        subtitle="Obteniendo cuentas del equipo, roles y permisos"
      />
    );
  }

  return (
    <div>
      {error && (
        <div className="general-error" role="alert">
          <IconAlert />
          <span>{error}</span>
        </div>
      )}

      {/* Cabecera */}
      <div className="page-header">
        <div>
          <h1>Panel de Control RBAC</h1>
          <p className="page-header-subtitle">
            Administra cuentas del equipo, asigna múltiples roles con permisos acumulados y gestiona claves de acceso.
          </p>
        </div>

        <div>
          {adminTab === 'users' ? (
            <button type="button" className="pri" onClick={handleOpenNewUser}>
              <IconPlus />
              <span>Crear usuario</span>
            </button>
          ) : (
            <button type="button" className="pri" onClick={handleOpenNewRole}>
              <IconPlus />
              <span>Crear nuevo rol</span>
            </button>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div className="stats-grid">
        <div className="kpi-card">
          <span className="kpi-label">Total de Cuentas</span>
          <span className="kpi-value">{users.length}</span>
          <span className="m" style={{ fontSize: '0.78rem' }}>Usuarios registrados</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label" style={{ color: 'var(--purple-fg)' }}>Administradores</span>
          <span className="kpi-value" style={{ color: 'var(--purple-fg)' }}>{adminCount}</span>
          <span className="m" style={{ fontSize: '0.78rem' }}>Control total</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label" style={{ color: 'var(--ac)' }}>Operadores</span>
          <span className="kpi-value" style={{ color: 'var(--ac)' }}>{operatorCount}</span>
          <span className="m" style={{ fontSize: '0.78rem' }}>Personal del taller</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Roles Activos</span>
          <span className="kpi-value">{roles.length}</span>
          <span className="m" style={{ fontSize: '0.78rem' }}>Perfiles RBAC</span>
        </div>
      </div>

      {/* Sub-tabs segmentados */}
      <div className="bar" style={{ marginBottom: '1.25rem' }}>
        <div className="nav-pills" role="tablist" aria-label="Secciones de administración">
          <button
            type="button"
            role="tab"
            aria-selected={adminTab === 'users'}
            aria-current={adminTab === 'users' ? 'page' : undefined}
            className="nav-tab"
            onClick={() => setAdminTab('users')}
          >
            <IconUsers size={15} />
            <span>Usuarios ({users.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={adminTab === 'roles'}
            aria-current={adminTab === 'roles' ? 'page' : undefined}
            className="nav-tab"
            onClick={() => setAdminTab('roles')}
          >
            <IconAdmin size={15} />
            <span>Roles y Permisos ({roles.length})</span>
          </button>
        </div>
      </div>

      {/* PESTAÑA 1: USUARIOS */}
      {adminTab === 'users' && (
        <>
          <search>
            <div className="bar">
              <div className="search-field">
                <span className="search-field-icon">
                  <IconSearch />
                </span>
                <input
                  type="search"
                  aria-label="Buscar usuario por nombre, username, correo o rol"
                  value={search}
                  onChange={e => {
                    setSearch(e.target.value);
                    setUserPage(1);
                  }}
                  placeholder="Buscar por nombre, @usuario, correo o rol…"
                />
                {search && (
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => {
                      setSearch('');
                      setUserPage(1);
                    }}
                    aria-label="Limpiar búsqueda"
                  >
                    <IconClose size={14} />
                  </button>
                )}
              </div>
            </div>
          </search>

          <div className="wrap" tabIndex={0} role="region" aria-label="Lista de usuarios">
            <table
              style={
                {
                  '--label-2': "'Roles'",
                  '--label-3': "'Permisos'",
                  '--label-4': "'Acciones'"
                } as unknown as React.CSSProperties
              }
            >
              <thead>
                <tr>
                  <th>Usuario</th>
                  <th>Roles Asignados</th>
                  <th>Permisos Acumulados</th>
                  <th className="a">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.length === 0 ? (
                  <tr className="empty-row">
                    <td colSpan={4} style={{ textAlign: 'center', padding: '2rem' }}>
                      <p className="m" style={{ margin: 0 }}>
                        {search ? 'No se encontraron usuarios.' : 'No hay usuarios registrados.'}
                      </p>
                    </td>
                  </tr>
                ) : (
                  paginatedUsers.map(u => {
                    const isCurrent = u.id === currentUser?.id;
                    const isAdmin = u.role === 'admin';

                    return (
                      <tr key={u.id}>
                        <th scope="row">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                            <div className={`avatar-circle ${isAdmin ? 'admin' : ''}`} aria-hidden="true">
                              {getInitials(u.name)}
                            </div>
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                                <b>{u.name}</b>
                                <span className="chip" style={{ fontSize: '0.72rem', padding: '0.1rem 0.45rem' }}>
                                  @{u.username}
                                </span>
                                {u.mustChangePassword && (
                                  <span
                                    className="b s"
                                    style={{ fontSize: '0.7rem' }}
                                    title="Debe cambiar su contraseña inicial al iniciar sesión"
                                  >
                                    <IconKey size={11} /> Clave pendiente
                                  </span>
                                )}
                                {isCurrent && (
                                  <span
                                    className="b"
                                    style={{ fontSize: '0.7rem', background: 'var(--ac-soft)', color: 'var(--ac)' }}
                                  >
                                    Tú
                                  </span>
                                )}
                              </div>
                              <div className="m" style={{ fontSize: '0.785rem' }}>
                                {u.email}
                              </div>
                            </div>
                          </div>
                        </th>

                        <td>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                            {u.roleNames && u.roleNames.length > 0 ? (
                              u.roleNames.map(rName => {
                                const isAdm = rName === 'Administrador' || rName.toLowerCase().includes('admin');
                                return (
                                  <span
                                    key={rName}
                                    className={`user-badge ${isAdm ? 'admin' : 'user'}`}
                                    style={{ fontSize: '0.75rem' }}
                                  >
                                    {isAdm ? '👑 ' : '🛡️ '}
                                    {rName}
                                  </span>
                                );
                              })
                            ) : (
                              <span className={`user-badge ${isAdmin ? 'admin' : 'user'}`}>
                                {isAdmin ? '👑 Administrador' : '🛡️ Operador de Taller'}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="perms-col">
                          {isAdmin ? (
                            <span className="m" style={{ fontSize: '0.825rem' }}>
                              ✨ Acceso total (todos los módulos)
                            </span>
                          ) : (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
                              {u.permissions.length === 0 ? (
                                <span className="m" style={{ fontSize: '0.8rem', fontStyle: 'italic' }}>
                                  Sin permisos activos
                                </span>
                              ) : (
                                u.permissions.map(permId => {
                                  const permMeta = APP_PERMISSIONS.find(p => p.id === permId);
                                  return (
                                    <span
                                      key={permId}
                                      className="chip"
                                      style={{ fontSize: '0.7rem', padding: '0.15rem 0.5rem' }}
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
                          <div className="table-actions">
                            <button
                              type="button"
                              className="sec"
                              onClick={() => handleOpenEditUser(u)}
                              title="Modificar usuario o asignar roles"
                            >
                              <IconEdit size={14} />
                              <span>Editar</span>
                            </button>
                            <button
                              type="button"
                              className="sec"
                              onClick={() => setUserToReset(u)}
                              title={`Reiniciar contraseña de ${u.name} a @${u.username}`}
                            >
                              <IconRefresh size={14} />
                              <span>Clave</span>
                            </button>
                            <button
                              type="button"
                              className="danger icon-only"
                              disabled={isCurrent}
                              onClick={() => setUserToDelete(u)}
                              aria-label={`Eliminar cuenta ${u.name}`}
                              title={isCurrent ? 'No puedes eliminar tu propia cuenta' : 'Eliminar usuario'}
                            >
                              <IconTrash size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {filteredUsers.length > 10 && (
            <Pagination
              page={safeUserPage}
              totalPages={userTotalPages}
              totalItems={filteredUsers.length}
              pageSize={userPageSize}
              itemLabel="usuarios"
              onPageChange={setUserPage}
              onPageSizeChange={nextSize => {
                setUserPageSize(nextSize);
                setUserPage(1);
              }}
              pageSizeOptions={[10, 20, 50]}
            />
          )}
        </>
      )}

      {/* PESTAÑA 2: ROLES RBAC */}
      {adminTab === 'roles' && (
        <div>
          <p className="m" style={{ fontSize: '0.875rem', marginTop: 0, marginBottom: '1rem' }}>
            Los roles definen qué acciones pueden realizar los usuarios. Si un usuario tiene múltiples roles, sus permisos se acumulan automáticamente.
          </p>

          <div className="roles-grid">
            {roles.map(r => {
              const isSystem = r.isSystem;
              const hasUsers = (r.userCount || 0) > 0;
              const isAdminRole = r.name === 'Administrador';

              return (
                <article key={r.id} className="card" style={{ marginBottom: 0, display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <header style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.75rem' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                        <h3 style={{ margin: 0, fontSize: '1.025rem' }}>
                          {isAdminRole ? '👑' : '🛡️'} {r.name}
                        </h3>
                        {isSystem && (
                          <span className="user-badge admin" style={{ fontSize: '0.7rem' }} title="Rol predefinido del sistema">
                            🔒 Sistema
                          </span>
                        )}
                        <span className="b a" style={{ fontSize: '0.72rem' }}>
                          {r.userCount || 0} usuario(s)
                        </span>
                      </div>

                      {r.description && (
                        <p className="m" style={{ margin: '0.35rem 0 0', fontSize: '0.825rem' }}>
                          {r.description}
                        </p>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: '0.35rem', flexShrink: 0 }}>
                      <button
                        type="button"
                        className="sec icon-only"
                        onClick={() => handleOpenEditRole(r)}
                        aria-label={`Editar rol ${r.name}`}
                        title="Modificar nombre, descripción o permisos"
                      >
                        <IconEdit />
                      </button>

                      <button
                        type="button"
                        className="danger icon-only"
                        disabled={isSystem || hasUsers}
                        onClick={() => setRoleToDelete(r)}
                        aria-label={`Eliminar rol ${r.name}`}
                        title={
                          isSystem
                            ? 'Los roles protegidos del sistema no se pueden eliminar'
                            : hasUsers
                            ? 'No se puede eliminar un rol que tiene usuarios asignados'
                            : 'Eliminar rol'
                        }
                      >
                        <IconTrash />
                      </button>
                    </div>
                  </header>

                  <div style={{ borderTop: '1px solid var(--bd)', paddingTop: '0.65rem', flex: 1 }}>
                    <span className="m" style={{ fontSize: '0.75rem', fontWeight: 600, display: 'block', marginBottom: '0.45rem' }}>
                      Permisos otorgados ({r.permissions.length}):
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                      {r.permissions.length === 0 ? (
                        <span className="m" style={{ fontSize: '0.8rem', fontStyle: 'italic' }}>
                          Sin permisos asignados.
                        </span>
                      ) : (
                        r.permissions.map(permId => {
                          const meta = APP_PERMISSIONS.find(p => p.id === permId);
                          return (
                            <span key={permId} className="chip on" style={{ fontSize: '0.74rem', padding: '0.2rem 0.55rem' }}>
                              <b>{meta?.module}:</b> {meta?.label || permId}
                            </span>
                          );
                        })
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {isUserModalOpen && (
        <UserModal
          user={editingUser}
          roles={roles}
          onClose={() => setIsUserModalOpen(false)}
          onSave={handleSaveUser}
          onRefresh={fetchData}
        />
      )}

      {isRoleModalOpen && (
        <RoleModal
          role={editingRole}
          onClose={() => setIsRoleModalOpen(false)}
          onSave={handleSaveRole}
        />
      )}

      {userToReset && (
        <ConfirmModal
          title="Reiniciar contraseña"
          message={`¿Estás seguro de que deseas reiniciar la contraseña de '${userToReset.name}' a su nombre de usuario ('${userToReset.username}')? El usuario deberá cambiarla obligatoriamente en su próximo inicio de sesión.`}
          confirmText="Sí, reiniciar contraseña"
          onConfirm={confirmResetUserPassword}
          onClose={() => setUserToReset(null)}
        />
      )}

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
