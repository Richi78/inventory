import React, { useState } from 'react';
import type { RoleDTO, CreateRoleFormData, UpdateRoleFormData } from '../types/index.js';
import { APP_PERMISSIONS, DEFAULT_USER_PERMISSIONS, ALL_ADMIN_PERMISSIONS } from '../types/index.js';
import { createRoleSchema, updateRoleSchema } from '../validators/schemas.js';
import { useModalBackdrop } from '../hooks/useModalBackdrop.js';

interface RoleModalProps {
  role?: RoleDTO | null;
  onClose: () => void;
  onSave: (data: CreateRoleFormData | UpdateRoleFormData) => Promise<void>;
}

export const RoleModal: React.FC<RoleModalProps> = ({ role, onClose, onSave }) => {
  const isEditing = Boolean(role);
  const isSystemRole = Boolean(role?.isSystem);
  const { backdropProps } = useModalBackdrop(onClose);

  const [name, setName] = useState(role?.name || '');
  const [description, setDescription] = useState(role?.description || '');
  const [permissions, setPermissions] = useState<string[]>(() => {
    if (role?.permissions && role.permissions.length > 0) {
      return [...role.permissions];
    }
    return [...DEFAULT_USER_PERMISSIONS];
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Módulos para agrupar los permisos
  const modules = Array.from(new Set(APP_PERMISSIONS.filter(p => p.id !== 'admin:access').map(p => p.module)));

  const handleTogglePermission = (permId: string) => {
    setPermissions(prev =>
      prev.includes(permId) ? prev.filter(p => p !== permId) : [...prev, permId]
    );
  };

  const handleSelectAll = () => {
    setPermissions([...ALL_ADMIN_PERMISSIONS]);
  };

  const handleSelectNone = () => {
    setPermissions([]);
  };

  const handleSelectStandard = () => {
    setPermissions([...DEFAULT_USER_PERMISSIONS]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setGeneralError(null);

    const formData = {
      name,
      description: description || undefined,
      permissions
    };

    if (isEditing) {
      const validation = updateRoleSchema.safeParse(formData);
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
        await onSave(validation.data);
        onClose();
      } catch (err: any) {
        setGeneralError(err.message || 'Error al actualizar el rol');
      } finally {
        setSaving(false);
      }
    } else {
      const validation = createRoleSchema.safeParse(formData);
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
        await onSave(validation.data as CreateRoleFormData);
        onClose();
      } catch (err: any) {
        setGeneralError(err.message || 'Error al crear el rol');
      } finally {
        setSaving(false);
      }
    }
  };

  return (
    <div className="modal-overlay" {...backdropProps}>
      <div className="box" style={{ maxWidth: '560px' }}>
        <h3>
          {isEditing ? `Editar Rol: ${role?.name}` : 'Crear Nuevo Rol (RBAC)'}
        </h3>

        {generalError && <div className="general-error">{generalError}</div>}

        <form onSubmit={handleSubmit}>
          <label>
            Nombre del rol
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              disabled={isSystemRole && role?.name === 'Administrador'}
              placeholder="Ej. Pastelero / Chef de Horno"
              style={{ borderColor: errors['name'] ? 'var(--rf)' : undefined }}
            />
            {errors['name'] && <span className="field-error">{errors['name']}</span>}
            {isSystemRole && role?.name === 'Administrador' && (
              <span className="m" style={{ fontSize: '12px', marginTop: '2px' }}>
                🔒 Rol protegido del sistema. Su nombre no se puede modificar.
              </span>
            )}
          </label>

          <label>
            Descripción del rol
            <input
              type="text"
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Ej. Responsable de producción y recetas en el taller"
            />
          </label>

          {/* Permisos agrupados */}
          <div style={{ marginTop: '16px', borderTop: '1px solid var(--bd)', paddingTop: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
              <b style={{ fontSize: '14px' }}>🛡️ Permisos que otorga este rol ({permissions.length})</b>
              <div style={{ display: 'flex', gap: '4px' }}>
                <button type="button" className="sec" style={{ fontSize: '11px', padding: '3px 7px' }} onClick={handleSelectStandard}>
                  Estándar
                </button>
                <button type="button" className="sec" style={{ fontSize: '11px', padding: '3px 7px' }} onClick={handleSelectAll}>
                  Todos
                </button>
                <button type="button" className="sec" style={{ fontSize: '11px', padding: '3px 7px' }} onClick={handleSelectNone}>
                  Ninguno
                </button>
              </div>
            </div>

            {errors['permissions'] && <span className="field-error" style={{ marginBottom: '8px' }}>{errors['permissions']}</span>}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '250px', overflowY: 'auto', paddingRight: '4px' }}>
              {modules.map(moduleName => {
                const modulePerms = APP_PERMISSIONS.filter(p => p.module === moduleName);
                return (
                  <div key={moduleName} style={{ background: 'var(--bg)', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--bd)' }}>
                    <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--mu)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      {moduleName}
                    </span>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px' }}>
                      {modulePerms.map(perm => (
                        <label
                          key={perm.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            cursor: 'pointer',
                            margin: 0,
                            fontSize: '13px',
                            fontWeight: 400
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={permissions.includes(perm.id)}
                            onChange={() => handleTogglePermission(perm.id)}
                            style={{ width: 'auto', margin: 0 }}
                          />
                          {perm.label}
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="row" style={{ marginTop: '20px' }}>
            <button type="button" className="sec" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" className="pri" disabled={saving}>
              {saving ? 'Guardando...' : (isEditing ? 'Actualizar rol' : 'Crear rol')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
