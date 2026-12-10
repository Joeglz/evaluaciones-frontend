import React, { useState } from 'react';
import { FaEye, FaEyeSlash } from 'react-icons/fa';
import { apiService, LoginRequest } from '../services/api';
import { useToast } from '../hooks/useToast';
import ToastContainer from './ToastContainer';
import './Login.css';

interface LoginProps {
  onLoginSuccess?: () => void;
}

const Login: React.FC<LoginProps> = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(() => {
    if (sessionStorage.getItem('logoutMotivo') === 'inactividad') {
      sessionStorage.removeItem('logoutMotivo');
      return 'Tu sesión se cerró por inactividad. Vuelve a entrar para continuar.';
    }
    return '';
  });
  const [success, setSuccess] = useState(false);
  const { toasts, removeToast, showInfo } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess(false);

    try {
      // Validación básica de credenciales
      if (username.trim() === '' || password.trim() === '') {
        setError('Por favor, complete todos los campos');
        return;
      }

      // Llamada real a la API de autenticación
      const loginData: LoginRequest = {
        username: username.trim(),
        password: password.trim(),
      };

      const response = await apiService.login(loginData);
      
      if (response.success) {
        setSuccess(true);
        setError('');
        
        // Guardar token si existe
        if (response.token) {
          localStorage.setItem('authToken', response.token);
        }
        
        // Guardar información del usuario
        if (response.user) {
          localStorage.setItem('user', JSON.stringify(response.user));
        }
        
        // Esperar un poco más para asegurar que las cookies se establezcan completamente
        // y luego verificar que la sesión esté activa antes de redirigir
        setTimeout(async () => {
          try {
            // Verificar que la sesión esté activa
            const sessionActive = await apiService.checkSession();
            if (sessionActive && onLoginSuccess) {
            onLoginSuccess();
            } else {
              setError('Error al establecer la sesión. Por favor, intenta de nuevo.');
              setSuccess(false);
            }
          } catch (error) {
            console.error('Error verifying session:', error);
            setError('Error al verificar la sesión. Por favor, intenta de nuevo.');
            setSuccess(false);
          }
        }, 500);
      } else {
        setError(response.message || 'Credenciales inválidas');
      }
    } catch (err: any) {
      console.error('Error en login:', err);
      let message = 'Error al conectar con el servidor. Verifica que el backend esté ejecutándose.';
      if (err?.errorData?.message) {
        message = err.errorData.message;
      } else if (err?.message) {
        try {
          const parsed = JSON.parse(err.message);
          if (typeof parsed?.message === 'string') message = parsed.message;
        } catch {
          if (err.message && !err.message.startsWith('{')) message = err.message;
        }
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-card">
        <div className="logo-section">
          <img 
            src="/width_800.png" 
            alt="Avery Dennison Logo" 
            className="logo"
            onError={(e) => {
              console.log('Error loading logo:', e);
              e.currentTarget.style.display = 'none';
            }}
          />
        </div>
        
        <h1 className="welcome-title">BIENVENIDO</h1>
        
        <form onSubmit={handleSubmit} className="login-form">
          <div className="form-group">
            <label htmlFor="username" className="form-label">Usuario</label>
            <input
              type="text"
              id="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="form-input"
              required
            />
          </div>
          
          <div className="form-group">
            <label htmlFor="password" className="form-label">Contraseña</label>
            <div className="password-input-wrapper">
              <input
                type={showPassword ? 'text' : 'password'}
                id="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="form-input"
                required
                autoComplete="current-password"
              />
              <button
                type="button"
                className="btn-toggle-password"
                onClick={() => setShowPassword((prev) => !prev)}
                title={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              >
                {showPassword ? <FaEyeSlash /> : <FaEye />}
              </button>
            </div>
            <button
              type="button"
              className="forgot-password"
              onClick={() =>
                showInfo('Contacta al administrador para restablecer tu acceso.')
              }
            >
              Olvidé mi contraseña
            </button>
          </div>
          
          {error && (
            <div className="error-message">
              {error}
            </div>
          )}
          
          {success && (
            <div className="success-message">
              ¡Login exitoso! Bienvenido, {username}
            </div>
          )}
          
          <button 
            type="submit" 
            className="login-button"
            disabled={loading}
          >
            {loading ? 'Entrando...' : 'Entrar'}
          </button>
        </form>
      </div>
      <ToastContainer toasts={toasts} onRemoveToast={removeToast} />
    </div>
  );
};

export default Login;
