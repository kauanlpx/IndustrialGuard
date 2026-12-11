import { useState } from 'react';
import type { ApiCaller } from '../api';
import type { Equipment, Sensor, TelemetryPoint } from '../types';

const FAULTS = [
  ['normal', 'Normal'], ['cavitacao', 'Cavitação'], ['filtro', 'Filtro entupido'],
  ['vazamento', 'Vazamento interno'], ['rolamento', 'Rolamento gasto'],
];
const LABELS: Record<string, string> = {
  succao: 'Pressão de sucção', descarga: 'Pressão de descarga', vazao: 'Vazão', rotacao: 'Rotação',
  corrente: 'Corrente do motor', vibracao: 'Vibração', temp_oleo: 'Temp. do óleo',
  temp_mancal: 'Temp. do mancal', nivel: 'Nível de óleo', filtro_dp: 'Δp do filtro', eficiencia: 'Eficiência',
};

export default function PumpPanel({ api, equipment, sensors, points }: {
  api: ApiCaller;
  equipment: Equipment[];
  sensors: Sensor[];
  points: Map<string, TelemetryPoint[]>;
}) {
  const [error, setError] = useState('');
  const pump = equipment.find((e) => e.equipment_code === 'BH-SIM-01');
  if (!pump) return null;

  const mine = sensors.filter((s) => s.equipment_id === pump.id);
  const last = (s: Sensor) => points.get(s.id)?.slice(-1)[0]?.value;
  const state = mine.find((s) => s.sensor_type === 'estado');
  const active = state ? FAULTS[last(state) ?? -1]?.[0] : undefined;

  async function inject(fault: string) {
    setError('');
    try {
      await api('/api/v1/simulator/fault', 'POST', { fault });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <section className="panel">
      <div className="panelhead">
        <div>
          <h2>{pump.name}</h2>
          <p>Escolha uma condição; os efeitos evoluem em cerca de 1 minuto.</p>
        </div>
        <div className="filter-pills">
          {FAULTS.map(([id, label]) => (
            <button key={id} type="button" className={`pill-btn ${active === id ? 'active' : ''}`} onClick={() => inject(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {error && <div className="error">{error}</div>}
      <div className="stats">
        {mine.filter((s) => s !== state).map((s) => {
          const v = last(s);
          const bad = v != null && ((s.max_limit != null && v > s.max_limit) || (s.min_limit != null && v < s.min_limit));
          return (
            <div key={s.id} className={`stat ${bad ? 'tone-danger' : ''}`}>
              <span>{LABELS[s.sensor_type] ?? s.code}</span>
              <strong>{v?.toFixed(1) ?? '—'} <small>{s.unit}</small></strong>
              {bad && <span>Fora do limite</span>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
