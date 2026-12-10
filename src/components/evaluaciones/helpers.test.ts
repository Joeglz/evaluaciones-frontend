import { calcularResumenNiveles } from './helpers';

const op = (id: number, nivel: number) => ({ id, nivel, minimo_aprobatorio: 80 });

describe('calcularResumenNiveles', () => {
  it('marca el nivel completo con firmas completas y calificación aprobatoria', () => {
    const { completados } = calcularResumenNiveles([op(1, 1)], {
      1: { estado_firmas_usuario: 'firmas_completas', resultado_final: 90 } as any,
    });
    expect(completados[1]).toBe(true);
  });

  it('no marca el nivel si faltan firmas o no aprobó', () => {
    const { completados } = calcularResumenNiveles([op(1, 1), op(2, 2)], {
      1: { estado_firmas_usuario: 'en_proceso', resultado_final: 90 } as any,
      2: { estado_firmas_usuario: 'firmas_completas', resultado_final: 50 } as any,
    });
    expect(completados[1]).toBe(false);
    expect(completados[2]).toBe(false);
  });

  it('acepta resultado_final como texto (respuesta del resumen por lote)', () => {
    const { completados } = calcularResumenNiveles([op(1, 1)], {
      1: { estado_firmas_usuario: 'firmas_completas', resultado_final: '85.00' } as any,
    });
    expect(completados[1]).toBe(true);
  });
});

describe('calcularResumenNiveles por posición', () => {
  const opPos = (id: number, nivel: number, posicion: number) => ({
    id,
    minimo_aprobatorio: 80,
    nivel_posicion_data: { nivel, posicion },
  });
  const ok = { estado_firmas_usuario: 'firmas_completas', resultado_final: 90 } as any;

  it('no suma operaciones de varias posiciones: basta con completar una', () => {
    // Posición 44 completa (2/2), posición 36 sin avance (0/3): juntas serían 2/5.
    const ops = [opPos(1, 1, 44), opPos(2, 1, 44), opPos(3, 1, 36), opPos(4, 1, 36), opPos(5, 1, 36)];
    const { completados } = calcularResumenNiveles(ops, { 1: ok, 2: ok });
    expect(completados[1]).toBe(true);
  });

  it('marca falso un nivel con operaciones pero sin posición al 90%', () => {
    const ops = [opPos(1, 2, 44), opPos(2, 2, 36)];
    const { completados } = calcularResumenNiveles(ops, {});
    expect(completados[2]).toBe(false);
  });

  it('no exige orden: N2 completo aunque N1 no lo esté', () => {
    const ops = [opPos(1, 1, 86), opPos(2, 2, 86)];
    const { completados } = calcularResumenNiveles(ops, { 2: ok });
    expect(completados).toEqual({ 1: false, 2: true });
  });
});
