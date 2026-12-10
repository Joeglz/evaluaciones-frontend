import { mensajeErrorApi } from './api';

describe('mensajeErrorApi', () => {
  it('oculta detalles técnicos en errores del servidor', () => {
    const msg = mensajeErrorApi(500, { detail: 'Traceback: pyodbc.Error ...' });
    expect(msg).not.toContain('pyodbc');
    expect(msg).toContain('servidor');
  });

  it('muestra el texto de detail tal cual', () => {
    expect(mensajeErrorApi(400, { detail: 'La evaluación ya está aprobada.' })).toBe(
      'La evaluación ya está aprobada.'
    );
  });

  it('conserva errores por campo como JSON para los formularios', () => {
    const msg = mensajeErrorApi(400, { name: ['Este campo es obligatorio.'] });
    expect(JSON.parse(msg)).toEqual({ name: ['Este campo es obligatorio.'] });
  });

  it('da un texto entendible cuando no hay cuerpo', () => {
    expect(mensajeErrorApi(404, {})).toContain('No se encontró');
    expect(mensajeErrorApi(403, {})).toContain('permiso');
  });
});
