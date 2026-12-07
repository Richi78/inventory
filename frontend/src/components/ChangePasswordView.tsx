import React, { useState, useId } from 'react';
import { useAuth } from '../context/useAuth.js';
import { changePasswordSchema } from '../validators/schemas.js';
import { IconAlert, IconCheck, IconEye, IconEyeOff, IconKey, IconLogout } from './Icons.js';
import { PastryLoading } from './PastryLoading.js';

export const ChangePasswordView: React.FC = () => {
  const { user, changePassword, logout } = useAuth();
  const newPassId = useId();
  const confirmPassId = useId();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const hasMinLength = newPassword.length >= 8;
  const hasUpperCase = /[A-Z]/.test(newPassword);
  const hasNumber = /\d/.test(newPassword);
  const hasSpecial = /[^a-zA-Z0-9]/.test(newPassword);
  const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setGeneralError(null);

    const validation = changePasswordSchema.safeParse({ newPassword, confirmPassword });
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

    if (user?.username && newPassword.toLowerCase() === user.username.toLowerCase()) {
      setErrors({ newPassword: 'La nueva contraseña no puede ser idéntica a tu nombre de usuario' });
      return;
    }

    try {
      setSaving(true);
      await changePassword({ newPassword, confirmPassword });
    } catch (err: unknown) {
      setGeneralError(err instanceof Error ? err.message : 'Error al actualizar contraseña');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-card" style={{ maxWidth: '470px' }}>
        <div className="login-header">
          <div className="login-emblem" aria-hidden="true">
            <IconKey size={26} />
          </div>
          <h1>Actualizar contraseña</h1>
          <p className="m" style={{ margin: 0, fontSize: '0.9rem' }}>
            Configura tu clave personal segura para continuar
          </p>
        </div>

        {generalError && (
          <div className="general-error" role="alert">
            <IconAlert />
            <span>{generalError}</span>
          </div>
        )}

        <div className="info-banner" style={{ marginBottom: '1.15rem' }}>
          <div>
            <p style={{ margin: '0 0 0.25rem', fontWeight: 600 }}>
              ¡Hola, {user?.name || 'Usuario'}!
            </p>
            <p style={{ margin: 0 }}>
              Iniciaste sesión con tu clave temporal (<code>@{user?.username}</code>). Por seguridad del taller, define una nueva contraseña personal.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div style={{ marginBottom: '1rem' }}>
            <label
              htmlFor={newPassId}
              style={{ display: 'block', marginBottom: '0.35rem', fontWeight: 600, fontSize: '0.85rem' }}
            >
              Nueva contraseña segura
            </label>
            <div className="password-wrapper">
              <input
                id={newPassId}
                name="newPassword"
                type={showNew ? 'text' : 'password'}
                value={newPassword}
                onChange={e => {
                  setNewPassword(e.target.value);
                  if (errors.newPassword) setErrors(prev => ({ ...prev, newPassword: '' }));
                }}
                placeholder="Ej. TallerPastelero#2026"
                autoComplete="new-password"
                enterKeyHint="next"
                aria-invalid={Boolean(errors.newPassword)}
                style={{ borderColor: errors.newPassword ? 'var(--rf)' : undefined }}
                disabled={saving}
                autoFocus
              />
              <button
                type="button"
                className="password-toggle-btn"
                onClick={() => setShowNew(prev => !prev)}
                aria-pressed={showNew}
                aria-label={showNew ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                disabled={saving}
              >
                {showNew ? <IconEyeOff /> : <IconEye />}
              </button>
            </div>
            {errors.newPassword && <span className="field-error">{errors.newPassword}</span>}

            <div
              className="modal-grid-2"
              style={{
                marginTop: '0.6rem',
                padding: '0.65rem 0.75rem',
                background: 'var(--bg-subtle)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--bd)',
                fontSize: '0.775rem',
                gap: '0.35rem 0.65rem'
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: hasMinLength ? 'var(--gf)' : 'var(--mu)', fontWeight: hasMinLength ? 600 : 400 }}>
                {hasMinLength ? <IconCheck size={13} /> : '○'} Mínimo 8 caracteres
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: hasUpperCase ? 'var(--gf)' : 'var(--mu)', fontWeight: hasUpperCase ? 600 : 400 }}>
                {hasUpperCase ? <IconCheck size={13} /> : '○'} Una mayúscula (A-Z)
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: hasNumber ? 'var(--gf)' : 'var(--mu)', fontWeight: hasNumber ? 600 : 400 }}>
                {hasNumber ? <IconCheck size={13} /> : '○'} Un número (0-9)
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: hasSpecial ? 'var(--gf)' : 'var(--mu)', fontWeight: hasSpecial ? 600 : 400 }}>
                {hasSpecial ? <IconCheck size={13} /> : '○'} Carácter especial (!@#)
              </span>
            </div>
          </div>

          <div style={{ marginBottom: '1.35rem' }}>
            <label
              htmlFor={confirmPassId}
              style={{ display: 'block', marginBottom: '0.35rem', fontWeight: 600, fontSize: '0.85rem' }}
            >
              Confirmar nueva contraseña
            </label>
            <div className="password-wrapper">
              <input
                id={confirmPassId}
                name="confirmPassword"
                type={showConfirm ? 'text' : 'password'}
                value={confirmPassword}
                onChange={e => {
                  setConfirmPassword(e.target.value);
                  if (errors.confirmPassword) setErrors(prev => ({ ...prev, confirmPassword: '' }));
                }}
                placeholder="Repite la nueva contraseña"
                autoComplete="new-password"
                enterKeyHint="done"
                aria-invalid={Boolean(errors.confirmPassword)}
                style={{ borderColor: errors.confirmPassword ? 'var(--rf)' : undefined }}
                disabled={saving}
              />
              <button
                type="button"
                className="password-toggle-btn"
                onClick={() => setShowConfirm(prev => !prev)}
                aria-pressed={showConfirm}
                aria-label={showConfirm ? 'Ocultar confirmación' : 'Mostrar confirmación'}
                disabled={saving}
              >
                {showConfirm ? <IconEyeOff /> : <IconEye />}
              </button>
            </div>
            {errors.confirmPassword && <span className="field-error">{errors.confirmPassword}</span>}
            {confirmPassword.length > 0 && (
              <span
                style={{
                  display: 'block',
                  marginTop: '0.35rem',
                  fontSize: '0.78rem',
                  fontWeight: 500,
                  color: passwordsMatch ? 'var(--gf)' : 'var(--rf)'
                }}
              >
                {passwordsMatch ? '✓ Las contraseñas coinciden' : '✕ Las contraseñas no coinciden'}
              </span>
            )}
          </div>

          <button
            type="submit"
            className="pri"
            style={{ width: '100%', padding: '0.68rem', marginBottom: '0.625rem' }}
            disabled={saving}
          >
            {saving ? <PastryLoading variant="inline" message="Guardando contraseña..." /> : 'Guardar y entrar al sistema'}
          </button>

          <button
            type="button"
            className="sec"
            style={{ width: '100%', padding: '0.58rem' }}
            onClick={logout}
            disabled={saving}
          >
            <IconLogout />
            <span>Cerrar sesión</span>
          </button>
        </form>
      </div>
    </div>
  );
};
