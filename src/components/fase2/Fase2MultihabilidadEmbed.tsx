import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FaLock, FaSearch, FaTimes } from 'react-icons/fa';
import {
  apiService,
  type Evaluacion,
  type PlantillaPosicionCatalogo,
  type Posicion,
  type Tecnologia,
} from '../../services/api';
import FormularioTecnologias from './Fase2FormularioTecnologias';
import {
  idsDeOp,
  nivelDeOp,
  posicionDeOp,
} from '../../utils/evaluacionEtiquetaUtils';
import { useConfirm } from '../../hooks/useConfirm';
import { useToast } from '../../hooks/useToast';
import ToastContainer from '../ToastContainer';
import './Fase2MultihabilidadEmbed.css';

/**
 * Pestaña «Operaciones» de un área.
 *
 * Pensada para personal de planta: se habla solo de «operación» y
 * «tecnología». Cada operación (p. ej. «Ajuste bomba de tinta») agrupa sus
 * copias por puesto y nivel, y se agregan nuevas en 3 pasos.
 */

type Nivel = 1 | 2 | 3 | 4;
const NIVELES: Nivel[] = [1, 2, 3, 4];

type FiltroTech = 'todos' | 'sin' | 'tronco' | number;

type AccionMasiva = 'anadir-tech' | 'quitar-tech' | 'tronco' | 'quitar-etiqueta';

const ACCIONES: { value: AccionMasiva; label: string }[] = [
  { value: 'anadir-tech', label: 'Poner tecnología' },
  { value: 'quitar-tech', label: 'Quitar tecnología' },
  { value: 'tronco', label: 'Marcar como tronco común' },
  { value: 'quitar-etiqueta', label: 'Dejar sin tecnología' },
];

const GUIA_KEY = 'f2-operaciones-guia-cerrada';

interface Fase2MultihabilidadEmbedProps {
  areaId: number;
  /** Atajo desde Posiciones: prefiltra lista. */
  initialPosicionId?: number | null;
  initialNivel?: number | null;
  initialBusqueda?: string;
  onConsumedInitial?: () => void;
}

/** Posición × nivel disponible al agregar operaciones. */
interface PosicionCargaOpcion {
  key: string;
  posicion_id: number;
  posicion_name: string;
  nivel: number;
  porPlantilla: Record<
    number,
    { nivel_posicion_id: number; asignada: boolean }
  >;
}

interface PanelCarga {
  plantillas: Evaluacion[];
  posiciones: PosicionCargaOpcion[];
  selectedKeys: string[];
  techId: number | '' | 'tronco';
}

/** Una operación del área con todas sus copias (puesto × nivel). */
interface GrupoOperacion {
  key: string;
  nombre: string;
  ops: Evaluacion[];
}

/** Una operación del catálogo con sus plantillas por nivel. */
interface GrupoPlantilla {
  key: string;
  nombre: string;
  porNivel: Partial<Record<Nivel, Evaluacion>>;
}

const PREFIJO_NIVEL = /^Nivel\s+([1-4])\s+/i;

/** Igual que `nivel_de_plantilla` del backend. */
function nivelDePlantilla(p: Evaluacion): number | null {
  const m = PREFIJO_NIVEL.exec(p.nombre || '');
  if (m) {
    return Number(m[1]);
  }
  if (p.nivel === 1 || p.nivel === 2 || p.nivel === 3 || p.nivel === 4) {
    return p.nivel;
  }
  return null;
}

/** «Nivel 2 Ajuste bomba» → «Ajuste bomba». */
function nombreBase(nombre: string | null | undefined): string {
  const limpio = (nombre || '').replace(PREFIJO_NIVEL, '').trim();
  return limpio || (nombre || '').trim();
}

function claveOperacion(nombre: string | null | undefined): string {
  return nombreBase(nombre).toLocaleLowerCase('es');
}

