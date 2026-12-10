import React, { useState, useEffect, useCallback, useRef } from 'react';
import Login from './components/Login';
import Dashboard from './components/Dashboard';
import { apiService } from './services/api';
import './App.css';

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Verificar autenticación al cargar la aplicación
    const checkAuth = async () => {
      try {
        // Verificar si hay datos de usuario en localStorage
    const user = localStorage.getItem('user');
    
        if (user) {
          // Intentar verificar si la sesión está activa
          try {
            const sessionActive = await apiService.checkSession();
            if (sessionActive) {
      setIsAuthenticated(true);
            } else {
              // Sesión expirada, limpiar localStorage
              localStorage.removeItem('authToken');
              localStorage.removeItem('user');
              setIsAuthenticated(false);
            }
          } catch (error) {
            // Si hay error al verificar sesión, asumir que no está autenticado
            localStorage.removeItem('authToken');
            localStorage.removeItem('user');
            setIsAuthenticated(false);
          }
        } else {
          setIsAuthenticated(false);
        }
      } catch (error) {
        console.error('Error checking authentication:', error);
        setIsAuthenticated(false);
      } finally {
        setLoading(false);
      }
    };

    checkAuth();
  }, []);

  const handleLoginSuccess = () => {
    setIsAuthenticated(true);
  };

  const handleLogout = useCallback((motivo?: 'inactividad') => {
    // Cerrar también la sesión del servidor: antes solo se limpiaba el navegador
    // y la cookie seguía válida.
    apiService.logout().catch(() => undefined);
    localStorage.removeItem('authToken');
    localStorage.removeItem('user');
    if (motivo === 'inactividad') {
      sessionStorage.setItem('logoutMotivo', 'inactividad');
    }
    setIsAuthenticated(false);
  }, []);

  /*
   * Cierre por inactividad para PCs y tablets compartidas en piso.
   * Cualquier toque, tecla, clic o scroll reinicia el contador.
   */
  const ultimoMovimientoRef = useRef(Date.now());
  useEffect(() => {
    if (!isAuthenticated) return;
    const minutos = Number(process.env.REACT_APP_INACTIVIDAD_MINUTOS || 60);
    const limiteMs = Math.max(5, minutos) * 60 * 1000;
    ultimoMovimientoRef.current = Date.now();
    const marcar = () => {
      ultimoMovimientoRef.current = Date.now();
    };
    const eventos: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'];
    eventos.forEach((ev) => window.addEventListener(ev, marcar, { passive: true }));
    const intervalo = window.setInterval(() => {
      if (Date.now() - ultimoMovimientoRef.current >= limiteMs) {
        handleLogout('inactividad');
      }
    }, 30 * 1000);
    return () => {
      eventos.forEach((ev) => window.removeEventListener(ev, marcar));
      window.clearInterval(intervalo);
    };
  }, [isAuthenticated, handleLogout]);

  if (loading) {
    return (
      <div className="App">
        <div style={{ 
          display: 'flex', 
          justifyContent: 'center', 
          alignItems: 'center', 
          height: '100vh',
          color: '#e12026',
          fontSize: '1.2rem'
        }}>
          Cargando...
        </div>
      </div>
    );
  }

  return (
    <div className="App">
      {isAuthenticated ? (
        <Dashboard onLogout={() => handleLogout()} />
      ) : (
        <Login onLoginSuccess={handleLoginSuccess} />
      )}
    </div>
  );
}

export default App;
