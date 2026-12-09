import { FormEvent, useEffect, useState } from 'react';
import { X, Plus } from 'lucide-react';
import type { FormPageId, ReferenceData } from '../types';
import { toLocalDateTimeInput } from '../api';

interface CreateModalProps {
  page: FormPageId | null;
  refs: ReferenceData;
  initialValues?: Record<string, string>;
  saving: boolean;
  onClose: () => void;
  onSubmit: (page: FormPageId, payload: Record<string, unknown>) => Promise<void>;
}

const MODAL_META: Record<FormPageId, { title: string; subtitle: string }> = {
  units: {
    title: 'Nova unidade industrial',
    subtitle: 'Cadastre uma planta, galpão ou área operacional.',
  },
  equipment: {
    title: 'Novo equipamento',
    subtitle: 'Vincule um ativo monitorado a uma unidade industrial.',
  },
  sensors: {
    title: 'Novo sensor',
    subtitle: 'Configure tipo, unidade de medida e limites de alerta.',
  },
  telemetry: {
    title: 'Registrar telemetria manual',
    subtitle: 'Envie uma leitura pontual para um sensor ativo.',
  },
  maintenance: {
    title: 'Nova ordem de manutenção',
    subtitle: 'Abra uma solicitação de serviço preventiva ou corretiva.',
  },
};