function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`;
}

const Fase2MultihabilidadEmbed: React.FC<Fase2MultihabilidadEmbedProps> = ({
  areaId,
  initialPosicionId = null,
  initialNivel = null,
  initialBusqueda = '',
  onConsumedInitial,
}) => {
  const { confirm, confirmDialog } = useConfirm();
  const { toasts, removeToast, showSuccess, showInfo } = useToast();

  const [tecnologias, setTecnologias] = useState<Tecnologia[]>([]);
  const [ops, setOps] = useState<Evaluacion[]>([]);
  const [posicionesArea, setPosicionesArea] = useState<Posicion[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [cargado, setCargado] = useState(false);

  // Lista del área
  const [busqueda, setBusqueda] = useState('');
  const [filtroNivel, setFiltroNivel] = useState<number | 'todos'>('todos');
  const [filtroTech, setFiltroTech] = useState<FiltroTech>('todos');
  const [filtroPosicion, setFiltroPosicion] = useState<number | 'todos'>('todos');
  const [gruposAbiertos, setGruposAbiertos] = useState<string[]>([]);
  const [opSeguridadId, setOpSeguridadId] = useState<number | null>(null);
  const [opsIdsSeleccionadas, setOpsIdsSeleccionadas] = useState<number[]>([]);
  const [techMasivaId, setTechMasivaId] = useState<number | ''>('');
  const [accionMasiva, setAccionMasiva] = useState<AccionMasiva>('anadir-tech');
  const [panelTechsAbierto, setPanelTechsAbierto] = useState(false);
  const [bulkProgreso, setBulkProgreso] = useState<{
    hecho: number;
    total: number;
  } | null>(null);
  /** Distancia desde abajo para que la barra de acciones quede sobre el menú inferior. */
  const [barraBottom, setBarraBottom] = useState(16);
  const [guiaAbierta, setGuiaAbierta] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(GUIA_KEY) !== '1';
    } catch {
      return true;
    }
  });

  // Agregar operaciones (asistente de 3 pasos)
  const [modoAgregar, setModoAgregar] = useState(false);
  const [paso, setPaso] = useState<1 | 2 | 3>(1);
  const [busquedaCatalogo, setBusquedaCatalogo] = useState('');
  const [plantillasMatch, setPlantillasMatch] = useState<Evaluacion[]>([]);
  const [buscandoPlantillas, setBuscandoPlantillas] = useState(false);
  const [plantillaIdsMarcadas, setPlantillaIdsMarcadas] = useState<number[]>([]);
  const [panelCarga, setPanelCarga] = useState<PanelCarga | null>(null);
  const [cargandoAsignacion, setCargandoAsignacion] = useState(false);
  const [guardandoCarga, setGuardandoCarga] = useState(false);
  const [nuevaTechNombre, setNuevaTechNombre] = useState('');
  const [creandoTech, setCreandoTech] = useState(false);

  const cargarArea = useCallback(async (id: number) => {
    setError(null);
    const [techs, evaluaciones, posiciones] = await Promise.all([
      apiService.getTecnologias({ area_id: id }),
      apiService.getEvaluacionesAll({ area_id: id, es_plantilla: false }),
      apiService.getPosiciones({ area: id, is_active: true }),
    ]);
    setTecnologias(techs);
    setOps(evaluaciones);
    setPosicionesArea(posiciones);
    setCargado(true);
    return evaluaciones;
  }, []);

  const reiniciarAgregar = useCallback(() => {
    setPaso(1);
    setPanelCarga(null);
    setPlantillaIdsMarcadas([]);
    setBusquedaCatalogo('');
    setNuevaTechNombre('');
    setPlantillasMatch([]);
    setBuscandoPlantillas(false);
  }, []);

  useEffect(() => {
    setCargado(false);
    setOpSeguridadId(null);
    setGruposAbiertos([]);
    setPanelTechsAbierto(false);
    setFiltroTech('todos');
    setFiltroPosicion('todos');
    setFiltroNivel('todos');
    setBusqueda('');
    setOpsIdsSeleccionadas([]);
    setModoAgregar(false);
    reiniciarAgregar();
    void cargarArea(areaId);
  }, [areaId, cargarArea, reiniciarAgregar]);

  useEffect(() => {
    if (!cargado) {
      return;
    }
    if (
      initialPosicionId == null &&
      initialNivel == null &&
      !initialBusqueda
    ) {
      return;
    }
    if (initialPosicionId != null) {
      setFiltroPosicion(initialPosicionId);
    }
    if (initialNivel != null) {
      setFiltroNivel(initialNivel);
    }
    if (initialBusqueda) {
      setModoAgregar(true);
      setPaso(1);
      setBusquedaCatalogo(initialBusqueda);
    }
    onConsumedInitial?.();
  }, [
    cargado,
    initialPosicionId,
    initialNivel,
    initialBusqueda,
    onConsumedInitial,
  ]);

  // Búsqueda en el catálogo de la planta (paso 1).
  useEffect(() => {
    if (!modoAgregar) {
      setPlantillasMatch([]);
      setBuscandoPlantillas(false);
      return;
    }
    const q = busquedaCatalogo.trim();
    if (q.length < 2) {
      setPlantillasMatch([]);
      setBuscandoPlantillas(false);
      return;
    }
    let cancelled = false;
    const t = window.setTimeout(() => {
      setBuscandoPlantillas(true);
      void apiService
        .getEvaluacionesAll({ es_plantilla: true, search: q })
        .then((list) => {
          if (!cancelled) {
            setPlantillasMatch(list);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setPlantillasMatch([]);
          }
        })
        .finally(() => {
          if (!cancelled) {
            setBuscandoPlantillas(false);
          }
        });
    }, 280);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [modoAgregar, busquedaCatalogo]);

  const hayMarcadas = opsIdsSeleccionadas.length > 0;
  useEffect(() => {
    if (!hayMarcadas) {
      return;
    }
    const medir = () => {
      const nav = document.querySelector('nav[aria-label="Navegación principal"]');
      const top = nav?.getBoundingClientRect().top;
      setBarraBottom(
        top != null && top < window.innerHeight
          ? Math.round(window.innerHeight - top + 12)
          : 16,
      );
    };
    medir();
    window.addEventListener('resize', medir);
    return () => window.removeEventListener('resize', medir);
  }, [hayMarcadas]);

  const techsActivas = useMemo(
    () => tecnologias.filter((t) => t.is_active),
    [tecnologias],
  );

  const nombreTech = useCallback(
    (id: number) => tecnologias.find((t) => t.id === id)?.name || `#${id}`,
    [tecnologias],
  );

  const etiquetasOp = useCallback(
    (op: Evaluacion): string[] => {
      if (op.es_tronco_comun) {
        return ['Tronco común'];
      }
      return idsDeOp(op).map(nombreTech);
    },
    [nombreTech],
  );

  // ---------------------------------------------------------------------
  // Lista del área
  // ---------------------------------------------------------------------

  const posicionesConOps = useMemo(() => {
    const ids = new Set<number>();
    ops.forEach((op) => {
      const { id } = posicionDeOp(op);
      if (id != null) {
        ids.add(id);
      }
    });
    return ids;
  }, [ops]);

  const posicionesFiltro = useMemo(() => {
    const map = new Map<number, { id: number; nombre: string; sinOps: boolean }>();
    posicionesArea.forEach((p) => {
      map.set(p.id, {
        id: p.id,
        nombre: p.name,
        sinOps: !posicionesConOps.has(p.id),
      });
    });
    ops.forEach((op) => {
      const { id, nombre } = posicionDeOp(op);
      if (id != null && !map.has(id)) {
        map.set(id, { id, nombre, sinOps: false });
      }
    });
    return Array.from(map.values()).sort((a, b) =>
      a.nombre.localeCompare(b.nombre, 'es'),
    );
  }, [posicionesArea, posicionesConOps, ops]);

  const opsFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return ops.filter((op) => {
      if (filtroNivel !== 'todos' && nivelDeOp(op) !== filtroNivel) {
        return false;
      }
      const pos = posicionDeOp(op);
      if (filtroPosicion !== 'todos' && pos.id !== filtroPosicion) {
        return false;
      }
      const ids = idsDeOp(op);
      if (filtroTech === 'sin') {
        if (op.es_tronco_comun || ids.length > 0) {
          return false;
        }
      } else if (filtroTech === 'tronco') {
        if (!op.es_tronco_comun) {
          return false;
        }
      } else if (typeof filtroTech === 'number') {
        if (op.es_tronco_comun || !ids.includes(filtroTech)) {
          return false;
        }
      }
      if (!q) {
        return true;
      }
      return (
        (op.nombre || '').toLowerCase().includes(q) ||
        pos.nombre.toLowerCase().includes(q)
      );
    });
  }, [ops, busqueda, filtroNivel, filtroTech, filtroPosicion]);

  const grupos: GrupoOperacion[] = useMemo(() => {
    const map = new Map<string, GrupoOperacion>();
    opsFiltradas.forEach((op) => {
      const key = claveOperacion(op.nombre);
      const g = map.get(key) ?? { key, nombre: nombreBase(op.nombre), ops: [] };
      g.ops.push(op);
      map.set(key, g);
    });
    return Array.from(map.values()).sort((a, b) =>
      a.nombre.localeCompare(b.nombre, 'es'),
    );
  }, [opsFiltradas]);

  const totalOperacionesArea = useMemo(
    () => new Set(ops.map((op) => claveOperacion(op.nombre))).size,
    [ops],
  );

  const hayFiltros =
    busqueda.trim() !== '' ||
    filtroNivel !== 'todos' ||
    filtroPosicion !== 'todos' ||
    filtroTech !== 'todos';

  const limpiarFiltros = () => {
    setBusqueda('');
    setFiltroNivel('todos');
    setFiltroPosicion('todos');
    setFiltroTech('todos');
  };

  const opsSeleccionadasVisibles = useMemo(
    () => opsFiltradas.filter((op) => opsIdsSeleccionadas.includes(op.id)),
    [opsFiltradas, opsIdsSeleccionadas],
  );

  const gruposSeleccionados = useMemo(
    () =>
      grupos.filter((g) => g.ops.some((op) => opsIdsSeleccionadas.includes(op.id)))
        .length,
    [grupos, opsIdsSeleccionadas],
  );

  const todasVisiblesMarcadas =
    opsFiltradas.length > 0 &&
    opsFiltradas.every((op) => opsIdsSeleccionadas.includes(op.id));

  const toggleGrupo = (g: GrupoOperacion) => {
    const ids = g.ops.map((op) => op.id);
    const completo = ids.every((id) => opsIdsSeleccionadas.includes(id));
    setOpsIdsSeleccionadas((prev) =>
      completo
        ? prev.filter((id) => !ids.includes(id))
        : Array.from(new Set([...prev, ...ids])),
    );
  };

  const toggleTodasVisibles = () => {
    const ids = opsFiltradas.map((op) => op.id);
    setOpsIdsSeleccionadas((prev) =>
      todasVisiblesMarcadas
        ? prev.filter((id) => !ids.includes(id))
        : Array.from(new Set([...prev, ...ids])),
    );
  };

  const toggleGrupoAbierto = (key: string) => {
    setGruposAbiertos((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const toggleGuia = (abierta: boolean) => {
    setGuiaAbierta(abierta);
    try {
      window.localStorage.setItem(GUIA_KEY, abierta ? '0' : '1');
    } catch {
      // sin almacenamiento local: no pasa nada
    }
  };

  // ---------------------------------------------------------------------
  // Agregar operaciones
  // ---------------------------------------------------------------------

  const plantillasIdsEnArea = useMemo(() => {
    const ids = new Set<number>();
    ops.forEach((op) => {
      if (op.plantilla != null) {
        ids.add(op.plantilla);
      }
    });
    return ids;
  }, [ops]);

  const gruposCatalogo: GrupoPlantilla[] = useMemo(() => {
    const q = busquedaCatalogo.trim().toLowerCase();
    if (q.length < 2) {
      return [];
    }
    const map = new Map<string, GrupoPlantilla>();
    plantillasMatch
      .filter((p) => p.es_plantilla && (p.nombre || '').toLowerCase().includes(q))
      .forEach((p) => {
        const nivel = nivelDePlantilla(p);
        if (nivel == null) {
          return;
        }
        const key = claveOperacion(p.nombre);
        const g = map.get(key) ?? { key, nombre: nombreBase(p.nombre), porNivel: {} };
        g.porNivel[nivel as Nivel] = p;
        map.set(key, g);
      });
    return Array.from(map.values()).sort((a, b) =>
      a.nombre.localeCompare(b.nombre, 'es'),
    );
  }, [busquedaCatalogo, plantillasMatch]);

  const idsDeGrupoCatalogo = (g: GrupoPlantilla): number[] =>
    NIVELES.map((n) => g.porNivel[n]?.id).filter(
      (id): id is number => id != null,
    );

  const todasIdsCatalogo = useMemo(
    () => gruposCatalogo.flatMap((g) => idsDeGrupoCatalogo(g)),
    [gruposCatalogo],
  );

  const gruposCatalogoMarcados = gruposCatalogo.filter((g) =>
    idsDeGrupoCatalogo(g).some((id) => plantillaIdsMarcadas.includes(id)),
  );

  const toggleGrupoCatalogo = (g: GrupoPlantilla) => {
    const ids = idsDeGrupoCatalogo(g);
    const alguna = ids.some((id) => plantillaIdsMarcadas.includes(id));
    setPlantillaIdsMarcadas((prev) =>
      alguna
        ? prev.filter((id) => !ids.includes(id))
        : Array.from(new Set([...prev, ...ids])),
    );
  };

  const togglePlantilla = (id: number) => {
    setPlantillaIdsMarcadas((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const todasCatalogoMarcadas =
    todasIdsCatalogo.length > 0 &&
    todasIdsCatalogo.every((id) => plantillaIdsMarcadas.includes(id));

  const toggleTodasCatalogo = () => {
    setPlantillaIdsMarcadas(todasCatalogoMarcadas ? [] : [...todasIdsCatalogo]);
  };

  const irAPuestos = async () => {
    if (guardandoCarga || cargandoAsignacion) {
      return;
    }
    const porId = new Map(plantillasMatch.map((p) => [p.id, p]));
    const lista = plantillaIdsMarcadas
      .map((id) => porId.get(id))
      .filter((p): p is Evaluacion => p != null);
    if (lista.length === 0) {
      setError('Marca al menos una operación.');
      return;
    }
    setError(null);
    setCargandoAsignacion(true);
    try {
      const catalogs = await Promise.all(
        lista.map(async (pl) => {
          const cat = await apiService.getPlantillaCatalogoAreas(pl.id);
          const areaCat = cat.find((a) => a.area_id === areaId);
          return {
            plantilla: pl,
            posiciones: (areaCat?.posiciones ?? []) as PlantillaPosicionCatalogo[],
          };
        }),
      );
      const map = new Map<string, PosicionCargaOpcion>();
      for (const { plantilla, posiciones } of catalogs) {
        const nivel = nivelDePlantilla(plantilla);
        for (const pos of posiciones) {
          const key = `${pos.posicion_id}-${nivel ?? 'x'}`;
          const actual = map.get(key) ?? {
            key,
            posicion_id: pos.posicion_id,
            posicion_name: pos.posicion_name,
            nivel: nivel ?? 0,
            porPlantilla: {},
          };
          actual.porPlantilla[plantilla.id] = {
            nivel_posicion_id: pos.nivel_posicion_id,
            asignada: pos.asignada,
          };
          map.set(key, actual);
        }
      }
      const posiciones = Array.from(map.values());
      if (posiciones.length === 0) {
        setError(
          'Este área no tiene puestos activos en esos niveles. Actívalos en la pestaña Posiciones.',
        );
        return;
      }
      const prevSel = panelCarga?.selectedKeys;
      const disponibles = posiciones
        .filter((p) => Object.values(p.porPlantilla).some((x) => !x.asignada))
        .map((p) => p.key);
      setPanelCarga({
        plantillas: lista,
        posiciones,
        selectedKeys: prevSel
          ? disponibles.filter((k) => prevSel.includes(k))
          : disponibles,
        techId: panelCarga?.techId ?? '',
      });
      setPaso(2);
    } catch {
      setError('No se pudieron cargar los puestos de esas operaciones.');
    } finally {
      setCargandoAsignacion(false);
    }
  };

  /** Puestos (filas) y niveles (columnas) de la cuadrícula del paso 2. */
  const cuadricula = useMemo(() => {
    if (!panelCarga) {
      return null;
    }
    const puestos = new Map<number, string>();
    const niveles = new Set<number>();
    const celdas = new Map<string, PosicionCargaOpcion>();
    panelCarga.posiciones.forEach((p) => {
      puestos.set(p.posicion_id, p.posicion_name);
      niveles.add(p.nivel);
      celdas.set(p.key, p);
    });
    return {
      puestos: Array.from(puestos.entries())
        .map(([id, nombre]) => ({ id, nombre }))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
      niveles: Array.from(niveles).sort((a, b) => a - b),
      celdas,
    };
  }, [panelCarga]);

  const celdaDisponible = (p: PosicionCargaOpcion | undefined): boolean =>
    p != null && Object.values(p.porPlantilla).some((x) => !x.asignada);

  const keysDisponibles = useMemo(
    () =>
      panelCarga
        ? panelCarga.posiciones.filter(celdaDisponible).map((p) => p.key)
        : [],
    [panelCarga],
  );

  const toggleKeys = (keys: string[]) => {
    if (!panelCarga || keys.length === 0) {
      return;
    }
    const completo = keys.every((k) => panelCarga.selectedKeys.includes(k));
    setPanelCarga((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        selectedKeys: completo
          ? prev.selectedKeys.filter((k) => !keys.includes(k))
          : Array.from(new Set([...prev.selectedKeys, ...keys])),
      };
    });
  };

  const keysDePuesto = (posicionId: number) =>
    keysDisponibles.filter((k) => k.startsWith(`${posicionId}-`));

  const keysDeNivel = (nivel: number) =>
    keysDisponibles.filter((k) => k.endsWith(`-${nivel}`));

  /** Cuántas operaciones nuevas se crearían con la selección actual. */
  const resumenCarga = useMemo(() => {
    if (!panelCarga) {
      return { crear: 0, puestos: 0, operaciones: 0, yaExisten: 0 };
    }
    let crear = 0;
    let yaExisten = 0;
    const puestos = new Set<number>();
    const operaciones = new Set<string>();
    panelCarga.posiciones
      .filter((p) => panelCarga.selectedKeys.includes(p.key))
      .forEach((pos) => {
        panelCarga.plantillas.forEach((pl) => {
          const link = pos.porPlantilla[pl.id];
          if (!link) {
            return;
          }
          if (link.asignada) {
            yaExisten += 1;
            return;
          }
          crear += 1;
          puestos.add(pos.posicion_id);
          operaciones.add(claveOperacion(pl.nombre));
        });
      });
    return {
      crear,
      yaExisten,
      puestos: puestos.size,
      operaciones: operaciones.size,
    };
  }, [panelCarga]);

  const crearTechDesdeCarga = async () => {
    const name = nuevaTechNombre.trim();
    if (!name || creandoTech || guardandoCarga) {
      return;
    }
    setCreandoTech(true);
    setError(null);
    try {
      const creada = await apiService.createTecnologia({
        name,
        area: areaId,
        orden: tecnologias.length + 1,
        complejidad: 'basica',
        is_active: true,
      });
      await cargarArea(areaId);
      setNuevaTechNombre('');
      setPanelCarga((prev) => (prev ? { ...prev, techId: creada.id } : prev));
    } catch {
      setError('No se pudo crear la tecnología (solo un administrador puede).');
    } finally {
      setCreandoTech(false);
    }
  };

  const cancelarAgregar = () => {
    reiniciarAgregar();
    setModoAgregar(false);
  };

  const confirmarCarga = async () => {
    if (!panelCarga || guardandoCarga) {
      return;
    }
    const elegidas = panelCarga.posiciones.filter((p) =>
      panelCarga.selectedKeys.includes(p.key),
    );
    if (elegidas.length === 0) {
      setError('Marca al menos un puesto.');
      return;
    }
    setGuardandoCarga(true);
    setError(null);
    let creadas = 0;
    let omitidas = 0;
    let fallos = 0;
    const idsCreados = new Set<number>();
    try {
      for (const pl of panelCarga.plantillas) {
        for (const pos of elegidas) {
          const link = pos.porPlantilla[pl.id];
          if (!link) {
            continue;
          }
          if (link.asignada) {
            omitidas += 1;
            continue;
          }
          try {
            const res = await apiService.asignarPlantillaEnPosicion(
              pl.id,
              link.nivel_posicion_id,
            );
            creadas += res.creadas;
            omitidas += res.omitidas;
            if (res.creadas > 0 && res.evaluacion_id != null) {
              idsCreados.add(res.evaluacion_id);
            }
          } catch {
            fallos += 1;
          }
        }
      }

      const opsFrescas = await cargarArea(areaId);
      // Solo las operaciones recién creadas: nunca tocar las que ya existían.
      const nuevas = opsFrescas.filter((op) => idsCreados.has(op.id));
      const techId = panelCarga.techId;
      if (techId !== '' && nuevas.length > 0) {
        for (const op of nuevas) {
          try {
            const patch =
              techId === 'tronco'
                ? patchMarcarTronco(op, true)
                : patchToggleTech(op, techId, true);
            const updated = await apiService.patchEvaluacion(op.id, patch);
            setOps((prev) =>
              prev.map((e) => (e.id === op.id ? { ...e, ...updated } : e)),
            );
          } catch {
            fallos += 1;
          }
        }
      }

      const nombrePrimera = nombreBase(panelCarga.plantillas[0]?.nombre);
      reiniciarAgregar();
      setModoAgregar(false);
      setFiltroPosicion('todos');
      setFiltroNivel('todos');
      setFiltroTech('todos');
      if (gruposCatalogoMarcados.length <= 1 && nombrePrimera) {
        setBusqueda(nombrePrimera);
        setGruposAbiertos([claveOperacion(nombrePrimera)]);
      }
      setOpsIdsSeleccionadas([]);

      if (fallos > 0) {
        setError(
          `Se agregaron ${creadas}, pero ${fallos} tuvieron error. Revisa la lista e inténtalo otra vez.`,
        );
      } else if (creadas === 0) {
        showInfo('Esas operaciones ya estaban en los puestos elegidos.');
      } else {
        showSuccess(
          `Listo: se agregaron ${creadas} al área (una por puesto y nivel)${
            omitidas > 0 ? `; ${omitidas} ya existían` : ''
          }.`,
        );
      }
    } finally {
      setGuardandoCarga(false);
    }
  };

  // ---------------------------------------------------------------------
  // Tecnología y seguridad
  // ---------------------------------------------------------------------

  const patchMarcarTronco = (
    op: Evaluacion,
    on: boolean,
  ): Parameters<typeof apiService.patchEvaluacion>[1] => ({
    es_tronco_comun: on,
    tecnologia_ids: [],
    es_prerrequisito_seguridad: on
      ? Boolean(op.es_prerrequisito_seguridad)
      : false,
    tronco_prioritario: on ? Boolean(op.tronco_prioritario) : false,
    nivel_seguridad: on ? op.nivel_seguridad ?? null : null,
  });

  const patchToggleTech = (
    op: Evaluacion,
    techId: number,
    on: boolean,
  ): Parameters<typeof apiService.patchEvaluacion>[1] => {
    const actuales = idsDeOp(op);
    const next = on
      ? Array.from(new Set([...actuales, techId]))
      : actuales.filter((id) => id !== techId);
    const keepCandado =
      next.length > 0 &&
      Boolean(op.es_prerrequisito_seguridad && !op.es_tronco_comun);
    return {
      es_tronco_comun: false,
      tecnologia_ids: next,
      es_prerrequisito_seguridad: keepCandado,
      tronco_prioritario: false,
      nivel_seguridad: keepCandado ? op.nivel_seguridad ?? null : null,
    };
  };

  const patchQuitarEtiqueta = (): Parameters<
    typeof apiService.patchEvaluacion
  >[1] => ({
    es_tronco_comun: false,
    tecnologia_ids: [],
    es_prerrequisito_seguridad: false,
    tronco_prioritario: false,
    nivel_seguridad: null,
  });

  const guardarEtiqueta = async (
    op: Evaluacion,
    patch: Parameters<typeof apiService.patchEvaluacion>[1],
  ) => {
    setSavingId(op.id);
    try {
      const updated = await apiService.patchEvaluacion(op.id, patch);
      setOps((prev) =>
        prev.map((e) => (e.id === op.id ? { ...e, ...updated } : e)),
      );
    } catch {
      setError('No se pudo guardar el cambio.');
    } finally {
      setSavingId(null);
    }
  };

  const necesitaTechMasiva =
    accionMasiva === 'anadir-tech' || accionMasiva === 'quitar-tech';

  const aplicarMasivo = async () => {
    const destino = opsSeleccionadasVisibles;
    if (destino.length === 0 || bulkProgreso) {
      return;
    }
    if (necesitaTechMasiva && techMasivaId === '') {
      setError('Elige qué tecnología.');
      return;
    }
    const techNombre = techMasivaId === '' ? '' : nombreTech(techMasivaId);
    const cuantas = `${plural(gruposSeleccionados, 'operación', 'operaciones')} (${plural(
      destino.length,
      'puesto/nivel',
      'puestos/niveles',
    )})`;
    const mensajes: Record<AccionMasiva, { title: string; message: string }> = {
      'anadir-tech': {
        title: `Poner «${techNombre}»`,
        message: `Se pondrá la tecnología «${techNombre}» en ${cuantas}. Si alguna era tronco común, deja de serlo.`,
      },
      'quitar-tech': {
        title: `Quitar «${techNombre}»`,
        message: `Se quitará la tecnología «${techNombre}» de ${cuantas}.`,
      },
      tronco: {
        title: 'Marcar como tronco común',
        message: `${cuantas} quedarán como tronco común (aplican a todas las tecnologías). Se les quitan las tecnologías que tengan.`,
      },
      'quitar-etiqueta': {
        title: 'Dejar sin tecnología',
        message: `Se quitará la tecnología y el tronco común de ${cuantas}.`,
      },
    };
    const ok = await confirm({
      ...mensajes[accionMasiva],
      confirmLabel: 'Sí, aplicar',
      danger: accionMasiva === 'quitar-tech' || accionMasiva === 'quitar-etiqueta',
    });
    if (!ok) {
      return;
    }

    setError(null);
    const n = destino.length;
    setBulkProgreso({ hecho: 0, total: n });
    let fallos = 0;
    let indice = 0;
    let hechos = 0;
    const worker = async () => {
      while (indice < destino.length) {
        const op = destino[indice];
        indice += 1;
        let patch: Parameters<typeof apiService.patchEvaluacion>[1];
        switch (accionMasiva) {
          case 'anadir-tech':
            patch = patchToggleTech(op, techMasivaId as number, true);
            break;
          case 'quitar-tech':
            patch = patchToggleTech(op, techMasivaId as number, false);
            break;
          case 'tronco':
            patch = patchMarcarTronco(op, true);
            break;
          case 'quitar-etiqueta':
            patch = patchQuitarEtiqueta();
            break;
          default: {
            const _exhaustive: never = accionMasiva;
            throw new Error(`Acción no soportada: ${_exhaustive}`);
          }
        }
        try {
          const updated = await apiService.patchEvaluacion(op.id, patch);
          setOps((prev) =>
            prev.map((e) => (e.id === op.id ? { ...e, ...updated } : e)),
          );
        } catch {
          fallos += 1;
        }
        hechos += 1;
        setBulkProgreso({ hecho: hechos, total: n });
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, n) }, () => worker()));
    setBulkProgreso(null);
    if (fallos > 0) {
      setError(
        `Terminó con ${plural(fallos, 'error', 'errores')} de ${n}. Revisa la lista e inténtalo otra vez.`,
      );
    } else {
      setOpsIdsSeleccionadas([]);
      showSuccess(`Listo: cambios guardados en ${cuantas}.`);
    }
  };

  const marcarCandadoN1 = (op: Evaluacion, on: boolean) => {
    void guardarEtiqueta(op, {
      es_tronco_comun: on || Boolean(op.es_tronco_comun),
      tecnologia_ids: on ? [] : idsDeOp(op),
      es_prerrequisito_seguridad: on,
      tronco_prioritario: on,
      nivel_seguridad: on ? 1 : null,
    });
  };

  const marcarCandadoTech = (op: Evaluacion, nivel: 1 | 2, on: boolean) => {
    void guardarEtiqueta(op, {
      es_tronco_comun: false,
      tecnologia_ids: idsDeOp(op),
      es_prerrequisito_seguridad: on,
      tronco_prioritario: false,
      nivel_seguridad: on ? nivel : null,
    });
  };

  const renderSeguridad = (op: Evaluacion) => {
    const ids = idsDeOp(op);
    const tieneTechs = !op.es_tronco_comun && ids.length > 0;
    const esCandadoTech = Boolean(
      op.es_prerrequisito_seguridad && !op.es_tronco_comun,
    );
    const guardando = savingId === op.id;
    return (
      <div className="f2-embed-detail">
        <div className="f2-embed-detail__head">
          <h4 className="f2-embed-detail__title">
            Requisito de seguridad
          </h4>
          <button
            type="button"
            className="f2-embed-detail__close"
            onClick={() => setOpSeguridadId(null)}
            aria-label="Cerrar seguridad"
          >
            <FaTimes />
          </button>
        </div>
        <p className="f2-embed-detail__hint">
          Marca si esta operación debe aprobarse antes de avanzar de nivel.
        </p>
        {guardando && (
          <p className="f2-embed-detail__saving" aria-live="polite">
            Guardando…
          </p>
        )}
        <div className="f2-embed-detail__candados">
          {tieneTechs ? (
            <>
              <label className="f2-embed-toggle">
                <input
                  type="checkbox"
                  disabled={guardando}
                  checked={esCandadoTech && op.nivel_seguridad === 1}
                  onChange={(e) => marcarCandadoTech(op, 1, e.target.checked)}
                />
                <span>Obligatoria para Nivel 1 de la línea</span>
              </label>
              <label className="f2-embed-toggle">
                <input
                  type="checkbox"
                  disabled={guardando}
                  checked={esCandadoTech && op.nivel_seguridad === 2}
                  onChange={(e) => marcarCandadoTech(op, 2, e.target.checked)}
                />
                <span>Obligatoria para Nivel 2 de la línea</span>
              </label>
            </>
          ) : (
            <label className="f2-embed-toggle">
              <input
                type="checkbox"
                disabled={guardando}
                checked={Boolean(
                  op.es_prerrequisito_seguridad && op.es_tronco_comun,
                )}
                onChange={(e) => marcarCandadoN1(op, e.target.checked)}
              />
              <span>Obligatoria para Nivel 1 (tronco común)</span>
            </label>
          )}
        </div>
      </div>
    );
  };

  /** Resumen de tecnología de una operación con todas sus copias. */
  const resumenTechGrupo = (g: GrupoOperacion) => {
    const cuenta = new Map<string, number>();
    let sin = 0;
    g.ops.forEach((op) => {
      const labels = etiquetasOp(op);
      if (labels.length === 0) {
        sin += 1;
      }
      labels.forEach((l) => cuenta.set(l, (cuenta.get(l) ?? 0) + 1));
    });
    const total = g.ops.length;
    const chips = Array.from(cuenta.entries()).map(([label, n]) => ({
      label: n === total ? label : `${label} (${n} de ${total})`,
      tipo: label === 'Tronco común' ? 'tronco' : 'tech',
    }));
    if (sin > 0) {
      chips.push({
        label: sin === total ? 'Sin tecnología' : `Sin tecnología (${sin} de ${total})`,
        tipo: 'sin',
      });
    }
    return chips;
  };

  const estadoCelda = (op: Evaluacion): 'tronco' | 'tech' | 'sin' => {
    if (op.es_tronco_comun) return 'tronco';
    return idsDeOp(op).length > 0 ? 'tech' : 'sin';
  };

  // ---------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------

  const extras = (
    <>
      {confirmDialog}
      <ToastContainer toasts={toasts} onRemoveToast={removeToast} />
    </>
  );

  if (!cargado) {
    return (
      <div className="f2-embed">
        <p className="f2-embed-loading">Cargando operaciones…</p>
      </div>
    );
  }

  const errorBanner = error && (
    <div className="f2-embed-error f2-op-error" role="alert">
      <span>{error}</span>
      <button
        type="button"
        className="f2-op-error__close"
        onClick={() => setError(null)}
        aria-label="Cerrar mensaje"
      >
        <FaTimes />
      </button>
    </div>
  );

  if (modoAgregar) {
    return (
      <div className="f2-embed">
        {extras}
        {errorBanner}
        <header className="f2-embed-intro f2-embed-intro--row">
          <div>
            <h3 className="f2-embed-intro__title">Agregar operaciones al área</h3>
            <p className="f2-embed-intro__text">
              Elige la operación, a qué puestos y niveles va, y su tecnología.
            </p>
          </div>
          <button
            type="button"
            className="f2-embed-bulk__btn"
            disabled={guardandoCarga}
            onClick={cancelarAgregar}
          >
            Cancelar
          </button>
        </header>

        <ol className="f2-op-steps" aria-label="Pasos">
          {(
            [
              [1, '¿Qué operación?'],
              [2, '¿A qué puestos?'],
              [3, 'Tecnología y confirmar'],
            ] as const
          ).map(([n, label]) => (
            <li
              key={n}
              className={`f2-op-steps__item${paso === n ? ' is-current' : ''}${
                paso > n ? ' is-done' : ''
              }`}
              aria-current={paso === n ? 'step' : undefined}
            >
              <span className="f2-op-steps__num">{paso > n ? '✓' : n}</span>
              <span>{label}</span>
            </li>
          ))}
        </ol>

        {paso === 1 && (
          <section className="f2-embed-panel">
            <div className="f2-embed-panel__body">
              <div className="f2-embed-toolbar">
                <div className="f2-embed-search">
                  <FaSearch aria-hidden />
                  <input
                    type="search"
                    placeholder="Escribe el nombre de la operación (ej. bobst)"
                    value={busquedaCatalogo}
                    onChange={(e) => setBusquedaCatalogo(e.target.value)}
                    aria-label="Buscar operación en el catálogo de la planta"
                    autoFocus
                  />
                </div>
              </div>
              {busquedaCatalogo.trim().length < 2 ? (
                <p className="f2-embed-empty">
                  Escribe al menos 2 letras para buscar.
                </p>
              ) : buscandoPlantillas ? (
                <p className="f2-embed-empty">Buscando…</p>
              ) : gruposCatalogo.length === 0 ? (
                <p className="f2-embed-empty">
                  No se encontró «{busquedaCatalogo.trim()}». Revisa cómo está
                  escrito o pide que la den de alta en Gestión de Plantillas.
                </p>
              ) : (
                <>
                  <div className="f2-op-list-head">
                    <span className="f2-embed-panel__meta">
                      {plural(gruposCatalogo.length, 'operación encontrada', 'operaciones encontradas')}
                    </span>
                    <button
                      type="button"
                      className="f2-embed-bulk__btn"
                      onClick={toggleTodasCatalogo}
                    >
                      {todasCatalogoMarcadas ? 'Desmarcar todas' : 'Marcar todas'}
                    </button>
                  </div>
                  <ul className="f2-op-cat-list">
                    {gruposCatalogo.map((g) => {
                      const ids = idsDeGrupoCatalogo(g);
                      const marcadas = ids.filter((id) =>
                        plantillaIdsMarcadas.includes(id),
                      );
                      const enArea = ids.filter((id) => plantillasIdsEnArea.has(id));
                      return (
                        <li
                          key={g.key}
                          className={`f2-op-cat${marcadas.length > 0 ? ' is-selected' : ''}`}
                        >
                          <label className="f2-op-cat__main">
                            <input
                              type="checkbox"
                              checked={marcadas.length > 0}
                              onChange={() => toggleGrupoCatalogo(g)}
                            />
                            <span className="f2-op-cat__nombre">{g.nombre}</span>
                          </label>
                          <div
                            className="f2-op-cat__niveles"
                            role="group"
                            aria-label={`Niveles de ${g.nombre}`}
                          >
                            {NIVELES.map((n) => {
                              const pl = g.porNivel[n];
                              if (!pl) {
                                return (
                                  <span
                                    key={n}
                                    className="f2-op-nivel f2-op-nivel--none"
                                    title="No existe en el catálogo"
                                  >
                                    N{n}
                                  </span>
                                );
                              }
                              const on = plantillaIdsMarcadas.includes(pl.id);
                              return (
                                <button
                                  key={n}
                                  type="button"
                                  aria-pressed={on}
                                  title={`Nivel ${n}`}
                                  className={`f2-op-nivel${on ? ' is-on' : ''}`}
                                  onClick={() => togglePlantilla(pl.id)}
                                >
                                  N{n}
                                </button>
                              );
                            })}
                          </div>
                          {enArea.length > 0 && (
                            <span className="f2-op-cat__nota">
                              Ya está en el área en algunos puestos
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </div>
            <div className="f2-op-footer">
              <span className="f2-op-footer__info">
                {gruposCatalogoMarcados.length > 0
                  ? `${plural(gruposCatalogoMarcados.length, 'operación marcada', 'operaciones marcadas')}`
                  : 'Marca una o más operaciones'}
              </span>
              <button
                type="button"
                className="f2-embed-plantillas-hint__btn"
                disabled={plantillaIdsMarcadas.length === 0 || cargandoAsignacion}
                onClick={() => void irAPuestos()}
              >
                {cargandoAsignacion ? 'Cargando…' : 'Siguiente: elegir puestos →'}
              </button>
            </div>
          </section>
        )}

        {paso === 2 && panelCarga && cuadricula && (
          <section className="f2-embed-panel">
            <div className="f2-embed-panel__body">
              <p className="f2-embed-intro__text">
                Ya vienen marcados todos los puestos y niveles. Desmarca los que
                no apliquen. Toca el nombre de un puesto o de un nivel para
                marcar o desmarcar toda la fila o columna.
              </p>
              <div className="f2-op-list-head">
                <span className="f2-embed-panel__meta">
                  {panelCarga.selectedKeys.length} de {keysDisponibles.length} marcadas
                </span>
                <button
                  type="button"
                  className="f2-embed-bulk__btn"
                  disabled={keysDisponibles.length === 0}
                  onClick={() => toggleKeys(keysDisponibles)}
                >
                  {keysDisponibles.length > 0 &&
                  keysDisponibles.every((k) => panelCarga.selectedKeys.includes(k))
                    ? 'Desmarcar todo'
                    : 'Marcar todo'}
                </button>
              </div>
              <div className="f2-op-grid-wrap">
                <table className="f2-op-grid">
                  <thead>
                    <tr>
                      <th scope="col">Puesto</th>
                      {cuadricula.niveles.map((n) => {
                        const keys = keysDeNivel(n);
                        const completo =
                          keys.length > 0 &&
                          keys.every((k) => panelCarga.selectedKeys.includes(k));
                        return (
                          <th key={n} scope="col">
                            <button
                              type="button"
                              className={`f2-op-grid__head-btn${completo ? ' is-on' : ''}`}
                              disabled={keys.length === 0}
                              onClick={() => toggleKeys(keys)}
                              aria-label={`Marcar o desmarcar Nivel ${n} en todos los puestos`}
                            >
                              Nivel {n}
                            </button>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {cuadricula.puestos.map((p) => {
                      const keys = keysDePuesto(p.id);
                      const completo =
                        keys.length > 0 &&
                        keys.every((k) => panelCarga.selectedKeys.includes(k));
                      return (
                        <tr key={p.id}>
                          <th scope="row">
                            <button
                              type="button"
                              className={`f2-op-grid__head-btn f2-op-grid__row-btn${completo ? ' is-on' : ''}`}
                              disabled={keys.length === 0}
                              onClick={() => toggleKeys(keys)}
                              aria-label={`Marcar o desmarcar todos los niveles de ${p.nombre}`}
                            >
                              {p.nombre}
                            </button>
                          </th>
                          {cuadricula.niveles.map((n) => {
                            const celda = cuadricula.celdas.get(`${p.id}-${n}`);
                            if (!celda) {
                              return (
                                <td key={n} className="f2-op-grid__cell is-none">
                                  —
                                </td>
                              );
                            }
                            if (!celdaDisponible(celda)) {
                              return (
                                <td key={n} className="f2-op-grid__cell is-done">
                                  Ya está
                                </td>
                              );
                            }
                            const on = panelCarga.selectedKeys.includes(celda.key);
                            return (
                              <td key={n} className="f2-op-grid__cell">
                                <label className="f2-op-grid__check">
                                  <input
                                    type="checkbox"
                                    checked={on}
                                    onChange={() => toggleKeys([celda.key])}
                                    aria-label={`${p.nombre}, Nivel ${n}`}
                                  />
                                </label>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="f2-op-footer">
              <button
                type="button"
                className="f2-embed-bulk__btn"
                onClick={() => setPaso(1)}
              >
                ← Atrás
              </button>
              <button
                type="button"
                className="f2-embed-plantillas-hint__btn"
                disabled={resumenCarga.crear === 0}
                onClick={() => setPaso(3)}
              >
                Siguiente: tecnología →
              </button>
            </div>
          </section>
        )}

        {paso === 3 && panelCarga && (
          <section className="f2-embed-panel">
            <div className="f2-embed-panel__body">
              <label className="f2-op-field">
                <span className="f2-op-field__label">
                  ¿Qué tecnología llevan? (puedes dejarlo para después)
                </span>
                <select
                  value={panelCarga.techId === '' ? '' : String(panelCarga.techId)}
                  disabled={guardandoCarga || creandoTech}
                  onChange={(e) => {
                    const v = e.target.value;
                    setPanelCarga((prev) =>
                      prev
                        ? {
                            ...prev,
                            techId:
                              v === '' ? '' : v === 'tronco' ? 'tronco' : Number(v),
                          }
                        : prev,
                    );
                  }}
                >
                  <option value="">Sin tecnología por ahora</option>
                  <option value="tronco">Tronco común (todas las tecnologías)</option>
                  {techsActivas.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <details className="f2-op-nueva-tech">
                <summary>¿No está la tecnología? Créala aquí</summary>
                <div className="f2-embed-tech-form">
                  <input
                    type="text"
                    placeholder="Nombre de la tecnología"
                    value={nuevaTechNombre}
                    disabled={guardandoCarga || creandoTech}
                    onChange={(e) => setNuevaTechNombre(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void crearTechDesdeCarga();
                      }
                    }}
                    aria-label="Nombre de nueva tecnología"
                  />
                  <button
                    type="button"
                    className="f2-embed-tech-form__crear"
                    disabled={guardandoCarga || creandoTech || !nuevaTechNombre.trim()}
                    onClick={() => void crearTechDesdeCarga()}
                  >
                    {creandoTech ? 'Creando…' : 'Crear'}
                  </button>
                </div>
              </details>

              <div className="f2-op-resumen" aria-live="polite">
                <p className="f2-op-resumen__titulo">Resumen</p>
                <p>
                  Se va{resumenCarga.operaciones === 1 ? '' : 'n'} a agregar{' '}
                  <strong>{plural(resumenCarga.operaciones, 'operación', 'operaciones')}</strong>{' '}
                  en <strong>{plural(resumenCarga.puestos, 'puesto', 'puestos')}</strong>{' '}
                  ({resumenCarga.crear} en total, una por cada puesto y nivel).
                </p>
                <ul className="f2-op-resumen__lista">
                  {Array.from(
                    new Set(panelCarga.plantillas.map((pl) => nombreBase(pl.nombre))),
                  ).map((nombre) => (
                    <li key={nombre}>{nombre}</li>
                  ))}
                </ul>
                <p>
                  Tecnología:{' '}
                  <strong>
                    {panelCarga.techId === ''
                      ? 'ninguna por ahora'
                      : panelCarga.techId === 'tronco'
                        ? 'tronco común'
                        : nombreTech(panelCarga.techId)}
                  </strong>
                </p>
                {resumenCarga.yaExisten > 0 && (
                  <p className="f2-op-resumen__nota">
                    {plural(resumenCarga.yaExisten, 'ya existía', 'ya existían')} y no
                    se {resumenCarga.yaExisten === 1 ? 'toca' : 'tocan'}.
                  </p>
                )}
              </div>
            </div>
            <div className="f2-op-footer">
              <button
                type="button"
                className="f2-embed-bulk__btn"
                disabled={guardandoCarga}
                onClick={() => setPaso(2)}
              >
                ← Atrás
              </button>
              <button
                type="button"
                className="f2-embed-plantillas-hint__btn"
                disabled={guardandoCarga || resumenCarga.crear === 0}
                onClick={() => void confirmarCarga()}
              >
                {guardandoCarga ? 'Agregando…' : 'Agregar al área'}
              </button>
            </div>
          </section>
        )}
      </div>
    );
  }

  return (
    <div
      className={`f2-embed${
        opsSeleccionadasVisibles.length > 0 ? ' f2-embed--con-barra' : ''
      }`}
    >
      {extras}
      {errorBanner}
      <header className="f2-embed-intro f2-embed-intro--row">
        <div>
          <h3 className="f2-embed-intro__title">Operaciones del área</h3>
          <p className="f2-embed-intro__text">
            {plural(totalOperacionesArea, 'operación', 'operaciones')} en este área.
          </p>
        </div>
        <button
          type="button"
          className="f2-embed-plantillas-hint__btn"
          onClick={() => {
            reiniciarAgregar();
            setModoAgregar(true);
          }}
        >
          + Agregar operaciones
        </button>
      </header>

      <details
        className="f2-embed-guide"
        open={guiaAbierta}
        onToggle={(e) => toggleGuia((e.target as HTMLDetailsElement).open)}
      >
        <summary className="f2-embed-guide__summary">¿Cómo se usa?</summary>
        <ol className="f2-embed-guide__list">
          <li>
            <strong>Agrega operaciones</strong> con el botón rojo: eliges la
            operación, los puestos y niveles, y su tecnología.
          </li>
          <li>
            <strong>Ponles tecnología:</strong> marca las operaciones en la
            lista y elige qué hacer en la barra de abajo.
          </li>
          <li>
            Cada operación muestra en qué <strong>puestos y niveles</strong>{' '}
            está. Toca «Ver puestos» para el detalle y la seguridad.
          </li>
        </ol>
      </details>

      <section className="f2-op-filtros" aria-label="Buscar y filtrar">
        <div className="f2-embed-search f2-op-filtros__search">
          <FaSearch aria-hidden />
          <input
            type="search"
            placeholder="Buscar operación…"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            aria-label="Buscar operación en el área"
          />
        </div>
        <label className="f2-op-field f2-op-field--inline">
          <span className="f2-op-field__label">Puesto</span>
          <select
            value={String(filtroPosicion)}
            onChange={(e) =>
              setFiltroPosicion(
                e.target.value === 'todos' ? 'todos' : Number(e.target.value),
              )
            }
          >
            <option value="todos">Todos</option>
            {posicionesFiltro.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
                {p.sinOps ? ' (sin operaciones)' : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="f2-op-field f2-op-field--inline">
          <span className="f2-op-field__label">Nivel</span>
          <select
            value={String(filtroNivel)}
            onChange={(e) =>
              setFiltroNivel(
                e.target.value === 'todos' ? 'todos' : Number(e.target.value),
              )
            }
          >
            <option value="todos">Todos</option>
            {NIVELES.map((n) => (
              <option key={n} value={n}>
                Nivel {n}
              </option>
            ))}
          </select>
        </label>
        <label className="f2-op-field f2-op-field--inline">
          <span className="f2-op-field__label">Tecnología</span>
          <select
            value={String(filtroTech)}
            onChange={(e) => {
              const v = e.target.value;
              setFiltroTech(
                v === 'todos' || v === 'sin' || v === 'tronco' ? v : Number(v),
              );
            }}
          >
            <option value="todos">Todas</option>
            <option value="sin">Sin tecnología</option>
            <option value="tronco">Tronco común</option>
            {techsActivas.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        {hayFiltros && (
          <button
            type="button"
            className="f2-embed-bulk__btn f2-op-filtros__limpiar"
            onClick={limpiarFiltros}
          >
            Quitar filtros
          </button>
        )}
      </section>

      <section className="f2-embed-panel f2-embed-panel--list" aria-label="Operaciones">
        <div className="f2-op-list-head f2-op-list-head--panel">
          <label className="f2-op-check-all">
            <input
              type="checkbox"
              checked={todasVisiblesMarcadas}
              disabled={grupos.length === 0 || Boolean(bulkProgreso)}
              onChange={toggleTodasVisibles}
            />
            <span>
              {!hayFiltros
                ? `Marcar todas (${grupos.length})`
                : grupos.length === 1
                  ? 'Marcar la que se ve'
                  : `Marcar las ${grupos.length} que se ven`}
            </span>
          </label>
          <span className="f2-op-legend" aria-hidden>
            <span className="f2-op-dot f2-op-dot--tech" /> con tecnología
            <span className="f2-op-dot f2-op-dot--tronco" /> tronco común
            <span className="f2-op-dot f2-op-dot--sin" /> sin tecnología
          </span>
        </div>

        {grupos.length === 0 ? (
          <div className="f2-embed-empty-block">
            <p className="f2-embed-empty">
              {hayFiltros
                ? 'No hay operaciones con esos filtros.'
                : 'Este área todavía no tiene operaciones. Usa «+ Agregar operaciones».'}
            </p>
            {hayFiltros && (
              <button type="button" className="f2-embed-bulk__btn" onClick={limpiarFiltros}>
                Quitar filtros
              </button>
            )}
          </div>
        ) : (
          <ul className="f2-op-list">
            {grupos.map((g) => {
              const ids = g.ops.map((op) => op.id);
              const nSel = ids.filter((id) => opsIdsSeleccionadas.includes(id)).length;
              const abierto = gruposAbiertos.includes(g.key);
              const puestos = Array.from(
                new Map(
                  g.ops.map((op) => {
                    const p = posicionDeOp(op);
                    return [p.id ?? -1, p.nombre] as const;
                  }),
                ).entries(),
              ).sort((a, b) => a[1].localeCompare(b[1], 'es'));
              const celda = new Map<string, Evaluacion>();
              g.ops.forEach((op) => {
                celda.set(`${posicionDeOp(op).id ?? -1}-${nivelDeOp(op)}`, op);
              });
              const conSeguridad = g.ops.some((op) => op.es_prerrequisito_seguridad);
              const guardandoGrupo =
                Boolean(bulkProgreso) || g.ops.some((op) => op.id === savingId);
              return (
                <li
                  key={g.key}
                  className={`f2-op-card${nSel > 0 ? ' is-selected' : ''}`}
                >
                  <div className="f2-op-card__head">
                    <label className="f2-op-card__check">
                      <input
                        type="checkbox"
                        checked={nSel === ids.length}
                        ref={(el) => {
                          if (el) el.indeterminate = nSel > 0 && nSel < ids.length;
                        }}
                        disabled={Boolean(bulkProgreso)}
                        onChange={() => toggleGrupo(g)}
                        aria-label={`Marcar ${g.nombre}`}
                      />
                    </label>
                    <div className="f2-op-card__body">
                      <span className="f2-op-card__nombre">
                        {g.nombre}
                        {conSeguridad && (
                          <FaLock
                            className="f2-op-card__lock"
                            title="Tiene requisito de seguridad"
                            aria-label="Tiene requisito de seguridad"
                          />
                        )}
                      </span>
                      <div className="f2-op-card__chips">
                        {resumenTechGrupo(g).map((c) => (
                          <span
                            key={c.label}
                            className={`f2-embed-chip${
                              c.tipo === 'tronco'
                                ? ' f2-embed-chip--tronco'
                                : c.tipo === 'tech'
                                  ? ' f2-embed-chip--tech'
                                  : ' f2-embed-chip--muted'
                            }`}
                          >
                            {c.label}
                          </span>
                        ))}
                        {guardandoGrupo && (
                          <span className="f2-embed-inline-saving">Guardando…</span>
                        )}
                      </div>
                    </div>
                    <table className="f2-op-mini" aria-label={`Puestos y niveles de ${g.nombre}`}>
                      <thead>
                        <tr>
                          <th />
                          {NIVELES.map((n) => (
                            <th key={n} scope="col">N{n}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {puestos.map(([pid, nombre]) => (
                          <tr key={pid}>
                            <th scope="row" title={nombre}>{nombre}</th>
                            {NIVELES.map((n) => {
                              const op = celda.get(`${pid}-${n}`);
                              return (
                                <td key={n}>
                                  {op ? (
                                    <span
                                      className={`f2-op-dot f2-op-dot--${estadoCelda(op)}`}
                                      title={`${nombre}, Nivel ${n}: ${
                                        etiquetasOp(op).join(', ') || 'sin tecnología'
                                      }`}
                                    />
                                  ) : (
                                    <span className="f2-op-dot f2-op-dot--none" title="No está" />
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <button
                      type="button"
                      className="f2-embed-bulk__btn f2-op-card__toggle"
                      aria-expanded={abierto}
                      onClick={() => toggleGrupoAbierto(g.key)}
                    >
                      {abierto ? 'Ocultar' : 'Ver puestos'}
                    </button>
                  </div>

                  {abierto && (
                    <ul className="f2-op-detail">
                      {[...g.ops]
                        .sort((a, b) => {
                          const pa = posicionDeOp(a).nombre.localeCompare(
                            posicionDeOp(b).nombre,
                            'es',
                          );
                          return pa !== 0 ? pa : (nivelDeOp(a) ?? 0) - (nivelDeOp(b) ?? 0);
                        })
                        .map((op) => {
                          const marcada = opsIdsSeleccionadas.includes(op.id);
                          const segAbierta = opSeguridadId === op.id;
                          const labels = etiquetasOp(op);
                          return (
                            <li key={op.id} className="f2-op-detail__row">
                              <div className="f2-op-detail__main">
                                <input
                                  type="checkbox"
                                  checked={marcada}
                                  disabled={Boolean(bulkProgreso)}
                                  onChange={() =>
                                    setOpsIdsSeleccionadas((prev) =>
                                      prev.includes(op.id)
                                        ? prev.filter((id) => id !== op.id)
                                        : [...prev, op.id],
                                    )
                                  }
                                  aria-label={`Marcar ${posicionDeOp(op).nombre} Nivel ${nivelDeOp(op) ?? '?'}`}
                                />
                                <span className="f2-op-detail__pos">
                                  {posicionDeOp(op).nombre} · Nivel {nivelDeOp(op) ?? '?'}
                                </span>
                                <span className="f2-op-detail__chips">
                                  {labels.length === 0 ? (
                                    <span className="f2-embed-chip f2-embed-chip--muted">
                                      Sin tecnología
                                    </span>
                                  ) : (
                                    labels.map((l) => (
                                      <span
                                        key={l}
                                        className={`f2-embed-chip${
                                          l === 'Tronco común'
                                            ? ' f2-embed-chip--tronco'
                                            : ' f2-embed-chip--tech'
                                        }`}
                                      >
                                        {l}
                                      </span>
                                    ))
                                  )}
                                </span>
                                <button
                                  type="button"
                                  className={`f2-embed-op-candado-btn${
                                    op.es_prerrequisito_seguridad ? ' has-candado' : ''
                                  }${segAbierta ? ' is-open' : ''}`}
                                  aria-expanded={segAbierta}
                                  onClick={() => setOpSeguridadId(segAbierta ? null : op.id)}
                                >
                                  {op.es_prerrequisito_seguridad && <FaLock aria-hidden />}{' '}
                                  Seguridad
                                </button>
                              </div>
                              {segAbierta && renderSeguridad(op)}
                            </li>
                          );
                        })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <details
        className="f2-embed-advanced"
        open={panelTechsAbierto}
        onToggle={(e) => setPanelTechsAbierto((e.target as HTMLDetailsElement).open)}
      >
        <summary className="f2-embed-advanced__summary">
          Administrar tecnologías del área ({tecnologias.length})
        </summary>
        <div className="f2-embed-advanced__body">
          <FormularioTecnologias
            areaId={areaId}
            tecnologias={tecnologias}
            onRefresh={async () => {
              await cargarArea(areaId);
            }}
            onError={setError}
          />
        </div>
      </details>

      {opsSeleccionadasVisibles.length > 0 && (
        <div
          className="f2-op-actionbar"
          role="region"
          aria-label="Acciones para las marcadas"
          style={{ bottom: barraBottom }}
        >
          <span className="f2-op-actionbar__count">
            {bulkProgreso
              ? `Aplicando… ${bulkProgreso.hecho} de ${bulkProgreso.total}`
              : `${plural(gruposSeleccionados, 'operación marcada', 'operaciones marcadas')}`}
          </span>
          <select
            value={accionMasiva}
            disabled={Boolean(bulkProgreso)}
            onChange={(e) => setAccionMasiva(e.target.value as AccionMasiva)}
            aria-label="Qué hacer"
          >
            {ACCIONES.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </select>
          {necesitaTechMasiva && (
            <select
              value={techMasivaId === '' ? '' : String(techMasivaId)}
              disabled={Boolean(bulkProgreso) || techsActivas.length === 0}
              onChange={(e) =>
                setTechMasivaId(e.target.value === '' ? '' : Number(e.target.value))
              }
              aria-label="Tecnología"
            >
              <option value="">Elige la tecnología…</option>
              {techsActivas.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            className="f2-embed-plantillas-hint__btn"
            disabled={Boolean(bulkProgreso) || (necesitaTechMasiva && techMasivaId === '')}
            onClick={() => void aplicarMasivo()}
          >
            Aplicar
          </button>
          <button
            type="button"
            className="f2-embed-bulk__btn"
            disabled={Boolean(bulkProgreso)}
            onClick={() => setOpsIdsSeleccionadas([])}
          >
            Desmarcar
          </button>
        </div>
      )}
    </div>
  );
};

export default Fase2MultihabilidadEmbed;
