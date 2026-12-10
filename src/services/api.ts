// Servicio de API para el frontend
// En desarrollo local, usar ruta relativa para aprovechar el proxy de React
// En producción (build), detectar hostname dinámicamente para funcionar con diferentes nombres de host en IIS

// Declaración de tipos para process.env (React inyecta estas variables en build time)
declare var process: {
  env: {
    REACT_APP_API_BASE_URL?: string;
    NODE_ENV?: string;
  };
};

function getApiBaseUrl(): string {
  // Si hay una variable de entorno explícita, usarla (se reemplaza en build time)
  // @ts-ignore - process.env está disponible en runtime después del build de React
  const apiBaseUrl = typeof process !== 'undefined' && process.env?.REACT_APP_API_BASE_URL;
  if (apiBaseUrl) {
    return apiBaseUrl;
  }
  
  // Detectar si estamos en desarrollo (localhost o 127.0.0.1)
  const hostname = window.location.hostname;
  const isDevelopment = hostname === 'localhost' || hostname === '127.0.0.1';
  
  if (isDevelopment) {
    return '/api/v1';
  }
  
  // En producción, detectar dinámicamente el hostname y puerto actual
  // Esto permite que funcione con cualquier hostname (IP, nombre de servidor, etc.)
  // Ejemplo: http://10.12.46.229/ o http://appdadc2568/
  const protocol = window.location.protocol;
  const port = window.location.port ? `:${window.location.port}` : '';
  
  // Si el frontend y backend están en el mismo servidor IIS,
  // el backend probablemente está en el puerto 8000
  // Si el frontend está en el puerto 80/443, el backend está en 8000
  const backendPort = port && port !== ':80' && port !== ':443' ? port : ':8000';
  
  // Construir URL absoluta con el hostname actual para que funcione con cualquier nombre de host
  return `${protocol}//${hostname}${backendPort}/api/v1`;
}

const API_BASE_URL = getApiBaseUrl();

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  success: boolean;
  message: string;
  token?: string;
  user?: {
    id: number;
    username: string;
    email?: string;
    first_name: string;
    last_name: string;
    role: string;
    is_admin: boolean;
    is_evaluador: boolean;
    is_supervisor?: boolean;
    profile_photo?: string | null;
  };
}

export interface ApiError {
  message: string;
  status?: number;
}

export interface AreaSupervisor {
  id: number;
  full_name: string;
  role: string;
  role_display: string;
}

export interface Area {
  id: number;
  name: string;
  grupos: Grupo[];
  posiciones: Posicion[];
  is_active: boolean;
  include_onboarding?: boolean;
  tipo_area?: 'produccion' | 'soporte';
  fase2_activa?: boolean;
  n4_basicas_requeridas?: number;
  n4_complejas_requeridas?: number;
  created_at: string;
  updated_at: string;
}

export interface Grupo {
  id: number;
  name: string;
  area: number;
  posiciones?: Posicion[];
  is_active: boolean;
  supervisores?: AreaSupervisor[];
  created_at: string;
  updated_at: string;
}

export interface Posicion {
  id: number;
  name: string;
  area: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Tecnologia {
  id: number;
  name: string;
  area: number;
  area_name: string;
  orden: number;
  complejidad: 'basica' | 'compleja';
  is_active: boolean;
}

export interface BancoPreguntaExamen {
  id: number;
  area: number;
  nivel: number;
  texto: string;
  opciones: string[];
  indice_correcta: number;
  is_active: boolean;
  orden: number;
  created_at?: string;
  updated_at?: string;
}

export interface UserTecnologia {
  id: number;
  user: number;
  user_nombre: string;
  tecnologia: number;
  tecnologia_nombre: string;
  area_id: number;
}

export interface NivelPosicion {
  id: number;
  posicion: number;
  posicion_name: string;
  area_name: string;
  nivel: number;
  nivel_display: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface NivelPosicionCreate {
  posicion: number;
  nivel: number;
  is_active?: boolean;
}

export interface NivelPosicionUpdate {
  nivel: number;
  is_active: boolean;
}

export interface NivelesPosicionListResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: NivelPosicion[];
}


export interface UserPosicionItem {
  id: number;
  posicion_id: number;
  posicion_name: string;
  es_principal: boolean;
  /** false = historial; no cuenta en evaluaciones/reportes */
  is_active?: boolean;
}

export interface UserGrupoItem {
  id: number;
  grupo_id: number;
  grupo_name: string;
  area_id: number;
  area_name: string;
}

export interface User {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  full_name: string;
  role: string;
  role_display: string;
  areas: number[];
  areas_list: string[];
  posicion: number | null;
  posicion_name?: string | null;
  posiciones?: UserPosicionItem[];
  /** Grupo primario (legado); preferir `grupos`. */
  grupo: number | null;
  /** Grupos por área (un grupo por área). */
  grupos?: UserGrupoItem[];
  numero_empleado: string | null;
  fecha_ingreso: string | null;
  profile_photo: string | null;
  signature: string | null;
  is_active: boolean;
  date_joined: string;
  last_login: string | null;
  niveles_completos?: Record<number, boolean>;
  tecnologia_ids?: number[];
  tecnologia_nombres?: string[];
}

export interface UserCreate {
  username?: string;
  email: string;
  first_name: string;
  last_name: string;
  password: string;
  password_confirm: string;
  role: string;
  areas: number[];
  posiciones: number[];
  /** Completar evaluaciones hasta ese nivel por posición (misma lógica que carga masiva). */
  posiciones_nivel?: Array<{ posicion: number; nivel: number }>;
  /** @deprecated Preferir `grupos` (IDs, un grupo por área). */
  grupo: number | null;
  /** IDs de Grupo (máximo uno por área). */
  grupos?: number[];
  numero_empleado: string | null;
  fecha_ingreso: string | null;
  is_active: boolean;
  profile_photo?: string | null;
}

export interface UserUpdate {
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  role: string;
  areas: number[];
  posiciones: number[];
  /** Historial: posiciones desactivadas (no operativas). */
  posiciones_inactivas?: number[];
  /** Completar evaluaciones hasta ese nivel por posición (misma lógica que creación y carga masiva). */
  posiciones_nivel?: Array<{ posicion: number; nivel: number }>;
  /** @deprecated Preferir `grupos`. */
  grupo: number | null;
  grupos?: number[];
  numero_empleado: string | null;
  fecha_ingreso: string | null;
  is_active: boolean;
  remove_profile_photo?: boolean;
  profile_photo?: string | null;
}

export interface ChangePassword {
  current_password?: string;
  new_password: string;
  new_password_confirm: string;
}

export interface ListaAsistencia {
  id: number;
  nombre: string;
  supervisor: number | null;
  supervisor_name?: string;
  instructor: number | null;
  instructor_name?: string;
  usuarios_regulares: number[];
  usuarios_regulares_list?: string[];
  usuarios_count?: number;
  usuarios_fechas?: Record<string, string>; // { usuario_id: fecha }
  area: number;
  area_name?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ListaAsistenciaCreate {
  nombre: string;
  supervisor: number | null;
  instructor: number | null;
  usuarios_regulares: number[];
  usuarios_fechas?: Record<string, string>; // { usuario_id: fecha }
  area: number;
  is_active?: boolean;
}

export interface ListaAsistenciaUpdate {
  nombre: string;
  supervisor: number | null;
  instructor: number | null;
  usuarios_regulares: number[];
  usuarios_fechas?: Record<string, string>; // { usuario_id: fecha }
  is_active?: boolean;
}

export interface ListasAsistenciaListResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: ListaAsistencia[];
}

export interface GrupoCreate {
  name: string;
  area: number;
  is_active?: boolean;
}

export interface GrupoUpdate {
  name: string;
  is_active?: boolean;
}

export interface PosicionCreate {
  name: string;
  area: number;
  is_active?: boolean;
}

export interface PosicionUpdate {
  name: string;
  is_active?: boolean;
}

export interface PosicionNested {
  id?: number;
  name: string;
  is_active?: boolean;
}

export interface GrupoNested {
  name: string;
  is_active?: boolean;
  supervisores?: number[];
}

export interface AreaCreateWithGroups {
  name: string;
  grupos?: GrupoNested[];
  posiciones?: PosicionNested[];
  is_active?: boolean;
  include_onboarding?: boolean;
  tipo_area?: 'produccion' | 'soporte';
  fase2_activa?: boolean;
  n4_basicas_requeridas?: number;
  n4_complejas_requeridas?: number;
}

export interface AreaUpdateWithGroups {
  name: string;
  grupos?: GrupoNested[];
  posiciones?: PosicionNested[];
  is_active?: boolean;
  include_onboarding?: boolean;
  tipo_area?: 'produccion' | 'soporte';
  fase2_activa?: boolean;
  n4_basicas_requeridas?: number;
  n4_complejas_requeridas?: number;
}

export interface UsersListResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: User[];
}

export interface AreasListResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: Area[];
}

export interface GruposListResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: Grupo[];
}

export interface PosicionesListResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: Posicion[];
}

