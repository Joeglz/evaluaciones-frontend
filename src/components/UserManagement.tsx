import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { 
  FaPlus, 
  FaEdit, 
  FaTrash, 
  FaBan, 
  FaCheckCircle, 
  FaKey, 
  FaSearch,
  FaTimes,
  FaArrowLeft,
  FaArrowRight,
  FaArrowUp,
  FaUser,
  FaUserTag,
  FaBuilding,
  FaEye,
  FaEyeSlash,
  FaDownload,
  FaFileExcel,
  FaUpload,
  FaCheck,
  FaExclamationTriangle,
  FaList
} from 'react-icons/fa';
import * as XLSX from 'xlsx';
import { apiService, User, UserCreate, UserUpdate, ChangePassword, Area, Posicion, Grupo, Evaluacion, getMediaUrl } from '../services/api';
import { useToast } from '../hooks/useToast';
import { useTopbarOverride } from '../contexts/TopbarContext';
import ToastContainer from './ToastContainer';
import UserTechnologiesEditor from './fase2/UserTechnologiesEditor';
import BulkUserTechnologiesModal from './fase2/BulkUserTechnologiesModal';
import './UserManagement.css';
import './fase2/UserTechnologiesEditor.css';
import './Settings.css';

const MAX_PROFILE_PHOTO_SIZE = 2 * 1024 * 1024; // 2 MB
const ALLOWED_PROFILE_PHOTO_TYPES = ['image/jpeg', 'image/png'];


/** IDs de grupo desde API (preferir `grupos`; fallback legado `grupo`). */
function grupoIdsFromUser(user: User): number[] {
  if (user.grupos?.length) {
    return user.grupos.map((g) => g.grupo_id);
  }
  return user.grupo != null ? [user.grupo] : [];
}

/** Grupo del área en la lista de IDs. */
function grupoIdEnArea(grupoIds: number[], areaId: number, allGrupos: Grupo[]): number | null {
  for (const id of grupoIds) {
    const g = allGrupos.find((x) => x.id === id);
    if (g && g.area === areaId) return id;
  }
  return null;
}

/** Reemplaza el grupo de un área (máximo uno por área). */
function conGrupoEnArea(
  grupoIds: number[],
  areaId: number,
  nuevoGrupoId: number | null,
  allGrupos: Grupo[],
): number[] {
  const sinArea = grupoIds.filter((id) => {
    const g = allGrupos.find((x) => x.id === id);
    return g != null && g.area !== areaId;
  });
  if (nuevoGrupoId == null) return sinArea;
  return [...sinArea, nuevoGrupoId];
}

