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
}

/** Plantilla del catálogo que coincide con la búsqueda y aún no tiene ops en el área. */
interface PlantillaSugerida {
  plantilla: Evaluacion;
  nivel: number | null;
}

interface PanelAsignacion {
  plantilla: Evaluacion;
  posiciones: PlantillaPosicionCatalogo[];
  selectedNpIds: number[];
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
  const [asignandoPlantillaId, setAsignandoPlantillaId] = useState<number | null>(
    null,
  );
  const [opsIdsSeleccionadas, setOpsIdsSeleccionadas] = useState<number[]>([]);
  const [panelAsignacion, setPanelAsignacion] = useState<PanelAsignacion | null>(
    null,
  );
  const [cargandoAsignacion, setCargandoAsignacion] = useState(false);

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
    setPlantillasMatch([]);
    setOpsIdsSeleccionadas([]);
    setPanelAsignacion(null);
    void cargarArea(areaId);
  }, [areaId, cargarArea]);

  // Si la búsqueda no da ops del área, buscar plantillas del catálogo (Gestión de Plantillas).
  useEffect(() => {
    const q = busqueda.trim();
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
  }, [busqueda]);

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

  const plantillasSinAsignar: PlantillaSugerida[] = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (q.length < 2) {
      return [];
    }
    return plantillasMatch
      .filter((p) => {
        if (!p.es_plantilla) {
          return false;
        }
        if (plantillasIdsEnArea.has(p.id)) {
          return false;
        }
        // Por nombre: por si la copia no trae plantilla_id (legado).
        const nombre = (p.nombre || '').toLowerCase();
        const yaHayCopia = ops.some(
          (op) => (op.nombre || '').toLowerCase() === nombre,
        );
        if (yaHayCopia) {
          return false;
        }
        return nombre.includes(q);
      })
      .map((plantilla) => ({
        plantilla,
        nivel: nivelDePlantilla(plantilla),
      }))
      .sort((a, b) =>
        (a.plantilla.nombre || '').localeCompare(b.plantilla.nombre || '', 'es'),
      );
  }, [busqueda, plantillasMatch, plantillasIdsEnArea, ops]);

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

  const abrirPanelAsignacion = async (plantilla: Evaluacion) => {
    if (asignandoPlantillaId != null || cargandoAsignacion) {
      return;
    }
    setError(null);
    setCargandoAsignacion(true);
    try {
      const catalogo = await apiService.getPlantillaCatalogoAreas(plantilla.id);
      const areaCat = catalogo.find((a) => a.area_id === areaId);
      const posiciones = areaCat?.posiciones ?? [];
      if (posiciones.length === 0) {
        setError(
          `No hay posiciones activas del nivel de «${plantilla.nombre}» en esta área. Activa el nivel en la pestaña Posiciones.`,
        );
        setPanelAsignacion(null);
        return;
      }
      setPanelAsignacion({
        plantilla,
        posiciones,
        selectedNpIds: posiciones
          .filter((p) => !p.asignada)
          .map((p) => p.nivel_posicion_id),
      });
    } catch {
      setError('No se pudo cargar las posiciones para asignar la plantilla.');
    } finally {
      setCargandoAsignacion(false);
    }
  };

  const confirmarAsignacionPosiciones = async () => {
    if (!panelAsignacion || asignandoPlantillaId != null) {
      return;
    }
    const aCrear = panelAsignacion.posiciones.filter(
      (p) =>
        !p.asignada &&
        panelAsignacion.selectedNpIds.includes(p.nivel_posicion_id),
    );
    if (aCrear.length === 0) {
      setError('Elige al menos una posición sin asignar.');
      return;
    }
    setAsignandoPlantillaId(panelAsignacion.plantilla.id);
    setError(null);
    let creadas = 0;
    let fallos = 0;
    try {
      for (const pos of aCrear) {
        try {
          const res = await apiService.asignarPlantillaEnPosicion(
            panelAsignacion.plantilla.id,
            pos.nivel_posicion_id,
          );
          creadas += res.creadas;
        } catch {
          fallos += 1;
        }
      }
      setPanelAsignacion(null);
      await cargarArea(areaId);
      if (fallos > 0) {
        setError(
          `Asignación parcial: ${creadas} creadas, ${fallos} con error.`,
        );
      }
    } finally {
      setAsignandoPlantillaId(null);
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

  return (
    <div className="f2-embed">
      {error && <p className="f2-embed-error">{error}</p>}

      <header className="f2-embed-intro">
        <h3 className="f2-embed-intro__title">Operaciones del área</h3>
        <p className="f2-embed-intro__text">
          Aquí asignas plantillas a posiciones y etiquetas tech. 1) Filtra · 2)
          Elige acción · 3) Marca solo las ops que quieras y aplica. Posiciones
          (pestaña) solo crea la estructura de niveles; la carga de evaluaciones
          es aquí.
        </p>
      </header>

      {panelAsignacion && (
        <section
          className="f2-embed-plantillas-hint"
          aria-label="Elegir posiciones"
        >
          <p className="f2-embed-plantillas-hint__title">
            Asignar «{panelAsignacion.plantilla.nombre}» — elige posiciones
          </p>
          <ul className="f2-embed-plantillas-hint__list">
            {panelAsignacion.posiciones.map((pos) => (
              <li key={pos.nivel_posicion_id} className="f2-embed-plantillas-hint__row">
                <label className="f2-embed-toggle">
                  <input
                    type="checkbox"
                    disabled={
                      pos.asignada || asignandoPlantillaId != null
                    }
                    checked={
                      pos.asignada ||
                      panelAsignacion.selectedNpIds.includes(
                        pos.nivel_posicion_id,
                      )
                    }
                    onChange={(e) => {
                      if (pos.asignada) return;
                      const id = pos.nivel_posicion_id;
                      setPanelAsignacion((prev) => {
                        if (!prev) return prev;
                        const next = e.target.checked
                          ? [...prev.selectedNpIds, id]
                          : prev.selectedNpIds.filter((x) => x !== id);
                        return { ...prev, selectedNpIds: next };
                      });
                    }}
                  />
                  <span>
                    {pos.posicion_name}
                    {pos.asignada ? ' (ya asignada)' : ''}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="f2-embed-bulk__row">
            <button
              type="button"
              className="f2-embed-plantillas-hint__btn"
              disabled={asignandoPlantillaId != null}
              onClick={() => void confirmarAsignacionPosiciones()}
            >
              {asignandoPlantillaId != null
                ? 'Asignando…'
                : `Crear en ${
                    panelAsignacion.posiciones.filter(
                      (p) =>
                        !p.asignada &&
                        panelAsignacion.selectedNpIds.includes(
                          p.nivel_posicion_id,
                        ),
                    ).length
                  } posición(es)`}
            </button>
            <button
              type="button"
              className="f2-embed-bulk__btn"
              disabled={asignandoPlantillaId != null}
              onClick={() => setPanelAsignacion(null)}
            >
              Cancelar
            </button>
          </div>
        </section>
      )}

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

      <section className="f2-embed-panel" aria-labelledby="f2-filtro-title">
        <div className="f2-embed-panel__head">
          <span className="f2-embed-panel__step">1</span>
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
                placeholder="Buscar operación o posición..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                aria-label="Buscar operación"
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

      <section className="f2-embed-panel f2-embed-panel--accent" aria-labelledby="f2-lote-title">
        <div className="f2-embed-panel__head">
          <span className="f2-embed-panel__step">2</span>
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
            Marca en la lista solo las operaciones que quieres cambiar. No se
            aplica a todas las filtradas automáticamente.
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
                onChange={(e) => setAccionMasiva(e.target.value as AccionMasiva)}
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
                  disabled={Boolean(bulkProgreso) || techsActivas.length === 0}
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

      <section className="f2-embed-panel f2-embed-panel--list" aria-labelledby="f2-lista-title">
        <div className="f2-embed-panel__head">
          <span className="f2-embed-panel__step">3</span>
          <h4 id="f2-lista-title" className="f2-embed-panel__title">
            Lista
          </h4>
          <span className="f2-embed-panel__meta">Tech asignada</span>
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
                      <span className="f2-embed-op-row__nombre">{op.nombre}</span>
                      <span className="f2-embed-op-row__posicion">{pos.nombre}</span>
                      <div className="f2-embed-op-row__chips" aria-label="Tecnología asignada">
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
                          <span className="f2-embed-inline-saving">Guardando…</span>
                        )}
                      </div>
                    </div>
                    <div className="f2-embed-op-card__actions">
                      <button
                        type="button"
                        className={`f2-embed-op-candado-btn${tieneCandado ? ' has-candado' : ''}${candadosAbiertos ? ' is-open' : ''}`}
                        onClick={() =>
                          setOpSeleccionadaId(candadosAbiertos ? null : op.id)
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
            <p className="f2-embed-empty">No hay operaciones con ese filtro.</p>
            {busqueda.trim().length >= 2 && (
              <div className="f2-embed-plantillas-hint">
                {buscandoPlantillas ? (
                  <p className="f2-embed-empty">Buscando en plantillas…</p>
                ) : plantillasSinAsignar.length > 0 ? (
                  <>
                    <p className="f2-embed-plantillas-hint__title">
                      Hay {plantillasSinAsignar.length} plantilla
                      {plantillasSinAsignar.length === 1 ? '' : 's'} en el catálogo
                      con «{busqueda.trim()}» sin operación en esta área:
                    </p>
                    <ul className="f2-embed-plantillas-hint__list">
                      {plantillasSinAsignar.map(({ plantilla, nivel }) => (
                        <li key={plantilla.id} className="f2-embed-plantillas-hint__row">
                          <span className="f2-embed-plantillas-hint__nombre">
                            {nivel != null ? `N${nivel} · ` : ''}
                            {plantilla.nombre}
                          </span>
                          <button
                            type="button"
                            className="f2-embed-plantillas-hint__btn"
                            disabled={
                              asignandoPlantillaId != null ||
                              cargandoAsignacion
                            }
                            onClick={() => void abrirPanelAsignacion(plantilla)}
                          >
                            {cargandoAsignacion
                              ? 'Cargando…'
                              : 'Elegir posiciones'}
                          </button>
                        </li>
                      ))}
                    </ul>
                    <p className="f2-embed-plantillas-hint__foot">
                      Elige solo las posiciones donde debe existir la operación
                      (no se asigna a todas por defecto).
                    </p>
                  </>
                ) : (
                  <p className="f2-embed-empty">
                    Tampoco hay plantillas del catálogo con ese texto. Si la
                    plantilla existe, confírmala en Gestión de Plantillas.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
        {opsFiltradas.length > 0 &&
          busqueda.trim().length >= 2 &&
          plantillasSinAsignar.length > 0 && (
            <div className="f2-embed-plantillas-hint f2-embed-plantillas-hint--aside">
              <p className="f2-embed-plantillas-hint__title">
                Otras plantillas con «{busqueda.trim()}» aún no asignadas a este
                área ({plantillasSinAsignar.length}):
              </p>
              <ul className="f2-embed-plantillas-hint__list">
                {plantillasSinAsignar.slice(0, 8).map(({ plantilla, nivel }) => (
                  <li key={plantilla.id} className="f2-embed-plantillas-hint__row">
                    <span className="f2-embed-plantillas-hint__nombre">
                      {nivel != null ? `N${nivel} · ` : ''}
                      {plantilla.nombre}
                    </span>
                    <button
                      type="button"
                      className="f2-embed-plantillas-hint__btn"
                      disabled={
                        asignandoPlantillaId != null || cargandoAsignacion
                      }
                      onClick={() => void abrirPanelAsignacion(plantilla)}
                    >
                      {cargandoAsignacion ? 'Cargando…' : 'Elegir posiciones'}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
      </section>
    </div>
  );
};

export default Fase2MultihabilidadEmbed;