export interface PuntoEvaluacion {
  id: number;
  pregunta: string;
  puntuacion: number | null;
  orden: number;
  created_at: string;
  updated_at: string;
}

export interface CriterioEvaluacion {
  id: number;
  criterio: string;
  orden: number;
  created_at: string;
  updated_at: string;
}

export interface FirmaEvaluacion {
  id: number;
  tipo_firma: string;
  tipo_firma_display: string;
  nombre: string;
  orden: number;
  usuario: number | null;
  usuario_nombre: string;
  esta_firmado: boolean;
  estado_display: string;
  pendiente_de: string | null;
  fecha_firma: string | null;
  imagen?: string | null;
  created_at: string;
  updated_at: string;
}

export interface FirmaEvaluacionUsuario {
  id: number;
  evaluacion_usuario: number;
  firma: number;
  tipo_firma: string;
  tipo_firma_display: string;
  nombre: string;
  usuario: number | null;
  usuario_nombre: string;
  esta_firmado: boolean;
  estado_display: string;
  fecha_firma: string | null;
  imagen: string | null;
  created_at: string;
  updated_at: string;
}

export interface ResultadoEvaluacionDetalle {
  id: number;
  evaluacion_usuario: number;
  punto_evaluacion: number;
  punto_evaluacion_pregunta: string;
  puntuacion: number | null;
  puntuacion_display: string;
  observaciones: string;
  created_at: string;
  updated_at: string;
}

export interface ResultadoEvaluacionInput {
  punto_evaluacion: number;
  puntuacion: number | null;
  observaciones?: string;
}

export interface IntentoEvaluacionUsuario {
  numero: number;
  resultado_final: number;
  fecha_registro: string;
  aprobada: boolean;
}

/** Fila mínima de GET /users/evaluaciones-usuario/resumen/. */
export interface ResumenEvaluacionUsuario {
  id: number;
  usuario: number;
  evaluacion: number;
  estado: string;
  resultado_final: number | string | null;
  estado_firmas_usuario: string;
}

export interface EvaluacionUsuario {
  id: number;
  evaluacion: number;
  evaluacion_nombre: string;
  usuario: number;
  usuario_nombre: string;
  supervisor: number | null;
  supervisor_nombre: string | null;
  estado: string;
  estado_display: string;
  fecha_inicio: string | null;
  fecha_completada: string | null;
  resultado_final: number | null;
  historial_intentos?: IntentoEvaluacionUsuario[];
  observaciones: string;
  resultados_puntos: ResultadoEvaluacionDetalle[];
  firmas_usuario: FirmaEvaluacionUsuario[];
  estado_firmas_usuario: string;
  estado_firmas_usuario_display: string;
  created_at: string;
  updated_at: string;
}

export interface EvaluacionUsuarioCreate {
  evaluacion: number;
  usuario: number;
  supervisor: number | null;
  estado?: string;
  observaciones?: string;
  fecha_inicio?: string;
  fecha_completada?: string;
  resultado_final?: number | null;
  resultados_puntos: ResultadoEvaluacionInput[];
}

export interface EvaluacionUsuarioUpdate {
  supervisor?: number | null;
  estado?: string;
  fecha_inicio?: string | null;
  fecha_completada?: string | null;
  resultado_final?: number | null;
  observaciones?: string;
  resultados_puntos?: ResultadoEvaluacionInput[];
}

export interface EvaluacionesUsuarioListResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: EvaluacionUsuario[];
}

export interface PlantillaUso {
  id: number;
  nombre: string;
  area_id: number | null;
  area_name: string | null;
  posicion_name: string | null;
  nivel: number | null;
  is_active: boolean;
}

export interface PlantillaPosicionCatalogo {
  posicion_id: number;
  posicion_name: string;
  nivel_posicion_id: number;
  asignada: boolean;
  evaluacion_id?: number | null;
}

export interface PlantillaAreaCatalogo {
  area_id: number;
  area_name: string;
  nivel: number | null;
  asignada: boolean;
  operaciones: number;
  posiciones: PlantillaPosicionCatalogo[];
}

export interface Evaluacion {
  id: number;
  nombre: string;
  es_plantilla: boolean;
  posicion: number | null;
  posicion_name: string | null;
  nivel_posicion: number | null;
  nivel_posicion_data: NivelPosicion | null;
  plantilla: number | null;
  plantilla_nombre: string | null;
  area_name: string | null;
  supervisor: number | null;
  supervisor_name: string | null;
  nivel: number | null;
  nivel_display: string | null;
  minimo_aprobatorio: number;
  formula_divisor: number;
  formula_multiplicador: number;
  fecha_evaluacion: string | null;
  resultado: number | null;
  is_active: boolean;
  estado_firmas: string;
  estado_firmas_display: string;
  puntos_evaluacion: PuntoEvaluacion[];
  criterios_evaluacion: CriterioEvaluacion[];
  firmas: FirmaEvaluacion[];
  tecnologia?: number | null;
  tecnologia_ids?: number[];
  tecnologia_nombres?: string[];
  tecnologia_nombre?: string | null;
  es_tronco_comun?: boolean;
  tronco_prioritario?: boolean;
  es_prerrequisito_seguridad?: boolean;
  nivel_seguridad?: 1 | 2 | null;
  plantilla_usos?: PlantillaUso[];
  instancias_actualizadas?: number;
  created_at: string;
  updated_at: string;
}

export interface ProgresoNivel {
  id: number;
  usuario: number;
  usuario_nombre: string;
  posicion: number | null;
  posicion_nombre: string | null;
  nivel: number;
  total_evaluaciones: number;
  evaluaciones_completadas: number;
  porcentaje: number;
  completado: boolean;
  fecha_completado: string | null;
  created_at: string;
  updated_at: string;
}



export interface AvanceGlobalGrupo {
  grupo_id?: number;
  grupo_nombre: string;
  nivel_1: number;
  nivel_2: number;
  nivel_3: number;
  nivel_4: number;
  /** N1+N2 operaciones (backend); si falta, el front puede usar nivel_1 como antes */
  entrenamiento?: number;
}

export interface AvanceGlobalResponse {
  area_id: number;
  area_nombre: string;
  week: number;
  year: number;
  grupos: AvanceGlobalGrupo[];
  tipo_area?: string;
}

/** Metadatos opcionales en notificaciones (firma evaluación / contexto operador). */
export interface NotificacionMetadata {
  evaluacion_usuario_id?: number;
  evaluacion_id?: number;
  firma_id?: number;
  tipo_firma?: string;
  operador_nombre?: string;
  area_nombre?: string;
  grupo_nombre?: string;
  posicion_nombre?: string;
  [key: string]: unknown;
}

export interface Notificacion {
  id: number;
  titulo: string;
  mensaje: string;
  tipo: string;
  evaluacion: number | null;
  evaluacion_nombre: string | null;
  firma: number | null;
  firma_tipo: string | null;
  firma_tipo_display: string | null;
  es_leida: boolean;
  metadata: NotificacionMetadata;
  created_at: string;
  updated_at: string;
}

export interface EvaluacionCreate {
  nombre: string;
  es_plantilla: boolean;
  posicion?: number | null;
  nivel_posicion?: number | null;
  plantilla?: number | null;
  supervisor: number | null;
  nivel?: number | null;
  minimo_aprobatorio: number;
  formula_divisor?: number;
  formula_multiplicador?: number;
  fecha_evaluacion?: string | null;
  is_active?: boolean;
  puntos_evaluacion?: Array<{ pregunta: string; orden: number }>;
  criterios_evaluacion?: Array<{ criterio: string; orden: number }>;
  firmas?: Array<{ tipo_firma: string; nombre: string; orden?: number }>;
}

export interface EvaluacionUpdate {
  nombre: string;
  posicion: number;
  supervisor: number | null;
  nivel: number;
  minimo_aprobatorio: number;
  formula_divisor?: number;
  formula_multiplicador?: number;
  fecha_evaluacion: string;
  is_active: boolean;
}

export interface EvaluacionesListResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: Evaluacion[];
}

export interface PuntoEvaluacionCreate {
  pregunta: string;
  orden: number;
}

export interface PuntoEvaluacionUpdate {
  pregunta: string;
  orden: number;
}

export interface CriterioEvaluacionCreate {
  criterio: string;
  orden: number;
}

export interface CriterioEvaluacionUpdate {
  criterio: string;
  orden: number;
}

/**
 * Mensaje entendible para la persona en planta.
 * - Errores por campo (validación) se dejan como JSON: los formularios los parsean.
 * - Un solo texto (detail / error / message) se muestra tal cual.
 * - Errores del servidor (5xx) o respuestas vacías: texto genérico, sin detalles técnicos.
 */
