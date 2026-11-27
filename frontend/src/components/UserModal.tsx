import React, { useState } from 'react';
import type { UserDetail, RoleDTO, CreateUserFormData, UpdateUserFormData } from '../types/index.js';
import { APP_PERMISSIONS } from '../types/index.js';
import { createUserSchema, updateUserSchema } from '../validators/schemas.js';
import { useModalBackdrop } from '../hooks/useModalBackdrop.js';

interface UserModalProps {
  user?: UserDetail | null;
  roles: RoleDTO[];
  onClose: () => void;
  onSave: (data: CreateUserFormData | UpdateUserFormData) => Promise<void>;
}

export const UserModal: React.FC<UserModalProps> = ({ user, roles, onClose, onSave }) => {
  const isEditing = Boolean(user);
  const { backdropProps } = useModalBackdrop(onClose);

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [password, setPassword] = useState('');
  
  // Seleccionar el rol asignado
  const [selectedRoleId, setSelectedRoleId] = useState<string>(() => {
    if (user?.roleId) return user.roleId;
    if (user?.role === 'admin') {
      const adminRole = roles.find(r => r.name === 'Administrador' || r.isSystem && r.name.toLowerCase().includes('admin'));
      if (adminRole) return adminRole.id;
    }
    const defaultRole = roles.find(r => r.name === 'Operador de Taller') || roles[0];
    return defaultRole?.id || '';
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const selectedRole = roles.find(r => r.id === selectedRoleId);
  const isAdminRole = selectedRole?.name === 'Administrador' || selectedRole?.isSystem && selectedRole?.name.toLowerCase().includes('admin');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setGeneralError(null);

    const formData = {
      name,
      email,
      password,
      roleId: selectedRoleId,
      role: isAdminRole ? ('admin' as const) : ('user' as const),
      permissions: selectedRole?.permissions || []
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
          password: validation.data.password || undefined,
          roleId: validation.data.roleId,
          role: validation.data.role,
          permissions: validation.data.permissions
        });
        onClose();
      } catch (err: any) {
        setGeneralError(err.message || 'Error al actualizar el usuario');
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
      } catch (err: any) {
        setGeneralError(err.message || 'Error al crear el usuario');
      } finally {
        setSaving(false);
      }
    }
  };

  return (
    <div className="modal-overlay" {...backdropProps}>
      <div className="box" style={{ maxWidth: '520px' }}>
        <h3>
          {isEditing ? `Editar Usuario: ${user?.name}` : 'Crear Cuenta de Usuario'}
        </h3>

        {generalError && <div className="general-error">{generalError}</div>}

        <form onSubmit={handleSubmit}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <label>
              Nombre completo
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Ej. Sofía Morales"
                style={{ borderColor: errors['name'] ? 'var(--rf)' : undefined }}
              />
              {errors['name'] && <span className="field-error">{errors['name']}</span>}
            </label>

            <label>
              Correo electrónico
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="sofia@celiciosa.com"
                style={{ borderColor: errors['email'] ? 'var(--rf)' : undefined }}
              />
              {errors['email'] && <span className="field-error">{errors['email']}</span>}
            </label>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: '6px' }}>
            <label>
              Rol Asignado (RBAC)
              <select
                value={selectedRoleId}
                onChange={e => setSelectedRoleId(e.target.value)}
                style={{ borderColor: errors['roleId'] ? 'var(--rf)' : undefined }}
              >
                {roles.map(r => (
                  <option key={r.id} value={r.id}>
                    {r.name === 'Administrador' ? '👑' : '🛡️'} {r.name}
                  </option>
                ))}
              </select>
              {errors['roleId'] && <span className="field-error">{errors['roleId']}</span>}
            </label>

            <label>
              {isEditing ? 'Nueva contraseña (opcional)' : 'Contraseña inicial'}
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder={isEditing ? 'En blanco para conservar' : 'Mínimo 6 caracteres'}
                style={{ borderColor: errors['password'] ? 'var(--rf)' : undefined }}
              />
              {errors['password'] && <span className="field-error">{errors['password']}</span>}
            </label>
          </div>

          {/* Información y permisos heredados del Rol */}
          {selectedRole && (
            <div style={{ marginTop: '16px', background: 'var(--bg)', padding: '12px', borderRadius: '8px', border: '1px solid var(--bd)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                <b style={{ fontSize: '13px' }}>
                  🛡️ Rol: {selectedRole.name}
                </b>
                <span className="m" style={{ fontSize: '12px' }}>
                  {selectedRole.permissions.length} permiso(s) otorgados
                </span>
              </div>

              {selectedRole.description && (
                <p className="m" style={{ fontSize: '12px', margin: '0 0 8px' }}>
                  {selectedRole.description}
                </p>
              )}

              {isAdminRole ? (
                <div style={{ color: 'var(--af)', fontSize: '12px', fontWeight: 500 }}>
                  👑 Este rol otorga acceso total e ilimitado a todos los módulos y configuración del sistema.
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                  {selectedRole.permissions.map(permId => {
                    const meta = APP_PERMISSIONS.find(p => p.id === permId);
                    return (
                      <span key={permId} className="chip" style={{ fontSize: '11px', padding: '2px 8px' }}>
                        {meta ? `${meta.module}: ${meta.label.split(' ')[0]}` : permId}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="row" style={{ marginTop: '20px' }}>
            <button type="button" className="sec" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" className="pri" disabled={saving}>
              {saving ? 'Guardando...' : (isEditing ? 'Actualizar usuario' : 'Crear usuario')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
