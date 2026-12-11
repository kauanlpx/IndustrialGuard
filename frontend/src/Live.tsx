import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  Bell,
  Boxes,
  Check,
  Pause,
  Play,
  Plus,
  Radio,
  Search,
  Wrench,
} from 'lucide-react';
import type {
  AlertItem,
  DashboardOverview,
  Equipment,
  PageId,
  Sensor,
  TelemetryPoint,
} from './types';
import { ApiCaller, UnauthorizedError, formatDateTime } from './api';
import PumpPanel from './components/PumpPanel';

const SPAN = 120_000;
const W = 600;
const H = 160;

type SensorHealth = 'ok' | 'bad' | 'quiet';
type FilterMode = 'all' | 'bad' | 'ok' | 'quiet';

interface TimedPoint extends TelemetryPoint {
  t: number;
}

interface LiveState {
  o: DashboardOverview;
  sensors: Sensor[];
  equipment: Equipment[];
  tel: TimedPoint[];
  alerts: AlertItem[];
}

function getSensorState(
  sensor: Sensor,
  points: TimedPoint[],
  now: number
): { state: SensorHealth; age: number | null; last: TimedPoint | undefined } {
  const last = points[points.length - 1];
  const age = last ? Math.max(0, Math.round((now - last.t) / 1000)) : null;
  const out = (v: number) =>
    (sensor.max_limit != null && v > sensor.max_limit) ||
    (sensor.min_limit != null && v < sensor.min_limit);

  if (age == null || age > 30 || !last || !Number.isFinite(last.value)) {
    return { state: 'quiet', age, last };
  }
  return { state: out(last.value) ? 'bad' : 'ok', age, last };
}