export function mensajeErrorApi(status: number, errorData: any): string {
  if (status >= 500) {
    return 'Ocurrió un problema en el servidor. Intenta de nuevo en un momento; si sigue pasando, avisa a soporte.';
  }
  if (!errorData || typeof errorData !== 'object' || Object.keys(errorData).length === 0) {
    if (status === 404) return 'No se encontró lo que buscas. Puede que ya no exista.';
    if (status === 403) return 'No tienes permiso para hacer esta acción.';
    return 'No se pudo completar la acción. Intenta de nuevo.';
  }
  const claves = Object.keys(errorData);
  const soloTexto = claves.every((k) => ['detail', 'error', 'message', 'success'].includes(k));
  if (soloTexto) {
    const texto = errorData.detail ?? errorData.error ?? errorData.message;
    if (typeof texto === 'string' && texto.trim()) return texto;
  }
  return JSON.stringify(errorData);
}

class ApiService {
  private baseURL: string;

  constructor(baseURL: string = API_BASE_URL) {
    this.baseURL = baseURL;
  }

  private getCsrfToken(): string | null {
    const name = 'csrftoken';
    let cookieValue: string | null = null;
    if (document.cookie && document.cookie !== '') {
      const cookies = document.cookie.split(';');
      for (let i = 0; i < cookies.length; i++) {
        const cookie = cookies[i].trim();
        if (cookie.substring(0, name.length + 1) === (name + '=')) {
          cookieValue = decodeURIComponent(cookie.substring(name.length + 1));
          break;
        }
      }
    }
    return cookieValue;
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const url = `${this.baseURL}${endpoint}`;
    
    const headers: Record<string, string> = {};

    // Solo establecer Content-Type si no es FormData
    if (!(options.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
    }

    // Copiar headers existentes
    if (options.headers) {
      Object.entries(options.headers).forEach(([key, value]) => {
        if (typeof value === 'string') {
          headers[key] = value;
        }
      });
    }

    // Agregar token CSRF para métodos que no sean GET
    const csrfToken = this.getCsrfToken();
    if (csrfToken && options.method && options.method !== 'GET') {
      headers['X-CSRFToken'] = csrfToken;
    }
    
    const config: RequestInit = {
      headers,
      credentials: 'include', // Incluir cookies de sesión
      ...options,
    };

    try {
      const response = await fetch(url, config);
      
      // Manejar errores de autenticación (401, 403)
      if (response.status === 401 || response.status === 403) {
        const errorData = await response.json().catch(() => ({}));
        
        // Solo redirigir si es un 401 (No autenticado) o si el error específicamente indica problemas de autenticación
        const errorMessage = (errorData.detail || errorData.message || '').toLowerCase();
        const isAuthError = errorMessage.includes('credenciales') || 
                           errorMessage.includes('autenticación') || 
                           errorMessage.includes('authentication') ||
                           errorMessage.includes('not authenticated') ||
                           errorMessage.includes('no autenticado') ||
                           errorMessage.includes('no se proveyeron') ||
                           response.status === 401;
        
        // Redirigir para errores de autenticación reales (401 o 403 con mensaje de autenticación)
        if (isAuthError && (response.status === 401 || (response.status === 403 && isAuthError))) {
          // Limpiar localStorage
          localStorage.removeItem('authToken');
          localStorage.removeItem('user');
          
          // Redirigir al login solo si no estamos ya en la página de login
          if (!window.location.pathname.includes('login') && !endpoint.includes('/auth/login') && !endpoint.includes('/auth/csrf')) {
            // Usar setTimeout para evitar redirecciones múltiples
            setTimeout(() => {
              window.location.href = '/';
            }, 100);
            return {} as T; // Retornar objeto vacío para evitar procesar más
          }
        }
        
        // Crear un error personalizado que preserve la estructura de Django
        const customError = new Error();
        customError.name = 'ValidationError';
        customError.message = mensajeErrorApi(response.status, errorData);
        
        // Agregar el objeto original como propiedad
        (customError as any).errorData = errorData;
        (customError as any).status = response.status;
        
        throw customError;
      }
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        
        // Crear un error personalizado que preserve la estructura de Django
        const customError = new Error();
        customError.name = 'ValidationError';
        customError.message = mensajeErrorApi(response.status, errorData);
        
        // Agregar el objeto original como propiedad
        (customError as any).errorData = errorData;
        (customError as any).status = response.status;
        
        throw customError;
      }

      // Verificar si la respuesta tiene contenido antes de intentar parsear JSON
      const contentType = response.headers.get('content-type');
      const contentLength = response.headers.get('content-length');
      
      // Si no hay contenido o no es JSON, devolver un objeto vacío
      if (contentLength === '0' || !contentType?.includes('application/json')) {
        return {} as T;
      }

      // Intentar parsear JSON, pero manejar respuestas vacías
      try {
        const text = await response.text();
        if (!text || text.trim() === '') {
          return {} as T;
        }
        return JSON.parse(text);
      } catch (jsonError) {
        // Si falla el parsing, devolver objeto vacío
        return {} as T;
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'ValidationError') {
        throw error;
      }
      if (error instanceof TypeError) {
        // fetch() falla así cuando no hay red o el servidor no responde.
        throw new Error('No hay conexión con el servidor. Revisa la red e intenta de nuevo.');
      }
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('No hay conexión con el servidor. Revisa la red e intenta de nuevo.');
    }
  }

  // Obtener token CSRF
  async getCsrf(): Promise<{ csrfToken: string }> {
    return this.request<{ csrfToken: string }>('/auth/csrf/');
  }

  // Autenticación
  async login(credentials: LoginRequest): Promise<LoginResponse> {
    // Obtener token CSRF antes de hacer login
    await this.getCsrf();
    
    const response = await this.request<LoginResponse>('/auth/login/', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });
    
    // Esperar un momento para asegurar que las cookies se establezcan
    // Esto es necesario porque el navegador necesita tiempo para procesar las cookies
    await new Promise(resolve => setTimeout(resolve, 100));
    
    // Verificar que las cookies se hayan establecido haciendo una petición simple
    // Esto fuerza al navegador a enviar las cookies
    try {
      await this.request<{ csrfToken: string }>('/auth/csrf/');
    } catch (error) {
      console.warn('Warning: Could not verify session after login', error);
    }
    
