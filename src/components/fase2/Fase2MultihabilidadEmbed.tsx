import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FaSearch, FaTimes } from 'react-icons/fa';
import {
  apiService,
  type Evaluacion,
  type PlantillaPosicionCatalogo,
  type Tecnologia,
} from '../../services/api';
import FormularioTecnologias from './Fase2FormularioTecnologias';
import {
  idsDeOp,
  nivelDeOp,
  posicionDeOp,
} from '../../utils/evaluacionEtiquetaUtils';
import './Fase2MultihabilidadEmbed.css';

type FiltroTech = 'todos' | 'sin' | 'tronco' | number;

type AccionMasiva = 'anadir-tech' | 'quitar-tech' | 'tronco' | 'quitar-etiqueta';

interface Fase2MultihabilidadEmbedProps {
  areaId: number;
  /** Atajo desde Posiciones: prefiltra lista. */
  initialPosicionId?: number | null;
  initialNivel?: number | null;
  initialBusqueda?: string;
  onConsumedInitial?: () => void;
}

interface PlantillaSugerida {
  plantilla: Evaluacion;
  nivel: number | null;
}

/** Posición unificada al cargar varias plantillas (puede haber N1 y N2). */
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

function nivelDePlantilla(p: Evaluacion): number | null {
  // Preferir «Nivel N» del nombre (campo nivel a veces queda en 1 en legado).
  const m = /^Nivel\s*([1-4])\b/i.exec(p.nombre || '');
  if (m) {
    return Number(m[1]);
  }
  if (p.nivel === 1 || p.nivel === 2 || p.nivel === 3 || p.nivel === 4) {
    return p.nivel;
  }
  return null;
}

