import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext.js';
import { loginSchema } from '../validators/schemas.js';

export const LoginView: React.FC = () => {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralError(null);
    setErrors({});

    // Validación con ZOD
    const result = loginSchema.safeParse({ email, password });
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
    } catch (err: any) {
      setGeneralError(err.message || 'Error al iniciar sesión');
    } finally {
      setLoading(false);
    }
  };

  const fillCredentials = (userEmail: string, userPass: string) => {
    setEmail(userEmail);
    setPassword(userPass);
    setErrors({});
    setGeneralError(null);
  };

  return (
    <div className="login-container">
      <div className="login-card">
        <div className="login-header">
          <h1>🧁 Celiciosa</h1>
          <p className="m">Sistema de Inventario del Taller</p>
        </div>

        {generalError && <div className="general-error">{generalError}</div>}

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '14px' }}>
            <label style={{ display: 'block', marginBottom: '4px', fontWeight: 500 }}>
              Correo electrónico
            </label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="ejemplo@celiciosa.com"
              style={{ width: '100%', borderColor: errors.email ? 'var(--rf)' : undefined }}
              disabled={loading}
            />
            {errors.email && <span className="field-error">{errors.email}</span>}
          </div>

          <div style={{ marginBottom: '18px' }}>
            <label style={{ display: 'block', marginBottom: '4px', fontWeight: 500 }}>
              Contraseña
            </label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
              style={{ width: '100%', borderColor: errors.password ? 'var(--rf)' : undefined }}
              disabled={loading}
            />
            {errors.password && <span className="field-error">{errors.password}</span>}
          </div>

          <button
            type="submit"
            className="pri"
            style={{ width: '100%', padding: '10px' }}
            disabled={loading}
          >
            {loading ? 'Iniciando sesión...' : 'Ingresar al sistema'}
          </button>
        </form>

        <div className="quick-logins">
          <p>Acceso rápido para demostración RBAC:</p>
          <div className="quick-btn-group">
            <button
              type="button"
              className="sec"
              onClick={() => fillCredentials('admin@celiciosa.com', 'Admin123!')}
              title="Rol: admin (permisos totales)"
            >
              👑 Administrador
            </button>
            <button
              type="button"
              className="sec"
              onClick={() => fillCredentials('usuario@celiciosa.com', 'User123!')}
              title="Rol: user (permisos de stock)"
            >
              👤 Usuario / Cocina
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
