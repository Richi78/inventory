import React, { useState } from 'react';
import type { RoleDTO, CreateRoleFormData, UpdateRoleFormData } from '../types/index.js';
import { APP_PERMISSIONS, DEFAULT_USER_PERMISSIONS } from '../types/index.js';
import { createRoleSchema, updateRoleSchema } from '../validators/schemas.js';
import { useModalBackdrop } from '../hooks/useModalBackdrop.js';
import { IconAdmin, IconAlert, IconClose } from './Icons.js';
import { PastryLoading } from './PastryLoading.js';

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

  const assignablePermissions = APP_PERMISSIONS.filter(p => p.id !== 'admin:access').map(p => p.id);
  const modules = Array.from(new Set(APP_PERMISSIONS.filter(p => p.id !== 'admin:access').map(p => p.module)));

  const handleTogglePermission = (permId: string) => {
    setPermissions(prev =>
      prev.includes(permId) ? prev.filter(p => p !== permId) : [...prev, permId]
    );
  };

  const handleSelectAll = () => {
    setPermissions(assignablePermissions);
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
      } catch (err: unknown) {
        setGeneralError(err instanceof Error ? err.message : 'Error al actualizar el rol');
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
      } catch (err: unknown) {
        setGeneralError(err instanceof Error ? err.message : 'Error al crear el rol');
      } finally {
        setSaving(false);
      }
    }
  };

  return (
    <div className="modal-overlay" {...backdropProps}>
      <div className="box" style={{ maxWidth: '580px' }}>
        <div className="modal-header">
          <h3>
            <IconAdmin size={19} />
            <span>{isEditing ? `Editar Rol: ${role?.name}` : 'Crear Nuevo Rol (RBAC)'}</span>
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
              autoFocus
            />
            {errors['name'] && <span className="field-error">{errors['name']}</span>}
            {isSystemRole && role?.name === 'Administrador' && (
              <span className="m" style={{ fontSize: '0.78rem', marginTop: '0.2rem', display: 'block' }}>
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

          <div style={{ marginTop: '1rem', borderTop: '1px solid var(--bd)', paddingTop: '0.85rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <b style={{ fontSize: '0.875rem' }}>Permisos que otorga ({permissions.length})</b>
              <div style={{ display: 'flex', gap: '0.35rem' }}>
                <button type="button" className="sec" style={{ fontSize: '0.75rem', padding: '0.25rem 0.6rem', minBlockSize: '26px' }} onClick={handleSelectStandard}>
                  Estándar
                </button>
                <button type="button" className="sec" style={{ fontSize: '0.75rem', padding: '0.25rem 0.6rem', minBlockSize: '26px' }} onClick={handleSelectAll}>
                  Todos
                </button>
                <button type="button" className="sec" style={{ fontSize: '0.75rem', padding: '0.25rem 0.6rem', minBlockSize: '26px' }} onClick={handleSelectNone}>
                  Ninguno
                </button>
              </div>
            </div>

            {errors['permissions'] && (
              <span className="field-error" style={{ marginBottom: '0.5rem' }}>
                {errors['permissions']}
              </span>
            )}

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.65rem',
                maxBlockSize: '260px',
                overflowY: 'auto',
                scrollbarGutter: 'stable',
                overscrollBehavior: 'contain',
                paddingInlineEnd: '4px'
              }}
            >
              {modules.map(moduleName => {
                const modulePerms = APP_PERMISSIONS.filter(p => p.module === moduleName);
                return (
                  <div
                    key={moduleName}
                    style={{
                      background: 'var(--bg-subtle)',
                      padding: '0.65rem 0.85rem',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--bd)'
                    }}
                  >
                    <span
                      style={{
                        fontSize: '0.725rem',
                        fontWeight: 700,
                        color: 'var(--mu)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em'
                      }}
                    >
                      {moduleName}
                    </span>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.45rem' }}>
                      {modulePerms.map(perm => (
                        <label
                          key={perm.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            cursor: 'pointer',
                            margin: 0,
                            fontSize: '0.84rem',
                            fontWeight: 400
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={permissions.includes(perm.id)}
                            onChange={() => handleTogglePermission(perm.id)}
                            style={{ width: 'auto', margin: 0 }}
                          />
                          <span>{perm.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="row" style={{ marginTop: '1.25rem' }}>
            <button type="button" className="sec" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" className="pri" disabled={saving}>
              {saving ? (
                <PastryLoading variant="inline" message="Guardando..." />
              ) : isEditing ? (
                'Actualizar rol'
              ) : (
                'Crear rol'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