const Fase2MultihabilidadEmbed: React.FC<Fase2MultihabilidadEmbedProps> = ({
  areaId,
  initialPosicionId = null,
  initialNivel = null,
  initialBusqueda = '',
  onConsumedInitial,
}) => {
  const [tecnologias, setTecnologias] = useState<Tecnologia[]>([]);
  const [ops, setOps] = useState<Evaluacion[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [cargado, setCargado] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [filtroNivel, setFiltroNivel] = useState<number | 'todos'>('todos');
  const [filtroTech, setFiltroTech] = useState<FiltroTech>('todos');
  const [filtroPosicion, setFiltroPosicion] = useState<number | 'todos'>('todos');
  const [opSeleccionadaId, setOpSeleccionadaId] = useState<number | null>(null);
  const [techMasivaId, setTechMasivaId] = useState<number | ''>('');
  const [accionMasiva, setAccionMasiva] = useState<AccionMasiva>('anadir-tech');
  const [panelTechsAbierto, setPanelTechsAbierto] = useState(false);
  const [bulkProgreso, setBulkProgreso] = useState<{
    hecho: number;
    total: number;
  } | null>(null);
  const [plantillasMatch, setPlantillasMatch] = useState<Evaluacion[]>([]);
  const [buscandoPlantillas, setBuscandoPlantillas] = useState(false);
  const [guardandoCarga, setGuardandoCarga] = useState(false);
  const [opsIdsSeleccionadas, setOpsIdsSeleccionadas] = useState<number[]>([]);
  const [plantillaIdsMarcadas, setPlantillaIdsMarcadas] = useState<number[]>([]);
  const [panelCarga, setPanelCarga] = useState<PanelCarga | null>(null);
  const [cargandoAsignacion, setCargandoAsignacion] = useState(false);
  const [modoCatalogo, setModoCatalogo] = useState(false);
  const [busquedaCatalogo, setBusquedaCatalogo] = useState('');
  const [nuevaTechNombre, setNuevaTechNombre] = useState('');
  const [creandoTech, setCreandoTech] = useState(false);

  const cargarArea = useCallback(async (id: number) => {
    setError(null);
    const [techs, evaluaciones] = await Promise.all([
      apiService.getTecnologias({ area_id: id }),
      apiService.getEvaluacionesAll({ area_id: id, es_plantilla: false }),
    ]);
    setTecnologias(techs);
    setOps(evaluaciones);
    setCargado(true);
  }, []);

  useEffect(() => {
    setCargado(false);
    setOpSeleccionadaId(null);
    setPanelTechsAbierto(false);
    setFiltroTech('todos');
    setFiltroPosicion('todos');
    setFiltroNivel('todos');
    setBusqueda('');
    setBusquedaCatalogo('');
    setModoCatalogo(false);
    setPlantillasMatch([]);
    setOpsIdsSeleccionadas([]);
    setPlantillaIdsMarcadas([]);
    setPanelCarga(null);
    void cargarArea(areaId);
  }, [areaId, cargarArea]);

  const cerrarModoCatalogo = useCallback(() => {
    setModoCatalogo(false);
    setPanelCarga(null);
    setPlantillaIdsMarcadas([]);
    setBusquedaCatalogo('');
    setNuevaTechNombre('');
    setPlantillasMatch([]);
    setBuscandoPlantillas(false);
  }, []);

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
      setPanelCarga((prev) =>
        prev ? { ...prev, techId: creada.id } : prev,
      );
    } catch {
      setError('No se pudo crear la tecnología (solo ADMIN).');
    } finally {
      setCreandoTech(false);
    }
  };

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
      setModoCatalogo(true);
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

  useEffect(() => {
    if (!panelCarga) {
      return;
    }
    const el = document.getElementById('f2-panel-confirmar-carga');
    el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [panelCarga]);

  // Catálogo de plantillas solo en modo carga.
  useEffect(() => {
    if (!modoCatalogo) {
      setPlantillasMatch([]);
      setBuscandoPlantillas(false);
      return;
    }
    const q = busquedaCatalogo.trim();
    if (q.length < 2) {
      setPlantillasMatch([]);
      setBuscandoPlantillas(false);
      setPlantillaIdsMarcadas([]);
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
  }, [modoCatalogo, busquedaCatalogo]);

  const techsActivas = useMemo(
    () => tecnologias.filter((t) => t.is_active),
    [tecnologias],
  );

  const etiquetasOp = (op: Evaluacion): string[] => {
    if (op.es_tronco_comun) {
      return ['Tronco'];
    }
    const ids = idsDeOp(op);
    if (ids.length === 0) {
      return [];
    }
    return ids
      .map((id) => tecnologias.find((t) => t.id === id)?.name || `#${id}`)
      .filter(Boolean);
  };

  const necesitaTechMasiva =
    accionMasiva === 'anadir-tech' || accionMasiva === 'quitar-tech';

  const posicionesFiltro = useMemo(() => {
    const map = new Map<number, string>();
    ops.forEach((op) => {
      const { id, nombre } = posicionDeOp(op);
      if (id != null) {
        map.set(id, nombre);
      }
    });
    return Array.from(map.entries())
      .map(([id, nombre]) => ({ id, nombre }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }, [ops]);

  const opsFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const filtradas = ops.filter((op) => {
      const nivelOp = nivelDeOp(op);
      if (filtroNivel !== 'todos' && nivelOp !== filtroNivel) {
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
      const hayNombre = (op.nombre || '').toLowerCase().includes(q);
      const hayPos = pos.nombre.toLowerCase().includes(q);
      return hayNombre || hayPos;
    });
    return filtradas.sort((a, b) => {
      const pa = posicionDeOp(a).nombre;
      const pb = posicionDeOp(b).nombre;
      const byPos = pa.localeCompare(pb, 'es');
      if (byPos !== 0) {
        return byPos;
      }
      return (a.nombre || '').localeCompare(b.nombre || '', 'es');
    });
  }, [ops, busqueda, filtroNivel, filtroTech, filtroPosicion]);

  const plantillasIdsEnArea = useMemo(() => {
    const ids = new Set<number>();
    ops.forEach((op) => {
      if (op.plantilla != null) {
        ids.add(op.plantilla);
      }
    });
    return ids;
  }, [ops]);

  /** Plantillas del catálogo que coinciden con la búsqueda (para marcar y cargar). */
  const plantillasParaCargar: PlantillaSugerida[] = useMemo(() => {
    const q = busquedaCatalogo.trim().toLowerCase();
    if (q.length < 2) {
      return [];
    }
    return plantillasMatch
      .filter((p) => {
        if (!p.es_plantilla) {
          return false;
        }
        return (p.nombre || '').toLowerCase().includes(q);
      })
      .map((plantilla) => ({
        plantilla,
        nivel: nivelDePlantilla(plantilla),
      }))
      .sort((a, b) =>
        (a.plantilla.nombre || '').localeCompare(b.plantilla.nombre || '', 'es'),
      );
  }, [busquedaCatalogo, plantillasMatch]);

  const plantillasPendientesEnArea = useMemo(
    () =>
      plantillasParaCargar.filter(
        (p) => !plantillasIdsEnArea.has(p.plantilla.id),
      ),
    [plantillasParaCargar, plantillasIdsEnArea],
  );

  const idsPlantillasPorNivel = useMemo(() => {
    const map: Record<1 | 2 | 3 | 4, number[]> = {
      1: [],
      2: [],
      3: [],
      4: [],
    };
    plantillasParaCargar.forEach((p) => {
      if (p.nivel === 1 || p.nivel === 2 || p.nivel === 3 || p.nivel === 4) {
        map[p.nivel].push(p.plantilla.id);
      }
    });
    return map;
  }, [plantillasParaCargar]);

  const nivelCatalogoCompleto = (n: 1 | 2 | 3 | 4): boolean => {
    const ids = idsPlantillasPorNivel[n];
    return (
      ids.length > 0 && ids.every((id) => plantillaIdsMarcadas.includes(id))
    );
  };

  const todasCatalogoMarcadas =
    plantillasParaCargar.length > 0 &&
    plantillasParaCargar.every((p) =>
      plantillaIdsMarcadas.includes(p.plantilla.id),
    );

  const opsSeleccionadasFiltradas = useMemo(
    () => opsFiltradas.filter((op) => opsIdsSeleccionadas.includes(op.id)),
    [opsFiltradas, opsIdsSeleccionadas],
  );

  const todasFiltradasSeleccionadas =
    opsFiltradas.length > 0 &&
    opsFiltradas.every((op) => opsIdsSeleccionadas.includes(op.id));

  const toggleOpSeleccionada = (opId: number) => {
    setOpsIdsSeleccionadas((prev) =>
      prev.includes(opId) ? prev.filter((id) => id !== opId) : [...prev, opId],
    );
  };

  const seleccionarTodasFiltradas = () => {
    setOpsIdsSeleccionadas((prev) => {
      const set = new Set(prev);
      opsFiltradas.forEach((op) => set.add(op.id));
      return Array.from(set);
    });
  };

  const limpiarSeleccionFiltradas = () => {
    const idsFiltradas = new Set(opsFiltradas.map((op) => op.id));
    setOpsIdsSeleccionadas((prev) => prev.filter((id) => !idsFiltradas.has(id)));
  };

  const togglePlantillaMarcada = (id: number) => {
    setPlantillaIdsMarcadas((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleMarcarNivelCatalogo = (n: 'todos' | 1 | 2 | 3 | 4) => {
    if (n === 'todos') {
      if (todasCatalogoMarcadas) {
        setPlantillaIdsMarcadas([]);
      } else {
        setPlantillaIdsMarcadas(
          plantillasParaCargar.map((p) => p.plantilla.id),
        );
      }
      return;
    }
    const idsNivel = idsPlantillasPorNivel[n];
    if (idsNivel.length === 0) {
      return;
    }
    const completo = idsNivel.every((id) => plantillaIdsMarcadas.includes(id));
    if (completo) {
      const quitar = new Set(idsNivel);
      setPlantillaIdsMarcadas((prev) => prev.filter((id) => !quitar.has(id)));
    } else {
      setPlantillaIdsMarcadas((prev) =>
        Array.from(new Set([...prev, ...idsNivel])),
      );
    }
  };

  const abrirPanelCarga = async (plantillas?: Evaluacion[]) => {
    if (guardandoCarga || cargandoAsignacion) {
      return;
    }
    const lista =
      plantillas ??
      plantillasParaCargar
        .filter((p) => plantillaIdsMarcadas.includes(p.plantilla.id))
        .map((p) => p.plantilla);
    if (lista.length === 0) {
      setError('Marca al menos una receta (plantilla) del catálogo.');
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
      const posiciones = Array.from(map.values()).sort((a, b) => {
        const byNivel = a.nivel - b.nivel;
        if (byNivel !== 0) return byNivel;
        return a.posicion_name.localeCompare(b.posicion_name, 'es');
      });
      if (posiciones.length === 0) {
        setError(
          'No hay posiciones activas del nivel de esas plantillas. Activa el nivel en la pestaña Posiciones.',
        );
        setPanelCarga(null);
        return;
      }
      const selectedKeys = posiciones
        .filter((p) =>
          Object.values(p.porPlantilla).some((x) => !x.asignada),
        )
        .map((p) => p.key);
      setPanelCarga({
        plantillas: lista,
        posiciones,
        selectedKeys,
        techId: '',
      });
    } catch {
      setError('No se pudieron cargar las posiciones para esas recetas.');
    } finally {
      setCargandoAsignacion(false);
    }
  };

  const confirmarCargaRecetas = async () => {
    if (!panelCarga || guardandoCarga) {
      return;
    }
    const elegidas = panelCarga.posiciones.filter((p) =>
      panelCarga.selectedKeys.includes(p.key),
    );
    if (elegidas.length === 0) {
      setError('Elige al menos una posición.');
      return;
    }
    setGuardandoCarga(true);
    setError(null);
    let creadas = 0;
    let omitidas = 0;
    let fallos = 0;
    const nombresCreados = new Set<string>();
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
            if (res.creadas > 0) {
              nombresCreados.add((pl.nombre || '').toLowerCase());
            }
          } catch {
            fallos += 1;
          }
        }
      }
      await cargarArea(areaId);
      // Recargar ops frescas para etiquetar
      const opsFrescas = await apiService.getEvaluacionesAll({
        area_id: areaId,
        es_plantilla: false,
      });
      setOps(opsFrescas);
      const nuevas = opsFrescas.filter((op) =>
        nombresCreados.has((op.nombre || '').toLowerCase()),
      );
      if (panelCarga.techId === 'tronco' && nuevas.length > 0) {
        for (const op of nuevas) {
          try {
            const updated = await apiService.patchEvaluacion(op.id, {
              es_tronco_comun: true,
              tecnologia_ids: [],
              es_prerrequisito_seguridad: Boolean(op.es_prerrequisito_seguridad),
              tronco_prioritario: Boolean(op.tronco_prioritario),
              nivel_seguridad: op.nivel_seguridad ?? null,
            });
            setOps((prev) =>
              prev.map((e) => (e.id === op.id ? { ...e, ...updated } : e)),
            );
          } catch {
            fallos += 1;
          }
        }
      } else if (typeof panelCarga.techId === 'number' && nuevas.length > 0) {
        const techId = panelCarga.techId;
        for (const op of nuevas) {
          try {
            const actuales = idsDeOp(op);
            const next = Array.from(new Set([...actuales, techId]));
            const updated = await apiService.patchEvaluacion(op.id, {
              es_tronco_comun: false,
              tecnologia_ids: next,
              es_prerrequisito_seguridad: false,
              tronco_prioritario: false,
              nivel_seguridad: null,
            });
            setOps((prev) =>
              prev.map((e) => (e.id === op.id ? { ...e, ...updated } : e)),
            );
          } catch {
            fallos += 1;
          }
        }
      }
      setOpsIdsSeleccionadas(nuevas.map((o) => o.id));
      setPanelCarga(null);
      setPlantillaIdsMarcadas([]);
      setBusquedaCatalogo('');
      setModoCatalogo(false);
      setPlantillasMatch([]);
      if (fallos > 0) {
        setError(
          `Carga parcial: ${creadas} creadas, ${omitidas} ya existían, ${fallos} con error.`,
        );
      } else if (creadas === 0 && omitidas > 0) {
        setError('Esas recetas ya estaban en las posiciones elegidas.');
      }
    } finally {
      setGuardandoCarga(false);
    }
  };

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
      setError('No se pudo guardar la etiqueta.');
    } finally {
      setSavingId(null);
    }
  };

  const aplicarMasivo = async (accion: AccionMasiva) => {
    const destino = opsSeleccionadasFiltradas;
    if (destino.length === 0 || bulkProgreso) {
      setError(
        'Selecciona una o más operaciones en la lista (paso 3) antes de aplicar.',
      );
      return;
    }
    if (
      (accion === 'anadir-tech' || accion === 'quitar-tech') &&
      techMasivaId === ''
    ) {
      setError('Elige una tecnología para la acción masiva.');
      return;
    }

    const techNombre =
      techMasivaId === ''
        ? ''
        : techsActivas.find((t) => t.id === techMasivaId)?.name ||
          `tech #${techMasivaId}`;
    const n = destino.length;
    const mensajes: Record<AccionMasiva, string> = {
      'anadir-tech': `¿Añadir «${techNombre}» a las ${n} operaciones seleccionadas? (se quita Tronco si estaba)`,
      'quitar-tech': `¿Quitar «${techNombre}» de las ${n} operaciones seleccionadas?`,
      tronco: `¿Marcar Tronco en las ${n} operaciones seleccionadas? (se quitan tecnologías)`,
      'quitar-etiqueta': `¿Quitar etiqueta (tronco/techs) de las ${n} operaciones seleccionadas?`,
    };
    if (!window.confirm(mensajes[accion])) {
      return;
    }

    setError(null);
    setBulkProgreso({ hecho: 0, total: n });
    let fallos = 0;
    const CONCURRENCY = 4;
    let indice = 0;
    let hechos = 0;

    const worker = async () => {
      while (indice < destino.length) {
        const i = indice;
        indice += 1;
        const op = destino[i];
        let patch: Parameters<typeof apiService.patchEvaluacion>[1];
        switch (accion) {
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
            const _exhaustive: never = accion;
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

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, n) }, () => worker()),
    );
    setBulkProgreso(null);
    if (fallos > 0) {
      setError(
        `Acción masiva terminó con ${fallos} error${fallos === 1 ? '' : 'es'} de ${n}.`,
      );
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

  const renderCandados = (op: Evaluacion) => {
    const ids = idsDeOp(op);
    const tieneTechs = !op.es_tronco_comun && ids.length > 0;
    const esCandadoTech = Boolean(
      op.es_prerrequisito_seguridad && !op.es_tronco_comun,
    );
    const guardando = savingId === op.id;

    return (
      <div className="f2-embed-detail">
        <div className="f2-embed-detail__head">
          <div>
            <h4 className="f2-embed-detail__title">Candados seguridad</h4>
            <span className="f2-embed-detail__nivel">{op.nombre}</span>
          </div>
          <button
            type="button"
            className="f2-embed-detail__close"
            onClick={() => setOpSeleccionadaId(null)}
            aria-label="Cerrar candados"
          >
            <FaTimes />
          </button>
        </div>
        {guardando && (
          <p className="f2-embed-detail__saving" aria-live="polite">
            Guardando...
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
                <span>Seguridad N1 (línea)</span>
              </label>
              <label className="f2-embed-toggle">
                <input
                  type="checkbox"
                  disabled={guardando}
                  checked={esCandadoTech && op.nivel_seguridad === 2}
                  onChange={(e) => marcarCandadoTech(op, 2, e.target.checked)}
                />
                <span>Seguridad N2 (línea)</span>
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
              <span>Seguridad N1 (tronco)</span>
            </label>
          )}
        </div>
        <p className="f2-embed-detail__hint">
          La tech se asigna en el paso 2 (lote). Aquí solo candados de seguridad.
        </p>
      </div>
    );
  };

  if (!cargado) {
    return (
      <div className="f2-embed">
        <p className="f2-embed-loading">Cargando catálogo multihabilidad...</p>
      </div>
    );
  }

  const bulkDisabled =
    Boolean(bulkProgreso) ||
    opsSeleccionadasFiltradas.length === 0 ||
    (necesitaTechMasiva && techMasivaId === '');

  const guiaRapida = (
    <details className="f2-embed-guide" open>
      <summary className="f2-embed-guide__summary">Guía rápida</summary>
      <ol className="f2-embed-guide__list">
        <li>
          En el área solo ves recetas <strong>ya cargadas</strong>. El buscador
          y los chips solo filtran esa lista.
        </li>
        <li>
          <strong>Etiqueta</strong> no pone la tecnología: muestra las que ya la
          tienen. Si están en «Sin etiqueta» y filtras una tech, sale vacío.
          Déjalo en Todas o Sin etiqueta.
        </li>
        <li>
          Para poner o quitar una tech: marca las filas y en{' '}
          <strong>Aplicar a seleccionadas</strong> elige Añadir o Quitar
          tecnología.
        </li>
        <li>
          Los chips de <strong>Posición</strong> solo salen si esa posición ya
          tiene recetas.
        </li>
        <li>
          <strong>Cargar del catálogo:</strong> busca la plantilla, márcala,
          Continuar, elige posiciones y tech, y guarda. Así aparece en puestos
          que todavía no la tenían.
        </li>
      </ol>
    </details>
  );

  return (
    <div className="f2-embed">
      {error && <p className="f2-embed-error">{error}</p>}

      {!modoCatalogo ? (
        <>
          <header className="f2-embed-intro f2-embed-intro--row">
            <div>
              <h3 className="f2-embed-intro__title">Recetas del área</h3>
              <p className="f2-embed-intro__text">
                Filtra, marca filas y aplica tech o candados. Para traer
                plantillas nuevas usa «Cargar del catálogo».
              </p>
            </div>
            <button
              type="button"
              className="f2-embed-plantillas-hint__btn"
              onClick={() => setModoCatalogo(true)}
            >
              Cargar del catálogo
            </button>
          </header>

          {guiaRapida}

          <section className="f2-embed-panel" aria-labelledby="f2-filtro-title">
            <div className="f2-embed-panel__head">
              <h4 id="f2-filtro-title" className="f2-embed-panel__title">
                Filtrar
              </h4>
              <span className="f2-embed-panel__meta">
                {opsFiltradas.length} de {ops.length}
              </span>
            </div>
            <div className="f2-embed-panel__body">
              <div className="f2-embed-toolbar">
                <div className="f2-embed-search">
                  <FaSearch aria-hidden />
                  <input
                    type="search"
                    placeholder="Buscar en el área…"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    aria-label="Buscar en operaciones del área"
                  />
                </div>
              </div>
              <div className="f2-embed-filter-group">
                <span className="f2-embed-filter-group__label">Nivel</span>
                <div
                  className="f2-embed-nivel-filters"
                  role="tablist"
                  aria-label="Filtrar por nivel"
                >
                  {(['todos', 1, 2, 3, 4] as const).map((n) => (
                    <button
                      key={String(n)}
                      type="button"
                      role="tab"
                      aria-selected={filtroNivel === n}
                      className={`f2-embed-nivel-chip${filtroNivel === n ? ' is-active' : ''}`}
                      onClick={() => setFiltroNivel(n)}
                    >
                      {n === 'todos' ? 'Todos' : `N${n}`}
                    </button>
                  ))}
                </div>
              </div>
              <div className="f2-embed-filter-group">
                <span className="f2-embed-filter-group__label">Posición</span>
                <div
                  className="f2-embed-nivel-filters f2-embed-tech-filters"
                  role="tablist"
                  aria-label="Filtrar por posición"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={filtroPosicion === 'todos'}
                    className={`f2-embed-nivel-chip${filtroPosicion === 'todos' ? ' is-active' : ''}`}
                    onClick={() => setFiltroPosicion('todos')}
                  >
                    Todas
                  </button>
                  {posicionesFiltro.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      role="tab"
                      aria-selected={filtroPosicion === p.id}
                      className={`f2-embed-nivel-chip${filtroPosicion === p.id ? ' is-active' : ''}`}
                      onClick={() => setFiltroPosicion(p.id)}
                    >
                      {p.nombre}
                    </button>
                  ))}
                </div>
              </div>
              <div className="f2-embed-filter-group">
                <span className="f2-embed-filter-group__label">Etiqueta</span>
                <div
                  className="f2-embed-nivel-filters f2-embed-tech-filters"
                  role="tablist"
                  aria-label="Filtrar por tecnología"
                >
                  {(
                    [
                      { key: 'todos' as const, label: 'Todas' },
                      { key: 'sin' as const, label: 'Sin etiqueta' },
                      { key: 'tronco' as const, label: 'Tronco' },
                      ...techsActivas.map((t) => ({
                        key: t.id as FiltroTech,
                        label: t.name,
                      })),
                    ] as { key: FiltroTech; label: string }[]
                  ).map((item) => (
                    <button
                      key={String(item.key)}
                      type="button"
                      role="tab"
                      aria-selected={filtroTech === item.key}
                      className={`f2-embed-nivel-chip${filtroTech === item.key ? ' is-active' : ''}`}
                      onClick={() => setFiltroTech(item.key)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section
            className="f2-embed-panel f2-embed-panel--accent"
            aria-labelledby="f2-lote-title"
          >
            <div className="f2-embed-panel__head">
              <h4 id="f2-lote-title" className="f2-embed-panel__title">
                Aplicar a seleccionadas
              </h4>
              <span className="f2-embed-panel__meta">
                {opsSeleccionadasFiltradas.length} sel. / {opsFiltradas.length}{' '}
                filtradas
              </span>
            </div>
            <div className="f2-embed-panel__body f2-embed-bulk">
              <p className="f2-embed-bulk__hint">
                Marca en la lista solo las operaciones que quieres cambiar.
              </p>
              <div className="f2-embed-bulk__row">
                <button
                  type="button"
                  className="f2-embed-bulk__btn"
                  disabled={opsFiltradas.length === 0 || Boolean(bulkProgreso)}
                  onClick={() =>
                    todasFiltradasSeleccionadas
                      ? limpiarSeleccionFiltradas()
                      : seleccionarTodasFiltradas()
                  }
                >
                  {todasFiltradasSeleccionadas
                    ? 'Quitar selección'
                    : 'Seleccionar filtradas'}
                </button>
                <label className="f2-embed-bulk__tech">
                  <span className="f2-embed-bulk__label">Qué hacer</span>
                  <select
                    value={accionMasiva}
                    disabled={Boolean(bulkProgreso)}
                    onChange={(e) =>
                      setAccionMasiva(e.target.value as AccionMasiva)
                    }
                    aria-label="Acción masiva"
                  >
                    <option value="anadir-tech">Añadir tecnología</option>
                    <option value="quitar-tech">Quitar tecnología</option>
                    <option value="tronco">Marcar Tronco</option>
                    <option value="quitar-etiqueta">Quitar etiqueta</option>
                  </select>
                </label>
                {necesitaTechMasiva && (
                  <label className="f2-embed-bulk__tech">
                    <span className="f2-embed-bulk__label">Tecnología</span>
                    <select
                      value={techMasivaId === '' ? '' : String(techMasivaId)}
                      disabled={
                        Boolean(bulkProgreso) || techsActivas.length === 0
                      }
                      onChange={(e) => {
                        const v = e.target.value;
                        setTechMasivaId(v === '' ? '' : Number(v));
                      }}
                      aria-label="Tecnología para acción masiva"
                    >
                      <option value="">Elegir…</option>
                      {techsActivas.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <button
                  type="button"
                  className="f2-embed-bulk__btn f2-embed-bulk__btn--primary f2-embed-bulk__apply"
                  disabled={bulkDisabled}
                  onClick={() => void aplicarMasivo(accionMasiva)}
                >
                  {bulkProgreso
                    ? `${bulkProgreso.hecho}/${bulkProgreso.total}…`
                    : `Aplicar a ${opsSeleccionadasFiltradas.length}`}
                </button>
              </div>
              {bulkProgreso && (
                <p className="f2-embed-bulk__progress" aria-live="polite">
                  Aplicando lote…
                </p>
              )}
            </div>
          </section>

          <section
            className="f2-embed-panel f2-embed-panel--list"
            aria-labelledby="f2-lista-title"
          >
            <div className="f2-embed-panel__head">
              <h4 id="f2-lista-title" className="f2-embed-panel__title">
                Operaciones en el área
              </h4>
              <span className="f2-embed-panel__meta">Una fila por posición</span>
            </div>
            <ul className="f2-embed-op-list">
              {opsFiltradas.map((op) => {
                const candadosAbiertos = opSeleccionadaId === op.id;
                const nivelOp = nivelDeOp(op);
                const pos = posicionDeOp(op);
                const guardando = savingId === op.id || Boolean(bulkProgreso);
                const tieneCandado = Boolean(op.es_prerrequisito_seguridad);
                const labels = etiquetasOp(op);
                const marcada = opsIdsSeleccionadas.includes(op.id);

                return (
                  <li key={op.id} className="f2-embed-op-item">
                    <div
                      className={`f2-embed-op-card${candadosAbiertos ? ' is-active' : ''}${marcada ? ' is-selected' : ''}`}
                    >
                      <div className="f2-embed-op-card__main">
                        <label className="f2-embed-op-row__check">
                          <input
                            type="checkbox"
                            checked={marcada}
                            disabled={Boolean(bulkProgreso)}
                            onChange={() => toggleOpSeleccionada(op.id)}
                            aria-label={`Seleccionar ${op.nombre}`}
                          />
                        </label>
                        <span className="f2-embed-op-row__nivel">
                          {nivelOp != null ? `N${nivelOp}` : 'N?'}
                        </span>
                        <div className="f2-embed-op-card__body">
                          <span className="f2-embed-op-row__nombre">
                            {op.nombre}
                          </span>
                          <span className="f2-embed-op-row__posicion">
                            {pos.nombre}
                          </span>
                          <div
                            className="f2-embed-op-row__chips"
                            aria-label="Tecnología asignada"
                          >
                            {labels.length === 0 ? (
                              <span className="f2-embed-chip f2-embed-chip--muted">
                                Sin etiqueta
                              </span>
                            ) : (
                              labels.map((label) => (
                                <span
                                  key={label}
                                  className={`f2-embed-chip${label === 'Tronco' ? ' f2-embed-chip--tronco' : ' f2-embed-chip--tech'}`}
                                >
                                  {label}
                                </span>
                              ))
                            )}
                            {guardando && (
                              <span className="f2-embed-inline-saving">
                                Guardando…
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="f2-embed-op-card__actions">
                          <button
                            type="button"
                            className={`f2-embed-op-candado-btn${tieneCandado ? ' has-candado' : ''}${candadosAbiertos ? ' is-open' : ''}`}
                            onClick={() =>
                              setOpSeleccionadaId(
                                candadosAbiertos ? null : op.id,
                              )
                            }
                            aria-expanded={candadosAbiertos}
                          >
                            Candados
                          </button>
                        </div>
                      </div>
                      {candadosAbiertos && renderCandados(op)}
                    </div>
                  </li>
                );
              })}
            </ul>
            {opsFiltradas.length === 0 && (
              <div className="f2-embed-empty-block">
                <p className="f2-embed-empty">
                  No hay operaciones con ese filtro. Usa «Cargar del catálogo»
                  para traer plantillas.
                </p>
              </div>
            )}
          </section>

          <details
            className="f2-embed-advanced"
            open={panelTechsAbierto}
            onToggle={(e) =>
              setPanelTechsAbierto((e.target as HTMLDetailsElement).open)
            }
          >
            <summary className="f2-embed-advanced__summary">
              Tecnologías del área ({tecnologias.length}) — opcional
            </summary>
            <div className="f2-embed-advanced__body">
              <FormularioTecnologias
                areaId={areaId}
                tecnologias={tecnologias}
                onRefresh={() => cargarArea(areaId)}
                onError={setError}
              />
            </div>
          </details>
        </>
      ) : (
        <>
          <header className="f2-embed-intro f2-embed-intro--row">
            <div>
              <h3 className="f2-embed-intro__title">Cargar del catálogo</h3>
              <p className="f2-embed-intro__text">
                {panelCarga
                  ? 'Paso 2 de 2: elige posiciones y tech, luego guarda en el área.'
                  : 'Paso 1 de 2: busca y marca plantillas, luego Continuar.'}
              </p>
            </div>
            <button
              type="button"
              className="f2-embed-bulk__btn"
              disabled={guardandoCarga}
              onClick={cerrarModoCatalogo}
            >
              Volver al área
            </button>
          </header>

          <details className="f2-embed-guide" open>
            <summary className="f2-embed-guide__summary">
              Cómo cargar del catálogo
            </summary>
            <ol className="f2-embed-guide__list">
              <li>
                Escribe al menos 2 letras. Aquí buscas{' '}
                <strong>plantillas de la planta</strong>, no las recetas que ya
                están en el área.
              </li>
              <li>
                Marca las que quieras. <strong>N1–N4</strong> o{' '}
                <strong>Todos</strong> marcan ese grupo de un jalón. Si dice
                «ya hay ops en el área», esa plantilla ya está en alguna
                posición.
              </li>
              <li>
                Pulsa <strong>Continuar</strong>. En el paso 2 marca las
                posiciones (nivel y puesto) donde debe crearse. «Ya asignada»
                no se vuelve a crear.
              </li>
              <li>
                La <strong>tecnología es opcional</strong>. Puedes dejar «Sin
                etiqueta ahora» y etiquetar después en el área, elegir una
                existente, Tronco, o crear una nueva.
              </li>
              <li>
                <strong>Guardar en el área</strong> crea las operaciones. Al
                volver, ya salen en la lista para filtrarlas y etiquetarlas.
              </li>
            </ol>
          </details>

          <section
            className={`f2-embed-panel${panelCarga ? ' f2-embed-panel--confirmar' : ''}`}
            aria-labelledby="f2-cargar-title"
          >
            <div className="f2-embed-panel__head">
              <h4 id="f2-cargar-title" className="f2-embed-panel__title">
                {panelCarga ? 'Confirmar en el área' : 'Elegir del catálogo'}
              </h4>
              <span className="f2-embed-panel__meta">
                {panelCarga
                  ? `${panelCarga.plantillas.length} elegida${panelCarga.plantillas.length === 1 ? '' : 's'}`
                  : busquedaCatalogo.trim().length >= 2
                    ? `${plantillaIdsMarcadas.length} marcadas / ${plantillasParaCargar.length}`
                    : 'Escribe 2+ letras'}
              </span>
            </div>
            <div className="f2-embed-panel__body">
              {panelCarga ? (
                <div
                  id="f2-panel-confirmar-carga"
                  className="f2-embed-plantillas-hint f2-embed-confirmar-carga"
                  aria-label="Confirmar carga de recetas"
                >
                  <p className="f2-embed-plantillas-hint__title">Recetas</p>
                  <ul className="f2-embed-plantillas-hint__list f2-embed-confirmar-carga__recetas">
                    {panelCarga.plantillas.map((pl) => (
                      <li
                        key={pl.id}
                        className="f2-embed-confirmar-carga__receta"
                      >
                        {pl.nombre}
                      </li>
                    ))}
                  </ul>
                  <p className="f2-embed-plantillas-hint__title">Posiciones</p>
                  <ul className="f2-embed-plantillas-hint__list">
                    {panelCarga.posiciones.map((pos) => {
                      const todasAsignadas = Object.values(
                        pos.porPlantilla,
                      ).every((x) => x.asignada);
                      return (
                        <li
                          key={pos.key}
                          className="f2-embed-plantillas-hint__row"
                        >
                          <label className="f2-embed-toggle">
                            <input
                              type="checkbox"
                              disabled={todasAsignadas || guardandoCarga}
                              checked={
                                todasAsignadas ||
                                panelCarga.selectedKeys.includes(pos.key)
                              }
                              onChange={(e) => {
                                if (todasAsignadas) return;
                                setPanelCarga((prev) => {
                                  if (!prev) return prev;
                                  const next = e.target.checked
                                    ? [...prev.selectedKeys, pos.key]
                                    : prev.selectedKeys.filter(
                                        (k) => k !== pos.key,
                                      );
                                  return { ...prev, selectedKeys: next };
                                });
                              }}
                            />
                            <span>
                              N{pos.nivel} · {pos.posicion_name}
                              {todasAsignadas ? ' (ya asignada)' : ''}
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="f2-embed-confirmar-carga__tech">
                    <label className="f2-embed-bulk__tech">
                      <span className="f2-embed-bulk__label">
                        Tecnología (opcional)
                      </span>
                      <select
                        value={
                          panelCarga.techId === ''
                            ? ''
                            : String(panelCarga.techId)
                        }
                        disabled={guardandoCarga || creandoTech}
                        onChange={(e) => {
                          const v = e.target.value;
                          setPanelCarga((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  techId:
                                    v === ''
                                      ? ''
                                      : v === 'tronco'
                                        ? 'tronco'
                                        : Number(v),
                                }
                              : prev,
                          );
                        }}
                        aria-label="Tecnología al cargar"
                      >
                        <option value="">Sin etiqueta ahora</option>
                        <option value="tronco">Tronco</option>
                        {techsActivas.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="f2-embed-tech-form f2-embed-confirmar-carga__crear-tech">
                      <input
                        type="text"
                        placeholder="Nueva tecnología…"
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
                        disabled={
                          guardandoCarga ||
                          creandoTech ||
                          !nuevaTechNombre.trim()
                        }
                        onClick={() => void crearTechDesdeCarga()}
                      >
                        {creandoTech ? 'Creando…' : 'Crear'}
                      </button>
                    </div>
                  </div>
                  <div className="f2-embed-bulk__row">
                    <button
                      type="button"
                      className="f2-embed-plantillas-hint__btn"
                      disabled={guardandoCarga}
                      onClick={() => void confirmarCargaRecetas()}
                    >
                      {guardandoCarga ? 'Guardando…' : 'Guardar en el área'}
                    </button>
                    <button
                      type="button"
                      className="f2-embed-bulk__btn"
                      disabled={guardandoCarga}
                      onClick={() => setPanelCarga(null)}
                    >
                      Volver al catálogo
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="f2-embed-toolbar">
                    <div className="f2-embed-search">
                      <FaSearch aria-hidden />
                      <input
                        type="search"
                        placeholder="Buscar plantilla (ej. bobst)…"
                        value={busquedaCatalogo}
                        onChange={(e) => setBusquedaCatalogo(e.target.value)}
                        aria-label="Buscar plantillas del catálogo"
                        autoFocus
                      />
                    </div>
                  </div>
                  {busquedaCatalogo.trim().length < 2 ? (
                    <p className="f2-embed-empty">
                      Escribe al menos 2 letras para buscar en el catálogo de la
                      planta.
                    </p>
                  ) : buscandoPlantillas ? (
                    <p className="f2-embed-empty">Buscando plantillas…</p>
                  ) : plantillasParaCargar.length === 0 ? (
                    <p className="f2-embed-empty">
                      No hay plantillas con «{busquedaCatalogo.trim()}». Revisa
                      Gestión de Plantillas.
                    </p>
                  ) : (
                    <>
                      <div className="f2-embed-filter-group">
                        <span className="f2-embed-filter-group__label">
                          Marcar por nivel
                        </span>
                        <div
                          className="f2-embed-nivel-filters"
                          role="group"
                          aria-label="Marcar o desmarcar plantillas por nivel"
                        >
                          {(['todos', 1, 2, 3, 4] as const).map((n) => {
                            const activo =
                              n === 'todos'
                                ? todasCatalogoMarcadas
                                : nivelCatalogoCompleto(n);
                            const sinItems =
                              n !== 'todos' &&
                              idsPlantillasPorNivel[n].length === 0;
                            return (
                              <button
                                key={String(n)}
                                type="button"
                                aria-pressed={activo}
                                disabled={
                                  sinItems ||
                                  cargandoAsignacion ||
                                  guardandoCarga ||
                                  plantillasParaCargar.length === 0
                                }
                                className={`f2-embed-nivel-chip${activo ? ' is-active' : ''}`}
                                onClick={() => toggleMarcarNivelCatalogo(n)}
                              >
                                {n === 'todos'
                                  ? 'Todos'
                                  : `N${n} (${idsPlantillasPorNivel[n].length})`}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <p className="f2-embed-bulk__hint">
                        Toca N1–N4 o Todos para marcar/desmarcar ese grupo.
                        {plantillasPendientesEnArea.length > 0
                          ? ` ${plantillasPendientesEnArea.length} aún sin ops en el área.`
                          : ''}
                      </p>
                      <ul className="f2-embed-plantillas-hint__list">
                        {plantillasParaCargar.map(({ plantilla, nivel }) => {
                          const enArea = plantillasIdsEnArea.has(plantilla.id);
                          return (
                            <li
                              key={plantilla.id}
                              className="f2-embed-plantillas-hint__row"
                            >
                              <label className="f2-embed-toggle">
                                <input
                                  type="checkbox"
                                  checked={plantillaIdsMarcadas.includes(
                                    plantilla.id,
                                  )}
                                  disabled={
                                    cargandoAsignacion || guardandoCarga
                                  }
                                  onChange={() =>
                                    togglePlantillaMarcada(plantilla.id)
                                  }
                                />
                                <span>
                                  {nivel != null ? `N${nivel} · ` : ''}
                                  {plantilla.nombre}
                                  {enArea ? ' (ya hay ops en el área)' : ''}
                                </span>
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                      <div className="f2-embed-bulk__row">
                        <button
                          type="button"
                          className="f2-embed-plantillas-hint__btn"
                          disabled={
                            plantillaIdsMarcadas.length === 0 ||
                            cargandoAsignacion ||
                            guardandoCarga
                          }
                          onClick={() => void abrirPanelCarga()}
                        >
                          {cargandoAsignacion
                            ? 'Cargando…'
                            : `Continuar (${plantillaIdsMarcadas.length})`}
                        </button>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
};

export default Fase2MultihabilidadEmbed;
