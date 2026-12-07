import React, { useState, useMemo } from 'react';
import type { UserDetail, RoleDTO, CreateUserFormData, UpdateUserFormData } from '../types/index.js';
import { APP_PERMISSIONS, ALL_ADMIN_PERMISSIONS } from '../types/index.js';
import { createUserSchema, updateUserSchema } from '../validators/schemas.js';
import { useModalBackdrop } from '../hooks/useModalBackdrop.js';
import { ConfirmModal } from './ConfirmModal.js';
import { PastryLoading } from './PastryLoading.js';
import { api } from '../services/api.js';
import {
  IconAlert,
  IconCheck,
  IconClose,
  IconEye,
  IconEyeOff,
  IconKey,
  IconRefresh,
  IconUsers
} from './Icons.js';

interface UserModalProps {
  user?: UserDetail | null;
  roles: RoleDTO[];
  onClose: () => void;
  onSave: (data: CreateUserFormData | UpdateUserFormData) => Promise<void>;
  onRefresh?: () => Promise<void>;
}

export const UserModal: React.FC<UserModalProps> = ({ user, roles, onClose, onSave, onRefresh }) => {
  const isEditing = Boolean(user);
  const { backdropProps } = useModalBackdrop(onClose);

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [username, setUsername] = useState(user?.username || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>(() => {
    if (user?.roleIds && user.roleIds.length > 0) {
      return [...user.roleIds];
    }
    if (user?.role === 'admin') {
      const adminRole = roles.find(r => r.name === 'Administrador' || (r.isSystem && r.name.toLowerCase().includes('admin')));
      return adminRole ? [adminRole.id] : [];
    }
    const defaultRole = roles.find(r => r.name === 'Operador de Taller') || roles[0];
    return defaultRole ? [defaultRole.id] : [];
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);

  const toggleRole = (roleId: string) => {
    setSelectedRoleIds(prev =>
      prev.includes(roleId) ? prev.filter(id => id !== roleId) : [...prev, roleId]
    );
  };

  const selectedRoles = useMemo(() => {
    return roles.filter(r => selectedRoleIds.includes(r.id));
  }, [roles, selectedRoleIds]);

  const hasAdminRole = useMemo(() => {
    return selectedRoles.some(
      r => r.name === 'Administrador' || (r.isSystem && r.name.toLowerCase().includes('admin'))
    );
  }, [selectedRoles]);

  const accumulatedPermissions = useMemo(() => {
    if (hasAdminRole) {
      return [...ALL_ADMIN_PERMISSIONS];
    }
    return Array.from(new Set(selectedRoles.flatMap(r => r.permissions || [])));
  }, [selectedRoles, hasAdminRole]);

  const handleResetPassword = async () => {
    if (!user) return;
    try {
      setResetting(true);
      setGeneralError(null);
      await api.users.resetPassword(user.id);
      setIsResetConfirmOpen(false);
      setSuccessMessage(`Contraseña restablecida a '@${user.username}'. El usuario deberá cambiarla al iniciar sesión.`);
      if (onRefresh) await onRefresh();
    } catch (err: unknown) {
      setGeneralError(err instanceof Error ? err.message : 'Error al reiniciar contraseña');
    } finally {
      setResetting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setGeneralError(null);

    if (selectedRoleIds.length === 0) {
      setErrors({ roleIds: 'Debes seleccionar al menos un rol para el usuario' });
      return;
    }

    const formData = {
      name,
      email,
      username: username ? username.trim().toLowerCase() : '',
      password: password || undefined,
      roleIds: selectedRoleIds,
      role: hasAdminRole ? ('admin' as const) : ('user' as const),
      permissions: accumulatedPermissions
    };

    if (isEditing) {
      const validation = updateUserSchema.safeParse(formData);
      if (!validation.success) {
        const fieldErrors: Record<string, string> = {};
        validation.error.issues.forEach(issue => {
          const field = issue.path[0] as string;
          if (field && !fieldErrors[field]) {
            fieldErrors[field] = issue.message;
          }
        });
        setErrors(fieldErrors);
        return;
      }

      try {
        setSaving(true);
        await onSave({
          name: validation.data.name,
          email: validation.data.email,
          username: validation.data.username ? validation.data.username.toLowerCase().trim() : undefined,
          password: validation.data.password || undefined,
          roleIds: validation.data.roleIds,
          role: validation.data.role,
          permissions: validation.data.permissions
        });
        onClose();
      } catch (err: unknown) {
        setGeneralError(err instanceof Error ? err.message : 'Error al actualizar el usuario');
      } finally {
        setSaving(false);
      }
    } else {
      const validation = createUserSchema.safeParse(formData);
      if (!validation.success) {
        const fieldErrors: Record<string, string> = {};
        validation.error.issues.forEach(issue => {
          const field = issue.path[0] as string;
          if (field && !fieldErrors[field]) {
            fieldErrors[field] = issue.message;
          }
        });
        setErrors(fieldErrors);
        return;
      }

      try {
        setSaving(true);
        await onSave(validation.data as CreateUserFormData);
        onClose();
      } catch (err: unknown) {
        setGeneralError(err instanceof Error ? err.message : 'Error al crear el usuario');
      } finally {
        setSaving(false);
      }
    }
  };

  return (
    <div className="modal-overlay" {...backdropProps}>
      <div className="box" style={{ maxWidth: '600px' }}>
        <div className="modal-header">
          <h3>
            <IconUsers size={19} />
            <span>{isEditing ? `Editar Usuario: ${user?.name}` : 'Crear Cuenta de Usuario'}</span>
          </h3>
          <button
            type="button"
            className="sec icon-only"
            onClick={onClose}
            disabled={saving}
            aria-label="Cerrar"
            style={{ border: 'none' }}
          >
            <IconClose />
          </button>
        </div>

        {generalError && (
          <div className="general-error" role="alert">
            <IconAlert />
            <span>{generalError}</span>
          </div>
        )}

        {successMessage && (
          <div
            className="general-error"
            style={{ background: 'var(--gb)', color: 'var(--gf)', borderColor: 'color-mix(in oklab, var(--gf) 30%, transparent)' }}
            role="status"
          >
            <IconCheck />
            <span>{successMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="modal-grid-2">
            <label>
              Nombre completo
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Ej. Sofía Morales"
                style={{ borderColor: errors['name'] ? 'var(--rf)' : undefined }}
                autoFocus
              />
              {errors['name'] && <span className="field-error">{errors['name']}</span>}
            </label>

            <label>
              Nombre de usuario (obligatorio)
              <input
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                placeholder="ej. sofia (alias y clave inicial)"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                style={{ borderColor: errors['username'] ? 'var(--rf)' : undefined }}
              />
              {errors['username'] && <span className="field-error">{errors['username']}</span>}
            </label>
          </div>

          <div className={isEditing ? 'modal-grid-2' : undefined} style={{ marginTop: '0.25rem' }}>
            <label>
              Correo electrónico
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="sofia@celiciosa.com"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                style={{ borderColor: errors['email'] ? 'var(--rf)' : undefined }}
              />
              {errors['email'] && <span className="field-error">{errors['email']}</span>}
            </label>

            {isEditing && (
              <label>
                Nueva contraseña manual (opcional)
                <div className="password-wrapper" style={{ marginTop: '0.25rem' }}>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="En blanco para conservar"
                    autoComplete="new-password"
                    style={{ marginTop: 0, borderColor: errors['password'] ? 'var(--rf)' : undefined }}
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => setShowPassword(prev => !prev)}
                    aria-pressed={showPassword}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  >
                    {showPassword ? <IconEyeOff /> : <IconEye />}
                  </button>
                </div>
                {errors['password'] && <span className="field-error">{errors['password']}</span>}
              </label>
            )}
          </div>

          {!isEditing ? (
            <div className="info-banner" style={{ marginTop: '0.75rem' }}>
              <IconKey size={16} />
              <div>
                <b>Contraseña inicial automática:</b> será su nombre de usuario (<code>{username || 'username'}</code>). Al iniciar sesión por primera vez deberá configurar una clave segura.
              </div>
            </div>
          ) : (
            <div
              style={{
                marginTop: '0.85rem',
                padding: '0.7rem 0.85rem',
                background: 'var(--bg-subtle)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--bd)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
                flexWrap: 'wrap'
              }}
            >
              <div>
                <b style={{ fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <IconKey size={14} /> Reiniciar contraseña
                </b>
                <p className="m" style={{ margin: '0.15rem 0 0', fontSize: '0.775rem' }}>
                  Restablece la clave a <code>@{user?.username}</code> y exige cambio al loguear.
                </p>
              </div>
              <button
                type="button"
                className="sec"
                onClick={() => setIsResetConfirmOpen(true)}
                disabled={resetting}
                style={{ fontSize: '0.8rem' }}
              >
                {resetting ? (
                  <PastryLoading variant="inline" message="Reiniciando..." size={14} />
                ) : (
                  <>
                    <IconRefresh size={14} />
                    <span>{`Reiniciar a @${user?.username}`}</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Asignación de múltiples roles */}
          <div style={{ marginTop: '1rem', borderTop: '1px solid var(--bd)', paddingTop: '0.85rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
              <b style={{ fontSize: '0.875rem' }}>Asignación de Roles ({selectedRoleIds.length} seleccionados)</b>
              <span className="m" style={{ fontSize: '0.775rem' }}>Los permisos se acumulan</span>
            </div>

            {errors['roleIds'] && (
              <span className="field-error" style={{ marginBottom: '0.5rem' }}>
                {errors['roleIds']}
              </span>
            )}

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem',
                maxBlockSize: '165px',
                overflowY: 'auto',
                scrollbarGutter: 'stable',
                overscrollBehavior: 'contain',
                paddingInlineEnd: '4px'
              }}
            >
              {roles.map(r => {
                const isSelected = selectedRoleIds.includes(r.id);
                const isAdmin = r.name === 'Administrador' || (r.isSystem && r.name.toLowerCase().includes('admin'));

                return (
                  <label
                    key={r.id}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '0.65rem',
                      padding: '0.55rem 0.75rem',
                      borderRadius: 'var(--radius-sm)',
                      border: `2px solid ${isSelected ? 'var(--ac)' : 'var(--bd)'}`,
                      background: isSelected ? 'var(--ac-soft)' : 'var(--bg-subtle)',
                      cursor: 'pointer',
                      margin: 0
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleRole(r.id)}
                      style={{ width: 'auto', marginTop: '2px' }}
                    />
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <b style={{ fontSize: '0.85rem' }}>
                          {isAdmin ? '👑 ' : '🛡️ '}
                          {r.name}
                        </b>
                        <span className="m" style={{ fontSize: '0.75rem' }}>
                          ({r.permissions.length} permisos)
                        </span>
                      </div>
                      {r.description && (
                        <p className="m" style={{ margin: '0.15rem 0 0', fontSize: '0.775rem', fontWeight: 400 }}>
                          {r.description}
                        </p>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Resumen de permisos acumulados */}
          <div style={{ marginTop: '0.85rem', background: 'var(--bg-subtle)', padding: '0.7rem 0.85rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--bd)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.45rem' }}>
              <b style={{ fontSize: '0.825rem' }}>
                Permisos acumulados ({accumulatedPermissions.length})
              </b>
              {selectedRoles.length > 1 && (
                <span className="b a" style={{ fontSize: '0.7rem' }}>
                  Unión de {selectedRoles.length} roles
                </span>
              )}
            </div>

            {hasAdminRole ? (
              <p className="m" style={{ color: 'var(--purple-fg)', margin: 0, fontSize: '0.785rem', fontWeight: 500 }}>
                👑 Al incluir <b>Administrador</b>, la cuenta dispone de acceso total a todos los módulos.
              </p>
            ) : accumulatedPermissions.length === 0 ? (
              <p className="m" style={{ margin: 0, fontSize: '0.785rem', fontStyle: 'italic' }}>
                Selecciona al menos un rol para previsualizar los permisos.
              </p>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                {accumulatedPermissions.map(permId => {
                  const meta = APP_PERMISSIONS.find(p => p.id === permId);
                  return (
                    <span key={permId} className="chip" style={{ fontSize: '0.7rem', padding: '0.15rem 0.5rem' }}>
                      {meta ? `${meta.module}: ${meta.label.split(' ')[0]}` : permId}
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          <div className="row" style={{ marginTop: '1.25rem' }}>
            <button type="button" className="sec" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" className="pri" disabled={saving}>
              {saving ? (
                <PastryLoading variant="inline" message="Guardando..." />
              ) : isEditing ? (
                'Actualizar usuario'
              ) : (
                'Crear usuario'
              )}
            </button>
          </div>
        </form>
      </div>

      {isResetConfirmOpen && user && (
        <ConfirmModal
          title="Reiniciar contraseña"
          message={`¿Estás seguro de que deseas reiniciar la contraseña de '${user.name}' a su nombre de usuario ('${user.username}')? El usuario deberá cambiarla obligatoriamente en su próximo inicio de sesión.`}
          confirmText="Sí, reiniciar contraseña"
          onConfirm={handleResetPassword}
          onClose={() => setIsResetConfirmOpen(false)}
        />
      )}
    </div>
  );
};