const UserManagement: React.FC = () => {
  // Hook para manejar toasts
  const { toasts, removeToast, showSuccess, showError } = useToast();

  const [users, setUsers] = useState<User[]>([]);
  const tableContainerRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [areas, setAreas] = useState<Area[]>([]);
  const [posiciones, setPosiciones] = useState<Posicion[]>([]);
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('active');
  const [areaFilter, setAreaFilter] = useState<number | ''>('');
  const [grupoFilter, setGrupoFilter] = useState<number | ''>('');
  
  // Estados para el sistema de pasos
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4>(1);
  /** Paso más alto al que el usuario ya llegó (permite volver atrás en el stepper). */
  const [maxReachedStep, setMaxReachedStep] = useState<1 | 2 | 3 | 4>(1);
  const [showBulkTechModal, setShowBulkTechModal] = useState(false);
  const usersLoadSeq = useRef(0);
  const [isCreating, setIsCreating] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  
  // Estados para errores de formularios
  type ValidationErrors = Record<string, string[]> & {
    detail?: string | string[];
    non_field_errors?: string[];
    __all__?: string[];
  };

  const [createErrors, setCreateErrors] = useState<ValidationErrors>({});
  const [editErrors, setEditErrors] = useState<ValidationErrors>({});
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string[]>>({});
  
  // Estados para modales
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showDeactivateModal, setShowDeactivateModal] = useState(false);
  const [showUserDetailModal, setShowUserDetailModal] = useState(false);
  
  // Usuario seleccionado
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  
  // Estado para mostrar acciones en tablet
  const [expandedUserActions, setExpandedUserActions] = useState<number | null>(null);
  
  // Paso 3: área y posición seleccionadas para agregar (área -> grupo -> posición -> agregar)
  const [step3AreaId, setStep3AreaId] = useState<number | ''>('');
  const [step3PosicionId, setStep3PosicionId] = useState<number | ''>('');
  /** Nivel 1–4 opcional al agregar posición (crear usuario); vacío = no completar evaluaciones automáticamente. */
  const [step3Nivel, setStep3Nivel] = useState<number | ''>('');
  /** Solo creación: pares posición + nivel para enviar al backend. */
  const [createPosicionesNivel, setCreatePosicionesNivel] = useState<Array<{ posicion: number; nivel: number }>>([]);
  /** Edición: mismos pares al agregar posición en paso 3. */
  const [editPosicionesNivel, setEditPosicionesNivel] = useState<Array<{ posicion: number; nivel: number }>>([]);
  /** Edición: posiciones desactivadas (historial). */
  const [editPosicionesInactivas, setEditPosicionesInactivas] = useState<number[]>([]);
  
  // Formularios
  const [createForm, setCreateForm] = useState<UserCreate>({
    username: '',
    email: '',
    first_name: '',
    last_name: '',
    password: '',
    password_confirm: '',
    role: 'USUARIO',
    areas: [],
    posiciones: [],
    grupo: null,
    grupos: [],
    numero_empleado: null,
    fecha_ingreso: null,
    is_active: true
  });
  
  const [editForm, setEditForm] = useState<UserUpdate>({
    username: '',
    email: '',
    first_name: '',
    last_name: '',
    role: 'USUARIO',
    areas: [],
    posiciones: [],
    posiciones_inactivas: [],
    grupo: null,
    grupos: [],
    numero_empleado: null,
    fecha_ingreso: null,
    is_active: true
  });
  
  const [passwordForm, setPasswordForm] = useState<ChangePassword>({
    new_password: '',
    new_password_confirm: ''
  });

  const [createProfilePhotoFile, setCreateProfilePhotoFile] = useState<File | null>(null);
  const [createProfilePhotoPreview, setCreateProfilePhotoPreview] = useState<string | null>(null);
  const [editProfilePhotoFile, setEditProfilePhotoFile] = useState<File | null>(null);
  
  // Estados para mostrar/ocultar contraseñas
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirm, setShowPasswordConfirm] = useState(false);
  const [showPasswordChangeNew, setShowPasswordChangeNew] = useState(false);
  const [showPasswordChangeConfirm, setShowPasswordChangeConfirm] = useState(false);
  const [editProfilePhotoPreview, setEditProfilePhotoPreview] = useState<string | null>(null);
  const [removeProfilePhoto, setRemoveProfilePhoto] = useState<boolean>(false);
  
  // Estados para carga masiva
  const [showBulkUploadModal, setShowBulkUploadModal] = useState(false);
  const [bulkUploadFile, setBulkUploadFile] = useState<File | null>(null);
  const [bulkUploadZipFile, setBulkUploadZipFile] = useState<File | null>(null);
  const [bulkUploadLoading, setBulkUploadLoading] = useState(false);
  
  // Estados para previsualización
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [previewData, setPreviewData] = useState<Array<{
    row: number;
    email: string;
    first_name: string;
    last_name: string;
    numero_empleado: string;
    role: string;
    area: string;
    posicion: string;
    grupo: string;
    fecha_ingreso: string;
    nivel: string;
    activo: string;
    imagen_nombre: string;
    errors: string[];
    isIgnored: boolean;
  }>>([]);
  
  // Estados para modal de evaluaciones del nivel
  const [showEvaluacionesModal, setShowEvaluacionesModal] = useState(false);
  const [evaluacionesNivel, setEvaluacionesNivel] = useState<Array<{
    nivel: number;
    evaluaciones: Evaluacion[];
  }>>([]);
  const [loadingEvaluaciones, setLoadingEvaluaciones] = useState(false);
  const [usuarioEvaluacionesInfo, setUsuarioEvaluacionesInfo] = useState<{
    nombre: string;
    area: string;
    posicion: string;
    nivel: number;
  } | null>(null);

  // Estados para modal de errores
  const [showErrorsModal, setShowErrorsModal] = useState(false);
  const [bulkUploadResult, setBulkUploadResult] = useState<{
    summary: {
      total_created: number;
      total_errors: number;
      images_assigned: number;
      images_not_found: number;
    };
    errors: Array<{ row: number; error: string; email?: string; numero_empleado?: string; ignored?: boolean }>;
    created_areas: string[];
    created_posiciones: string[];
    created_grupos: string[];
    images_not_found: Array<{ user_id: number; username: string; image_name: string }>;
  } | null>(null);

  // Cargar datos iniciales
  useEffect(() => {
    loadAreas();
    loadPosiciones();
    loadGrupos();
    void loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounce solo para búsqueda / rol / estado (van al API).
  // Área y grupo se filtran en cliente: no re-fetch.
  // El mount ya carga una vez; este efecto ignora la primera corrida.
  const skipFirstApiFilterEffect = useRef(true);
  useEffect(() => {
    if (skipFirstApiFilterEffect.current) {
      skipFirstApiFilterEffect.current = false;
      return;
    }
    const timeoutId = setTimeout(() => {
      void loadUsers();
    }, 400);

    return () => clearTimeout(timeoutId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm, roleFilter, statusFilter]);

  // Indicador de búsqueda cuando hay cambios en los filtros de API
  useEffect(() => {
    if (searchTerm || roleFilter || statusFilter) {
      setSearching(true);
    }
  }, [searchTerm, roleFilter, statusFilter]);

  // Resetear filtro de grupo cuando cambia el área
  useEffect(() => {
    if (!areaFilter) {
      setGrupoFilter('');
    }
  }, [areaFilter]);

  useEffect(() => {
    return () => {
      if (createProfilePhotoPreview && createProfilePhotoPreview.startsWith('blob:')) {
        URL.revokeObjectURL(createProfilePhotoPreview);
      }
    };
  }, [createProfilePhotoPreview]);

  useEffect(() => {
    return () => {
      if (editProfilePhotoPreview && editProfilePhotoPreview.startsWith('blob:')) {
        URL.revokeObjectURL(editProfilePhotoPreview);
      }
    };
  }, [editProfilePhotoPreview]);

  useEffect(() => {
    const node = bodyRef.current;
    if (!node) return;
    const handleScroll = () => {
      setShowScrollTop(node.scrollTop > 240);
    };
    handleScroll();
    node.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      node.removeEventListener('scroll', handleScroll);
    };
  }, [isCreating, isEditing]);

  const scrollBodyToTop = useCallback(() => {
    const node = bodyRef.current;
    if (!node) return;
    node.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleValidationErrors = (error: any): Record<string, string[]> => {
    // Si es un error de validación con el objeto completo de Django
    if (error.name === 'ValidationError' && typeof error.message === 'object') {
      return error.message;
    }
    
    // Manejar errores de validación de Django REST Framework
    if (error.message && typeof error.message === 'object') {
      return error.message;
    }
    
    // Si es un string, intentar parsearlo como JSON
    if (typeof error.message === 'string') {
      try {
        const parsed = JSON.parse(error.message);
        return parsed;
      } catch {
        // Si no se puede parsear, devolver como error general
        return { general: [error.message] };
      }
    }
    
    // Fallback para otros tipos de error
    return { general: ['Error desconocido'] };
  };

  const validateProfilePhoto = (file: File): boolean => {
    if (!ALLOWED_PROFILE_PHOTO_TYPES.includes(file.type)) {
      showError('La foto debe ser una imagen JPG o PNG.');
      return false;
    }
    if (file.size > MAX_PROFILE_PHOTO_SIZE) {
      showError('La foto debe pesar máximo 2 MB.');
      return false;
    }
    return true;
  };

  const handleCreatePhotoChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    if (createProfilePhotoPreview && createProfilePhotoPreview.startsWith('blob:')) {
      URL.revokeObjectURL(createProfilePhotoPreview);
    }
    if (!file) {
      setCreateProfilePhotoFile(null);
      setCreateProfilePhotoPreview(null);
      return;
    }
    if (!validateProfilePhoto(file)) {
      event.target.value = '';
      setCreateProfilePhotoFile(null);
      setCreateProfilePhotoPreview(null);
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    setCreateProfilePhotoFile(file);
    setCreateProfilePhotoPreview(previewUrl);
  };

  const clearCreateProfilePhoto = () => {
    if (createProfilePhotoPreview && createProfilePhotoPreview.startsWith('blob:')) {
      URL.revokeObjectURL(createProfilePhotoPreview);
    }
    setCreateProfilePhotoFile(null);
    setCreateProfilePhotoPreview(null);
  };

  const handleEditPhotoChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    if (editProfilePhotoPreview && editProfilePhotoPreview.startsWith('blob:')) {
      URL.revokeObjectURL(editProfilePhotoPreview);
    }
    if (!file) {
      setEditProfilePhotoFile(null);
      setEditProfilePhotoPreview(
        selectedUser?.profile_photo ? getMediaUrl(selectedUser.profile_photo) : null
      );
      return;
    }
    if (!validateProfilePhoto(file)) {
      event.target.value = '';
      setEditProfilePhotoFile(null);
      setEditProfilePhotoPreview(
        selectedUser?.profile_photo ? getMediaUrl(selectedUser.profile_photo) : null
      );
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    setEditProfilePhotoFile(file);
    setEditProfilePhotoPreview(previewUrl);
    setRemoveProfilePhoto(false);
  };

  const clearEditProfilePhotoSelection = () => {
    if (editProfilePhotoPreview && editProfilePhotoPreview.startsWith('blob:')) {
      URL.revokeObjectURL(editProfilePhotoPreview);
    }
    setEditProfilePhotoFile(null);
    setEditProfilePhotoPreview(
      selectedUser?.profile_photo ? getMediaUrl(selectedUser.profile_photo) : null
    );
    setRemoveProfilePhoto(false);
  };

  const handleRemoveCurrentProfilePhoto = () => {
    if (editProfilePhotoPreview && editProfilePhotoPreview.startsWith('blob:')) {
      URL.revokeObjectURL(editProfilePhotoPreview);
    }
    setEditProfilePhotoFile(null);
    setEditProfilePhotoPreview(null);
    setRemoveProfilePhoto(true);
  };

  const loadAreas = async () => {
    try {
      const data = await apiService.getAreas({ is_active: true });
      setAreas(data);
    } catch (err) {
      console.error('Error al cargar áreas:', err);
    }
  };

  const loadPosiciones = async () => {
    try {
      const data = await apiService.getPosiciones({ is_active: true });
      setPosiciones(data);
    } catch (err) {
      console.error('Error al cargar posiciones:', err);
    }
  };

  const loadGrupos = async () => {
    try {
      const data = await apiService.getGrupos({ is_active: true });
      setGrupos(data);
    } catch (err) {
      console.error('Error al cargar grupos:', err);
    }
  };

  // Funciones para el sistema de pasos
  const startCreateUser = () => {
    setIsCreating(true);
    setIsEditing(false);
    setCurrentStep(1);
    setMaxReachedStep(1);
    setCreateForm({
      username: '',
      email: '',
      first_name: '',
      last_name: '',
      password: '',
      password_confirm: '',
      role: 'USUARIO',
      areas: [],
      posiciones: [],
      grupo: null,
      grupos: [],
      numero_empleado: null,
      fecha_ingreso: null,
      is_active: true
    });
    setCreateErrors({});
    setStep3AreaId('');
    setStep3PosicionId('');
    setStep3Nivel('');
    setCreatePosicionesNivel([]);
    clearCreateProfilePhoto();
  };

  const startEditUser = (user: User) => {
    setIsCreating(false);
    setIsEditing(true);
    setCurrentStep(1);
    setMaxReachedStep(1);
    setSelectedUser(user);
    const userPosicionesActivas = user.posiciones?.length
      ? user.posiciones.filter((p) => p.is_active !== false).map((p) => p.posicion_id)
      : (user.posicion != null ? [user.posicion] : []);
    const userPosicionesInactivas = user.posiciones?.length
      ? user.posiciones.filter((p) => p.is_active === false).map((p) => p.posicion_id)
      : [];
    const userGrupoIds = grupoIdsFromUser(user);
    setEditForm({
      username: user.username,
      email: user.email,
      first_name: user.first_name,
      last_name: user.last_name,
      role: user.role,
      areas: user.areas,
      posiciones: userPosicionesActivas,
      posiciones_inactivas: userPosicionesInactivas,
      grupo: user.grupo,
      grupos: userGrupoIds,
      numero_empleado: user.numero_empleado,
      fecha_ingreso: user.fecha_ingreso,
      is_active: user.is_active
    });
    setEditPosicionesInactivas(userPosicionesInactivas);
    setEditErrors({});
    // Abrir área del primer grupo asignado o la primera área.
    const areaDelGrupo =
      userGrupoIds.length > 0
        ? grupos.find((g) => g.id === userGrupoIds[0])?.area
        : undefined;
    const areaInicial =
      areaDelGrupo ??
      (user.areas?.length ? user.areas[0] : '');
    setStep3AreaId(areaInicial);
    setStep3PosicionId('');

    if (editProfilePhotoPreview && editProfilePhotoPreview.startsWith('blob:')) {
      URL.revokeObjectURL(editProfilePhotoPreview);
    }
    setEditProfilePhotoFile(null);
    setEditProfilePhotoPreview(user.profile_photo ? getMediaUrl(user.profile_photo) : null);
    setRemoveProfilePhoto(false);
    setEditPosicionesNivel([]);
    setStep3Nivel('');
  };

  const editFormAreas = editForm.areas;
  // Multihabilidad siempre activa: paso Tecnologías si el usuario tiene área(s).
  const showTechStep =
    isEditing && selectedUser != null && editFormAreas.length > 0;
  const maxStep: 3 | 4 = showTechStep ? 4 : 3;

  const areaF2Filtrada = useMemo(() => {
    if (typeof areaFilter !== 'number') {
      return null;
    }
    const area = areas.find((a) => a.id === areaFilter);
    return area?.fase2_activa ? area : null;
  }, [areaFilter, areas]);

  const hayAreasConTechs = useMemo(
    () => areas.some((a) => a.fase2_activa),
    [areas],
  );

  useEffect(() => {
    if (currentStep > maxStep) {
      setCurrentStep(maxStep);
    }
  }, [currentStep, maxStep]);

  /**
   * Estado del paso 3 que puede cambiar al "confirmar" la selección pendiente.
   * Se maneja como valor (no solo setState) para que el guardado use el estado
   * resuelto en el mismo clic.
   */
  type Step3State = {
    createForm: UserCreate;
    editForm: UserUpdate;
    createPosicionesNivel: Array<{ posicion: number; nivel: number }>;
    editPosicionesNivel: Array<{ posicion: number; nivel: number }>;
    editPosicionesInactivas: number[];
  };

  const getStep3State = (): Step3State => ({
    createForm,
    editForm,
    createPosicionesNivel,
    editPosicionesNivel,
    editPosicionesInactivas,
  });

  const applyStep3State = (s: Step3State) => {
    setCreateForm(s.createForm);
    setEditForm(s.editForm);
    setCreatePosicionesNivel(s.createPosicionesNivel);
    setEditPosicionesNivel(s.editPosicionesNivel);
    setEditPosicionesInactivas(s.editPosicionesInactivas);
  };

  /** Misma lógica que el botón "Agregar posición" (incluye el nivel elegido). */
  const withPosicionAgregada = (s: Step3State, pid: number, nivel: number | ''): Step3State => {
    const form = isCreating ? s.createForm : s.editForm;
    if (form.posiciones.includes(pid)) return s;
    const pos = posiciones.find((p) => p.id === pid);
    const newPosiciones = [...form.posiciones, pid];
    const newAreas = pos && !form.areas.includes(pos.area) ? [...form.areas, pos.area] : form.areas;
    const nivelElegido = nivel !== '' && nivel >= 1 && nivel <= 4 ? Number(nivel) : null;
    const upsertNivel = (prev: Array<{ posicion: number; nivel: number }>) =>
      nivelElegido !== null
        ? [...prev.filter((x) => x.posicion !== pid), { posicion: pid, nivel: nivelElegido }]
        : prev.filter((x) => x.posicion !== pid);

    if (isCreating) {
      return {
        ...s,
        createForm: { ...s.createForm, posiciones: newPosiciones, areas: newAreas },
        createPosicionesNivel: upsertNivel(s.createPosicionesNivel),
      };
    }
    // Si estaba inactiva, reactivar (sacar del historial)
    const nextInactivas = s.editPosicionesInactivas.filter((id) => id !== pid);
    return {
      ...s,
      editForm: {
        ...s.editForm,
        posiciones: newPosiciones,
        areas: newAreas,
        posiciones_inactivas: nextInactivas,
      },
      editPosicionesInactivas: nextInactivas,
      editPosicionesNivel: upsertNivel(s.editPosicionesNivel),
    };
  };

  /**
   * Resuelve lo que quedó seleccionado en el paso 3 sin pulsar "Agregar":
   * - Posición elegida → se agrega (con su nivel), como "Agregar posición".
   * - Grupo elegido en un área → esa área queda asignada.
   * - Alta de un rol distinto de Usuario: el Área elegida se asigna aunque no haya posición
   *   (el backend guarda áreas independientes de posiciones).
   * Un Usuario regular sin posición no aparece en Evaluaciones: eso se valida aparte.
   */
  const resolvePendingStep3 = (s: Step3State): { state: Step3State; consumedPosicion: boolean } => {
    let next = s;
    let consumedPosicion = false;
    if (step3PosicionId !== '') {
      next = withPosicionAgregada(next, step3PosicionId, step3Nivel);
      consumedPosicion = true;
    }

    const form = isCreating ? next.createForm : next.editForm;
    const areasSet = new Set(form.areas);
    (form.grupos ?? []).forEach((gid) => {
      const g = grupos.find((x) => x.id === gid);
      if (g) areasSet.add(g.area);
    });
    if (isCreating && form.role !== 'USUARIO' && step3AreaId !== '') {
      areasSet.add(step3AreaId);
    }
    if (areasSet.size !== form.areas.length) {
      const newAreas = Array.from(areasSet);
      next = isCreating
        ? { ...next, createForm: { ...next.createForm, areas: newAreas } }
        : { ...next, editForm: { ...next.editForm, areas: newAreas } };
    }
    return { state: next, consumedPosicion };
  };

  const getStepErrors = (step: number, s: Step3State): ValidationErrors => {
    const form = isCreating ? s.createForm : s.editForm;
    const errors: ValidationErrors = {};

    if (step === 1) {
      // En alta el username lo genera el backend desde numero_empleado; el campo no se muestra.
      if (!isCreating && !form.username?.trim()) {
        errors.username = ['El usuario es obligatorio'];
      }
      if (!form.email?.trim()) {
        errors.email = ['El correo es obligatorio'];
      }
      if (!form.first_name?.trim()) {
        errors.first_name = ['El nombre es obligatorio'];
      }
      if (!form.last_name?.trim()) {
        errors.last_name = ['El apellido es obligatorio'];
      }
      if (isCreating) {
        if (!createForm.password) {
          errors.password = ['La contraseña es obligatoria'];
        }
        if (!createForm.password_confirm) {
          errors.password_confirm = ['Confirma la contraseña'];
        } else if (createForm.password !== createForm.password_confirm) {
          errors.password_confirm = ['Las contraseñas no coinciden'];
        }
      }
    } else if (step === 2) {
      if (!form.role) {
        errors.role = ['El rol es obligatorio'];
      }
      if (isCreating && !form.numero_empleado) {
        errors.numero_empleado = ['El número de empleado es obligatorio'];
      }
    } else if (step === 3) {
      if (isCreating && form.role === 'USUARIO' && form.posiciones.length === 0) {
        // Un usuario regular sin posición no aparece en Evaluaciones.
        if (step3AreaId !== '' || form.areas.length > 0) {
          errors.posiciones = ['Agrega al menos una posición para esta área'];
        } else {
          errors.areas = ['Selecciona al menos un área'];
        }
      } else if (!form.areas || form.areas.length === 0) {
        errors.areas = ['Selecciona al menos un área'];
      }
    }
    return errors;
  };

  const reportStepErrors = (errors: ValidationErrors): boolean => {
    if (Object.keys(errors).length > 0) {
      if (isCreating) {
        setCreateErrors(errors);
      } else {
        setEditErrors(errors);
      }
      showError('Corrige los campos del paso actual antes de continuar.');
      return false;
    }

    if (isCreating) {
      setCreateErrors({});
    } else {
      setEditErrors({});
    }
    return true;
  };

  /**
   * Valida el paso actual. En el paso 3 primero confirma la selección pendiente
   * (posición/área elegida sin pulsar "Agregar") y devuelve el estado resuelto.
   */
  const validateCurrentStep = (): Step3State | null => {
    let state = getStep3State();
    if (currentStep === 3) {
      const resolved = resolvePendingStep3(state);
      state = resolved.state;
      applyStep3State(state);
      if (resolved.consumedPosicion) {
        setStep3PosicionId('');
        setStep3Nivel('');
      }
    }
    return reportStepErrors(getStepErrors(currentStep, state)) ? state : null;
  };

  /**
   * Validación previa a guardar (alta o edición): confirma la selección pendiente del
   * paso 3 y valida los pasos 1–3. En edición no se exige área (usuarios heredados
   * sin área deben poder guardarse, p. ej. al corregir solo el apellido).
   * Si hay errores, lleva al primer paso con errores.
   */
  const validateForSave = (): Step3State | null => {
    const resolved = resolvePendingStep3(getStep3State());
    const state = resolved.state;
    applyStep3State(state);
    if (resolved.consumedPosicion) {
      setStep3PosicionId('');
      setStep3Nivel('');
    }
    const steps: Array<1 | 2 | 3> = isCreating ? [1, 2, 3] : [1, 2];
    for (const step of steps) {
      const errors = getStepErrors(step, state);
      if (Object.keys(errors).length > 0) {
        if (step !== currentStep) {
          setCurrentStep(step);
        }
        reportStepErrors(errors);
        return null;
      }
    }
    reportStepErrors({});
    return state;
  };

  const nextStep = () => {
    if (!validateCurrentStep()) {
      return;
    }
    if (currentStep < maxStep) {
      const next = (currentStep + 1) as 1 | 2 | 3 | 4;
      setCurrentStep(next);
      setMaxReachedStep((prev) => (next > prev ? next : prev));
    }
  };

  const goToStep = (step: 1 | 2 | 3 | 4) => {
    if (step === currentStep) {
      return;
    }
    if (step <= maxReachedStep) {
      setCurrentStep(step);
      return;
    }
    if (step === currentStep + 1 && validateCurrentStep()) {
      setCurrentStep(step);
      setMaxReachedStep((prev) => (step > prev ? step : prev));
    }
  };

  const prevStep = () => {
    if (currentStep > 1) {
      setCurrentStep((currentStep - 1) as 1 | 2 | 3 | 4);
    }
  };

  const closeStepModal = () => {
    const shouldReloadList = isEditing && showTechStep;

    if (createProfilePhotoPreview && createProfilePhotoPreview.startsWith('blob:')) {
      URL.revokeObjectURL(createProfilePhotoPreview);
    }
    if (editProfilePhotoPreview && editProfilePhotoPreview.startsWith('blob:')) {
      URL.revokeObjectURL(editProfilePhotoPreview);
    }

    setCreateProfilePhotoFile(null);
    setCreateProfilePhotoPreview(null);
    setEditProfilePhotoFile(null);
    setEditProfilePhotoPreview(null);
    setRemoveProfilePhoto(false);

    setIsCreating(false);
    setIsEditing(false);
    setCurrentStep(1);
    setMaxReachedStep(1);
    setSelectedUser(null);
    setStep3AreaId('');
    setStep3PosicionId('');
    setStep3Nivel('');
    setCreatePosicionesNivel([]);
    setEditPosicionesNivel([]);
    setEditPosicionesInactivas([]);
    setCreateErrors({});
    setEditErrors({});

    if (shouldReloadList) {
      void loadUsers();
    }
  };

  // Funciones para obtener datos filtrados
  const getPosicionesByArea = (areaId: number) => {
    return posiciones.filter(pos => pos.area === areaId);
  };

  const getGruposByArea = (areaId: number) => {
    return grupos.filter(grupo => grupo.area === areaId);
  };

  const loadUsers = async () => {
    const seq = ++usersLoadSeq.current;
    try {
      if (users.length === 0) setLoading(true);
      else setSearching(true);

      const params: Record<string, string | number | boolean> = { table: true };
      if (searchTerm) params.search = searchTerm;
      if (roleFilter) params.role = roleFilter;
      if (statusFilter) params.is_active = statusFilter === 'active';

      const response = await apiService.getUsers(params);
      if (seq !== usersLoadSeq.current) {
        return;
      }
      setUsers(response.results ?? []);
      setError(null);
    } catch (err) {
      if (seq !== usersLoadSeq.current) {
        return;
      }
      setError('Error al cargar usuarios');
      console.error(err);
    } finally {
      if (seq === usersLoadSeq.current) {
        setLoading(false);
        setSearching(false);
      }
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    
    setPasswordErrors({}); // Limpiar errores previos
    
    try {
      await apiService.changeUserPassword(selectedUser.id, passwordForm);
      setShowPasswordModal(false);
      setSelectedUser(null);
      resetPasswordForm();
      showSuccess('Contraseña actualizada exitosamente');
    } catch (err: any) {
      const validationErrors = handleValidationErrors(err);
      setPasswordErrors(validationErrors);
      const d = validationErrors.detail;
      const np = validationErrors.new_password;
      const npc = validationErrors.new_password_confirm;
      const errorMsg = (Array.isArray(d) ? d[0] : typeof d === 'string' ? d : null)
        || (Array.isArray(np) ? np[0] : null)
        || (Array.isArray(npc) ? npc[0] : null)
        || err.message
        || 'Error al cambiar contraseña';
      showError(typeof errorMsg === 'string' ? errorMsg : 'Error al cambiar contraseña');
    }
  };

  const handleDeleteUser = async () => {
    if (!selectedUser) return;
    
    try {
      await apiService.deleteUser(selectedUser.id);
      setShowDeleteModal(false);
      setSelectedUser(null);
      loadUsers();
      showSuccess('Usuario eliminado exitosamente');
    } catch (err: any) {
      showError(err.message || 'Error al eliminar usuario');
    }
  };

  const handleDeactivateUser = async () => {
    if (!selectedUser) return;
    
    try {
      if (selectedUser.is_active) {
        await apiService.deactivateUser(selectedUser.id);
        showSuccess('Usuario desactivado exitosamente');
      } else {
        await apiService.activateUser(selectedUser.id);
        showSuccess('Usuario activado exitosamente');
      }
      setShowDeactivateModal(false);
      setSelectedUser(null);
      loadUsers();
    } catch (err: any) {
      showError(err.message || 'Error al cambiar el estado del usuario');
    }
  };

  const openPasswordModal = (user: User) => {
    setSelectedUser(user);
    setPasswordErrors({}); // Limpiar errores previos
    resetPasswordForm();
    setShowPasswordModal(true);
  };

  const openDeleteModal = (user: User) => {
    setSelectedUser(user);
    setShowDeleteModal(true);
  };

  const openDeactivateModal = (user: User) => {
    setSelectedUser(user);
    setShowDeactivateModal(true);
  };

  const handleDownloadTemplate = async () => {
    try {
      const blob = await apiService.downloadUserTemplate();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'plantilla_carga_masiva_usuarios.xlsx';
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      showSuccess('Plantilla descargada exitosamente');
    } catch (err: any) {
      showError(err.message || 'Error al descargar la plantilla');
    }
  };

  const parseExcelFile = async (file: File): Promise<void> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = new Uint8Array(e.target?.result as ArrayBuffer);
          const workbook = XLSX.read(data, { type: 'array' });
          const sheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[sheetName];
          const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' }) as any[][];
          
          if (jsonData.length < 2) {
            reject(new Error('El archivo Excel está vacío o no tiene datos'));
            return;
          }
          
          // Leer encabezados (primera fila)
          const headers = jsonData[0].map((h: any) => String(h || '').trim());
          
          // Mapeo de columnas
          const columnMap: Record<string, number> = {};
          const expectedHeaders = [
            'Email *', 'Nombre *', 'Apellido *', 'Número de Empleado *',
            'Rol', 'Área', 'Posición', 'Grupo', 'Fecha de Ingreso', 'Nivel', 'Activo', 'Nombre de Imagen'
          ];
          
          headers.forEach((header, idx) => {
            if (expectedHeaders.includes(header)) {
              columnMap[header] = idx;
            }
          });
          
          // Validar columnas requeridas
          const requiredHeaders = ['Nombre *', 'Apellido *', 'Número de Empleado *'];
          const missingHeaders = requiredHeaders.filter(h => !columnMap[h]);
          if (missingHeaders.length > 0) {
            reject(new Error(`Faltan columnas requeridas: ${missingHeaders.join(', ')}`));
            return;
          }
          
          // Procesar filas (empezar desde la fila 2, saltar la 3 que son instrucciones)
          const parsedData: typeof previewData = [];
          
          for (let rowNum = 1; rowNum < jsonData.length; rowNum++) {
            const row = jsonData[rowNum];
            
            // Saltar filas vacías
            if (!row.some(cell => cell)) continue;
            
            // Leer valores
            const email = String(row[columnMap['Email *']] || '').trim();
            const first_name = String(row[columnMap['Nombre *']] || '').trim();
            const last_name = String(row[columnMap['Apellido *']] || '').trim();
            const numero_empleado = String(row[columnMap['Número de Empleado *']] || '').trim();
            const role = String(row[columnMap['Rol']] || '').trim().toUpperCase();
            const area = String(row[columnMap['Área']] || '').trim();
            const posicion = String(row[columnMap['Posición']] || '').trim();
            const grupo = String(row[columnMap['Grupo']] || '').trim();
            const fecha_ingreso = String(row[columnMap['Fecha de Ingreso']] || '').trim();
            const nivel = String(row[columnMap['Nivel']] || '').trim();
            const activo = String(row[columnMap['Activo']] || '').trim();
            const imagen_nombre = String(row[columnMap['Nombre de Imagen']] || '').trim();
            
            // Validar y generar email si falta
            let finalEmail = email;
            if (!finalEmail && numero_empleado) {
              finalEmail = `${numero_empleado}@averydennison.com`;
            }
            
            // Validar datos
            const errors: string[] = [];
            if (!first_name) errors.push('Falta el nombre');
            if (!last_name) errors.push('Falta el apellido');
            if (!numero_empleado) errors.push('Falta el número de empleado');
            
            // Verificar si el usuario ya existe (esto se hará en el backend, pero podemos marcarlo)
            const isIgnored = false; // Se determinará en el backend
            
            parsedData.push({
              row: rowNum + 1,
              email: finalEmail,
              first_name,
              last_name,
              numero_empleado,
              role: role || 'USUARIO',
              area,
              posicion,
              grupo,
              fecha_ingreso,
              nivel,
              activo: activo || 'Sí',
              imagen_nombre,
              errors,
              isIgnored
            });
          }
          
          // Ordenar: errores primero
          parsedData.sort((a, b) => {
            if (a.errors.length > 0 && b.errors.length === 0) return -1;
            if (a.errors.length === 0 && b.errors.length > 0) return 1;
            return a.row - b.row;
          });
          
          setPreviewData(parsedData);
          resolve();
        } catch (error: any) {
          reject(new Error(`Error al leer el archivo Excel: ${error.message}`));
        }
      };
      reader.onerror = () => reject(new Error('Error al leer el archivo'));
      reader.readAsArrayBuffer(file);
    });
  };

  const handleBulkUploadFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (file) {
      if (!file.name.endsWith('.xlsx') && !file.name.endsWith('.xls')) {
        showError('El archivo debe ser un Excel (.xlsx o .xls)');
        e.target.value = '';
        return;
      }
      setBulkUploadFile(file);
    }
  };

  const handleBulkUploadZipFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (file) {
      if (!file.name.endsWith('.zip')) {
        showError('El archivo debe ser un ZIP (.zip)');
        e.target.value = '';
        return;
      }
      setBulkUploadZipFile(file);
    }
  };

  const handlePreviewBulkUpload = async () => {
    if (!bulkUploadFile) {
      showError('Por favor selecciona un archivo Excel');
      return;
    }
    
    // Parsear y mostrar previsualización
    try {
      setBulkUploadLoading(true);
      await parseExcelFile(bulkUploadFile);
      setShowBulkUploadModal(false);
      setShowPreviewModal(true);
    } catch (error: any) {
      showError(error.message || 'Error al procesar el archivo Excel');
    } finally {
      setBulkUploadLoading(false);
    }
  };

  const handleVerEvaluaciones = async (item: typeof previewData[0], index: number) => {
    if (!item.area || !item.posicion || !item.nivel) {
      showError('Debe especificar Área, Posición y Nivel para ver las evaluaciones');
      return;
    }

    const nivelNum = parseInt(item.nivel);
    if (isNaN(nivelNum) || nivelNum < 1 || nivelNum > 4) {
      showError('El nivel debe ser un número entre 1 y 4');
      return;
    }

    setLoadingEvaluaciones(true);
    setShowEvaluacionesModal(true);
    setUsuarioEvaluacionesInfo({
      nombre: `${item.first_name} ${item.last_name}`,
      area: item.area,
      posicion: item.posicion,
      nivel: nivelNum
    });

    try {
      // Buscar el área
      const areasData = await apiService.getAreas({ is_active: true });
      const area = areasData.find(a => a.name.toLowerCase() === item.area.toLowerCase());
      
      if (!area) {
        setEvaluacionesNivel([]);
        setLoadingEvaluaciones(false);
        return;
      }

      // Buscar la posición dentro del área
      const posicionesData = await apiService.getPosiciones({ is_active: true });
      const posicion = posicionesData.find(
        p => p.area === area.id && p.name.toLowerCase() === item.posicion.toLowerCase()
      );

      if (!posicion) {
        setEvaluacionesNivel([]);
        setLoadingEvaluaciones(false);
        return;
      }

      // Obtener los niveles de la posición
      const nivelesData = await apiService.getNivelesPosicion({ posicion_id: posicion.id });
      const niveles = nivelesData.results.filter(n => n.nivel <= nivelNum && n.is_active);

      // Obtener evaluaciones para cada nivel
      const evaluacionesPorNivel: Array<{ nivel: number; evaluaciones: Evaluacion[] }> = [];
      
      for (const nivel of niveles) {
        try {
          const evalData = await apiService.getEvaluaciones({
            nivel_posicion_id: nivel.id,
            area_id: area.id,
            posicion_id: posicion.id,
            es_plantilla: false
          });
          
          evaluacionesPorNivel.push({
            nivel: nivel.nivel,
            evaluaciones: evalData || []
          });
        } catch (err) {
          console.error(`Error al cargar evaluaciones para nivel ${nivel.nivel}:`, err);
          evaluacionesPorNivel.push({
            nivel: nivel.nivel,
            evaluaciones: []
          });
        }
      }

      setEvaluacionesNivel(evaluacionesPorNivel);
    } catch (error: any) {
      showError(`Error al cargar evaluaciones: ${error.message}`);
      setEvaluacionesNivel([]);
    } finally {
      setLoadingEvaluaciones(false);
    }
  };

  const handleConfirmBulkUpload = async () => {
    if (!bulkUploadFile) {
      showError('Por favor selecciona un archivo');
      return;
    }

    // Validar que no haya errores
    const hasErrors = previewData.some((item: typeof previewData[0]) => item.errors.length > 0);
    if (hasErrors) {
      showError('Por favor corrige todos los errores antes de continuar');
      return;
    }

    setBulkUploadLoading(true);
    try {
      const result = await apiService.bulkUploadUsers(bulkUploadFile, bulkUploadZipFile || undefined);
      
      // Guardar el resultado para mostrarlo en el modal
      setBulkUploadResult({
        summary: result.summary,
        errors: result.errors,
        created_areas: result.created_areas,
        created_posiciones: result.created_posiciones,
        created_grupos: result.created_grupos,
        images_not_found: result.images_not_found || []
      });
      
      // Cerrar el modal de previsualización
      setShowPreviewModal(false);
      setBulkUploadFile(null);
      setBulkUploadZipFile(null);
      setPreviewData([]);
      
      // Mostrar mensaje de éxito si hay usuarios creados
      if (result.summary.total_created > 0) {
        let successMessage = `✓ Usuarios creados: ${result.summary.total_created}`;
        if (result.created_areas.length > 0) {
          successMessage += `\nÁreas creadas: ${result.created_areas.join(', ')}`;
        }
        if (result.created_posiciones.length > 0) {
          successMessage += `\nPosiciones creadas: ${result.created_posiciones.join(', ')}`;
        }
        if (result.created_grupos.length > 0) {
          successMessage += `\nGrupos creados: ${result.created_grupos.join(', ')}`;
        }
        if (result.summary.images_assigned > 0) {
          successMessage += `\n✓ Imágenes asignadas: ${result.summary.images_assigned}`;
        }
        showSuccess(successMessage);
      }
      
      // Mostrar modal de errores si hay errores
      if (result.summary.total_errors > 0) {
        setShowErrorsModal(true);
      }
      
      loadUsers();
      loadAreas();
      loadPosiciones();
      loadGrupos();
    } catch (err: any) {
      showError(err.message || 'Error al procesar el archivo');
    } finally {
      setBulkUploadLoading(false);
    }
  };

  const resetCreateForm = () => {
    setCreateForm({
      username: '',
      email: '',
      first_name: '',
      last_name: '',
      password: '',
      password_confirm: '',
      role: 'USUARIO',
      areas: [],
      posiciones: [],
      grupo: null,
      grupos: [],
      numero_empleado: null,
      fecha_ingreso: null,
      is_active: true
    });
    setShowPassword(false);
    setShowPasswordConfirm(false);
    setStep3Nivel('');
    setCreatePosicionesNivel([]);
    clearCreateProfilePhoto();
  };

  // Función para abrir modal de detalles del usuario
  const openUserDetailModal = (user: User) => {
    setSelectedUser(user);
    setShowUserDetailModal(true);
  };

  const handleAreaChange = (areaId: number, checked: boolean, formType: 'create' | 'edit') => {
    if (formType === 'create') {
      const newAreas = checked 
        ? [...createForm.areas, areaId]
        : createForm.areas.filter(id => id !== areaId);
      setCreateForm({...createForm, areas: newAreas});
    } else {
      const newAreas = checked 
        ? [...editForm.areas, areaId]
        : editForm.areas.filter(id => id !== areaId);
      setEditForm({...editForm, areas: newAreas});
    }
  };

  const resetPasswordForm = () => {
    setPasswordForm({
      new_password: '',
      new_password_confirm: ''
    });
    setShowPasswordChangeNew(false);
    setShowPasswordChangeConfirm(false);
  };

  const handleFillDefaultPassword = async () => {
    try {
      const response = await apiService.getDefaultPassword();
      setCreateForm({
        ...createForm,
        password: response.default_password,
        password_confirm: response.default_password
      });
      showSuccess('Contraseña por defecto aplicada');
    } catch (error: any) {
      console.error('Error al obtener contraseña por defecto:', error);
      showError('Error al obtener la contraseña por defecto');
    }
  };

  const getRoleBadgeClass = (role: string) => {
    switch (role) {
      case 'ADMIN':
        return 'badge-admin';
      case 'ENTRENADOR':
        return 'badge-entrenador';
      case 'SUPERVISOR':
        return 'badge-supervisor';
      case 'VISOR':
        return 'badge-visor';
      default:
        return 'badge-usuario';
    }
  };

  const gruposById = useMemo(() => {
    const map = new Map<number, string>();
    grupos.forEach((g) => map.set(g.id, g.name));
    return map;
  }, [grupos]);

  /** Chips compactos: activas primero, inactivas atenuadas.
   *  En tabla limita a 2 + “+N”; en detalle pasa maxVisible alto para ver todas. */
  const renderPosicionChips = (user: User, maxVisible = 2) => {
    const items = user.posiciones?.length
      ? [...user.posiciones].sort((a, b) => {
          const aActive = a.is_active !== false ? 0 : 1;
          const bActive = b.is_active !== false ? 0 : 1;
          if (aActive !== bActive) return aActive - bActive;
          if (a.es_principal !== b.es_principal) return a.es_principal ? -1 : 1;
          return (a.posicion_name || '').localeCompare(b.posicion_name || '');
        })
      : user.posicion_name
        ? [
            {
              id: 0,
              posicion_id: user.posicion ?? 0,
              posicion_name: user.posicion_name,
              es_principal: true,
              is_active: true,
            },
          ]
        : [];

    if (items.length === 0) {
      return <span className="no-areas">Sin posición</span>;
    }

    const visible = items.slice(0, maxVisible);
    const rest = items.slice(maxVisible);
    const restTitle = rest
      .map((p) =>
        p.is_active === false
          ? `${p.posicion_name} (historial)`
          : p.posicion_name,
      )
      .join('\n');

    return (
      <div
        className={`posiciones-chips${maxVisible >= items.length ? ' posiciones-chips--all' : ''}`}
        title={items.map((p) => p.posicion_name).join(', ')}
      >
        {visible.map((p) => (
          <span
            key={`${p.posicion_id}-${p.id}`}
            className={
              p.is_active === false
                ? 'posicion-chip posicion-chip--inactive'
                : 'posicion-chip'
            }
            title={
              p.is_active === false
                ? `${p.posicion_name} (historial / inactiva)`
                : p.es_principal
                  ? `${p.posicion_name} (principal)`
                  : p.posicion_name
            }
          >
            {p.posicion_name}
            {p.is_active === false ? (
              <span className="posicion-chip__mark" aria-hidden>
                H
              </span>
            ) : null}
          </span>
        ))}
        {rest.length > 0 && (
          <span
            className="posicion-chip posicion-chip--more"
            title={restTitle}
          >
            +{rest.length}
          </span>
        )}
      </div>
    );
  };

  const getUserGrupoName = (user: User): string => {
    if (user.grupos?.length) {
      return user.grupos.map((g) => `${g.grupo_name} (${g.area_name})`).join(', ');
    }
    if (!user.grupo) {
      return 'Sin grupo';
    }
    return gruposById.get(user.grupo) ?? 'Sin grupo';
  };

  const filteredUsersList = useMemo(() => {
    let filtered = users;

    // Filtrar por término de búsqueda
    const term = searchTerm.trim().toLowerCase();
    if (term) {
      filtered = filtered.filter((user) => {
        const hayNumeroEmpleado = user.numero_empleado ? `#${user.numero_empleado}` : '';
        const posicionesTexto = (user.posiciones || [])
          .map((p) => p.posicion_name)
          .join(' ')
          .toLowerCase();
        const posicionNombre = (
          user.posicion_name
          || user.posiciones?.[0]?.posicion_name
          || ''
        ).toLowerCase();
        const areasTexto = (user.areas_list || []).join(' ').toLowerCase();

        return (
          user.full_name.toLowerCase().includes(term) ||
          user.username.toLowerCase().includes(term) ||
          (user.email || '').toLowerCase().includes(term) ||
          user.role_display.toLowerCase().includes(term) ||
          hayNumeroEmpleado.toLowerCase().includes(term) ||
          posicionNombre.includes(term) ||
          posicionesTexto.includes(term) ||
          areasTexto.includes(term)
        );
      });
    }

    // Filtrar por rol
    if (roleFilter) {
      filtered = filtered.filter((user) => user.role === roleFilter);
    }

    // Filtrar por estado
    if (statusFilter) {
      const isActive = statusFilter === 'active';
      filtered = filtered.filter((user) => user.is_active === isActive);
    }

    // Filtrar por área
    if (areaFilter) {
      filtered = filtered.filter((user) => 
        user.areas && user.areas.includes(Number(areaFilter))
      );
    }

    // Filtrar por grupo (cualquier área)
    if (grupoFilter) {
      const gid = Number(grupoFilter);
      filtered = filtered.filter((user) => {
        if (user.grupos?.some((g) => g.grupo_id === gid)) return true;
        return user.grupo === gid;
      });
    }

    // Orden numérico por número de empleado (no lexicográfico).
    return [...filtered].sort((a, b) => {
      const rawA = a.numero_empleado?.trim() ?? '';
      const rawB = b.numero_empleado?.trim() ?? '';
      const na = Number(rawA);
      const nb = Number(rawB);
      const aOk = rawA !== '' && Number.isFinite(na);
      const bOk = rawB !== '' && Number.isFinite(nb);
      if (aOk && bOk) {
        return na - nb;
      }
      if (aOk) {
        return -1;
      }
      if (bOk) {
        return 1;
      }
      return rawA.localeCompare(rawB, 'es');
    });
  }, [users, searchTerm, roleFilter, statusFilter, areaFilter, grupoFilter]);

  const FieldError: React.FC<{ errors: string[] | undefined }> = ({ errors }) => {
    if (!errors || errors.length === 0) return null;
    
    return (
      <div className="field-error">
        {errors.map((error, index) => (
          <span key={index} className="error-text">
            {error}
          </span>
        ))}
      </div>
    );
  };

  const renderGlobalErrors = (errors: ValidationErrors | undefined, details?: string | string[]) => {
    const nonFieldErrors = errors?.non_field_errors || errors?.__all__ || [];
    const detailArray = Array.isArray(details) ? details : details ? [details] : [];
    const messages = [...nonFieldErrors, ...detailArray];

    if (messages.length === 0) {
      return null;
    }

    return (
      <div className="step-modal__global-error">
        {messages.map((message, index) => (
          <span key={index}>{message}</span>
        ))}
      </div>
    );
  };

  const getStepForErrors = (errors: ValidationErrors | undefined): number => {
    if (!errors) {
      return currentStep;
    }

    const step1Fields = new Set([
      'username',
      'email',
      'first_name',
      'last_name',
      'password',
      'password_confirm',
      'profile_photo',
    ]);
    const step2Fields = new Set([
      'role',
      'numero_empleado',
      'fecha_ingreso',
      'is_active',
    ]);
    const step3Fields = new Set([
      'areas',
      'posiciones',
      'posiciones_nivel',
      'grupo',
    ]);

    const fieldKeys = Object.keys(errors).filter(
      (key) => !['detail', 'non_field_errors', '__all__'].includes(key)
    );

    for (const key of fieldKeys) {
      if (step1Fields.has(key)) {
        return 1;
      }
    }

    for (const key of fieldKeys) {
      if (step2Fields.has(key)) {
        return 2;
      }
    }

    for (const key of fieldKeys) {
      if (step3Fields.has(key)) {
        return 3;
      }
    }

    if (errors.non_field_errors || errors.__all__ || errors.detail) {
      return 1;
    }

    return currentStep;
  };

  // Funciones de renderizado para cada paso
  const renderStep1 = () => {
    const form = isCreating ? createForm : editForm;
    const errors = isCreating ? createErrors : editErrors;
    const photoPreview = isCreating ? createProfilePhotoPreview : editProfilePhotoPreview;

    return (
      <div className="step-content">
        <h3>Datos Generales</h3>

        <div className="step-photo-block">
          <div className="step-photo-preview">
            {photoPreview ? (
              <img src={photoPreview} alt="Foto de perfil" />
            ) : (
              <div className="photo-placeholder">
                <FaUser />
              </div>
            )}
          </div>
          <div className="step-photo-actions">
            <label className="btn-upload full">
              <input
                type="file"
                accept="image/jpeg,image/png"
                onChange={isCreating ? handleCreatePhotoChange : handleEditPhotoChange}
              />
              {photoPreview ? 'Cambiar foto' : 'Agregar foto'}
            </label>
            {photoPreview && (
              <button
                type="button"
                className="btn-link"
                onClick={isCreating ? clearCreateProfilePhoto : clearEditProfilePhotoSelection}
              >
                Quitar foto
              </button>
            )}
            {!isCreating && selectedUser?.profile_photo && !removeProfilePhoto && (
              <button type="button" className="btn-link" onClick={handleRemoveCurrentProfilePhoto}>
                Eliminar foto actual
              </button>
            )}
            {!isCreating && removeProfilePhoto && (
              <button
                type="button"
                className="btn-link"
                onClick={() => {
                  setRemoveProfilePhoto(false);
                  setEditProfilePhotoPreview(selectedUser?.profile_photo ? getMediaUrl(selectedUser.profile_photo) : null);
                }}
              >
                Restaurar foto
              </button>
            )}
            {!isCreating && removeProfilePhoto && (
              <p className="photo-remove-note">Se eliminará la foto actual al guardar.</p>
            )}
            <FieldError errors={errors.profile_photo} />
          </div>
        </div>

        <div className="form-grid">
          {!isCreating && (
            <div className="form-group">
              <label>Nombre de Usuario</label>
              <input
                type="text"
                value={form.username}
                onChange={(e) => {
                  setEditForm({...editForm, username: e.target.value});
                }}
                className={errors.username ? 'error' : ''}
                placeholder="Nombre para iniciar sesión"
              />
              {errors.username && <div className="error-message">{errors.username[0]}</div>}
            </div>
          )}

          <div className="form-group">
            <label>Email *</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => {
                if (isCreating) {
                  setCreateForm({...createForm, email: e.target.value});
                } else {
                  setEditForm({...editForm, email: e.target.value});
                }
              }}
              className={errors.email ? 'error' : ''}
            />
            {errors.email && <div className="error-message">{errors.email[0]}</div>}
          </div>

          <div className="form-group">
            <label>Nombre *</label>
            <input
              type="text"
              value={form.first_name}
              onChange={(e) => {
                if (isCreating) {
                  setCreateForm({...createForm, first_name: e.target.value});
                } else {
                  setEditForm({...editForm, first_name: e.target.value});
                }
              }}
              className={errors.first_name ? 'error' : ''}
            />
            {errors.first_name && <div className="error-message">{errors.first_name[0]}</div>}
          </div>

          <div className="form-group">
            <label>Apellido *</label>
            <input
              type="text"
              value={form.last_name}
              onChange={(e) => {
                if (isCreating) {
                  setCreateForm({...createForm, last_name: e.target.value});
                } else {
                  setEditForm({...editForm, last_name: e.target.value});
                }
              }}
              className={errors.last_name ? 'error' : ''}
            />
            {errors.last_name && <div className="error-message">{errors.last_name[0]}</div>}
          </div>

          {isCreating && (
            <>
              <div className="form-group">
                <div className="password-field-header">
                  <label>Contraseña *</label>
                  <button
                    type="button"
                    className="btn-default-password"
                    onClick={handleFillDefaultPassword}
                    title="Usar contraseña por defecto"
                  >
                    <FaKey /> Usar contraseña por defecto
                  </button>
                </div>
                <div className="password-input-wrapper">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={createForm.password}
                    onChange={(e) => setCreateForm({...createForm, password: e.target.value})}
                    className={errors.password ? 'error' : ''}
                  />
                  <button
                    type="button"
                    className="btn-toggle-password"
                    onClick={() => setShowPassword(!showPassword)}
                    title={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  >
                    {showPassword ? <FaEyeSlash /> : <FaEye />}
                  </button>
                </div>
                {errors.password && <div className="error-message">{errors.password[0]}</div>}
              </div>

              <div className="form-group">
                <label>Confirmar Contraseña *</label>
                <div className="password-input-wrapper">
                  <input
                    type={showPasswordConfirm ? 'text' : 'password'}
                    value={createForm.password_confirm}
                    onChange={(e) => setCreateForm({...createForm, password_confirm: e.target.value})}
                    className={errors.password_confirm ? 'error' : ''}
                  />
                  <button
                    type="button"
                    className="btn-toggle-password"
                    onClick={() => setShowPasswordConfirm(!showPasswordConfirm)}
                    title={showPasswordConfirm ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  >
                    {showPasswordConfirm ? <FaEyeSlash /> : <FaEye />}
                  </button>
                </div>
                {errors.password_confirm && <div className="error-message">{errors.password_confirm[0]}</div>}
              </div>
            </>
          )}
        </div>
      </div>
    );
  };

  const renderStep2 = () => {
    const form = isCreating ? createForm : editForm;
    const errors = isCreating ? createErrors : editErrors;

    return (
      <div className="step-content">
        <h3>Rol y Fechas</h3>
        <div className="form-grid">
          <div className="form-group">
            <label>Rol *</label>
            <select
              value={form.role}
              onChange={(e) => {
                if (isCreating) {
                  setCreateForm({...createForm, role: e.target.value});
                } else {
                  setEditForm({...editForm, role: e.target.value});
                }
              }}
              className={errors.role ? 'error' : ''}
            >
              <option value="USUARIO">Usuario Regular</option>
              <option value="ENTRENADOR">Entrenador</option>
              <option value="SUPERVISOR">Supervisor</option>
              <option value="ADMIN">Administrador</option>
              <option value="VISOR">Solo lectura</option>
            </select>
            {errors.role && <div className="error-message">{errors.role[0]}</div>}
          </div>

          <div className="form-group">
            <label>Número de Empleado {isCreating ? '*' : ''}</label>
            <input
              type="text"
              value={form.numero_empleado || ''}
              onChange={(e) => {
                if (isCreating) {
                  setCreateForm({...createForm, numero_empleado: e.target.value || null});
                } else {
                  setEditForm({...editForm, numero_empleado: e.target.value || null});
                }
              }}
              className={errors.numero_empleado ? 'error' : ''}
              required={isCreating}
            />
            {errors.numero_empleado && <div className="error-message">{errors.numero_empleado[0]}</div>}
            {isCreating && (
              <div className="field-helper">
                Este número se usará como nombre de usuario para iniciar sesión
              </div>
            )}
          </div>

          <div className="form-group">
            <label>Fecha de Ingreso</label>
            <input
              type="date"
              value={form.fecha_ingreso || ''}
              onChange={(e) => {
                if (isCreating) {
                  setCreateForm({...createForm, fecha_ingreso: e.target.value || null});
                } else {
                  setEditForm({...editForm, fecha_ingreso: e.target.value || null});
                }
              }}
              className={errors.fecha_ingreso ? 'error' : ''}
            />
            {errors.fecha_ingreso && <div className="error-message">{errors.fecha_ingreso[0]}</div>}
          </div>

          <div className="form-group">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => {
                  if (isCreating) {
                    setCreateForm({...createForm, is_active: e.target.checked});
                  } else {
                    setEditForm({...editForm, is_active: e.target.checked});
                  }
                }}
              />
              Usuario activo
            </label>
          </div>
        </div>
      </div>
    );
  };

  const handleAddPosicion = () => {
    if (step3PosicionId === '' || step3PosicionId === null) return;
    const current = getStep3State();
    const next = withPosicionAgregada(current, step3PosicionId, step3Nivel);
    if (next === current) return;
    applyStep3State(next);
    setStep3PosicionId('');
    setStep3Nivel('');
  };

  /** Quitar: elimina el vínculo (no borra EvaluacionUsuario). */
  const handleRemovePosicion = (posicionId: number) => {
    if (isCreating) {
      setCreateForm({ ...createForm, posiciones: createForm.posiciones.filter((id) => id !== posicionId) });
      setCreatePosicionesNivel((prev) => prev.filter((x) => x.posicion !== posicionId));
    } else {
      const nextActivas = editForm.posiciones.filter((id) => id !== posicionId);
      const nextInactivas = editPosicionesInactivas.filter((id) => id !== posicionId);
      setEditPosicionesInactivas(nextInactivas);
      setEditForm({
        ...editForm,
        posiciones: nextActivas,
        posiciones_inactivas: nextInactivas,
      });
      setEditPosicionesNivel((prev) => prev.filter((x) => x.posicion !== posicionId));
    }
  };

  /** Desactivar: queda en historial; no cuenta en evaluaciones/reportes. */
  const handleDeactivatePosicion = (posicionId: number) => {
    if (isCreating) {
      handleRemovePosicion(posicionId);
      return;
    }
    if (editPosicionesInactivas.includes(posicionId)) return;
    const nextActivas = editForm.posiciones.filter((id) => id !== posicionId);
    const nextInactivas = [...editPosicionesInactivas, posicionId];
    setEditPosicionesInactivas(nextInactivas);
    setEditForm({
      ...editForm,
      posiciones: nextActivas,
      posiciones_inactivas: nextInactivas,
    });
    setEditPosicionesNivel((prev) => prev.filter((x) => x.posicion !== posicionId));
  };

  /** Reactivar: vuelve a operativa. */
  const handleReactivatePosicion = (posicionId: number) => {
    if (isCreating) return;
    if (editForm.posiciones.includes(posicionId)) return;
    const pos = posiciones.find((p) => p.id === posicionId);
    const nextActivas = [...editForm.posiciones, posicionId];
    const nextInactivas = editPosicionesInactivas.filter((id) => id !== posicionId);
    const newAreas =
      pos && !editForm.areas.includes(pos.area) ? [...editForm.areas, pos.area] : editForm.areas;
    setEditPosicionesInactivas(nextInactivas);
    setEditForm({
      ...editForm,
      posiciones: nextActivas,
      posiciones_inactivas: nextInactivas,
      areas: newAreas,
    });
  };

  /** Supervisores: añadir área al usuario sin grupo ni posición. */
  const handleAddSupervisorArea = () => {
    const form = isCreating ? createForm : editForm;
    if (form.role !== 'SUPERVISOR') return;
    const aidRaw = step3AreaId !== '' ? step3AreaId : form.areas[0];
    if (aidRaw === undefined) return;
    const aid = aidRaw;
    if (form.areas.includes(aid)) return;
    const nuevo = [...form.areas, aid];
    if (isCreating) {
      setCreateForm({ ...createForm, areas: nuevo });
    } else {
      setEditForm({ ...editForm, areas: nuevo });
    }
  };

  /** Quitar área del usuario; las posiciones de esa área pasan a historial (inactivas). */
  const handleRemoveAreaAssignment = (areaIdToRemove: number) => {
    const form = isCreating ? createForm : editForm;
    const posIdsInArea = new Set(
      posiciones.filter((p) => p.area === areaIdToRemove).map((p) => p.id)
    );
    const nextGrupos = conGrupoEnArea(
      form.grupos ?? [],
      areaIdToRemove,
      null,
      grupos,
    );

    const nextAreas = form.areas.filter((id) => id !== areaIdToRemove);
    const nextPosiciones = form.posiciones.filter((pid) => !posIdsInArea.has(pid));

    if (isCreating) {
      setCreateForm({
        ...createForm,
        areas: nextAreas,
        posiciones: nextPosiciones,
        grupos: nextGrupos,
        grupo: nextGrupos[0] ?? null,
      });
      setCreatePosicionesNivel((prev) => prev.filter((x) => !posIdsInArea.has(x.posicion)));
    } else {
      const fromActivas = form.posiciones.filter((pid) => posIdsInArea.has(pid));
      const mergedInactivas = Array.from(
        new Set([...editPosicionesInactivas, ...fromActivas]),
      );
      setEditPosicionesInactivas(mergedInactivas);
      setEditForm({
        ...editForm,
        areas: nextAreas,
        posiciones: nextPosiciones,
        posiciones_inactivas: mergedInactivas,
        grupos: nextGrupos,
        grupo: nextGrupos[0] ?? null,
      });
      setEditPosicionesNivel((prev) => prev.filter((x) => !posIdsInArea.has(x.posicion)));
    }
  };

  const renderStep3 = () => {
    const form = isCreating ? createForm : editForm;
    const errors = isCreating ? createErrors : editErrors;
    const posicionesNivelPaso = isCreating ? createPosicionesNivel : editPosicionesNivel;
    const esSupervisor = form.role === 'SUPERVISOR';
    const areaId = (step3AreaId !== '' ? step3AreaId : form.areas[0]) || null;
    const posicionesEnArea = areaId ? getPosicionesByArea(areaId) : [];
    const gruposEnArea = areaId ? getGruposByArea(areaId) : [];

    const areaYaAsignada = areaId !== null && form.areas.includes(areaId);

    return (
      <div className="step-content">
        <h3>Área, Grupo y Posiciones</h3>
        {esSupervisor && (
          <p className="form-hint" style={{ marginBottom: '1rem', color: '#444', lineHeight: 1.45 }}>
            Como supervisor puedes usar &quot;Agregar área&quot; para asignar solo el área, sin grupo ni posición.
            También puedes agregar posiciones si lo necesitas.
          </p>
        )}
        <div className="form-grid">
          <div className="form-group">
            <label>Área *</label>
            <select
              value={areaId || ''}
              onChange={(e) => {
                const id = e.target.value ? parseInt(e.target.value) : '';
                setStep3AreaId(id);
                setStep3PosicionId('');
              }}
              className={errors.areas ? 'error' : ''}
            >
              <option value="">Seleccionar área</option>
              {areas.map((area) => (
                <option key={area.id} value={area.id}>{area.name}</option>
              ))}
            </select>
            {errors.areas && <div className="error-message">{errors.areas[0]}</div>}
          </div>

          {areaId && (
            <>
              <div className="form-group">
                <label>Grupo (de esta área)</label>
                <select
                  value={grupoIdEnArea(form.grupos ?? [], areaId, grupos) ?? ''}
                  onChange={(e) => {
                    const nextId = e.target.value ? parseInt(e.target.value) : null;
                    const nextGrupos = conGrupoEnArea(
                      form.grupos ?? [],
                      areaId,
                      nextId,
                      grupos,
                    );
                    if (isCreating) {
                      setCreateForm({
                        ...createForm,
                        grupos: nextGrupos,
                        grupo: nextGrupos[0] ?? null,
                      });
                    } else {
                      setEditForm({
                        ...editForm,
                        grupos: nextGrupos,
                        grupo: nextGrupos[0] ?? null,
                      });
                    }
                  }}
                >
                  <option value="">Sin grupo en esta área</option>
                  {gruposEnArea.map((grupo) => (
                    <option key={grupo.id} value={grupo.id}>{grupo.name}</option>
                  ))}
                </select>
                <small className="form-hint" style={{ display: 'block', marginTop: '0.35rem', color: '#666' }}>
                  Un grupo por área (como en las matrices Excel).
                </small>
              </div>

              <div className="form-group">
                <label>Posición</label>
                <select
                  value={step3PosicionId}
                  onChange={(e) => setStep3PosicionId(e.target.value ? parseInt(e.target.value) : '')}
                  className={errors.posiciones && form.posiciones.length === 0 ? 'error' : ''}
                >
                  <option value="">Seleccionar posición</option>
                  {posicionesEnArea.map((pos) => (
                    <option key={pos.id} value={pos.id}>{pos.name}</option>
                  ))}
                </select>
                {errors.posiciones && form.posiciones.length === 0 && (
                  <div className="error-message">{errors.posiciones[0]}</div>
                )}
              </div>

              <div className="form-group">
                <label>Nivel (opcional)</label>
                <select
                  value={step3Nivel === '' ? '' : step3Nivel}
                  onChange={(e) => {
                    const v = e.target.value;
                    setStep3Nivel(v === '' ? '' : parseInt(v, 10));
                  }}
                  title={
                    isCreating
                      ? 'Si eliges un nivel, al crear el usuario se completarán las evaluaciones de esa posición hasta ese nivel (igual que en carga masiva).'
                      : 'Si eliges un nivel, al guardar el usuario se completarán las evaluaciones de esa posición hasta ese nivel (igual que en carga masiva).'
                  }
                >
                  <option value="">Sin completar evaluaciones</option>
                  <option value={1}>Nivel 1</option>
                  <option value={2}>Nivel 2</option>
                  <option value={3}>Nivel 3</option>
                  <option value={4}>Nivel 4</option>
                </select>
                <small className="form-hint" style={{ display: 'block', marginTop: '0.35rem', color: '#666' }}>
                  Misma lógica que la columna &quot;Nivel&quot; en carga masiva: completa evaluaciones del 1 al nivel elegido.
                </small>
              </div>

              <div className="form-group form-group--button">
                <label>&nbsp;</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  {esSupervisor && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={handleAddSupervisorArea}
                      disabled={areaYaAsignada}
                      title={
                        areaYaAsignada
                          ? 'Esta área ya está asignada'
                          : 'Asignar solo esta área al usuario'
                      }
                    >
                      Agregar área
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={handleAddPosicion}
                    disabled={
                      step3PosicionId === '' ||
                      form.posiciones.includes(step3PosicionId as number)
                    }
                    title={
                      !isCreating &&
                      editPosicionesInactivas.includes(step3PosicionId as number)
                        ? 'Esta posición está en historial: al agregar se reactivará'
                        : undefined
                    }
                  >
                    Agregar posición
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {form.areas.length > 0 && (
          <div className="form-group" style={{ marginTop: '1rem' }}>
            <label>Áreas asignadas</label>
            <ul className="posiciones-list">
              {form.areas.map((aid) => {
                const aname = areas.find((a) => a.id === aid)?.name || `ID ${aid}`;
                return (
                  <li key={aid} className="posiciones-list__item">
                    <span>{aname}</span>
                    <button
                      type="button"
                      className="posiciones-list__remove"
                      onClick={() => handleRemoveAreaAssignment(aid)}
                      title="Quitar área"
                    >
                      Quitar
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {(form.grupos ?? []).length > 0 && (
          <div className="form-group" style={{ marginTop: '1rem' }}>
            <label>Grupos asignados (por área)</label>
            <ul className="posiciones-list">
              {(form.grupos ?? []).map((gid) => {
                const g = grupos.find((x) => x.id === gid);
                const aname = g ? areas.find((a) => a.id === g.area)?.name : '';
                return (
                  <li key={gid} className="posiciones-list__item">
                    <span>
                      {g ? `${g.name}${aname ? ` (${aname})` : ''}` : `ID ${gid}`}
                    </span>
                    <button
                      type="button"
                      className="posiciones-list__remove"
                      onClick={() => {
                        if (!g) return;
                        const nextGrupos = conGrupoEnArea(
                          form.grupos ?? [],
                          g.area,
                          null,
                          grupos,
                        );
                        if (isCreating) {
                          setCreateForm({
                            ...createForm,
                            grupos: nextGrupos,
                            grupo: nextGrupos[0] ?? null,
                          });
                        } else {
                          setEditForm({
                            ...editForm,
                            grupos: nextGrupos,
                            grupo: nextGrupos[0] ?? null,
                          });
                        }
                      }}
                      title="Quitar grupo"
                    >
                      Quitar
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {form.posiciones.length > 0 && (
          <div className="form-group" style={{ marginTop: '1rem' }}>
            <label>Posiciones asignadas</label>
            <ul className="posiciones-list">
              {form.posiciones.map((posId) => {
                const pos = posiciones.find((p) => p.id === posId);
                const areaName = pos ? areas.find((a) => a.id === pos.area)?.name : '';
                const nivelAsignado = posicionesNivelPaso.find((x) => x.posicion === posId)?.nivel;
                return (
                  <li key={posId} className="posiciones-list__item">
                    <span>
                      {pos ? `${pos.name}${areaName ? ` (${areaName})` : ''}` : `ID ${posId}`}
                      {nivelAsignado != null ? (
                        <span className="posiciones-list__nivel"> — Nivel hasta {nivelAsignado}</span>
                      ) : null}
                    </span>
                    <div className="posiciones-list__actions">
                      {!isCreating && (
                        <button
                          type="button"
                          className="posiciones-list__action posiciones-list__action--soft"
                          onClick={() => handleDeactivatePosicion(posId)}
                          title="Desactivar: queda en historial; no aparece en evaluaciones ni reportes"
                        >
                          Desactivar
                        </button>
                      )}
                      <button
                        type="button"
                        className="posiciones-list__remove"
                        onClick={() => handleRemovePosicion(posId)}
                        title="Quitar vínculo (las evaluaciones ya hechas no se borran)"
                      >
                        Quitar
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
            {errors.posiciones && <div className="error-message">{errors.posiciones[0]}</div>}
            {errors.posiciones_nivel && (
              <div className="error-message">{errors.posiciones_nivel[0]}</div>
            )}
          </div>
        )}

        {!isCreating && editPosicionesInactivas.length > 0 && (
          <div className="form-group" style={{ marginTop: '1rem' }}>
            <label>Posiciones en historial (inactivas)</label>
            <p className="form-hint" style={{ margin: '0 0 0.5rem', color: '#666', lineHeight: 1.4 }}>
              No cuentan en evaluaciones ni reportes. Puedes reactivarlas si el usuario vuelve a esa posición.
            </p>
            <ul className="posiciones-list">
              {editPosicionesInactivas.map((posId) => {
                const pos = posiciones.find((p) => p.id === posId);
                const areaName = pos ? areas.find((a) => a.id === pos.area)?.name : '';
                return (
                  <li key={`inact-${posId}`} className="posiciones-list__item posiciones-list__item--inactive">
                    <span>
                      {pos ? `${pos.name}${areaName ? ` (${areaName})` : ''}` : `ID ${posId}`}
                      <span className="posiciones-list__badge">Inactiva</span>
                    </span>
                    <div className="posiciones-list__actions">
                      <button
                        type="button"
                        className="posiciones-list__action"
                        onClick={() => handleReactivatePosicion(posId)}
                        title="Reactivar posición"
                      >
                        Reactivar
                      </button>
                      <button
                        type="button"
                        className="posiciones-list__remove"
                        onClick={() => handleRemovePosicion(posId)}
                        title="Quitar del historial (las evaluaciones ya hechas no se borran)"
                      >
                        Quitar
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    );
  };

  const renderStep4 = () => {
    if (!selectedUser) {
      return null;
    }
    return (
      <div className="step-content">
        <h3>Tecnologías</h3>
        <UserTechnologiesEditor
          userId={selectedUser.id}
          role={editForm.role}
          areas={areas}
          areaIds={editForm.areas}
          onError={setError}
        />
      </div>
    );
  };

  const renderTechChips = (user: User) => {
    const names = user.tecnologia_nombres ?? [];
    if (names.length === 0) {
      return <span className="tech-badge tech-badge--muted">Sin asignar</span>;
    }
    const visible = names.slice(0, 2);
    const rest = names.length - visible.length;
    return (
      <div className="user-tech-list-chips">
        {visible.map((name) => (
          <span key={name} className="tech-badge">
            {name}
          </span>
        ))}
        {rest > 0 && <span className="tech-badge tech-badge--more">+{rest}</span>}
      </div>
    );
  };

  const handleFinalSubmit = async () => {
    // Confirma posición/área seleccionadas sin "Agregar" y valida antes de enviar.
    const resolved = validateForSave();
    if (!resolved) {
      return;
    }
    const createForm = resolved.createForm;
    const editForm = resolved.editForm;
    const createPosicionesNivel = resolved.createPosicionesNivel;
    const editPosicionesNivel = resolved.editPosicionesNivel;
    const editPosicionesInactivas = resolved.editPosicionesInactivas;

    try {
      if (isCreating) {
        let payload: UserCreate | FormData;

        if (createProfilePhotoFile) {
          const formData = new FormData();
          // No enviar username, el backend lo generará desde numero_empleado
          formData.append('email', createForm.email);
          formData.append('first_name', createForm.first_name || '');
          formData.append('last_name', createForm.last_name || '');
          formData.append('password', createForm.password);
          formData.append('password_confirm', createForm.password_confirm);
          formData.append('role', createForm.role);
          formData.append('is_active', createForm.is_active ? 'true' : 'false');

          if (createForm.numero_empleado) {
            formData.append('numero_empleado', createForm.numero_empleado);
          }

          if (createForm.fecha_ingreso) {
            formData.append('fecha_ingreso', createForm.fecha_ingreso);
          }

          createForm.posiciones.forEach((posId) => formData.append('posiciones', String(posId)));

          (createForm.grupos ?? []).forEach((gid) => formData.append('grupos', String(gid)));
          if ((createForm.grupos ?? []).length === 0 && createForm.grupo !== null) {
            formData.append('grupo', String(createForm.grupo));
          }

          createForm.areas.forEach((areaId) => formData.append('areas', String(areaId)));
          if (createPosicionesNivel.length > 0) {
            formData.append('posiciones_nivel', JSON.stringify(createPosicionesNivel));
          }
          formData.append('profile_photo', createProfilePhotoFile);
          payload = formData;
        } else {
          // No enviar username, el backend lo generará desde numero_empleado
          const { username, ...createPayload } = createForm;
          payload =
            createPosicionesNivel.length > 0
              ? { ...createPayload, posiciones_nivel: createPosicionesNivel }
              : createPayload;
        }

        await apiService.createUser(payload);
        showSuccess('Usuario creado exitosamente');
      } else if (isEditing && selectedUser) {
        let payload: UserUpdate | FormData;

        if (editProfilePhotoFile || removeProfilePhoto) {
          const formData = new FormData();
          formData.append('username', editForm.username);
          formData.append('email', editForm.email);
          formData.append('first_name', editForm.first_name || '');
          formData.append('last_name', editForm.last_name || '');
          formData.append('role', editForm.role);
          formData.append('is_active', editForm.is_active ? 'true' : 'false');

          if (editForm.numero_empleado) {
            formData.append('numero_empleado', editForm.numero_empleado);
          } else {
            formData.append('numero_empleado', '');
          }

          if (editForm.fecha_ingreso) {
            formData.append('fecha_ingreso', editForm.fecha_ingreso);
          } else {
            formData.append('fecha_ingreso', '');
          }

          editForm.posiciones.forEach((posId) => formData.append('posiciones', String(posId)));
          formData.append('sync_posiciones_historial', '1');
          editPosicionesInactivas.forEach((posId) =>
            formData.append('posiciones_inactivas', String(posId)),
          );

          (editForm.grupos ?? []).forEach((gid) => formData.append('grupos', String(gid)));
          if ((editForm.grupos ?? []).length === 0) {
            formData.append('grupo', '');
          }

          editForm.areas.forEach((areaId) => formData.append('areas', String(areaId)));
          if (editPosicionesNivel.length > 0) {
            formData.append('posiciones_nivel', JSON.stringify(editPosicionesNivel));
          }
          formData.append('remove_profile_photo', removeProfilePhoto ? 'true' : 'false');

          if (editProfilePhotoFile) {
            formData.append('profile_photo', editProfilePhotoFile);
          }

          payload = formData;
        } else {
          payload = {
            ...editForm,
            posiciones_inactivas: editPosicionesInactivas,
            remove_profile_photo: removeProfilePhoto,
            ...(editPosicionesNivel.length > 0
              ? { posiciones_nivel: editPosicionesNivel }
              : {}),
          };
        }

        await apiService.updateUser(selectedUser.id, payload);
        showSuccess('Usuario actualizado exitosamente');
      }

      closeStepModal();
      loadUsers();
    } catch (err: any) {
      console.error('Error al guardar usuario:', err);

      const errorData: ValidationErrors | undefined = err?.errorData || err?.response?.data;

      if (errorData) {
        if (isCreating) {
          setCreateErrors(errorData);
        } else {
          setEditErrors(errorData);
        }

        const targetStep = getStepForErrors(errorData);
        if (targetStep !== currentStep) {
          setCurrentStep(Math.min(targetStep, maxStep) as 1 | 2 | 3 | 4);
        }

        const nonField = Array.isArray(errorData?.non_field_errors) ? errorData.non_field_errors : [];
        const detailValue = errorData?.detail;
        const detailList = Array.isArray(detailValue)
          ? detailValue
          : detailValue
          ? [detailValue]
          : [];
        const messages = [...nonField, ...detailList];

        if (messages.length > 0) {
          messages.forEach((message) => showError(message));
        } else {
          showError('Corrige los campos marcados antes de continuar.');
        }
      } else {
        showError('Error al guardar el usuario');
      }
    }
  };

  // Tomamos control del encabezado del dashboard durante la edición/alta del
  // usuario para evitar duplicar barras de navegación en la vista interna.
  const editTopbar = isCreating || isEditing
    ? {
        kicker: isCreating ? 'Alta de usuario' : 'Editar usuario',
        title: isCreating
          ? 'Nuevo usuario'
          : selectedUser?.full_name || selectedUser?.username || 'Usuario',
        badge:
          !isCreating && selectedUser?.role_display
            ? {
                label: selectedUser.role_display,
                className: getRoleBadgeClass(selectedUser.role),
              }
            : undefined,
        onBack: closeStepModal,
        backLabel: 'Listado',
      }
    : null;
  useTopbarOverride(editTopbar, [
    isCreating,
    isEditing,
    selectedUser?.id,
    selectedUser?.full_name,
    selectedUser?.username,
    selectedUser?.role_display,
    selectedUser?.role,
  ]);

  return (
    <div className="user-management">
      {!(isCreating || isEditing) ? (
        <div className="user-management-body" data-scroll="true" ref={bodyRef}>
      <div className="user-management-filters">
        <div className="search-box">
          {searching ? (
            <div className="search-loading">
              <div className="spinner"></div>
            </div>
          ) : (
            <FaSearch />
          )}
          <input
            type="text"
            placeholder="Buscar por nombre, usuario o email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        
        <div className="filter-group">
          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="">Todos los roles</option>
            <option value="ADMIN">Administrador</option>
            <option value="ENTRENADOR">Entrenador</option>
            <option value="SUPERVISOR">Supervisor</option>
            <option value="USUARIO">Usuario Regular</option>
            <option value="VISOR">Solo lectura</option>
          </select>
          
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">Todos los estados</option>
            <option value="active">Activos</option>
            <option value="inactive">Inactivos</option>
          </select>

          <select 
            value={areaFilter} 
            onChange={(e) => setAreaFilter(e.target.value ? Number(e.target.value) : '')}
          >
            <option value="">Todas las áreas</option>
            {areas.filter(area => area.is_active).map(area => (
              <option key={area.id} value={area.id}>{area.name}</option>
            ))}
          </select>

          <select 
            value={grupoFilter} 
            onChange={(e) => setGrupoFilter(e.target.value ? Number(e.target.value) : '')}
            disabled={!areaFilter}
          >
            <option value="">Todos los grupos</option>
            {areaFilter && getGruposByArea(Number(areaFilter))
              .filter(grupo => grupo.is_active)
              .map(grupo => (
                <option key={grupo.id} value={grupo.id}>{grupo.name}</option>
              ))}
          </select>
        </div>

        <div className="header-actions">
          {areaF2Filtrada && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setShowBulkTechModal(true)}
            >
              <FaList /> Asignación masiva
            </button>
          )}
          <button className="btn-secondary" onClick={handleDownloadTemplate}>
            <FaDownload /> Descargar Plantilla
          </button>
          <button className="btn-secondary" onClick={() => setShowBulkUploadModal(true)}>
            <FaUpload /> Carga Masiva
          </button>
          <button className="btn-primary" onClick={startCreateUser}>
            <FaPlus /> Nuevo Usuario
          </button>
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}

      <div className="users-table-container" ref={tableContainerRef}>
        <table className="users-table">
          <thead>
            <tr>
              <th>No. De empleado</th>
              <th>Nombre</th>
              <th>Rol</th>
              <th>Áreas</th>
              <th>Grupo</th>
              <th>Posiciones</th>
              {hayAreasConTechs && <th>Máquinas</th>}
            </tr>
          </thead>
          <tbody>
            {filteredUsersList.map((user) => (
              <tr 
                key={user.id} 
                className="user-row"
                onClick={() => openUserDetailModal(user)}
              >
                <td>
                  {user.numero_empleado ? `#${user.numero_empleado}` : 'Sin asignar'}
                </td>
                <td className="user-name-cell">
                  <div className="user-info">
                    <div className="user-avatar">
                      {user.profile_photo ? (
                        <img
                          src={getMediaUrl(user.profile_photo)}
                          alt={`Foto de ${user.full_name}`}
                          loading="lazy"
                          decoding="async"
                        />
                      ) : (
                        <FaUser />
                      )}
                    </div>
                    <div className="user-data">
                      <span className="user-full-name">{user.full_name}</span>
                      <span className="user-username">@{user.username}</span>
                    </div>
                  </div>
                </td>
                <td>
                  <span className={`role-badge ${getRoleBadgeClass(user.role)}`}>
                    {user.role_display}
                  </span>
                </td>
                <td>
                  <div className="areas-list">
                    {user.areas_list && user.areas_list.length > 0 ? (
                      user.areas_list.map((areaName, index) => (
                        <span key={index} className="area-badge">
                          {areaName}
                        </span>
                      ))
                    ) : (
                      <span className="no-areas">Sin áreas</span>
                    )}
                  </div>
                </td>
                <td>
                  {getUserGrupoName(user)}
                </td>
                <td>
                  {renderPosicionChips(user)}
                </td>
                {hayAreasConTechs && <td>{renderTechChips(user)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <button
        type="button"
        className={`scroll-to-top-btn ${showScrollTop ? 'is-visible' : ''}`}
        onClick={scrollBodyToTop}
        aria-label="Volver arriba"
        title="Volver arriba"
      >
        <FaArrowUp aria-hidden />
      </button>

      </div>
      ) : (
      <div className="user-edit-screen">
        <nav className="user-edit-stepper" aria-label="Pasos del formulario">
          {(
            [
              { id: 1 as const, label: 'Datos', sublabel: 'Información personal', icon: <FaUser /> },
              { id: 2 as const, label: 'Rol', sublabel: 'Permisos y empleo', icon: <FaUserTag /> },
              { id: 3 as const, label: 'Ubicación', sublabel: 'Área y posiciones', icon: <FaBuilding /> },
              ...(showTechStep
                ? [{ id: 4 as const, label: 'Tecnologías', sublabel: 'Máquinas asignadas', icon: <FaList /> }]
                : []),
            ] as const
          ).map((step, idx, arr) => {
            const state = currentStep === step.id ? 'active' : currentStep > step.id ? 'done' : 'todo';
            return (
              <React.Fragment key={step.id}>
                <button
                  type="button"
                  className={`user-edit-step user-edit-step--${state}`}
                  onClick={() => goToStep(step.id)}
                  aria-current={currentStep === step.id ? 'step' : undefined}
                >
                  <span className="user-edit-step__bullet" aria-hidden>
                    {state === 'done' ? <FaCheck /> : step.id}
                  </span>
                  <span className="user-edit-step__text">
                    <span className="user-edit-step__label">{step.icon}{step.label}</span>
                    <span className="user-edit-step__sub">{step.sublabel}</span>
                  </span>
                </button>
                {idx < arr.length - 1 && (
                  <span
                    className={`user-edit-step__connector ${currentStep > step.id ? 'is-done' : ''}`}
                    aria-hidden
                  />
                )}
              </React.Fragment>
            );
          })}
        </nav>

        <div className="user-edit-screen__body" data-scroll="true">
          {renderGlobalErrors(
            isCreating ? createErrors : editErrors,
            isCreating ? createErrors.detail : editErrors.detail
          )}
          <div className="user-edit-card">
            {currentStep === 1 && renderStep1()}
            {currentStep === 2 && renderStep2()}
            {currentStep === 3 && renderStep3()}
            {currentStep === 4 && showTechStep && renderStep4()}
          </div>
        </div>

        <footer className="user-edit-screen__footer">
          <button
            type="button"
            className="btn-secondary user-edit-screen__cancel"
            onClick={closeStepModal}
          >
            <FaTimes /> Cancelar
          </button>
          <div className="user-edit-screen__nav">
            <button
              type="button"
              className="btn-secondary"
              onClick={prevStep}
              disabled={currentStep === 1}
            >
              <FaArrowLeft /> Anterior
            </button>
            {isEditing && !isCreating && currentStep < maxStep && (
              <button
                type="button"
                className="btn-secondary"
                onClick={handleFinalSubmit}
                title="Guardar los cambios sin recorrer los demás pasos"
              >
                <FaCheck /> Guardar
              </button>
            )}
            {currentStep < maxStep ? (
              <button type="button" className="btn-primary" onClick={nextStep}>
                Siguiente <FaArrowRight />
              </button>
            ) : (
              <button type="button" className="btn-primary" onClick={handleFinalSubmit}>
                {isCreating ? 'Crear usuario' : 'Guardar cambios'}
              </button>
            )}
          </div>
        </footer>
      </div>
      )}

      {showBulkTechModal && areaF2Filtrada && (
        <BulkUserTechnologiesModal
          areaId={areaF2Filtrada.id}
          areaName={areaF2Filtrada.name}
          users={filteredUsersList}
          onClose={() => {
            setShowBulkTechModal(false);
            void loadUsers();
          }}
        />
      )}

      {/* Modal: Cambiar contraseña */}
      {showPasswordModal && selectedUser && (
        <div className="modal-overlay" onClick={() => setShowPasswordModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h2>Cambiar contraseña para {selectedUser.full_name}</h2>
            <form onSubmit={handleChangePassword}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Nueva contraseña</label>
                  <div className="password-input-wrapper">
                    <input
                      type={showPasswordChangeNew ? 'text' : 'password'}
                      value={passwordForm.new_password}
                      onChange={(e) => setPasswordForm({ ...passwordForm, new_password: e.target.value })}
                      required
                    />
                    <button
                      type="button"
                      className="btn-toggle-password"
                      onClick={() => setShowPasswordChangeNew(!showPasswordChangeNew)}
                      title={showPasswordChangeNew ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    >
                      {showPasswordChangeNew ? <FaEyeSlash /> : <FaEye />}
                    </button>
                  </div>
                  <FieldError errors={passwordErrors.new_password} />
                </div>
                <div className="form-group">
                  <label>Confirmar contraseña</label>
                  <div className="password-input-wrapper">
                    <input
                      type={showPasswordChangeConfirm ? 'text' : 'password'}
                      value={passwordForm.new_password_confirm}
                      onChange={(e) =>
                        setPasswordForm({ ...passwordForm, new_password_confirm: e.target.value })
                      }
                      required
                    />
                    <button
                      type="button"
                      className="btn-toggle-password"
                      onClick={() => setShowPasswordChangeConfirm(!showPasswordChangeConfirm)}
                      title={showPasswordChangeConfirm ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    >
                      {showPasswordChangeConfirm ? <FaEyeSlash /> : <FaEye />}
                    </button>
                  </div>
                  <FieldError errors={passwordErrors.new_password_confirm} />
                </div>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowPasswordModal(false)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn-primary">
                  Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
 
      {/* Modal: Confirmar eliminación */}
      {showDeleteModal && selectedUser && (
        <div className="modal-overlay" onClick={() => setShowDeleteModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h2>Eliminar usuario</h2>
            <p>
              ¿Estás seguro de que deseas eliminar a <strong>{selectedUser.full_name}</strong>? Esta
              acción no se puede deshacer.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowDeleteModal(false)}
              >
                Cancelar
              </button>
              <button type="button" className="btn-danger" onClick={handleDeleteUser}>
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
 
      {/* Modal: Activar/Desactivar usuario */}
      {showDeactivateModal && selectedUser && (
        <div className="modal-overlay" onClick={() => setShowDeactivateModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h2>{selectedUser.is_active ? 'Desactivar' : 'Activar'} usuario</h2>
            <p>
              ¿Seguro que quieres {selectedUser.is_active ? 'desactivar' : 'activar'} a
              <strong> {selectedUser.full_name}</strong>?
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowDeactivateModal(false)}
              >
                Cancelar
              </button>
              <button type="button" className="btn-primary" onClick={handleDeactivateUser}>
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
 
      {/* Modal: Detalle de usuario */}
      {showUserDetailModal && selectedUser && (
        <div className="modal-overlay" onClick={() => setShowUserDetailModal(false)}>
          <div className="modal-content modal-user-detail" onClick={(e) => e.stopPropagation()}>
            <button
              className="modal-close-btn"
              onClick={() => setShowUserDetailModal(false)}
              title="Cerrar"
            >
              <FaTimes />
            </button>
 
            <div className="user-detail-avatar">
              {selectedUser.profile_photo ? (
                <img
                  src={getMediaUrl(selectedUser.profile_photo)}
                  alt={`Foto de ${selectedUser.full_name}`}
                />
              ) : (
                <FaUser />
              )}
            </div>
 
            <div className="user-detail-info">
              <h2>{selectedUser.full_name}</h2>
              <span className="user-detail-username">@{selectedUser.username}</span>
              <div className="user-detail-meta">
                <span className={`role-badge ${getRoleBadgeClass(selectedUser.role)}`}>
                  {selectedUser.role_display}
                </span>
                <span className={`status-badge ${selectedUser.is_active ? 'status-active' : 'status-inactive'}`}>
                  {selectedUser.is_active ? 'Activo' : 'Inactivo'}
                </span>
              </div>
            </div>
 
            <div className="user-detail-grid">
              <div className="user-detail-field">
                <span className="label">Número de empleado</span>
                <span className="value">
                  {selectedUser.numero_empleado ? `#${selectedUser.numero_empleado}` : 'Sin asignar'}
                </span>
              </div>
 
              <div className="user-detail-field">
                <span className="label">Correo electrónico</span>
                <span className="value">{selectedUser.email}</span>
              </div>
 
              <div className="user-detail-field user-detail-field--wide">
                <span className="label">Posiciones</span>
                <span className="value areas-value">
                  {renderPosicionChips(selectedUser, Number.POSITIVE_INFINITY)}
                </span>
              </div>
 
              <div className="user-detail-field">
                <span className="label">Áreas</span>
                <span className="value areas-value">
                  {selectedUser.areas_list && selectedUser.areas_list.length > 0 ? (
                    selectedUser.areas_list.map((area, index) => (
                      <span key={index} className="area-badge">
                        {area}
                      </span>
                    ))
                  ) : (
                    <span className="no-areas">Sin áreas</span>
                  )}
                </span>
              </div>
            </div>
 
            <div className="modal-actions user-detail-actions">
              <button
                className="btn-secondary"
                onClick={() => {
                  setShowUserDetailModal(false);
                  openDeactivateModal(selectedUser);
                }}
              >
                {selectedUser.is_active ? <FaBan /> : <FaCheckCircle />}{' '}
                {selectedUser.is_active ? 'Desactivar' : 'Activar'}
              </button>
              <button
                className="btn-secondary"
                onClick={() => {
                  setShowUserDetailModal(false);
                  openPasswordModal(selectedUser);
                }}
              >
                <FaKey /> Cambiar Contraseña
              </button>
              <button
                className="btn-primary"
                onClick={() => {
                  setShowUserDetailModal(false);
                  startEditUser(selectedUser);
                }}
              >
                <FaEdit /> Editar Usuario
              </button>
              <button
                className="btn-danger"
                onClick={() => {
                  setShowUserDetailModal(false);
                  openDeleteModal(selectedUser);
                }}
              >
                <FaTrash /> Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Container */}
      {/* Modal de Carga Masiva */}
      {showBulkUploadModal && (
        <div className="modal-overlay" onClick={() => !bulkUploadLoading && setShowBulkUploadModal(false)}>
          <div className="modal-content modal-bulk-upload" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Carga Masiva de Usuarios</h3>
              <button 
                className="modal-close" 
                onClick={() => setShowBulkUploadModal(false)}
                disabled={bulkUploadLoading}
              >
                <FaTimes />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>Seleccionar archivo Excel</label>
                <div className="bulk-upload-actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={handleDownloadTemplate}
                    disabled={bulkUploadLoading}
                  >
                    <FaDownload /> Descargar Plantilla
                  </button>
                </div>
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleBulkUploadFileChange}
                  disabled={bulkUploadLoading}
                  style={{ marginTop: '10px' }}
                />
                {bulkUploadFile && (
                  <p className="file-selected">
                    <FaFileExcel /> {bulkUploadFile.name}
                  </p>
                )}
                <p className="field-helper">
                  El archivo debe ser un Excel (.xlsx o .xls). 
                  Descarga la plantilla para ver el formato requerido.
                  <br />
                  <strong>Nota:</strong> Las áreas, posiciones y grupos se crearán automáticamente si no existen.
                </p>
              </div>
              
              <div className="form-group" style={{ marginTop: '1.5rem' }}>
                <label>Seleccionar archivo ZIP con imágenes (Opcional)</label>
                <input
                  type="file"
                  accept=".zip"
                  onChange={handleBulkUploadZipFileChange}
                  disabled={bulkUploadLoading}
                />
                {bulkUploadZipFile && (
                  <p className="file-selected">
                    <FaFileExcel /> {bulkUploadZipFile.name}
                  </p>
                )}
                <p className="field-helper">
                  Sube un archivo ZIP con las imágenes de los usuarios. 
                  Los nombres de los archivos deben coincidir con el campo "Nombre de Imagen" del Excel.
                  <br />
                  Formatos soportados: JPG, JPEG, PNG, GIF, BMP
                </p>
              </div>
            </div>
            <div className="modal-footer">
              <button
                className="btn-secondary"
                onClick={() => {
                  setShowBulkUploadModal(false);
                  setBulkUploadFile(null);
                  setBulkUploadZipFile(null);
                }}
                disabled={bulkUploadLoading}
              >
                Cancelar
              </button>
              <button
                className="btn-primary"
                onClick={async () => {
                  if (!bulkUploadFile) {
                    showError('Por favor selecciona un archivo Excel');
                    return;
                  }
                  
                  // Parsear y mostrar previsualización
                  try {
                    setBulkUploadLoading(true);
                    await parseExcelFile(bulkUploadFile);
                    setShowBulkUploadModal(false);
                    setShowPreviewModal(true);
                  } catch (error: any) {
                    showError(error.message || 'Error al procesar el archivo Excel');
                  } finally {
                    setBulkUploadLoading(false);
                  }
                }}
                disabled={!bulkUploadFile || bulkUploadLoading}
              >
                {bulkUploadLoading ? 'Procesando...' : <><FaUpload /> Cargar Usuarios</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Previsualización */}
      {showPreviewModal && (
        <div className="modal-overlay" onClick={() => !bulkUploadLoading && setShowPreviewModal(false)}>
          <div className="modal-content modal-preview" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>Previsualización de Carga Masiva</h3>
                <div className="bulk-upload-notice">
                  <strong>Nota:</strong> Si un usuario no tiene email, se completará automáticamente con el formato: <code>numero_empleado@averydennison.com</code>
                  <br />
                  <strong>Instrucciones:</strong> Revisa y corrige los errores marcados en rojo. Los usuarios con errores aparecen primero en la tabla.
                </div>
              </div>
              <button 
                className="modal-close" 
                onClick={() => {
                  setShowPreviewModal(false);
                  setBulkUploadFile(null);
                  setPreviewData([]);
                }}
                disabled={bulkUploadLoading}
              >
                <FaTimes />
              </button>
            </div>
            <div className="modal-body">
              <div className="preview-table-container">
                <table className="preview-table">
                  <thead>
                    <tr>
                      <th>Fila</th>
                      <th>Email</th>
                      <th>Nombre</th>
                      <th>Apellido</th>
                      <th>N° Empleado</th>
                      <th>Rol</th>
                      <th>Área</th>
                      <th>Posición</th>
                      <th>Grupo</th>
                      <th>Fecha Ingreso</th>
                      <th>Nivel</th>
                      <th>Activo</th>
                      <th>Evaluaciones</th>
                      <th>Errores</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewData.map((item, index) => (
                      <tr key={index} className={item.errors.length > 0 ? 'preview-row-error' : ''}>
                        <td className="preview-row-number">{item.row}</td>
                        <td>
                          <input
                            type="text"
                            value={item.email}
                            onChange={(e) => {
                              const newData = [...previewData];
                              newData[index].email = e.target.value;
                              // Revalidar
                              const errors: string[] = [];
                              if (!newData[index].first_name) errors.push('Falta el nombre');
                              if (!newData[index].last_name) errors.push('Falta el apellido');
                              if (!newData[index].numero_empleado) errors.push('Falta el número de empleado');
                              if (!newData[index].email && !newData[index].numero_empleado) {
                                errors.push('Falta email o número de empleado');
                              }
                              newData[index].errors = errors;
                              setPreviewData(newData);
                            }}
                            className={item.errors.length > 0 ? 'preview-input-error' : ''}
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            value={item.first_name}
                            onChange={(e) => {
                              const newData = [...previewData];
                              newData[index].first_name = e.target.value;
                              const errors: string[] = [];
                              if (!newData[index].first_name) errors.push('Falta el nombre');
                              if (!newData[index].last_name) errors.push('Falta el apellido');
                              if (!newData[index].numero_empleado) errors.push('Falta el número de empleado');
                              newData[index].errors = errors;
                              setPreviewData(newData);
                            }}
                            className={item.errors.length > 0 ? 'preview-input-error' : ''}
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            value={item.last_name}
                            onChange={(e) => {
                              const newData = [...previewData];
                              newData[index].last_name = e.target.value;
                              const errors: string[] = [];
                              if (!newData[index].first_name) errors.push('Falta el nombre');
                              if (!newData[index].last_name) errors.push('Falta el apellido');
                              if (!newData[index].numero_empleado) errors.push('Falta el número de empleado');
                              newData[index].errors = errors;
                              setPreviewData(newData);
                            }}
                            className={item.errors.length > 0 ? 'preview-input-error' : ''}
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            value={item.numero_empleado}
                            onChange={(e) => {
                              const newData = [...previewData];
                              newData[index].numero_empleado = e.target.value;
                              // Auto-completar email si falta
                              if (!newData[index].email && e.target.value) {
                                newData[index].email = `${e.target.value}@averydennison.com`;
                              }
                              const errors: string[] = [];
                              if (!newData[index].first_name) errors.push('Falta el nombre');
                              if (!newData[index].last_name) errors.push('Falta el apellido');
                              if (!newData[index].numero_empleado) errors.push('Falta el número de empleado');
                              newData[index].errors = errors;
                              setPreviewData(newData);
                            }}
                            className={item.errors.length > 0 ? 'preview-input-error' : ''}
                          />
                        </td>
                        <td>
                          <select
                            value={item.role}
                            onChange={(e) => {
                              const newData = [...previewData];
                              newData[index].role = e.target.value;
                              setPreviewData(newData);
                            }}
                          >
                            <option value="USUARIO">Usuario Regular</option>
                            <option value="ENTRENADOR">Entrenador</option>
                            <option value="SUPERVISOR">Supervisor</option>
                            <option value="ADMIN">Administrador</option>
                            <option value="VISOR">Solo lectura</option>
                          </select>
                        </td>
                        <td>
                          <input
                            type="text"
                            value={item.area}
                            onChange={(e) => {
                              const newData = [...previewData];
                              newData[index].area = e.target.value;
                              setPreviewData(newData);
                            }}
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            value={item.posicion}
                            onChange={(e) => {
                              const newData = [...previewData];
                              newData[index].posicion = e.target.value;
                              setPreviewData(newData);
                            }}
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            value={item.grupo}
                            onChange={(e) => {
                              const newData = [...previewData];
                              newData[index].grupo = e.target.value;
                              setPreviewData(newData);
                            }}
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            value={item.fecha_ingreso}
                            onChange={(e) => {
                              const newData = [...previewData];
                              newData[index].fecha_ingreso = e.target.value;
                              setPreviewData(newData);
                            }}
                            placeholder="MM/DD/YYYY"
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            value={item.nivel}
                            onChange={(e) => {
                              const newData = [...previewData];
                              newData[index].nivel = e.target.value;
                              setPreviewData(newData);
                            }}
                            placeholder="1-4"
                          />
                        </td>
                        <td>
                          <select
                            value={item.activo}
                            onChange={(e) => {
                              const newData = [...previewData];
                              newData[index].activo = e.target.value;
                              setPreviewData(newData);
                            }}
                          >
                            <option value="Sí">Sí</option>
                            <option value="No">No</option>
                          </select>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn-icon btn-view"
                            onClick={() => handleVerEvaluaciones(item, index)}
                            disabled={!item.area || !item.posicion || !item.nivel}
                            title="Ver evaluaciones que se completarán"
                          >
                            <FaList /> Ver
                          </button>
                        </td>
                        <td className="preview-errors-cell">
                          {item.errors.length > 0 ? (
                            <div className="preview-errors">
                              {item.errors.map((err: string, errIdx: number) => (
                                <span key={errIdx} className="preview-error-badge">
                                  <FaExclamationTriangle /> {err}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="preview-ok">
                              <FaCheck /> OK
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="modal-footer">
              <button
                className="btn-secondary"
                onClick={() => {
                  setShowPreviewModal(false);
                  setBulkUploadFile(null);
                  setPreviewData([]);
                }}
                disabled={bulkUploadLoading}
              >
                Cancelar
              </button>
              <button
                className="btn-primary"
                onClick={handleConfirmBulkUpload}
                disabled={bulkUploadLoading || previewData.some((item: typeof previewData[0]) => item.errors.length > 0)}
              >
                {bulkUploadLoading ? 'Procesando...' : <><FaUpload /> Confirmar y Cargar</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Evaluaciones del Nivel */}
      {showEvaluacionesModal && usuarioEvaluacionesInfo && (
        <div className="modal-overlay" onClick={() => setShowEvaluacionesModal(false)}>
          <div className="modal-content modal-evaluaciones" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Evaluaciones que se completarán</h3>
              <button 
                className="modal-close" 
                onClick={() => {
                  setShowEvaluacionesModal(false);
                  setEvaluacionesNivel([]);
                  setUsuarioEvaluacionesInfo(null);
                }}
              >
                <FaTimes />
              </button>
            </div>
            <div className="modal-body">
              <div className="evaluaciones-info">
                <p><strong>Usuario:</strong> {usuarioEvaluacionesInfo.nombre}</p>
                <p><strong>Área:</strong> {usuarioEvaluacionesInfo.area}</p>
                <p><strong>Posición:</strong> {usuarioEvaluacionesInfo.posicion}</p>
                <p><strong>Nivel:</strong> {usuarioEvaluacionesInfo.nivel}</p>
                <p className="evaluaciones-note">
                  Se completarán todas las evaluaciones del nivel {usuarioEvaluacionesInfo.nivel} y niveles anteriores (1 hasta {usuarioEvaluacionesInfo.nivel})
                </p>
              </div>
              
              {loadingEvaluaciones ? (
                <div className="loading-container">
                  <div className="spinner"></div>
                  <p>Cargando evaluaciones...</p>
                </div>
              ) : evaluacionesNivel.length === 0 ? (
                <div className="no-evaluaciones">
                  <p>No se encontraron evaluaciones para los niveles especificados.</p>
                  <p className="help-text">Asegúrate de que:</p>
                  <ul>
                    <li>El área y posición existen en el sistema</li>
                    <li>Existen niveles creados para esa posición</li>
                    <li>Existen evaluaciones creadas para esos niveles</li>
                  </ul>
                </div>
              ) : (
                <div className="evaluaciones-list">
                  {evaluacionesNivel.map((nivelData) => (
                    <div key={nivelData.nivel} className="nivel-evaluaciones">
                      <h4>Nivel {nivelData.nivel}</h4>
                      {nivelData.evaluaciones.length === 0 ? (
                        <p className="no-evaluaciones-nivel">No hay evaluaciones para este nivel</p>
                      ) : (
                        <ul className="evaluaciones-items">
                          {nivelData.evaluaciones.map((evaluacion) => (
                            <li key={evaluacion.id} className="evaluacion-item">
                              <span className="evaluacion-nombre">{evaluacion.nombre}</span>
                              {evaluacion.nivel_posicion_data && (
                                <span className="evaluacion-nivel-badge">Nivel {evaluacion.nivel_posicion_data.nivel}</span>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button
                className="btn-secondary"
                onClick={() => {
                  setShowEvaluacionesModal(false);
                  setEvaluacionesNivel([]);
                  setUsuarioEvaluacionesInfo(null);
                }}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Errores de Carga Masiva */}
      {showErrorsModal && bulkUploadResult && (
        <div className="modal-overlay" onClick={() => setShowErrorsModal(false)}>
          <div className="modal-content modal-errors" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Procesamiento completado</h3>
              <button 
                className="modal-close" 
                onClick={() => setShowErrorsModal(false)}
              >
                <FaTimes />
              </button>
            </div>
            <div className="modal-body">
              <div className="bulk-upload-notice">
                <strong>Nota:</strong> Si un usuario no tiene email, se completará automáticamente con el formato: <code>numero_empleado@averydennison.com</code>
              </div>
              
              <div className="bulk-upload-summary">
                <div className="summary-item">
                  <span className="summary-label">Usuarios creados:</span>
                  <span className="summary-value success">{bulkUploadResult.summary.total_created}</span>
                </div>
                <div className="summary-item">
                  <span className="summary-label">Errores:</span>
                  <span className="summary-value error">{bulkUploadResult.summary.total_errors}</span>
                </div>
                {bulkUploadResult.summary.images_assigned > 0 && (
                  <div className="summary-item">
                    <span className="summary-label">Imágenes asignadas:</span>
                    <span className="summary-value success">{bulkUploadResult.summary.images_assigned}</span>
                  </div>
                )}
                {bulkUploadResult.summary.images_not_found > 0 && (
                  <div className="summary-item">
                    <span className="summary-label">Imágenes no encontradas:</span>
                    <span className="summary-value warning">{bulkUploadResult.summary.images_not_found}</span>
                  </div>
                )}
              </div>

              {bulkUploadResult.created_areas.length > 0 && (
                <div className="bulk-upload-info">
                  <strong>Áreas creadas:</strong> {bulkUploadResult.created_areas.join(', ')}
                </div>
              )}
              {bulkUploadResult.created_posiciones.length > 0 && (
                <div className="bulk-upload-info">
                  <strong>Posiciones creadas:</strong> {bulkUploadResult.created_posiciones.join(', ')}
                </div>
              )}
              {bulkUploadResult.created_grupos.length > 0 && (
                <div className="bulk-upload-info">
                  <strong>Grupos creados:</strong> {bulkUploadResult.created_grupos.join(', ')}
                </div>
              )}

              {bulkUploadResult.errors.length > 0 && (
                <div className="errors-section">
                  <h4>Errores encontrados:</h4>
                  <div className="errors-table-container">
                    <table className="errors-table">
                      <thead>
                        <tr>
                          <th>Fila</th>
                          <th>Identificador</th>
                          <th>Error</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bulkUploadResult.errors.map((err, index) => {
                          const identifier = err.email || err.numero_empleado || 'N/A';
                          const isIgnored = err.ignored === true;
                          return (
                            <tr key={index} className="error-row">
                              <td className="error-row-number">{err.row}</td>
                              <td className="error-identifier">{identifier}</td>
                              <td className="error-message-text">
                                {err.error}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {bulkUploadResult.images_not_found.length > 0 && (
                <div className="errors-section">
                  <h4>Imágenes no encontradas:</h4>
                  <div className="errors-table-container">
                    <table className="errors-table">
                      <thead>
                        <tr>
                          <th>Usuario</th>
                          <th>Nombre de imagen</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bulkUploadResult.images_not_found.map((img, index) => (
                          <tr key={index} className="error-row">
                            <td>{img.username}</td>
                            <td className="error-message">{img.image_name}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button
                className="btn-primary"
                onClick={() => setShowErrorsModal(false)}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      <ToastContainer toasts={toasts} onRemoveToast={removeToast} />
    </div>
  );
};

export default UserManagement;