    return response;
  }

  // Verificar si la sesión está activa
  async checkSession(): Promise<boolean> {
    try {
      // Intentar hacer una petición simple que no requiere autenticación
      // pero que verifica que las cookies se estén enviando
      await this.request<{ csrfToken: string }>('/auth/csrf/');
      return true;
    } catch (error: any) {
      // Si obtenemos un 403 o 401, la sesión no está activa
      if (error.status === 401 || error.status === 403) {
        return false;
      }
      // Otros errores pueden ser de red, asumimos que la sesión está activa
      return true;
    }
  }

  async logout(): Promise<void> {
    return this.request<void>('/auth/logout/', {
      method: 'POST',
    });
  }

  // Health check
  async healthCheck(): Promise<{ status: string; message: string; version: string }> {
    return this.request<{ status: string; message: string; version: string }>('/health/');
  }

  // Información de la API
  async getApiInfo(): Promise<{ name: string; version: string; description: string }> {
    return this.request<{ name: string; version: string; description: string }>('/info/');
  }

  // Obtener contraseña por defecto
  async getDefaultPassword(): Promise<{ default_password: string }> {
    return this.request<{ default_password: string }>('/default-password/');
  }

  // Gestión de usuarios
  async getUsers(params?: { 
    search?: string; 
    role?: string; 
    is_active?: boolean;
    minimal?: boolean;
    table?: boolean;
    evaluaciones?: boolean;
    area_id?: number;
    grupo_id?: number;
    posicion_id?: number;
    page?: number;
  }): Promise<UsersListResponse> {
    const searchParams = new URLSearchParams();
    if (params?.search) searchParams.append('search', params.search);
    if (params?.role) searchParams.append('role', params.role);
    if (params?.is_active !== undefined) searchParams.append('is_active', params.is_active.toString());
    if (params?.minimal) searchParams.append('minimal', '1');
    if (params?.table) searchParams.append('table', '1');
    if (params?.evaluaciones) searchParams.append('evaluaciones', '1');
    if (params?.area_id !== undefined) searchParams.append('area_id', String(params.area_id));
    if (params?.grupo_id !== undefined) searchParams.append('grupo_id', String(params.grupo_id));
    if (params?.posicion_id !== undefined) searchParams.append('posicion_id', String(params.posicion_id));
    if (params?.page) searchParams.append('page', params.page.toString());
    
    const queryString = searchParams.toString();
    const response = await this.request<User[] | UsersListResponse>(`/users/${queryString ? '?' + queryString : ''}`);
    if (Array.isArray(response)) {
      return { results: response, next: null, previous: null, count: response.length };
    }
    return response;
  }

  /**
   * Obtiene todos los usuarios según los filtros.
   * Si la respuesta trae `next` o `count` mayor que la página actual, recorre page++.
   * Si el backend no pagina (array plano o next=null), devuelve esa única página.
   */
  async getUsersAll(params?: {
    search?: string;
    role?: string;
    is_active?: boolean;
    minimal?: boolean;
    evaluaciones?: boolean;
    area_id?: number;
    grupo_id?: number;
    posicion_id?: number;
  }): Promise<User[]> {
    const all: User[] = [];
    let page = 1;
    while (true) {
      const res = await this.getUsers({ ...params, page });
      const results = res.results ?? [];
      if (results.length === 0) {
        break;
      }
      all.push(...results);
      if (!res.next) {
        break;
      }
      page += 1;
    }
    return all;
  }

  async getUser(id: number): Promise<User> {
    return this.request<User>(`/users/${id}/`);
  }

  async getCurrentUser(): Promise<User> {
    return this.request<User>('/users/me/');
  }

  async createUser(userData: UserCreate | FormData): Promise<User> {
    const body = userData instanceof FormData ? userData : JSON.stringify(userData);
    return this.request<User>('/users/', {
      method: 'POST',
      body,
    });
  }

  async updateUser(id: number, userData: UserUpdate | FormData): Promise<User> {
    const body = userData instanceof FormData ? userData : JSON.stringify(userData);
    return this.request<User>(`/users/${id}/`, {
      method: 'PUT',
      body,
    });
  }

  async updateUserProfile(id: number, formData: FormData): Promise<User> {
    return this.request<User>(`/users/${id}/profile/`, {
      method: 'PATCH',
      body: formData,
    });
  }

  async deleteUser(id: number): Promise<{ detail: string }> {
    return this.request<{ detail: string }>(`/users/${id}/`, {
      method: 'DELETE',
    });
  }

  async deactivateUser(id: number): Promise<{ detail: string }> {
    return this.request<{ detail: string }>(`/users/${id}/deactivate/`, {
      method: 'POST',
    });
  }

  async activateUser(id: number): Promise<{ detail: string }> {
    return this.request<{ detail: string }>(`/users/${id}/activate/`, {
      method: 'POST',
    });
  }

  async changeUserPassword(id: number, passwordData: ChangePassword): Promise<{ detail: string }> {
    return this.request<{ detail: string }>(`/users/${id}/change_password/`, {
      method: 'POST',
      body: JSON.stringify(passwordData),
    });
  }

  async changeOwnPassword(passwordData: ChangePassword): Promise<{ detail: string }> {
    return this.request<{ detail: string }>('/users/me/change_password/', {
      method: 'POST',
      body: JSON.stringify(passwordData),
    });
  }

  /**
   * Descarga la plantilla Excel para carga masiva de usuarios
   */
  async downloadUserTemplate(): Promise<Blob> {
    const csrfToken = this.getCsrfToken();
    const headers: HeadersInit = {};
    if (csrfToken) {
      headers['X-CSRFToken'] = csrfToken;
    }
    
    const response = await fetch(`${API_BASE_URL}/users/bulk-upload/template/`, {
      method: 'GET',
      credentials: 'include',
      headers,
    });

    if (!response.ok) {
      throw new Error('Error al descargar la plantilla');
    }

    return response.blob();
  }

  /**
   * Sube un archivo Excel para carga masiva de usuarios
   */
  async bulkUploadUsers(file: File, zipFile?: File): Promise<{
    success: boolean;
    summary: {
      total_created: number;
      total_errors: number;
      areas_created: number;
      posiciones_created: number;
      grupos_created: number;
      images_assigned: number;
      images_not_found: number;
    };
    created: Array<{ id: number; username: string; email: string; full_name: string }>;
    errors: Array<{ 
      row: number; 
      error: string; 
      email?: string; 
      numero_empleado?: string; 
      ignored?: boolean;
    }>;
    created_areas: string[];
    created_posiciones: string[];
    created_grupos: string[];
    images_assigned: Array<{ user_id: number; username: string; image_name: string }>;
    images_not_found: Array<{ user_id: number; username: string; image_name: string }>;
  }> {
    const formData = new FormData();
    formData.append('file', file);
    
    if (zipFile) {
      formData.append('zip_file', zipFile);
    }

    const csrfToken = this.getCsrfToken();
    const headers: HeadersInit = {};
    if (csrfToken) {
      headers['X-CSRFToken'] = csrfToken;
    }

    const response = await fetch(`${API_BASE_URL}/users/bulk-upload/`, {
      method: 'POST',
      credentials: 'include',
      headers,
      body: formData,
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Error al procesar el archivo');
    }

    return response.json();
  }

  // Gestión de áreas
  async getAreas(params?: { 
    search?: string; 
    is_active?: boolean;
    minimal?: boolean;
  }): Promise<Area[]> {
    const searchParams = new URLSearchParams();
    if (params?.search) searchParams.append('search', params.search);
    if (params?.is_active !== undefined) searchParams.append('is_active', params.is_active.toString());
    if (params?.minimal) searchParams.append('minimal', '1');
    
    const queryString = searchParams.toString();
    const response = await this.request<Area[] | { results?: Area[] }>(
      `/users/areas/${queryString ? '?' + queryString : ''}`
    );
    if (Array.isArray(response)) {
      return response;
    }
    if (response && Array.isArray(response.results)) {
      return response.results;
    }
    return [];
  }

  async getArea(id: number): Promise<Area> {
    return this.request<Area>(`/users/areas/${id}/`);
  }

  async createArea(areaData: AreaCreateWithGroups): Promise<Area> {
    return this.request<Area>('/users/areas/', {
      method: 'POST',
      body: JSON.stringify(areaData),
    });
  }

  async updateArea(id: number, areaData: AreaUpdateWithGroups): Promise<Area> {
    return this.request<Area>(`/users/areas/${id}/`, {
      method: 'PUT',
      body: JSON.stringify(areaData),
    });
  }

  async deleteArea(id: number): Promise<void> {
    try {
      await this.request<void>(`/users/areas/${id}/`, {
        method: 'DELETE',
      });
    } catch (error: any) {
      // Si el error es de JSON parsing, ignorarlo ya que la eliminación fue exitosa
      if (error.message && error.message.includes('Unexpected end of JSON input')) {
        return; // La eliminación fue exitosa, solo hubo un problema con el parsing
      }
      throw error; // Re-lanzar otros errores
    }
  }

  async deactivateArea(id: number): Promise<{ detail: string }> {
    return this.request<{ detail: string }>(`/users/areas/${id}/deactivate/`, {
      method: 'POST',
    });
  }

  async activateArea(id: number): Promise<{ detail: string }> {
    return this.request<{ detail: string }>(`/users/areas/${id}/activate/`, {
      method: 'POST',
    });
  }

  // Gestión de grupos
  async getGrupos(params?: { 
    search?: string; 
    area?: number;
    is_active?: boolean;
  }): Promise<Grupo[]> {
    const searchParams = new URLSearchParams();
    if (params?.search) searchParams.append('search', params.search);
    if (params?.area) searchParams.append('area', params.area.toString());
    if (params?.is_active !== undefined) searchParams.append('is_active', params.is_active.toString());
    
    const queryString = searchParams.toString();
    return this.request<Grupo[]>(`/users/grupos/${queryString ? '?' + queryString : ''}`);
  }

  async getGrupo(id: number): Promise<Grupo> {
    return this.request<Grupo>(`/users/grupos/${id}/`);
  }

  async createGrupo(grupoData: GrupoCreate): Promise<Grupo> {
    return this.request<Grupo>('/users/grupos/', {
      method: 'POST',
      body: JSON.stringify(grupoData),
    });
  }

  async updateGrupo(id: number, grupoData: GrupoUpdate): Promise<Grupo> {
    return this.request<Grupo>(`/users/grupos/${id}/`, {
      method: 'PUT',
      body: JSON.stringify(grupoData),
    });
  }

  async deleteGrupo(id: number): Promise<void> {
    try {
      await this.request<void>(`/users/grupos/${id}/`, {
        method: 'DELETE',
      });
    } catch (error: any) {
      if (error.message && error.message.includes('Unexpected end of JSON input')) {
        return;
      }
      throw error;
    }
  }

  async deactivateGrupo(id: number): Promise<{ detail: string }> {
    return this.request<{ detail: string }>(`/users/grupos/${id}/deactivate/`, {
      method: 'POST',
    });
  }

  async activateGrupo(id: number): Promise<{ detail: string }> {
    return this.request<{ detail: string }>(`/users/grupos/${id}/activate/`, {
      method: 'POST',
    });
  }

  // Gestión de posiciones
  async getPosiciones(params?: { 
    search?: string; 
    area?: number;
    is_active?: boolean;
  }): Promise<Posicion[]> {
    const searchParams = new URLSearchParams();
    if (params?.search) searchParams.append('search', params.search);
    if (params?.area) searchParams.append('area', params.area.toString());
    if (params?.is_active !== undefined) searchParams.append('is_active', params.is_active.toString());
    
    const queryString = searchParams.toString();
    return this.request<Posicion[]>(`/users/posiciones/${queryString ? '?' + queryString : ''}`);
  }

  async getPosicion(id: number): Promise<Posicion> {
    return this.request<Posicion>(`/users/posiciones/${id}/`);
  }

  async createPosicion(posicionData: PosicionCreate): Promise<Posicion> {
    return this.request<Posicion>('/users/posiciones/', {
      method: 'POST',
      body: JSON.stringify(posicionData),
    });
  }

  async updatePosicion(id: number, posicionData: PosicionUpdate): Promise<Posicion> {
    return this.request<Posicion>(`/users/posiciones/${id}/`, {
      method: 'PUT',
      body: JSON.stringify(posicionData),
    });
  }

  async deletePosicion(id: number): Promise<void> {
    try {
      await this.request<void>(`/users/posiciones/${id}/`, {
        method: 'DELETE',
      });
    } catch (error: any) {
      if (error.message && error.message.includes('Unexpected end of JSON input')) {
        return;
      }
      throw error;
    }
  }

  async deactivatePosicion(id: number): Promise<{ detail: string }> {
    return this.request<{ detail: string }>(`/users/posiciones/${id}/deactivate/`, {
      method: 'POST',
    });
  }

  async activatePosicion(id: number): Promise<{ detail: string }> {
    return this.request<{ detail: string }>(`/users/posiciones/${id}/activate/`, {
      method: 'POST',
    });
  }

  // Gestión de niveles de posición
  async getNivelesPosicion(params?: {
    posicion_id?: number;
    area_id?: number;
    nivel?: number;
  }): Promise<NivelesPosicionListResponse> {
    const searchParams = new URLSearchParams();
    if (params?.posicion_id) searchParams.append('posicion_id', params.posicion_id.toString());
    if (params?.area_id) searchParams.append('area_id', params.area_id.toString());
    if (params?.nivel) searchParams.append('nivel', params.nivel.toString());
    
    const queryString = searchParams.toString();
    return this.request<NivelesPosicionListResponse>(`/users/niveles-posicion/${queryString ? '?' + queryString : ''}`);
  }

  async getNivelPosicion(id: number): Promise<NivelPosicion> {
    return this.request<NivelPosicion>(`/users/niveles-posicion/${id}/`);
  }

  async createNivelPosicion(nivelData: NivelPosicionCreate): Promise<NivelPosicion> {
    return this.request<NivelPosicion>('/users/niveles-posicion/', {
      method: 'POST',
      body: JSON.stringify(nivelData),
    });
  }

  async updateNivelPosicion(id: number, nivelData: NivelPosicionUpdate): Promise<NivelPosicion> {
    return this.request<NivelPosicion>(`/users/niveles-posicion/${id}/`, {
      method: 'PUT',
      body: JSON.stringify(nivelData),
    });
  }

  async deleteNivelPosicion(id: number): Promise<void> {
    try {
      await this.request<void>(`/users/niveles-posicion/${id}/`, {
        method: 'DELETE',
      });
    } catch (error: any) {
      if (error.message && error.message.includes('Unexpected end of JSON input')) {
        return;
      }
      throw error;
    }
  }

  // Gestión de listas de asistencia
  async getListasAsistencia(params?: { 
    search?: string; 
    area?: number;
    is_active?: boolean;
    page?: number;
  }): Promise<ListasAsistenciaListResponse> {
    const searchParams = new URLSearchParams();
    if (params?.search) searchParams.append('search', params.search);
    if (params?.area) searchParams.append('area', params.area.toString());
    if (params?.is_active !== undefined) searchParams.append('is_active', params.is_active.toString());
    if (params?.page) searchParams.append('page', params.page.toString());
    
    const queryString = searchParams.toString();
    const response = await this.request<ListaAsistencia[] | ListasAsistenciaListResponse>(
      `/users/listas-asistencia/${queryString ? '?' + queryString : ''}`
    );
    if (Array.isArray(response)) {
      return { results: response, next: null, previous: null, count: response.length };
    }
    return response;
  }

  /** Recorre todas las páginas de listas de asistencia. */
  async getListasAsistenciaAll(params?: {
    search?: string;
    area?: number;
    is_active?: boolean;
  }): Promise<ListaAsistencia[]> {
    const all: ListaAsistencia[] = [];
    let page = 1;
    while (true) {
      const res = await this.getListasAsistencia({ ...params, page });
      const results = res.results ?? [];
      if (results.length === 0) {
        break;
      }
      all.push(...results);
      if (!res.next) {
        break;
      }
      page += 1;
    }
    return all;
  }

  async getListaAsistencia(id: number): Promise<ListaAsistencia> {
    return this.request<ListaAsistencia>(`/users/listas-asistencia/${id}/`);
  }

  async createListaAsistencia(listaData: ListaAsistenciaCreate): Promise<ListaAsistencia> {
    return this.request<ListaAsistencia>('/users/listas-asistencia/', {
      method: 'POST',
      body: JSON.stringify(listaData),
    });
  }

  async updateListaAsistencia(id: number, listaData: ListaAsistenciaUpdate): Promise<ListaAsistencia> {
    return this.request<ListaAsistencia>(`/users/listas-asistencia/${id}/`, {
      method: 'PUT',
      body: JSON.stringify(listaData),
    });
  }

  async deleteListaAsistencia(id: number): Promise<void> {
    try {
      await this.request<void>(`/users/listas-asistencia/${id}/`, {
        method: 'DELETE',
      });
    } catch (error: any) {
      if (error.message && error.message.includes('Unexpected end of JSON input')) {
        return;
      }
      throw error;
    }
  }

  async deactivateListaAsistencia(id: number): Promise<{ detail: string }> {
    return this.request<{ detail: string }>(`/users/listas-asistencia/${id}/deactivate/`, {
      method: 'POST',
    });
  }

  async activateListaAsistencia(id: number): Promise<{ detail: string }> {
    return this.request<{ detail: string }>(`/users/listas-asistencia/${id}/activate/`, {
      method: 'POST',
    });
  }

  // Gestión de evaluaciones
  async getEvaluaciones(params?: {
    area_id?: number;
    posicion_id?: number;
    supervisor_id?: number;
    nivel?: number;
    nivel_posicion_id?: number;
    plantilla_id?: number;
    es_plantilla?: boolean;
    search?: string;
    usuario_id?: number;
    tecnologia_id?: number | 'tronco';
    ver_todas_techs?: boolean;
    page?: number;
  }): Promise<Evaluacion[]> {
    const searchParams = new URLSearchParams();
    if (params?.area_id) searchParams.append('area_id', params.area_id.toString());
    if (params?.posicion_id) searchParams.append('posicion_id', params.posicion_id.toString());
    if (params?.supervisor_id) searchParams.append('supervisor_id', params.supervisor_id.toString());
    if (params?.nivel) searchParams.append('nivel', params.nivel.toString());
    if (params?.nivel_posicion_id) searchParams.append('nivel_posicion_id', params.nivel_posicion_id.toString());
    if (params?.plantilla_id) searchParams.append('plantilla_id', params.plantilla_id.toString());
    if (params?.es_plantilla !== undefined) searchParams.append('es_plantilla', params.es_plantilla.toString());
    if (params?.search) searchParams.append('search', params.search);
    if (params?.usuario_id) searchParams.append('usuario_id', params.usuario_id.toString());
    if (params?.tecnologia_id != null) searchParams.append('tecnologia_id', String(params.tecnologia_id));
    if (params?.ver_todas_techs) searchParams.append('ver_todas_techs', '1');
    if (params?.page) searchParams.append('page', params.page.toString());

    const queryString = searchParams.toString();
    const response = await this.request<
      Evaluacion[] | { results: Evaluacion[]; next?: string | null }
    >(`/users/evaluaciones/${queryString ? '?' + queryString : ''}`);
    return Array.isArray(response) ? response : (response?.results ?? []);
  }

  /**
   * Todas las evaluaciones del filtro. Si el backend pagina, recorre `page` hasta agotar `next`.
   */
  async getEvaluacionesAll(params?: {
    area_id?: number;
    posicion_id?: number;
    supervisor_id?: number;
    nivel?: number;
    nivel_posicion_id?: number;
    plantilla_id?: number;
    es_plantilla?: boolean;
    search?: string;
    usuario_id?: number;
    tecnologia_id?: number | 'tronco';
    ver_todas_techs?: boolean;
  }): Promise<Evaluacion[]> {
    const all: Evaluacion[] = [];
    let page = 1;
    while (true) {
      const searchParams = new URLSearchParams();
      if (params?.area_id) searchParams.append('area_id', params.area_id.toString());
      if (params?.posicion_id) searchParams.append('posicion_id', params.posicion_id.toString());
      if (params?.supervisor_id) {
        searchParams.append('supervisor_id', params.supervisor_id.toString());
      }
      if (params?.nivel) searchParams.append('nivel', params.nivel.toString());
      if (params?.nivel_posicion_id) {
        searchParams.append('nivel_posicion_id', params.nivel_posicion_id.toString());
      }
      if (params?.plantilla_id) {
        searchParams.append('plantilla_id', params.plantilla_id.toString());
      }
      if (params?.es_plantilla !== undefined) {
        searchParams.append('es_plantilla', params.es_plantilla.toString());
      }
      if (params?.search) searchParams.append('search', params.search);
      if (params?.usuario_id) {
        searchParams.append('usuario_id', params.usuario_id.toString());
      }
      if (params?.tecnologia_id != null) {
        searchParams.append('tecnologia_id', String(params.tecnologia_id));
      }
      if (params?.ver_todas_techs) searchParams.append('ver_todas_techs', '1');
      searchParams.append('page', String(page));

      const response = await this.request<
        Evaluacion[] | { results: Evaluacion[]; next?: string | null }
      >(`/users/evaluaciones/?${searchParams.toString()}`);

      if (Array.isArray(response)) {
        return response;
      }
      const results = response?.results ?? [];
      all.push(...results);
      if (!response?.next || results.length === 0) {
        break;
      }
      page += 1;
    }
    return all;
  }

  async getEvaluacion(id: number): Promise<Evaluacion> {
    return this.request<Evaluacion>(`/users/evaluaciones/${id}/`);
  }

  async createEvaluacion(evaluacionData: EvaluacionCreate): Promise<Evaluacion> {
    return this.request<Evaluacion>('/users/evaluaciones/', {
      method: 'POST',
      body: JSON.stringify(evaluacionData),
    });
  }

  async updateEvaluacion(id: number, evaluacionData: EvaluacionUpdate): Promise<Evaluacion> {
    return this.request<Evaluacion>(`/users/evaluaciones/${id}/`, {
      method: 'PUT',
      body: JSON.stringify(evaluacionData),
    });
  }

  async patchEvaluacion(
    id: number,
    evaluacionData: Partial<
      EvaluacionUpdate & {
        nivel_posicion?: number | null;
        plantilla?: number | null;
        tecnologia_ids?: number[];
        es_tronco_comun?: boolean;
        tronco_prioritario?: boolean;
        es_prerrequisito_seguridad?: boolean;
        nivel_seguridad?: 1 | 2 | null;
      }
    >
  ): Promise<Evaluacion> {
    return this.request<Evaluacion>(`/users/evaluaciones/${id}/`, {
      method: 'PATCH',
      body: JSON.stringify(evaluacionData),
    });
  }

  async getPlantillaCatalogoAreas(
    plantillaId: number,
  ): Promise<PlantillaAreaCatalogo[]> {
    return this.request<PlantillaAreaCatalogo[]>(
      `/users/evaluaciones/${plantillaId}/catalogo-areas/`,
    );
  }

  async asignarPlantillaEnArea(
    plantillaId: number,
    areaId: number,
  ): Promise<{
    creadas: number;
    omitidas: number;
    nivel: number;
    plantilla: Evaluacion;
  }> {
    return this.request(`/users/evaluaciones/${plantillaId}/asignar-area/`, {
      method: 'POST',
      body: JSON.stringify({ area_id: areaId }),
    });
  }

  async asignarPlantillaEnPosicion(
    plantillaId: number,
    nivelPosicionId: number,
  ): Promise<{
    creadas: number;
    omitidas: number;
    /** Operación creada (o la que ya existía en ese nivel de posición). */
    evaluacion_id?: number;
    nivel: number;
    posicion_name?: string | null;
    area_name?: string | null;
    plantilla: Evaluacion;
  }> {
    return this.request(`/users/evaluaciones/${plantillaId}/asignar-area/`, {
      method: 'POST',
      body: JSON.stringify({ nivel_posicion_id: nivelPosicionId }),
    });
  }

  async desasignarPlantillaEnArea(
    plantillaId: number,
    areaId: number,
  ): Promise<{ operaciones_eliminadas: number; plantilla: Evaluacion }> {
    return this.request(`/users/evaluaciones/${plantillaId}/desasignar-area/`, {
      method: 'POST',
      body: JSON.stringify({ area_id: areaId }),
    });
  }

  async desasignarPlantillaEnPosicion(
    plantillaId: number,
    nivelPosicionId: number,
  ): Promise<{
    operaciones_eliminadas: number;
    posicion_name?: string | null;
    area_name?: string | null;
    plantilla: Evaluacion;
  }> {
    return this.request(`/users/evaluaciones/${plantillaId}/desasignar-area/`, {
      method: 'POST',
      body: JSON.stringify({ nivel_posicion_id: nivelPosicionId }),
    });
  }

  async createFirmaEvaluacion(data: {
    evaluacion: number;
    tipo_firma: string;
    nombre: string;
    imagen?: string;
  }): Promise<FirmaEvaluacion> {
    return this.request<FirmaEvaluacion>('/users/firmas-evaluacion/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async firmarEvaluacionUsuario(
    evaluacionUsuarioId: number,
    data: { tipo_firma: string; nombre?: string; imagen?: string; usuario?: number | null }
  ): Promise<FirmaEvaluacionUsuario> {
    return this.request<FirmaEvaluacionUsuario>(`/users/evaluaciones-usuario/${evaluacionUsuarioId}/firmar/`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async deleteFirmaEvaluacion(firmaId: number): Promise<void> {
    await this.request<void>(`/users/firmas-evaluacion/${firmaId}/`, {
      method: 'DELETE',
    });
  }

  async deleteEvaluacion(id: number): Promise<void> {
    try {
      await this.request<void>(`/users/evaluaciones/${id}/`, {
        method: 'DELETE',
      });
    } catch (error: any) {
      if (error.message && error.message.includes('Unexpected end of JSON input')) {
        return;
      }
      throw error;
    }
  }

  // Gestión de puntos de evaluación
  async agregarPuntoEvaluacion(evaluacionId: number, puntoData: PuntoEvaluacionCreate): Promise<PuntoEvaluacion> {
    return this.request<PuntoEvaluacion>(`/users/evaluaciones/${evaluacionId}/agregar_punto/`, {
      method: 'POST',
      body: JSON.stringify(puntoData),
    });
  }

  async updatePuntoEvaluacion(id: number, puntoData: PuntoEvaluacionUpdate): Promise<PuntoEvaluacion> {
    return this.request<PuntoEvaluacion>(`/users/puntos-evaluacion/${id}/`, {
      method: 'PUT',
      body: JSON.stringify(puntoData),
    });
  }

  async deletePuntoEvaluacion(id: number): Promise<void> {
    try {
      await this.request<void>(`/users/puntos-evaluacion/${id}/`, {
        method: 'DELETE',
      });
    } catch (error: any) {
      if (error.message && error.message.includes('Unexpected end of JSON input')) {
        return;
      }
      throw error;
    }
  }

  // Gestión de criterios de evaluación
  async agregarCriterioEvaluacion(evaluacionId: number, criterioData: CriterioEvaluacionCreate): Promise<CriterioEvaluacion> {
    return this.request<CriterioEvaluacion>(`/users/evaluaciones/${evaluacionId}/agregar_criterio/`, {
      method: 'POST',
      body: JSON.stringify(criterioData),
    });
  }

  async updateCriterioEvaluacion(id: number, criterioData: CriterioEvaluacionUpdate): Promise<CriterioEvaluacion> {
    return this.request<CriterioEvaluacion>(`/users/criterios-evaluacion/${id}/`, {
      method: 'PUT',
      body: JSON.stringify(criterioData),
    });
  }

  // Gestión de evaluaciones de usuario
  async getEvaluacionesUsuario(params?: {
    usuario?: number;
    evaluacion?: number;
    supervisor?: number;
    estado?: string;
    page?: number;
    /** Filtra por posición de la evaluación (usuario con varias posiciones). */
    posicion_id?: number;
  }): Promise<EvaluacionesUsuarioListResponse> {
    const searchParams = new URLSearchParams();
    if (params?.usuario) searchParams.append('usuario', params.usuario.toString());
    if (params?.evaluacion) searchParams.append('evaluacion', params.evaluacion.toString());
    if (params?.supervisor) searchParams.append('supervisor', params.supervisor.toString());
    if (params?.estado) searchParams.append('estado', params.estado);
    if (params?.page) searchParams.append('page', params.page.toString());
    if (params?.posicion_id !== undefined) {
      searchParams.append('posicion_id', String(params.posicion_id));
    }

    const queryString = searchParams.toString();
    return this.request<EvaluacionesUsuarioListResponse>(`/users/evaluaciones-usuario/${queryString ? `?${queryString}` : ''}`);
  }

  /**
   * Resumen ligero de intentos de varias personas en una sola petición
   * (puntos de avance N1-N4 en la lista de personas).
   */
  async getResumenEvaluacionesUsuario(params: {
    usuarios: number[];
    posicion_id?: number;
  }): Promise<ResumenEvaluacionUsuario[]> {
    const searchParams = new URLSearchParams();
    searchParams.append('usuarios', params.usuarios.join(','));
    if (params.posicion_id !== undefined) {
      searchParams.append('posicion_id', String(params.posicion_id));
    }
    return this.request<ResumenEvaluacionUsuario[]>(
      `/users/evaluaciones-usuario/resumen/?${searchParams.toString()}`
    );
  }

  /**
   * Obtiene todas las evaluaciones de usuario para un usuario (todas las páginas).
   * Evita que evaluaciones completadas no aparezcan como "Completada" por paginación.
   */
  async getEvaluacionesUsuarioAll(params: {
    usuario: number;
    posicion_id?: number;
  }): Promise<EvaluacionUsuario[]> {
    const all: EvaluacionUsuario[] = [];
    let page = 1;
    while (true) {
      const res = await this.getEvaluacionesUsuario({ ...params, page });
      const results = res.results ?? [];
      if (results.length === 0) break;
      all.push(...results);
      if (!res.next) break;
      page++;
    }
    return all;
  }

  async getEvaluacionUsuario(id: number): Promise<EvaluacionUsuario> {
    return this.request<EvaluacionUsuario>(`/users/evaluaciones-usuario/${id}/`);
  }

  async createEvaluacionUsuario(data: EvaluacionUsuarioCreate): Promise<EvaluacionUsuario> {
    return this.request<EvaluacionUsuario>('/users/evaluaciones-usuario/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateEvaluacionUsuario(id: number, data: EvaluacionUsuarioUpdate): Promise<EvaluacionUsuario> {
    return this.request<EvaluacionUsuario>(`/users/evaluaciones-usuario/${id}/`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  /** Solo administrador: borra puntajes, firmas y deja la evaluación en pendiente. */
  async reiniciarAvanceEvaluacionUsuario(id: number): Promise<EvaluacionUsuario> {
    return this.request<EvaluacionUsuario>(`/users/evaluaciones-usuario/${id}/reiniciar-avance/`, {
      method: 'POST',
    });
  }

  /**
   * Tras no aprobar: invalida firmas, borra puntuaciones, en_progreso; conserva historial_intentos.
   * Roles: administrador, entrenador o supervisor.
   */
  async nuevoIntentoEvaluacionUsuario(id: number): Promise<EvaluacionUsuario> {
    return this.request<EvaluacionUsuario>(`/users/evaluaciones-usuario/${id}/nuevo-intento/`, {
      method: 'POST',
    });
  }

  async deleteCriterioEvaluacion(id: number): Promise<void> {
    try {
      await this.request<void>(`/users/criterios-evaluacion/${id}/`, {
        method: 'DELETE',
      });
    } catch (error: any) {
      if (error.message && error.message.includes('Unexpected end of JSON input')) {
        return;
      }
      throw error;
    }
  }

  async obtenerNotificaciones(params?: { solo_no_leidas?: boolean }): Promise<Notificacion[]> {
    const query =
      params && typeof params.solo_no_leidas !== 'undefined'
        ? `?solo_no_leidas=${params.solo_no_leidas}`
        : '';

    const data = await this.request<Notificacion[] | { results?: Notificacion[] }>(
      `/users/notificaciones/${query}`,
      {
        method: 'GET',
      }
    );

    if (Array.isArray(data)) {
      return data;
    }

    if (data && Array.isArray(data.results)) {
      return data.results;
    }

    return [];
  }

  async marcarNotificacionLeida(id: number, esLeida = true): Promise<Notificacion> {
    return this.request<Notificacion>(`/users/notificaciones/${id}/`, {
      method: 'PATCH',
      body: JSON.stringify({ es_leida: esLeida }),
    });
  }

  async eliminarNotificacion(id: number): Promise<void> {
    await this.request<void>(`/users/notificaciones/${id}/`, {
      method: 'DELETE',
    });
  }

  async marcarTodasNotificacionesLeidas(): Promise<{ actualizadas: number }> {
    return this.request<{ actualizadas: number }>('/users/notificaciones/marcar-todas-leidas/', {
      method: 'POST',
    });
  }

  async eliminarNotificacionesLeidas(): Promise<{ eliminadas: number }> {
    return this.request<{ eliminadas: number }>('/users/notificaciones/eliminar-leidas/', {
      method: 'DELETE',
    });
  }

  async getAvanceGlobal(params: {
    area_id?: number;
    week?: number;
    year?: number;
    tecnologia_id?: number;
  }): Promise<AvanceGlobalResponse[]> {
    const searchParams = new URLSearchParams();
    if (params.area_id !== undefined) {
      searchParams.append('area_id', String(params.area_id));
    }
    if (params.week !== undefined) {
      searchParams.append('week', String(params.week));
    }
    if (params.year !== undefined) {
      searchParams.append('year', String(params.year));
    }
    if (params.tecnologia_id !== undefined) {
      searchParams.append('tecnologia_id', String(params.tecnologia_id));
    }
    const query = searchParams.toString();
    const url = query ? `/users/reportes/avance-global/?${query}` : '/users/reportes/avance-global/';
    return this.request<AvanceGlobalResponse[]>(url, {
      method: 'GET',
    });
  }

  async getAdvanceTrainingMonthly(params: {
    area_id?: number;
    month?: number;
    year?: number;
    tecnologia_id?: number;
  }): Promise<any[]> {
    const searchParams = new URLSearchParams();
    if (params.area_id !== undefined) {
      searchParams.append('area_id', String(params.area_id));
    }
    if (params.month !== undefined) {
      searchParams.append('month', String(params.month));
    }
    if (params.year !== undefined) {
      searchParams.append('year', String(params.year));
    }
    if (params.tecnologia_id !== undefined) {
      searchParams.append('tecnologia_id', String(params.tecnologia_id));
    }
    const query = searchParams.toString();
    const url = query ? `/users/reportes/advance-training-monthly/?${query}` : '/users/reportes/advance-training-monthly/';
    return this.request<any[]>(url, {
      method: 'GET',
    });
  }

  /**
   * Los 12 meses del año en una sola llamada (`months=all`).
   * Devuelve un arreglo indexado por mes-1 con la misma forma que getAdvanceTrainingMonthly.
   */
  async getAdvanceTrainingMonthlyYear(params: {
    year: number;
    area_id?: number;
    tecnologia_id?: number;
  }): Promise<any[][]> {
    const searchParams = new URLSearchParams();
    searchParams.append('months', 'all');
    searchParams.append('year', String(params.year));
    if (params.area_id !== undefined) {
      searchParams.append('area_id', String(params.area_id));
    }
    if (params.tecnologia_id !== undefined) {
      searchParams.append('tecnologia_id', String(params.tecnologia_id));
    }
    const data = await this.request<{ year: number; months: { month: number; areas: any[] }[] }>(
      `/users/reportes/advance-training-monthly/?${searchParams.toString()}`,
      { method: 'GET' }
    );
    const byMonth: any[][] = Array.from({ length: 12 }, () => []);
    (data?.months ?? []).forEach((m) => {
      if (m.month >= 1 && m.month <= 12) byMonth[m.month - 1] = m.areas ?? [];
    });
    return byMonth;
  }

  /**
   * Guarda porcentajes manuales para enero–abril (solo admin).
   * Si porcentaje es null, elimina el override de ese área/mes/año.
   */
  async saveAdvanceTrainingMonthlyManual(body: {
    year: number;
    month: number;
    items: { area_id: number; porcentaje: number | null }[];
  }): Promise<{ detail?: string }> {
    return this.request<{ detail?: string }>(
      '/users/reportes/advance-training-monthly/manual/',
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    );
  }

  async getAdvanceTrainingMatrix(params: {
    week?: number;
    year?: number;
    tecnologia_id?: number;
    /** Solo true en vista Gráfica: las series mensuales son costosas en backend. */
    include_charts?: boolean;
  }): Promise<any> {
    const searchParams = new URLSearchParams();
    if (params.week !== undefined) {
      searchParams.append('week', String(params.week));
    }
    if (params.year !== undefined) {
      searchParams.append('year', String(params.year));
    }
    if (params.tecnologia_id !== undefined) {
      searchParams.append('tecnologia_id', String(params.tecnologia_id));
    }
    searchParams.append('include_charts', params.include_charts ? '1' : '0');
    const query = searchParams.toString();
    const url = query ? `/users/reportes/advance-training-matrix/?${query}` : '/users/reportes/advance-training-matrix/';
    return this.request<any>(url, {
      method: 'GET',
    });
  }

  async getTecnologias(params?: { area_id?: number; is_active?: boolean }): Promise<Tecnologia[]> {
    const searchParams = new URLSearchParams();
    if (params?.area_id) searchParams.append('area_id', String(params.area_id));
    if (params?.is_active !== undefined) searchParams.append('is_active', String(params.is_active));
    const q = searchParams.toString();
    const response = await this.request<Tecnologia[] | { results: Tecnologia[] }>(
      `/users/tecnologias/${q ? `?${q}` : ''}`
    );
    return Array.isArray(response) ? response : (response?.results ?? []);
  }

  async createTecnologia(data: {
    name: string;
    area: number;
    orden?: number;
    complejidad?: 'basica' | 'compleja';
    is_active?: boolean;
  }): Promise<Tecnologia> {
    return this.request<Tecnologia>('/users/tecnologias/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async patchTecnologia(
    id: number,
    data: Partial<Pick<Tecnologia, 'name' | 'orden' | 'complejidad' | 'is_active'>>
  ): Promise<Tecnologia> {
    return this.request<Tecnologia>(`/users/tecnologias/${id}/`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  async deleteTecnologia(id: number): Promise<void> {
    await this.request<void>(`/users/tecnologias/${id}/`, {
      method: 'DELETE',
    });
  }

  async generarCandadosTech(areaId: number, plantillaId?: number): Promise<{ creadas: number; actualizadas: number }> {
    return this.request<{ creadas: number; actualizadas: number }>('/users/tecnologias/generar-candados/', {
      method: 'POST',
      body: JSON.stringify({
        area_id: areaId,
        ...(plantillaId != null ? { plantilla_id: plantillaId } : {}),
      }),
    });
  }

  async getIndicadorN4(usuarioId: number, areaId: number): Promise<{
    basicas: number;
    complejas: number;
    requeridas_basicas: number;
    requeridas_complejas: number;
    cumple: boolean;
    tecnologias_asignadas: number;
  }> {
    const q = new URLSearchParams({
      usuario: String(usuarioId),
      area_id: String(areaId),
    });
    return this.request(`/users/indicador-n4/?${q.toString()}`);
  }

  async getExamenesNivel(params: {
    usuario?: number;
    area_id?: number;
    pendiente?: boolean;
  }): Promise<Array<{
    id: number;
    usuario: number;
    area: number;
    nivel: number;
    estado: string;
    aciertos: number | null;
    aprobado: boolean;
  }>> {
    const searchParams = new URLSearchParams();
    if (params.usuario) searchParams.append('usuario', String(params.usuario));
    if (params.area_id) searchParams.append('area_id', String(params.area_id));
    if (params.pendiente) searchParams.append('pendiente', '1');
    const q = searchParams.toString();
    const response = await this.request<
      | Array<{
          id: number;
          usuario: number;
          area: number;
          nivel: number;
          estado: string;
          aciertos: number | null;
          aprobado: boolean;
        }>
      | {
          results: Array<{
            id: number;
            usuario: number;
            area: number;
            nivel: number;
            estado: string;
            aciertos: number | null;
            aprobado: boolean;
          }>;
        }
    >(`/users/examenes-nivel/${q ? `?${q}` : ''}`);
    return Array.isArray(response) ? response : (response?.results ?? []);
  }

  async iniciarExamenNivel(id: number): Promise<{
    intento: { id: number; nivel: number; estado: string };
    preguntas: Array<{ id: number; texto: string; opciones: string[]; orden: number }>;
    total_preguntas?: number;
    aciertos_requeridos?: number;
    banco_completo?: boolean;
  }> {
    return this.request(`/users/examenes-nivel/${id}/iniciar/`, { method: 'POST' });
  }

  async enviarExamenNivel(
    id: number,
    respuestas: Record<string, number>
  ): Promise<{ id: number; aciertos: number | null; aprobado: boolean; estado: string; nivel: number }> {
    return this.request(`/users/examenes-nivel/${id}/enviar/`, {
      method: 'POST',
      body: JSON.stringify({ respuestas }),
    });
  }

  async getBancoExamen(params: {
    area_id: number;
    nivel?: number;
    activas?: boolean;
  }): Promise<BancoPreguntaExamen[]> {
    const searchParams = new URLSearchParams();
    searchParams.append('area_id', String(params.area_id));
    if (params.nivel != null) searchParams.append('nivel', String(params.nivel));
    if (params.activas) searchParams.append('activas', '1');
    const q = searchParams.toString();
    const response = await this.request<BancoPreguntaExamen[] | { results: BancoPreguntaExamen[] }>(
      `/users/banco-examen/${q ? `?${q}` : ''}`
    );
    return Array.isArray(response) ? response : (response?.results ?? []);
  }

  async getBancoExamenResumen(areaId: number): Promise<{
    area_id: number;
    niveles: Array<{
      nivel: number;
      activas: number;
      meta: number;
      listo_aleatorio: boolean;
      examen_disponible: boolean;
    }>;
  }> {
    return this.request(`/users/banco-examen/resumen/?area_id=${areaId}`);
  }

  async createBancoPregunta(data: {
    area: number;
    nivel: number;
    texto: string;
    opciones: string[];
    indice_correcta: number;
    orden?: number;
    is_active?: boolean;
  }): Promise<BancoPreguntaExamen> {
    return this.request<BancoPreguntaExamen>('/users/banco-examen/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async patchBancoPregunta(
    id: number,
    data: Partial<{
      texto: string;
      opciones: string[];
      indice_correcta: number;
      orden: number;
      is_active: boolean;
      nivel: number;
    }>
  ): Promise<BancoPreguntaExamen> {
    return this.request<BancoPreguntaExamen>(`/users/banco-examen/${id}/`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  async deleteBancoPregunta(id: number): Promise<void> {
    await this.request(`/users/banco-examen/${id}/`, { method: 'DELETE' });
  }

  async getUserTecnologias(params?: { user?: number; area_id?: number }): Promise<UserTecnologia[]> {
    const searchParams = new URLSearchParams();
    if (params?.user) searchParams.append('user', String(params.user));
    if (params?.area_id) searchParams.append('area_id', String(params.area_id));
    const q = searchParams.toString();
    const response = await this.request<UserTecnologia[] | { results: UserTecnologia[] }>(
      `/users/user-tecnologias/${q ? `?${q}` : ''}`
    );
    return Array.isArray(response) ? response : (response?.results ?? []);
  }

  async toggleUserTecnologia(userId: number, tecnologiaId: number, assigned: boolean): Promise<void> {
    await this.request(`/users/user-tecnologias/toggle/`, {
      method: 'POST',
      body: JSON.stringify({ user: userId, tecnologia: tecnologiaId, assigned }),
    });
  }

  async getProgresosNivel(params?: {
    usuario?: number;
    posicion?: number;
    nivel?: number;
    completado?: boolean;
    page?: number;
  }): Promise<ProgresoNivel[] | { results: ProgresoNivel[]; next: string | null; count?: number }> {
    const searchParams = new URLSearchParams();
    if (params?.usuario !== undefined) {
      searchParams.append('usuario', String(params.usuario));
    }
    if (params?.posicion !== undefined) {
      searchParams.append('posicion', String(params.posicion));
    }
    if (params?.nivel !== undefined) {
      searchParams.append('nivel', String(params.nivel));
    }
    if (params?.completado !== undefined) {
      searchParams.append('completado', String(params.completado));
    }
    if (params?.page) {
      searchParams.append('page', String(params.page));
    }
    const query = searchParams.toString();
    const url = query ? `/users/progresos-nivel/?${query}` : '/users/progresos-nivel/';
    return this.request<ProgresoNivel[] | { results: ProgresoNivel[]; next: string | null; count?: number }>(url, {
      method: 'GET',
    });
  }

  /** Recorre todas las páginas de progresos de nivel. */
  async getProgresosNivelAll(params?: {
    usuario?: number;
    posicion?: number;
    nivel?: number;
    completado?: boolean;
  }): Promise<ProgresoNivel[]> {
    const all: ProgresoNivel[] = [];
    let page = 1;
    while (true) {
      const res = await this.getProgresosNivel({ ...params, page });
      const results = Array.isArray(res)
        ? res
        : Array.isArray(res?.results)
          ? res.results
          : [];
      if (results.length === 0) {
        break;
      }
      all.push(...results);
      if (Array.isArray(res) || !res.next) {
        break;
      }
      page += 1;
    }
    return all;
  }

}

export const apiService = new ApiService();

// Función helper para obtener URLs de media
export function getMediaUrl(path: string | null): string {
  if (!path) return '';
  // Si la ruta ya es una URL completa, retornarla tal cual
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  
  // Función helper para obtener la URL base del backend
  function getBackendBaseUrl(): string {
    // Si hay una variable de entorno explícita, usarla (se reemplaza en build time)
    // @ts-ignore - process.env está disponible en runtime después del build de React
    const backendUrl = typeof process !== 'undefined' && process.env?.REACT_APP_BACKEND_URL;
    if (backendUrl) {
      return backendUrl;
    }
    
    // Detectar si estamos en desarrollo
    const hostname = window.location.hostname;
    const isDevelopment = hostname === 'localhost' || hostname === '127.0.0.1';
    
    if (isDevelopment) {
      return ''; // Ruta vacía para rutas relativas con proxy
    }
    
    // En producción, detectar dinámicamente el hostname actual
    // Esto permite que funcione con cualquier hostname (IP, nombre de servidor, etc.)
    const protocol = window.location.protocol;
    const port = window.location.port ? `:${window.location.port}` : '';
    
    // Asumimos que el backend está en el mismo servidor pero en el puerto 8000
    // Si el frontend está en el puerto 80/443, el backend está en 8000
    const backendPort = port && port !== ':80' && port !== ':443' ? port : ':8000';
    
    return `${protocol}//${hostname}${backendPort}`;
  }
  
  const baseUrl = getBackendBaseUrl();
  
  // Si comienza con /media/, usar la ruta directamente
  if (path.startsWith('/media/')) {
    return baseUrl ? `${baseUrl}${path}` : path;
  }
  // Si no, asumir que es una ruta relativa y agregar /media/
  return baseUrl ? `${baseUrl}/media/${path}` : `/media/${path}`;
}