function ChartCard({
  s,
  equipmentName,
  points,
  now,
}: {
  s: Sensor;
  equipmentName: string;
  points: TimedPoint[];
  now: number;
}) {
  const gradId = useId().replace(/:/g, '');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const out = (v: number) =>
    (s.max_limit != null && v > s.max_limit) || (s.min_limit != null && v < s.min_limit);

  const seen = points.filter((p) => Number.isFinite(p.t) && p.t >= now - SPAN);
  const allVals = [
    ...seen.map((p) => p.value),
    s.min_limit,
    s.max_limit,
  ].filter((v): v is number => v != null && Number.isFinite(v));

  let lo = allVals.length ? Math.min(...allVals) : 0;
  let hi = allVals.length ? Math.max(...allVals) : 1;
  const pad = (hi - lo) * 0.16 || 1;
  lo -= pad;
  hi += pad;

  const x = (t: number) => Math.max(0, Math.min(W, W - ((now - t) / SPAN) * W));
  const y = (v: number) => H - ((v - lo) / (hi - lo)) * H;

  const { state, age, last } = getSensorState(s, points, now);

  const polyPoints = seen.map((p) => `${x(p.t).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const areaPath =
    seen.length >= 2
      ? `M ${x(seen[0].t).toFixed(1)},${H} ` +
        seen.map((p) => `L ${x(p.t).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ') +
        ` L ${x(seen[seen.length - 1].t).toFixed(1)},${H} Z`
      : '';

  const hovered = hoverIdx != null && seen[hoverIdx] ? seen[hoverIdx] : null;

  return (
    <article className={`live ${state}`}>
      <div className="livehead">
        <div className="live-title">
          <div className="live-code-row">
            <h2>{s.code}</h2>
            <span className="pill-subtle">{s.sensor_type}</span>
          </div>
          <p>{equipmentName || 'Equipamento não identificado'}</p>
        </div>
        <div className="live-metric">
          <strong>
            {last && Number.isFinite(last.value) ? last.value.toFixed(1) : '—'}{' '}
            <small>{s.unit}</small>
          </strong>
          <span className="live-limits">
            Limites: {s.min_limit ?? '—'} .. {s.max_limit ?? '—'} {s.unit}
          </span>
        </div>
      </div>

      <div className="svg-wrap">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`Leituras de ${s.code} nos últimos 2 minutos`}
          onMouseMove={(e) => {
            if (!seen.length) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * W;
            let best = 0;
            let bestDist = Infinity;
            for (let i = 0; i < seen.length; i++) {
              const dist = Math.abs(x(seen[i].t) - relX);
              if (dist < bestDist) {
                bestDist = dist;
                best = i;
              }
            }
            setHoverIdx(best);
          }}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id={`area-${gradId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity="0.26" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {[0.25, 0.5, 0.75].map((ratio) => (
            <line
              key={ratio}
              className="gridline"
              x1="0"
              x2={W}
              y1={H * ratio}
              y2={H * ratio}
            />
          ))}

          {[s.min_limit, s.max_limit].map(
            (v, i) =>
              v != null && (
                <line key={i} className="limit" x1="0" x2={W} y1={y(v)} y2={y(v)} />
              )
          )}

          {areaPath && <path className="area" d={areaPath} fill={`url(#area-${gradId})`} />}
          {seen.length >= 2 && <polyline className="trace" points={polyPoints} />}

          {seen.map((p, idx) => (
            <line
              key={p.id}
              className={
                hoverIdx === idx
                  ? 'dot active'
                  : out(p.value)
                    ? 'dot bad'
                    : 'dot'
              }
              x1={x(p.t)}
              x2={x(p.t)}
              y1={y(p.value)}
              y2={y(p.value)}
            />
          ))}

          {hovered && (
            <line
              className="crosshair"
              x1={x(hovered.t)}
              x2={x(hovered.t)}
              y1={0}
              y2={H}
            />
          )}
        </svg>

        {hovered && (
          <div className="chart-tooltip">
            <strong>
              {hovered.value.toFixed(2)} {s.unit}
            </strong>
            <span>{new Date(hovered.t).toLocaleTimeString('pt-BR')}</span>
          </div>
        )}
      </div>

      <div className="live-foot">
        <p className="status">
          <i />
          {age == null
            ? 'Aguardando a primeira leitura'
            : state === 'quiet'
              ? `Sem leitura há ${age}s`
              : state === 'bad'
                ? 'Fora do limite configurado'
                : 'Operando dentro do limite'}
        </p>
        <span className="live-samples">{seen.length} pts / 2 min</span>
      </div>
    </article>
  );
}

export default function Live({
  api,
  go,
  refreshTick,
  onOpenCreateSensor,
  onCreateOrderFromAlert,
  onPatchAlert,
  onLiveSync,
}: {
  api: ApiCaller;
  go: (p: PageId) => void;
  refreshTick: number;
  onOpenCreateSensor: () => void;
  onCreateOrderFromAlert: (alert: AlertItem) => void;
  onPatchAlert: (alertId: string, status: 'acknowledged' | 'resolved') => Promise<void>;
  onLiveSync?: (data: {
    overview: DashboardOverview;
    equipment: Equipment[];
    sensors: Sensor[];
    alerts: AlertItem[];
  }) => void;
}) {
  const [d, setD] = useState<LiveState | null>(null);
  const [fail, setFail] = useState('');
  const [now, setNow] = useState(Date.now());
  const [paused, setPaused] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [busyAlertId, setBusyAlertId] = useState<string | null>(null);

  const callRef = useRef(api);
  callRef.current = api;
  const syncRef = useRef(onLiveSync);
  syncRef.current = onLiveSync;

  const fetchSnapshot = useCallback(async () => {
    const [o, sensors, equipment, tel, alerts] = await Promise.all([
      callRef.current<DashboardOverview>('/api/v1/dashboard/overview'),
      callRef.current<Sensor[]>('/api/v1/sensors'),
      callRef.current<Equipment[]>('/api/v1/equipment'),
      callRef.current<TelemetryPoint[]>('/api/v1/telemetry?limit=1000'),
      callRef.current<AlertItem[]>('/api/v1/alerts?status=open'),
    ]);

    const timedTel: TimedPoint[] = tel
      .map((p) => ({ ...p, t: Date.parse(p.measured_at) }))
      .reverse();

    setD({ o, sensors, equipment, tel: timedTel, alerts });
    setFail('');
    syncRef.current?.({ overview: o, equipment, sensors, alerts });
  }, []);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function poll() {
      if (paused) return;
      try {
        await fetchSnapshot();
      } catch (e: any) {
        if (alive && !(e instanceof UnauthorizedError)) {
          setFail(e?.message || 'Erro de comunicação');
        }
      }
      if (alive && !paused) {
        timer = setTimeout(poll, 3000);
      }
    }

    poll();
    const clock = setInterval(() => {
      if (!paused) setNow(Date.now());
    }, 1000);

    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
      clearInterval(clock);
    };
  }, [paused, refreshTick, fetchSnapshot]);

  const equipmentMap = useMemo(
    () => new Map((d?.equipment || []).map((e) => [e.id, e])),
    [d?.equipment]
  );

  const sensorMap = useMemo(
    () => new Map((d?.sensors || []).map((s) => [s.id, s])),
    [d?.sensors]
  );

  const pointsBySensor = useMemo(() => {
    const map = new Map<string, TimedPoint[]>();
    for (const p of d?.tel || []) {
      const list = map.get(p.sensor_id);
      if (list) list.push(p);
      else map.set(p.sensor_id, [p]);
    }
    return map;
  }, [d?.tel]);

  const sensorCards = useMemo(() => {
    if (!d) return [];
    const q = query.trim().toLowerCase();
    return d.sensors
      .map((s) => {
        const eq = equipmentMap.get(s.equipment_id);
        const pts = pointsBySensor.get(s.id) || [];
        const { state } = getSensorState(s, pts, now);
        return { s, eqName: eq?.name || '', eqCode: eq?.equipment_code || '', pts, state };
      })
      .filter(({ s, eqName, eqCode, state }) => {
        if (filter !== 'all' && state !== filter) return false;
        if (!q) return true;
        return (
          s.code.toLowerCase().includes(q) ||
          s.sensor_type.toLowerCase().includes(q) ||
          eqName.toLowerCase().includes(q) ||
          eqCode.toLowerCase().includes(q)
        );
      });
  }, [d, equipmentMap, pointsBySensor, now, query, filter]);

  if (!d) {
    return (
      <section className="panel">
        {fail ? (
          <div className="error">Não foi possível carregar os dados: {fail}</div>
        ) : (
          <div className="skeleton-grid">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="skeleton-card" />
            ))}
          </div>
        )}
      </section>
    );
  }

  const kpis: {
    label: string;
    value: number;
    page: PageId;
    tone?: 'danger' | 'warn';
    icon: typeof Boxes;
  }[] = [
    { label: 'Equipamentos', value: d.o.equipment_total, page: 'equipment', icon: Boxes },
    { label: 'Sensores ativos', value: d.o.sensor_total, page: 'sensors', icon: Radio },
    {
      label: 'Alertas abertos',
      value: d.o.open_alerts,
      page: 'alerts',
      tone: d.o.open_alerts > 0 ? 'warn' : undefined,
      icon: Bell,
    },
    {
      label: 'Alertas críticos',
      value: d.o.critical_alerts,
      page: 'alerts',
      tone: d.o.critical_alerts > 0 ? 'danger' : undefined,
      icon: AlertOctagon,
    },
    {
      label: 'Ordens pendentes',
      value: d.o.open_maintenance_orders,
      page: 'maintenance',
      icon: Wrench,
    },
  ];

  async function quickResolve(alertId: string, status: 'acknowledged' | 'resolved') {
    setBusyAlertId(alertId);
    try {
      await onPatchAlert(alertId, status);
      await fetchSnapshot();
    } finally {
      setBusyAlertId(null);
    }
  }

  return (
    <>
      {fail && (
        <div className="error">
          Falha na atualização automática ({fail}). Exibindo o último estado recebido.
        </div>
      )}

      <section className="stats">
        {kpis.map(({ label, value, page, tone, icon: Icon }) => (
          <button
            type="button"
            className={`stat stat-btn ${tone ? `tone-${tone}` : ''}`}
            key={label}
            onClick={() => go(page)}
          >
            <div className="stat-top">
              <span>{label}</span>
              <Icon size={18} />
            </div>
            <strong>{value}</strong>
          </button>
        ))}
      </section>

      <PumpPanel api={api} equipment={d.equipment} sensors={d.sensors} points={pointsBySensor} />

      <section className="panel toolbar-panel">
        <div className="toolbar">
          <div className="search-box">
            <Search size={15} />
            <input
              type="search"
              placeholder="Filtrar sensores ou equipamentos..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="filter-pills">
            {(
              [
                ['all', 'Todos'],
                ['bad', 'Fora do limite'],
                ['ok', 'Normais'],
                ['quiet', 'Sem sinal'],
              ] as [FilterMode, string][]
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                className={`pill-btn ${filter === mode ? 'active' : ''}`}
                onClick={() => setFilter(mode)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="live-controls">
            <span className={`stream-badge ${paused ? 'paused' : 'active'}`}>
              <i /> {paused ? 'Pausado' : 'Ao vivo · 3s'}
            </span>
            <button
              type="button"
              className="outline btn-sm"
              onClick={() => setPaused((p) => !p)}
            >
              {paused ? <Play size={14} /> : <Pause size={14} />}
              {paused ? 'Retomar' : 'Pausar'}
            </button>
          </div>
        </div>
      </section>

      {d.sensors.length ? (
        sensorCards.length ? (
          <section className="livegrid">
            {sensorCards.map(({ s, eqName, pts }) => (
              <ChartCard key={s.id} s={s} now={now} equipmentName={eqName} points={pts} />
            ))}
          </section>
        ) : (
          <section className="panel empty-panel">
            <Activity size={24} />
            <p>Nenhum sensor corresponde ao filtro selecionado.</p>
            <button
              type="button"
              className="outline"
              onClick={() => {
                setQuery('');
                setFilter('all');
              }}
            >
              Limpar filtros
            </button>
          </section>
        )
      ) : (
        <section className="panel empty-panel">
          <Radio size={26} />
          <h3>Nenhum sensor cadastrado</h3>
          <p>Cadastre uma unidade, um equipamento e seus sensores para acompanhar leituras em tempo real.</p>
          <button type="button" className="primary" onClick={onOpenCreateSensor}>
            <Plus size={16} /> Cadastrar sensor
          </button>
        </section>
      )}

      <section className="panel">
        <div className="panelhead">
          <div>
            <h2>
              <Bell size={18} /> Alertas abertos ({d.alerts.length})
            </h2>
            <p>Ocorrências aguardando reconhecimento, resolução ou ordem de manutenção.</p>
          </div>
          <button type="button" className="outline btn-sm" onClick={() => go('alerts')}>
            Ver central completa
          </button>
        </div>

        {d.alerts.length ? (
          <div className="alert-feed">
            {d.alerts.slice(0, 6).map((a) => {
              const eq = equipmentMap.get(a.equipment_id);
              const sn = sensorMap.get(a.sensor_id);
              const busy = busyAlertId === a.id;
              return (
                <div className="alert-feed-item" key={a.id}>
                  <div className="alert-feed-main">
                    <div className="alert-feed-meta">
                      <span className={`tag ${a.severity}`}>{a.severity}</span>
                      <strong>{eq ? `${eq.name} (${eq.equipment_code})` : a.equipment_id}</strong>
                      {sn && <span className="pill-subtle">{sn.code}</span>}
                      <span className="muted-time">{formatDateTime(a.created_at)}</span>
                    </div>
                    <p>{a.description}</p>
                  </div>
                  <div className="alert-feed-actions">
                    <button
                      type="button"
                      className="outline btn-sm"
                      disabled={busy}
                      onClick={() => quickResolve(a.id, 'acknowledged')}
                    >
                      Reconhecer
                    </button>
                    <button
                      type="button"
                      className="outline btn-sm"
                      disabled={busy}
                      onClick={() => quickResolve(a.id, 'resolved')}
                    >
                      <Check size={14} /> Resolver
                    </button>
                    <button
                      type="button"
                      className="primary btn-sm"
                      disabled={busy}
                      onClick={() => onCreateOrderFromAlert(a)}
                    >
                      <Wrench size={14} /> Abrir OS
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty">Nenhum alerta aberto no momento. Todos os parâmetros estão nominais.</div>
        )}
      </section>
    </>
  );
}
