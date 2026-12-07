import React, { useState, useId } from 'react';
import { useAuth } from '../context/useAuth.js';
import { loginSchema } from '../validators/schemas.js';
import { IconAlert, IconEye, IconEyeOff } from './Icons.js';
import { PastryLoading } from './PastryLoading.js';

export const LoginView: React.FC = () => {
  const { login } = useAuth();
  const identifierId = useId();
  const passwordId = useId();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralError(null);
    setErrors({});

    const result = loginSchema.safeParse({ identifier, password });
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      result.error.issues.forEach(issue => {
        const field = issue.path[0] as string;
        if (field && !fieldErrors[field]) {
          fieldErrors[field] = issue.message;
        }
      });
      setErrors(fieldErrors);
      return;
    }

    try {
      setLoading(true);
      await login(result.data);
    } catch (err: unknown) {
      setGeneralError(err instanceof Error ? err.message : 'Error al iniciar sesión');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-card">
        <div className="login-header">
          <div className="login-emblem" aria-hidden="true">
            🧁
          </div>
          <h1>Celiciosa</h1>
          <p className="m" style={{ margin: 0, fontSize: '0.9rem' }}>
            Sistema de Inventario y Producción del Taller
          </p>
        </div>

        {generalError && (
          <div className="general-error" role="alert">
            <IconAlert />
            <span>{generalError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div style={{ marginBottom: '1rem' }}>
            <label
              htmlFor={identifierId}
              style={{ display: 'block', marginBottom: '0.35rem', fontWeight: 600, fontSize: '0.85rem' }}
            >
              Correo electrónico o Nombre de usuario
            </label>
            <input
              id={identifierId}
              name="identifier"
              type="text"
              value={identifier}
              onChange={e => {
                setIdentifier(e.target.value);
                if (errors.identifier) setErrors(prev => ({ ...prev, identifier: '' }));
              }}
              placeholder="Ingresa tu correo o usuario"
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="next"
              aria-invalid={Boolean(errors.identifier)}
              style={{ width: '100%', borderColor: errors.identifier ? 'var(--rf)' : undefined }}
              disabled={loading}
              autoFocus
            />
            {errors.identifier && <span className="field-error">{errors.identifier}</span>}
          </div>

          <div style={{ marginBottom: '1.35rem' }}>
            <label
              htmlFor={passwordId}
              style={{ display: 'block', marginBottom: '0.35rem', fontWeight: 600, fontSize: '0.85rem' }}
            >
              Contraseña
            </label>
            <div className="password-wrapper">
              <input
                id={passwordId}
                name="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => {
                  setPassword(e.target.value);
                  if (errors.password) setErrors(prev => ({ ...prev, password: '' }));
                }}
                placeholder="••••••••"
                autoComplete="current-password"
                enterKeyHint="done"
                aria-invalid={Boolean(errors.password)}
                style={{ borderColor: errors.password ? 'var(--rf)' : undefined }}
                disabled={loading}
              />
              <button
                type="button"
                className="password-toggle-btn"
                onClick={() => setShowPassword(prev => !prev)}
                aria-pressed={showPassword}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                title={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                disabled={loading}
              >
                {showPassword ? <IconEyeOff /> : <IconEye />}
              </button>
            </div>
            {errors.password && <span className="field-error">{errors.password}</span>}
          </div>

          <button
            type="submit"
            className="pri"
            style={{ width: '100%', padding: '0.68rem', fontSize: '0.95rem' }}
            disabled={loading}
          >
            {loading ? <PastryLoading variant="inline" message="Iniciando sesión..." /> : 'Ingresar al sistema'}
          </button>
        </form>
      </div>
    </div>
  );
};
