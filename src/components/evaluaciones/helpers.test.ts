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