export default function CreateModal({
  page,
  refs,
  initialValues,
  saving,
  onClose,
  onSubmit,
}: CreateModalProps) {
  const [form, setForm] = useState<Record<string, string>>({});
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (!page) return;
    setLocalError('');
    const defaults: Record<string, string> = {};
    if (page === 'equipment') {
      defaults.equipment_type = 'motor';
      if (refs.units.length === 1) defaults.unit_id = refs.units[0].id;
    } else if (page === 'sensors') {
      defaults.sensor_type = 'temperature';
      defaults.unit = '°C';
      if (refs.equipment.length === 1) defaults.equipment_id = refs.equipment[0].id;
    } else if (page === 'telemetry') {
      defaults.measured_at = toLocalDateTimeInput();
      if (refs.sensors.length === 1) defaults.sensor_id = refs.sensors[0].id;
    } else if (page === 'maintenance') {
      defaults.priority = 'medium';
      if (refs.equipment.length === 1) defaults.equipment_id = refs.equipment[0].id;
    }
    setForm({ ...defaults, ...(initialValues || {}) });
  }, [page, initialValues, refs.units, refs.equipment, refs.sensors]);

  useEffect(() => {
    if (!page) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [page, saving, onClose]);

  if (!page) return null;

  const meta = MODAL_META[page];
  const val = (k: string) => form[k] ?? '';
  const set = (k: string, v: string) => setForm((prev) => ({ ...prev, [k]: v }));

  const equipmentNameById = new Map(refs.equipment.map((e) => [e.id, `${e.name} (${e.equipment_code})`]));

  function parseOptionalNumber(raw: string, label: string): number | null {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const num = Number(trimmed);
    if (!Number.isFinite(num)) {
      throw new Error(`Valor inválido para "${label}".`);
    }
    return num;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!page) return;
    setLocalError('');
    try {
      let payload: Record<string, unknown> = {};

      if (page === 'units') {
        const name = val('name').trim();
        if (name.length < 2) throw new Error('O nome da unidade deve ter pelo menos 2 caracteres.');
        payload = {
          name,
          location: val('location').trim() || null,
        };
      } else if (page === 'equipment') {
        const unitId = val('unit_id').trim();
        const name = val('name').trim();
        const code = val('equipment_code').trim();
        const eqType = val('equipment_type').trim();
        if (!unitId) throw new Error('Selecione a unidade industrial.');
        if (!name || !code || !eqType) throw new Error('Preencha nome, código e tipo do equipamento.');
        payload = {
          unit_id: unitId,
          name,
          equipment_code: code,
          equipment_type: eqType,
          manufacturer: val('manufacturer').trim() || null,
          model: val('model').trim() || null,
        };
      } else if (page === 'sensors') {
        const equipmentId = val('equipment_id').trim();
        const code = val('code').trim();
        const sensorType = val('sensor_type').trim();
        const unit = val('unit').trim();
        if (!equipmentId) throw new Error('Selecione o equipamento.');
        if (!code || !sensorType || !unit) throw new Error('Preencha código, tipo e unidade do sensor.');
        const minLimit = parseOptionalNumber(val('min_limit'), 'Limite mínimo');
        const maxLimit = parseOptionalNumber(val('max_limit'), 'Limite máximo');
        if (minLimit !== null && maxLimit !== null && minLimit >= maxLimit) {
          throw new Error('O limite mínimo deve ser menor que o limite máximo.');
        }
        payload = {
          equipment_id: equipmentId,
          code,
          sensor_type: sensorType,
          unit,
          min_limit: minLimit,
          max_limit: maxLimit,
        };
      } else if (page === 'telemetry') {
        const sensorId = val('sensor_id').trim();
        if (!sensorId) throw new Error('Selecione o sensor.');
        const value = parseOptionalNumber(val('value'), 'Valor medido');
        if (value === null) throw new Error('Informe o valor medido.');
        const rawDate = val('measured_at').trim();
        const measuredAt = rawDate ? new Date(rawDate) : new Date();
        if (Number.isNaN(measuredAt.getTime())) {
          throw new Error('Data/hora inválida.');
        }
        payload = {
          sensor_id: sensorId,
          value,
          measured_at: measuredAt.toISOString(),
        };
      } else if (page === 'maintenance') {
        const equipmentId = val('equipment_id').trim();
        const title = val('title').trim();
        if (!equipmentId) throw new Error('Selecione o equipamento.');
        if (!title) throw new Error('Informe o título da ordem de manutenção.');
        payload = {
          equipment_id: equipmentId,
          alert_id: val('alert_id').trim() || null,
          title,
          description: val('description').trim() || null,
          priority: val('priority') || 'medium',
        };
      }

      await onSubmit(page, payload);
    } catch (err: any) {
      setLocalError(err?.message || 'Não foi possível salvar o registro.');
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="modal">
        <div className="modal-head">
          <div>
            <h2 id="modal-title">
              <Plus size={18} /> {meta.title}
            </h2>
            <p>{meta.subtitle}</p>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Fechar janela"
            onClick={onClose}
            disabled={saving}
          >
            <X size={18} />
          </button>
        </div>

        <form className="modal-form" onSubmit={handleSubmit}>
          {localError && <div className="error">{localError}</div>}

          <div className="formgrid">
            {page === 'units' && (
              <>
                <label className="span-2">
                  Nome da unidade *
                  <input
                    value={val('name')}
                    onChange={(e) => set('name', e.target.value)}
                    placeholder="Ex.: Planta São Paulo — Galpão B"
                    required
                    autoFocus
                  />
                </label>
                <label className="span-2">
                  Localização
                  <input
                    value={val('location')}
                    onChange={(e) => set('location', e.target.value)}
                    placeholder="Ex.: São Bernardo do Campo, SP"
                  />
                </label>
              </>
            )}

            {page === 'equipment' && (
              <>
                <label className="span-2">
                  Unidade industrial *
                  <select
                    value={val('unit_id')}
                    onChange={(e) => set('unit_id', e.target.value)}
                    required
                  >
                    <option value="">
                      {refs.units.length ? 'Selecione uma unidade...' : 'Nenhuma unidade cadastrada'}
                    </option>
                    {refs.units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                        {u.location ? ` — ${u.location}` : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Nome do equipamento *
                  <input
                    value={val('name')}
                    onChange={(e) => set('name', e.target.value)}
                    placeholder="Ex.: Bomba Centrífuga 01"
                    required
                  />
                </label>
                <label>
                  Código interno *
                  <input
                    value={val('equipment_code')}
                    onChange={(e) => set('equipment_code', e.target.value)}
                    placeholder="Ex.: EQ-PUMP-01"
                    required
                  />
                </label>
                <label>
                  Tipo *
                  <input
                    list="ig-equipment-types"
                    value={val('equipment_type')}
                    onChange={(e) => set('equipment_type', e.target.value)}
                    placeholder="Ex.: motor, pump, compressor"
                    required
                  />
                  <datalist id="ig-equipment-types">
                    <option value="motor" />
                    <option value="pump" />
                    <option value="compressor" />
                    <option value="turbine" />
                    <option value="conveyor" />
                    <option value="chiller" />
                  </datalist>
                </label>
                <label>
                  Fabricante
                  <input
                    value={val('manufacturer')}
                    onChange={(e) => set('manufacturer', e.target.value)}
                    placeholder="Ex.: WEG / Siemens"
                  />
                </label>
                <label className="span-2">
                  Modelo
                  <input
                    value={val('model')}
                    onChange={(e) => set('model', e.target.value)}
                    placeholder="Ex.: W22 IR3 Premium"
                  />
                </label>
              </>
            )}

            {page === 'sensors' && (
              <>
                <label className="span-2">
                  Equipamento *
                  <select
                    value={val('equipment_id')}
                    onChange={(e) => set('equipment_id', e.target.value)}
                    required
                  >
                    <option value="">
                      {refs.equipment.length
                        ? 'Selecione um equipamento...'
                        : 'Nenhum equipamento cadastrado'}
                    </option>
                    {refs.equipment.map((eq) => (
                      <option key={eq.id} value={eq.id}>
                        {eq.name} ({eq.equipment_code})
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Código do sensor *
                  <input
                    value={val('code')}
                    onChange={(e) => set('code', e.target.value)}
                    placeholder="Ex.: TEMP-01"
                    required
                  />
                </label>
                <label>
                  Tipo de leitura *
                  <input
                    list="ig-sensor-types"
                    value={val('sensor_type')}
                    onChange={(e) => set('sensor_type', e.target.value)}
                    placeholder="temperature, vibration..."
                    required
                  />
                  <datalist id="ig-sensor-types">
                    <option value="temperature" />
                    <option value="vibration" />
                    <option value="pressure" />
                    <option value="current" />
                    <option value="humidity" />
                    <option value="flow" />
                  </datalist>
                </label>
                <label>
                  Unidade *
                  <input
                    list="ig-sensor-units"
                    value={val('unit')}
                    onChange={(e) => set('unit', e.target.value)}
                    placeholder="°C, mm/s, bar..."
                    required
                  />
                  <datalist id="ig-sensor-units">
                    <option value="°C" />
                    <option value="mm/s" />
                    <option value="bar" />
                    <option value="A" />
                    <option value="%" />
                    <option value="RPM" />
                  </datalist>
                </label>
                <label>
                  Limite mínimo
                  <input
                    type="number"
                    step="any"
                    value={val('min_limit')}
                    onChange={(e) => set('min_limit', e.target.value)}
                    placeholder="Opcional"
                  />
                </label>
                <label>
                  Limite máximo
                  <input
                    type="number"
                    step="any"
                    value={val('max_limit')}
                    onChange={(e) => set('max_limit', e.target.value)}
                    placeholder="Opcional"
                  />
                </label>
              </>
            )}

            {page === 'telemetry' && (
              <>
                <label className="span-2">
                  Sensor *
                  <select
                    value={val('sensor_id')}
                    onChange={(e) => set('sensor_id', e.target.value)}
                    required
                  >
                    <option value="">
                      {refs.sensors.length ? 'Selecione um sensor...' : 'Nenhum sensor cadastrado'}
                    </option>
                    {refs.sensors.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {equipmentNameById.get(s.equipment_id) || 'Equipamento'} ({s.unit})
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Valor medido *
                  <input
                    type="number"
                    step="any"
                    value={val('value')}
                    onChange={(e) => set('value', e.target.value)}
                    placeholder="Ex.: 78.5"
                    required
                  />
                </label>
                <label>
                  Data e hora da medição *
                  <div className="input-inline">
                    <input
                      type="datetime-local"
                      step="1"
                      value={val('measured_at')}
                      onChange={(e) => set('measured_at', e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      className="outline btn-sm"
                      onClick={() => set('measured_at', toLocalDateTimeInput())}
                    >
                      Agora
                    </button>
                  </div>
                </label>
              </>
            )}

            {page === 'maintenance' && (
              <>
                <label>
                  Equipamento *
                  <select
                    value={val('equipment_id')}
                    onChange={(e) => set('equipment_id', e.target.value)}
                    required
                  >
                    <option value="">
                      {refs.equipment.length
                        ? 'Selecione um equipamento...'
                        : 'Nenhum equipamento cadastrado'}
                    </option>
                    {refs.equipment.map((eq) => (
                      <option key={eq.id} value={eq.id}>
                        {eq.name} ({eq.equipment_code})
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Prioridade *
                  <select
                    value={val('priority') || 'medium'}
                    onChange={(e) => set('priority', e.target.value)}
                    required
                  >
                    <option value="low">Baixa (low)</option>
                    <option value="medium">Média (medium)</option>
                    <option value="high">Alta (high)</option>
                    <option value="critical">Crítica (critical)</option>
                  </select>
                </label>
                <label className="span-2">
                  Alerta vinculado (opcional)
                  <select value={val('alert_id')} onChange={(e) => set('alert_id', e.target.value)}>
                    <option value="">Sem vínculo com alerta</option>
                    {refs.alerts.map((al) => (
                      <option key={al.id} value={al.id}>
                        [{al.severity.toUpperCase()}] {al.description}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="span-2">
                  Título da ordem *
                  <input
                    value={val('title')}
                    onChange={(e) => set('title', e.target.value)}
                    placeholder="Ex.: Inspeção de rolamento e troca de vedação"
                    required
                  />
                </label>
                <label className="span-2">
                  Descrição técnica
                  <textarea
                    rows={3}
                    value={val('description')}
                    onChange={(e) => set('description', e.target.value)}
                    placeholder="Detalhes do diagnóstico, peças ou procedimentos recomendados..."
                  />
                </label>
              </>
            )}
          </div>

          <div className="modal-foot">
            <button type="button" className="outline" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" className="primary" disabled={saving}>
              {saving ? 'Salvando...' : 'Salvar registro'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
