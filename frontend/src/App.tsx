import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  Bell,
  Boxes,
  Building2,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Factory,
  Gauge,
  KeyRound,
  LogOut,
  Menu,
  Plus,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import Live from './Live';
import AccountModal from './components/AccountModal';
import CreateModal from './components/CreateModal';
import {
  API_URL,
  UnauthorizedError,
  apiFetch,
  copyToClipboard,
  formatDateTime,
  shortId,
} from './api';
import type {
  AlertItem,
  Equipment,
  FormPageId,
  IndustrialUnit,
  MaintenanceOrder,
  PageId,
  ReferenceData,
  Sensor,
  TelemetryPoint,
  ToastMessage,
  UserProfile,
} from './types';

const NAV_ITEMS: { id: PageId; label: string; icon: LucideIcon; description: string }[] = [
  {
    id: 'dashboard',
    label: 'Visão geral',
    icon: Gauge,
    description: 'Monitoramento em tempo real, KPIs operacionais e alertas críticos.',
  },
  {
    id: 'units',
    label: 'Unidades',
    icon: Building2,
    description: 'Plantas industriais e áreas físicas cadastradas.',
  },
  {
    id: 'equipment',
    label: 'Equipamentos',
    icon: Boxes,
    description: 'Ativos monitorados, códigos internos e estado operacional.',
  },
  {
    id: 'sensors',
    label: 'Sensores',
    icon: Radio,
    description: 'Instrumentação vinculada e faixas de operação permitidas.',
  },
  {
    id: 'telemetry',
    label: 'Telemetria',
    icon: Activity,
    description: 'Histórico das últimas medições enviadas à plataforma.',
  },
  {
    id: 'alerts',
    label: 'Alertas',
    icon: Bell,
    description: 'Triagem, reconhecimento e resolução de desvios operacionais.',
  },
  {
    id: 'maintenance',
    label: 'Manutenção',
    icon: Wrench,
    description: 'Ordens de serviço preventivas e corretivas.',
  },
];

const ENDPOINTS: Record<FormPageId, string> = {
  units: '/api/v1/units',
  equipment: '/api/v1/equipment',
  sensors: '/api/v1/sensors',
  telemetry: '/api/v1/telemetry',
  maintenance: '/api/v1/maintenance-orders',
};

const CREATE_LABELS: Partial<Record<PageId, string>> = {
  units: 'Nova unidade',
  equipment: 'Novo equipamento',
  sensors: 'Novo sensor',
  telemetry: 'Nova medição',
  maintenance: 'Nova OS',
};

const STATUS_LABEL: Record<string, string> = {
  operational: 'Operacional',
  maintenance: 'Em manutenção',
  stopped: 'Parado',
  open: 'Aberto',
  acknowledged: 'Reconhecido',
  resolved: 'Resolvido',
  in_progress: 'Em andamento',
  completed: 'Concluída',
  cancelled: 'Cancelada',
};

const PRIORITY_LABEL: Record<string, string> = {
  low: 'Baixa',
  medium: 'Média',
  high: 'Alta',
  critical: 'Crítica',
};

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('ig_token') || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [page, setPage] = useState<PageId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [units, setUnits] = useState<IndustrialUnit[]>([]);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [sensors, setSensors] = useState<Sensor[]>([]);
  const [telemetry, setTelemetry] = useState<TelemetryPoint[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [orders, setOrders] = useState<MaintenanceOrder[]>([]);
  const [openAlertCount, setOpenAlertCount] = useState(0);

  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [pageError, setPageError] = useState('');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [modalPage, setModalPage] = useState<FormPageId | null>(null);
  const [modalInitial, setModalInitial] = useState<Record<string, string> | undefined>(undefined);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [confirmDeleteEq, setConfirmDeleteEq] = useState<Equipment | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const loadSeq = useRef(0);
  const toastId = useRef(0);

  const pushToast = useCallback((kind: 'success' | 'error', text: string) => {
    const id = ++toastId.current;
    setToasts((prev) => [...prev.slice(-3), { id, kind, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const clearSession = useCallback((message = '') => {
    loadSeq.current += 1;
    localStorage.removeItem('ig_token');
    setToken('');
    setUser(null);
    setUnits([]);
    setEquipment([]);
    setSensors([]);
    setTelemetry([]);
    setAlerts([]);
    setOrders([]);
    setOpenAlertCount(0);
    setModalPage(null);
    setConfirmDeleteEq(null);
    setBusy(false);
    setSaving(false);
    setPageError('');
    if (message) setLoginError(message);
  }, []);

  const api = useCallback(
    <T = unknown,>(path: string, method = 'GET', body?: unknown) =>
      apiFetch<T>(path, token, clearSession, method, body),
    [token, clearSession]
  );

  // Health check
  useEffect(() => {
    let active = true;
    async function checkHealth() {
      try {
        const res = await fetch(`${API_URL}/health`);
        if (active) setApiOnline(res.ok);
      } catch {
        if (active) setApiOnline(false);
      }
    }
    checkHealth();
    const timer = setInterval(checkHealth, 30_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  // Load current user profile once logged in
  useEffect(() => {
    if (!token) return;
    let active = true;
    api<UserProfile>('/api/v1/auth/me')
      .then((profile) => {
        if (active) setUser(profile);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token, api]);

  const loadPageData = useCallback(
    async (targetPage: PageId = page) => {
      if (!token) return;
      if (targetPage === 'dashboard') {
        setRefreshTick((t) => t + 1);
        return;
      }

      const reqId = ++loadSeq.current;
      setBusy(true);
      setPageError('');

      try {
        if (targetPage === 'units') {
          const [uList, eqList] = await Promise.all([
            api<IndustrialUnit[]>('/api/v1/units'),
            api<Equipment[]>('/api/v1/equipment'),
          ]);
          if (loadSeq.current === reqId) {
            setUnits(uList);
            setEquipment(eqList);
          }
        } else if (targetPage === 'equipment') {
          const [eqList, uList] = await Promise.all([
            api<Equipment[]>('/api/v1/equipment'),
            api<IndustrialUnit[]>('/api/v1/units'),
          ]);
          if (loadSeq.current === reqId) {
            setEquipment(eqList);
            setUnits(uList);
          }
        } else if (targetPage === 'sensors') {
          const [sList, eqList] = await Promise.all([
            api<Sensor[]>('/api/v1/sensors'),
            api<Equipment[]>('/api/v1/equipment'),
          ]);
          if (loadSeq.current === reqId) {
            setSensors(sList);
            setEquipment(eqList);
          }
        } else if (targetPage === 'telemetry') {
          const [tList, sList, eqList] = await Promise.all([
            api<TelemetryPoint[]>('/api/v1/telemetry?limit=150'),
            api<Sensor[]>('/api/v1/sensors'),
            api<Equipment[]>('/api/v1/equipment'),
          ]);
          if (loadSeq.current === reqId) {
            setTelemetry(tList);
            setSensors(sList);
            setEquipment(eqList);
          }
        } else if (targetPage === 'alerts') {
          const [aList, eqList, sList] = await Promise.all([
            api<AlertItem[]>('/api/v1/alerts'),
            api<Equipment[]>('/api/v1/equipment'),
            api<Sensor[]>('/api/v1/sensors'),
          ]);
          if (loadSeq.current === reqId) {
            setAlerts(aList);
            setEquipment(eqList);
            setSensors(sList);
            setOpenAlertCount(aList.filter((a) => a.status === 'open').length);
          }
        } else if (targetPage === 'maintenance') {
          const [oList, eqList, aList] = await Promise.all([
            api<MaintenanceOrder[]>('/api/v1/maintenance-orders'),
            api<Equipment[]>('/api/v1/equipment'),
            api<AlertItem[]>('/api/v1/alerts'),
          ]);
          if (loadSeq.current === reqId) {
            setOrders(oList);
            setEquipment(eqList);
            setAlerts(aList);
            setOpenAlertCount(aList.filter((a) => a.status === 'open').length);
          }
        }
      } catch (e: any) {
        if (!(e instanceof UnauthorizedError) && loadSeq.current === reqId) {
          setPageError(e?.message || 'Falha ao carregar os dados.');
        }
      } finally {
        if (loadSeq.current === reqId) {
          setBusy(false);
        }
      }
    },
    [token, page, api]
  );

  useEffect(() => {
    loadPageData(page);
  }, [token, page, loadPageData]);

  function selectPage(nextPage: PageId) {
    setPage(nextPage);
    setSearch('');
    setStatusFilter('all');
    setPageError('');
    setMobileMenuOpen(false);
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setLoginError('');
    setSaving(true);
    try {
      const r = await api<{ access_token: string }>('/api/v1/auth/login', 'POST', {
        email: email.trim(),
        password,
      });
      localStorage.setItem('ig_token', r.access_token);
      setToken(r.access_token);
    } catch (e: any) {
      setLoginError(e?.message || 'E-mail ou senha inválidos.');
    } finally {
      setSaving(false);
    }
  }

  async function openCreateModal(target: FormPageId, initial?: Record<string, string>) {
    setModalInitial(initial);
    setModalPage(target);
    // Ensure reference lists are populated for dropdowns
    try {
      const [uList, eqList, sList, aList] = await Promise.all([
        units.length ? Promise.resolve(units) : api<IndustrialUnit[]>('/api/v1/units'),
        equipment.length ? Promise.resolve(equipment) : api<Equipment[]>('/api/v1/equipment'),
        sensors.length ? Promise.resolve(sensors) : api<Sensor[]>('/api/v1/sensors'),
        alerts.length ? Promise.resolve(alerts) : api<AlertItem[]>('/api/v1/alerts'),
      ]);
      setUnits(uList);
      setEquipment(eqList);
      setSensors(sList);
      setAlerts(aList);
    } catch {
      // Ignore silent background prefetch errors; modal still opens
    }
  }

  async function handleCreateSubmit(target: FormPageId, payload: Record<string, unknown>) {
    setSaving(true);
    try {
      await api(ENDPOINTS[target], 'POST', payload);
      setModalPage(null);
      setModalInitial(undefined);
      pushToast('success', 'Registro criado com sucesso.');
      await loadPageData(page);
    } catch (e: any) {
      if (!(e instanceof UnauthorizedError)) {
        throw e;
      }
    } finally {
      setSaving(false);
    }
  }

  async function handlePatch(path: string, body: Record<string, unknown>, successMsg: string) {
    setSaving(true);
    try {
      await api(path, 'PATCH', body);
      pushToast('success', successMsg);
      await loadPageData(page);
    } catch (e: any) {
      if (!(e instanceof UnauthorizedError)) {
        pushToast('error', e?.message || 'Erro ao atualizar registro.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteEquipment(eq: Equipment) {
    setSaving(true);
    try {
      await api(`/api/v1/equipment/${eq.id}`, 'DELETE');
      setConfirmDeleteEq(null);
      pushToast('success', `Equipamento "${eq.name}" removido.`);
      await loadPageData(page);
    } catch (e: any) {
      if (!(e instanceof UnauthorizedError)) {
        pushToast('error', e?.message || 'Não foi possível excluir o equipamento.');
        setConfirmDeleteEq(null);
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyId(id: string) {
    const ok = await copyToClipboard(id);
    if (ok) pushToast('success', 'ID copiado para a área de transferência.');
  }

  function handleOpenOrderFromAlert(alert: AlertItem) {
    const eq = equipmentMap.get(alert.equipment_id);
    openCreateModal('maintenance', {
      equipment_id: alert.equipment_id,
      alert_id: alert.id,
      priority: alert.severity === 'critical' ? 'critical' : 'high',
      title: eq ? `Atendimento: ${eq.name} (${alert.alert_type})` : `Atendimento: ${alert.alert_type}`,
      description: alert.description,
    });
  }

  async function handleAccountUpdate(payload: {
    current_password: string;
    name?: string;
    email?: string;
    new_password?: string;
  }) {
    setSaving(true);
    try {
      const updated = await api<UserProfile>('/api/v1/auth/me', 'PATCH', payload);
      setUser(updated);
      setAccountModalOpen(false);
      pushToast('success', 'Credenciais de acesso atualizadas com sucesso.');
    } catch (e: any) {
      if (!(e instanceof UnauthorizedError)) {
        throw e;
      }
    } finally {
      setSaving(false);
    }
  }

  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);
  const equipmentMap = useMemo(() => new Map(equipment.map((e) => [e.id, e])), [equipment]);
  const sensorMap = useMemo(() => new Map(sensors.map((s) => [s.id, s])), [sensors]);

  const equipmentCountByUnit = useMemo(() => {
    const counts = new Map<string, number>();
    for (const eq of equipment) {
      counts.set(eq.unit_id, (counts.get(eq.unit_id) || 0) + 1);
    }
    return counts;
  }, [equipment]);

  const refs: ReferenceData = useMemo(
    () => ({ units, equipment, sensors, alerts }),
    [units, equipment, sensors, alerts]
  );

  // Filtered datasets
  const q = search.trim().toLowerCase();

  const filteredUnits = useMemo(
    () =>
      units.filter(
        (u) =>
          !q ||
          u.name.toLowerCase().includes(q) ||
          (u.location || '').toLowerCase().includes(q) ||
          u.id.toLowerCase().includes(q)
      ),
    [units, q]
  );

  const filteredEquipment = useMemo(
    () =>
      equipment.filter((eq) => {
        if (statusFilter !== 'all' && eq.status !== statusFilter) return false;
        if (!q) return true;
        const unitName = unitMap.get(eq.unit_id)?.name || '';
        return (
          eq.name.toLowerCase().includes(q) ||
          eq.equipment_code.toLowerCase().includes(q) ||
          eq.equipment_type.toLowerCase().includes(q) ||
          (eq.manufacturer || '').toLowerCase().includes(q) ||
          unitName.toLowerCase().includes(q)
        );
      }),
    [equipment, statusFilter, q, unitMap]
  );

  const filteredSensors = useMemo(
    () =>
      sensors.filter((s) => {
        if (statusFilter === 'active' && !s.is_active) return false;
        if (statusFilter === 'inactive' && s.is_active) return false;
        if (!q) return true;
        const eq = equipmentMap.get(s.equipment_id);
        return (
          s.code.toLowerCase().includes(q) ||
          s.sensor_type.toLowerCase().includes(q) ||
          s.unit.toLowerCase().includes(q) ||
          (eq?.name || '').toLowerCase().includes(q) ||
          (eq?.equipment_code || '').toLowerCase().includes(q)
        );
      }),
    [sensors, statusFilter, q, equipmentMap]
  );

  const filteredTelemetry = useMemo(
    () =>
      telemetry.filter((t) => {
        const sn = sensorMap.get(t.sensor_id);
        const eq = equipmentMap.get(t.equipment_id);
        if (statusFilter !== 'all' && t.sensor_id !== statusFilter) return false;
        if (!q) return true;
        return (
          (sn?.code || '').toLowerCase().includes(q) ||
          (eq?.name || '').toLowerCase().includes(q) ||
          String(t.value).includes(q)
        );
      }),
    [telemetry, statusFilter, q, sensorMap, equipmentMap]
  );

  const filteredAlerts = useMemo(
    () =>
      alerts.filter((a) => {
        if (statusFilter !== 'all' && a.status !== statusFilter) return false;
        if (!q) return true;
        const eq = equipmentMap.get(a.equipment_id);
        const sn = sensorMap.get(a.sensor_id);
        return (
          a.description.toLowerCase().includes(q) ||
          a.alert_type.toLowerCase().includes(q) ||
          a.severity.toLowerCase().includes(q) ||
          (eq?.name || '').toLowerCase().includes(q) ||
          (sn?.code || '').toLowerCase().includes(q)
        );
      }),
    [alerts, statusFilter, q, equipmentMap, sensorMap]
  );

  const filteredOrders = useMemo(
    () =>
      orders.filter((o) => {
        if (statusFilter !== 'all' && o.status !== statusFilter) return false;
        if (!q) return true;
        const eq = equipmentMap.get(o.equipment_id);
        return (
          o.title.toLowerCase().includes(q) ||
          (o.description || '').toLowerCase().includes(q) ||
          o.priority.toLowerCase().includes(q) ||
          (eq?.name || '').toLowerCase().includes(q)
        );
      }),
    [orders, statusFilter, q, equipmentMap]
  );

  if (!token) {
    return (
      <div className="login">
        <div className="login-shell">
          <div className="login-aside">
            <div className="logo">
              <Factory />
              <span>INDUSTRIAL GUARD</span>
            </div>
            <h2>Monitoramento industrial e manutenção preditiva em tempo real.</h2>
            <p>
              Centralize telemetria de sensores, limites operacionais, triagem de alertas e ordens
              de manutenção em uma interface unificada.
            </p>
            <ul className="login-highlights">
              <li>
                <CheckCircle2 size={16} /> Telemetria contínua via REST, MQTT e OPC UA
              </li>
              <li>
                <CheckCircle2 size={16} /> Detecção automática de desvios e severidade crítica
              </li>
              <li>
                <CheckCircle2 size={16} /> Fluxo integrado de alertas para ordens de serviço
              </li>
            </ul>
          </div>

          <form onSubmit={handleLogin} className="loginbox">
            <span className="eyebrow">ACESSO CORPORATIVO</span>
            <h1>Entrar na plataforma</h1>
            <p>Use suas credenciais operacionais para acessar a central.</p>

            <label>
              E-mail corporativo
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@empresa.com"
                autoComplete="email"
                required
              />
            </label>

            <label>
              Senha
              <div className="password-wrap">
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite sua senha"
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={showPass ? 'Ocultar senha' : 'Mostrar senha'}
                  onClick={() => setShowPass((v) => !v)}
                >
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>

            {loginError && <div className="error">{loginError}</div>}

            <button className="primary" type="submit" disabled={saving}>
              {saving ? 'Autenticando...' : 'Acessar painel'}
            </button>

            <small>
              Status do servidor: {apiOnline === false ? 'API offline' : 'API conectada'}. Acesso
              restrito a operadores autorizados.
            </small>
          </form>
        </div>
      </div>
    );
  }

  const currentNav = NAV_ITEMS.find((n) => n.id === page) || NAV_ITEMS[0];
  const createLabel = CREATE_LABELS[page];
  const isAdmin = !user || user.role === 'admin' || user.role === 'super_admin';
  const canCreateOnPage =
    Boolean(createLabel) &&
    (page === 'telemetry' || page === 'maintenance' || isAdmin);

  return (
    <div className="layout">
      {mobileMenuOpen && (
        <div className="sidebar-backdrop" onClick={() => setMobileMenuOpen(false)} />
      )}

      <aside className={`sidebar ${mobileMenuOpen ? 'open' : ''}`}>
        <div className="sidebar-top">
          <div className="logo">
            <Factory />
            <span>
              INDUSTRIAL
              <br />
              GUARD
            </span>
          </div>
          <button
            type="button"
            className="icon-btn mobile-only"
            aria-label="Fechar menu"
            onClick={() => setMobileMenuOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        <div className="navlabel">OPERAÇÃO</div>
        <nav className="navlist">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => selectPage(id)}
              className={page === id ? 'selected' : ''}
            >
              <Icon size={18} />
              <span>{label}</span>
              {id === 'alerts' && openAlertCount > 0 && (
                <span className="nav-badge">{openAlertCount}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidefoot">
          {user && (
            <button
              type="button"
              className="user-card user-card-btn"
              title="Alterar e-mail ou senha"
              onClick={() => setAccountModalOpen(true)}
            >
              <div className="user-avatar">{user.name.slice(0, 1).toUpperCase()}</div>
              <div className="user-meta">
                <strong>{user.name}</strong>
                <span>{user.email}</span>
              </div>
              <KeyRound size={14} className="user-edit-icon" />
            </button>
          )}
          <div className="env-note">
            <ShieldCheck size={15} />
            <span>Suite Operacional v2.0</span>
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="outline icon-square mobile-only"
              aria-label="Abrir menu"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu size={18} />
            </button>
            <div>
              <span className="eyebrow">CENTRAL DE OPERAÇÕES</span>
              <h1>{currentNav.label}</h1>
              <p>{currentNav.description}</p>
            </div>
          </div>

          <div className="actions">
            <span
              className={`health-pill ${
                apiOnline === true ? 'online' : apiOnline === false ? 'offline' : ''
              }`}
              title={`Endpoint: ${API_URL}`}
            >
              <i />
              {apiOnline === true ? 'API Online' : apiOnline === false ? 'API Offline' : 'Verificando...'}
            </span>

            {canCreateOnPage && createLabel && (
              <button
                type="button"
                className="primary"
                onClick={() => openCreateModal(page as FormPageId)}
              >
                <Plus size={16} /> {createLabel}
              </button>
            )}

            <button
              type="button"
              className="outline"
              onClick={() => loadPageData(page)}
              disabled={busy}
            >
              <RefreshCw size={16} className={busy ? 'spin' : ''} />
              {busy ? 'Atualizando...' : 'Atualizar'}
            </button>

            <button type="button" className="outline" onClick={() => clearSession()}>
              <LogOut size={16} /> Sair
            </button>
          </div>
        </header>

        {pageError && (
          <div className="error">
            <span>{pageError}</span>
            <button type="button" aria-label="Fechar erro" onClick={() => setPageError('')}>
              ×
            </button>
          </div>
        )}

        {page === 'dashboard' && (
          <Live
            api={api}
            go={selectPage}
            refreshTick={refreshTick}
            onOpenCreateSensor={() => openCreateModal('sensors')}
            onCreateOrderFromAlert={handleOpenOrderFromAlert}
            onPatchAlert={async (alertId, nextStatus) => {
              await api(`/api/v1/alerts/${alertId}`, 'PATCH', { status: nextStatus });
              pushToast('success', 'Status do alerta atualizado.');
            }}
            onLiveSync={({ overview, equipment: eqList, sensors: sList, alerts: aList }) => {
              setOpenAlertCount(overview.open_alerts);
              setEquipment(eqList);
              setSensors(sList);
              setAlerts((prev) => (prev.length ? prev : aList));
            }}
          />
        )}

        {page === 'units' && (
          <section className="panel">
            <div className="panelhead">
              <div>
                <h2>Unidades cadastradas</h2>
                <p>Plantas industriais vinculadas à organização.</p>
              </div>
              <div className="panel-tools">
                <div className="search-box">
                  <Search size={15} />
                  <input
                    type="search"
                    placeholder="Buscar por nome ou local..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <span className="count">{filteredUnits.length} registros</span>
              </div>
            </div>

            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Nome</th>
                    <th>Localização</th>
                    <th>Equipamentos</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUnits.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <button
                          type="button"
                          className="id-chip"
                          title={`Copiar ${u.id}`}
                          onClick={() => handleCopyId(u.id)}
                        >
                          <code>{shortId(u.id)}</code>
                          <Copy size={12} />
                        </button>
                      </td>
                      <td>
                        <strong>{u.name}</strong>
                      </td>
                      <td>{u.location || '—'}</td>
                      <td>{equipmentCountByUnit.get(u.id) || 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!filteredUnits.length && (
                <div className="empty">
                  {busy ? 'Carregando unidades...' : 'Nenhuma unidade encontrada.'}
                </div>
              )}
            </div>
          </section>
        )}

        {page === 'equipment' && (
          <section className="panel">
            <div className="panelhead">
              <div>
                <h2>Equipamentos monitorados</h2>
                <p>Gerencie status operacional e vínculos por unidade.</p>
              </div>
              <div className="panel-tools">
                <div className="search-box">
                  <Search size={15} />
                  <input
                    type="search"
                    placeholder="Buscar por nome, código ou unidade..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <select
                  className="filter-select"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="all">Todos os status</option>
                  <option value="operational">Operacional</option>
                  <option value="maintenance">Em manutenção</option>
                  <option value="stopped">Parado</option>
                </select>
                <span className="count">{filteredEquipment.length} registros</span>
              </div>
            </div>

            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Equipamento</th>
                    <th>Código</th>
                    <th>Unidade</th>
                    <th>Tipo / Fabricante</th>
                    <th>Status</th>
                    {isAdmin && <th>Ações</th>}
                  </tr>
                </thead>
                <tbody>
                  {filteredEquipment.map((eq) => {
                    const unit = unitMap.get(eq.unit_id);
                    return (
                      <tr key={eq.id}>
                        <td>
                          <button
                            type="button"
                            className="id-chip"
                            title={`Copiar ${eq.id}`}
                            onClick={() => handleCopyId(eq.id)}
                          >
                            <code>{shortId(eq.id)}</code>
                            <Copy size={12} />
                          </button>
                        </td>
                        <td>
                          <strong>{eq.name}</strong>
                        </td>
                        <td>
                          <span className="pill-subtle">{eq.equipment_code}</span>
                        </td>
                        <td>{unit ? unit.name : shortId(eq.unit_id)}</td>
                        <td>
                          {eq.equipment_type}
                          {(eq.manufacturer || eq.model) && (
                            <small>
                              {[eq.manufacturer, eq.model].filter(Boolean).join(' · ')}
                            </small>
                          )}
                        </td>
                        <td>
                          <select
                            className={`status-select status-${eq.status}`}
                            value={eq.status}
                            disabled={saving || !isAdmin}
                            onChange={(e) =>
                              handlePatch(
                                `/api/v1/equipment/${eq.id}`,
                                { status: e.target.value },
                                'Status do equipamento atualizado.'
                              )
                            }
                          >
                            <option value="operational">Operacional</option>
                            <option value="maintenance">Em manutenção</option>
                            <option value="stopped">Parado</option>
                          </select>
                        </td>
                        {isAdmin && (
                          <td>
                            <button
                              type="button"
                              className="outline btn-sm danger-outline"
                              title="Excluir equipamento"
                              disabled={saving}
                              onClick={() => setConfirmDeleteEq(eq)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!filteredEquipment.length && (
                <div className="empty">
                  {busy ? 'Carregando equipamentos...' : 'Nenhum equipamento encontrado.'}
                </div>
              )}
            </div>
          </section>
        )}

        {page === 'sensors' && (
          <section className="panel">
            <div className="panelhead">
              <div>
                <h2>Sensores configurados</h2>
                <p>Limites mínimos e máximos utilizados na geração automática de alertas.</p>
              </div>
              <div className="panel-tools">
                <div className="search-box">
                  <Search size={15} />
                  <input
                    type="search"
                    placeholder="Buscar por código, tipo ou equipamento..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <select
                  className="filter-select"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="all">Todos</option>
                  <option value="active">Ativos</option>
                  <option value="inactive">Inativos</option>
                </select>
                <span className="count">{filteredSensors.length} registros</span>
              </div>
            </div>

            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Código</th>
                    <th>Equipamento</th>
                    <th>Tipo</th>
                    <th>Unidade</th>
                    <th>Limites (Mín / Máx)</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSensors.map((s) => {
                    const eq = equipmentMap.get(s.equipment_id);
                    return (
                      <tr key={s.id}>
                        <td>
                          <button
                            type="button"
                            className="id-chip"
                            title={`Copiar ${s.id}`}
                            onClick={() => handleCopyId(s.id)}
                          >
                            <code>{shortId(s.id)}</code>
                            <Copy size={12} />
                          </button>
                        </td>
                        <td>
                          <strong>{s.code}</strong>
                        </td>
                        <td>{eq ? `${eq.name} (${eq.equipment_code})` : shortId(s.equipment_id)}</td>
                        <td>
                          <span className="pill-subtle">{s.sensor_type}</span>
                        </td>
                        <td>{s.unit}</td>
                        <td>
                          {s.min_limit ?? '—'} .. {s.max_limit ?? '—'} {s.unit}
                        </td>
                        <td>
                          <span className={`tag ${s.is_active ? 'ok' : 'muted'}`}>
                            {s.is_active ? 'Ativo' : 'Inativo'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!filteredSensors.length && (
                <div className="empty">
                  {busy ? 'Carregando sensores...' : 'Nenhum sensor encontrado.'}
                </div>
              )}
            </div>
          </section>
        )}

        {page === 'telemetry' && (
          <section className="panel">
            <div className="panelhead">
              <div>
                <h2>Últimas medições (até 150)</h2>
                <p>Leituras recentes ordenadas da mais atual para a mais antiga.</p>
              </div>
              <div className="panel-tools">
                <div className="search-box">
                  <Search size={15} />
                  <input
                    type="search"
                    placeholder="Buscar por sensor, equipamento ou valor..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <select
                  className="filter-select"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="all">Todos os sensores</option>
                  {sensors.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} ({s.unit})
                    </option>
                  ))}
                </select>
                <span className="count">{filteredTelemetry.length} registros</span>
              </div>
            </div>

            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>Sensor</th>
                    <th>Equipamento</th>
                    <th>Valor</th>
                    <th>Faixa configurada</th>
                    <th>Data / Hora</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTelemetry.map((t) => {
                    const sn = sensorMap.get(t.sensor_id);
                    const eq = equipmentMap.get(t.equipment_id);
                    const outOfRange =
                      sn &&
                      ((sn.max_limit != null && t.value > sn.max_limit) ||
                        (sn.min_limit != null && t.value < sn.min_limit));
                    return (
                      <tr key={t.id}>
                        <td>
                          <strong>{sn ? sn.code : shortId(t.sensor_id)}</strong>
                        </td>
                        <td>{eq ? `${eq.name} (${eq.equipment_code})` : shortId(t.equipment_id)}</td>
                        <td>
                          <span className={`tag ${outOfRange ? 'critical' : 'ok'}`}>
                            {t.value.toFixed(2)} {sn?.unit || ''}
                          </span>
                        </td>
                        <td>
                          {sn ? `${sn.min_limit ?? '—'} .. ${sn.max_limit ?? '—'} ${sn.unit}` : '—'}
                        </td>
                        <td title={t.measured_at}>{formatDateTime(t.measured_at)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!filteredTelemetry.length && (
                <div className="empty">
                  {busy ? 'Carregando telemetria...' : 'Nenhuma medição registrada.'}
                </div>
              )}
            </div>
          </section>
        )}

        {page === 'alerts' && (
          <section className="panel">
            <div className="panelhead">
              <div>
                <h2>Central de alertas</h2>
                <p>Reconheça ocorrências, resolva desvios ou gere uma ordem de manutenção.</p>
              </div>
              <div className="panel-tools">
                <div className="search-box">
                  <Search size={15} />
                  <input
                    type="search"
                    placeholder="Buscar por descrição, ativo ou sensor..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <select
                  className="filter-select"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="all">Todos os status</option>
                  <option value="open">Abertos</option>
                  <option value="acknowledged">Reconhecidos</option>
                  <option value="resolved">Resolvidos</option>
                </select>
                <span className="count">{filteredAlerts.length} registros</span>
              </div>
            </div>

            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>Severidade</th>
                    <th>Ativo / Sensor</th>
                    <th>Tipo e Descrição</th>
                    <th>Ocorrência</th>
                    <th>Status</th>
                    <th>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAlerts.map((a) => {
                    const eq = equipmentMap.get(a.equipment_id);
                    const sn = sensorMap.get(a.sensor_id);
                    return (
                      <tr key={a.id}>
                        <td>
                          <span className={`tag ${a.severity}`}>{a.severity}</span>
                        </td>
                        <td>
                          <strong>{eq ? eq.name : shortId(a.equipment_id)}</strong>
                          {sn && <small>Sensor: {sn.code}</small>}
                        </td>
                        <td>
                          <strong>{a.alert_type}</strong>
                          <small>{a.description}</small>
                        </td>
                        <td>{formatDateTime(a.created_at)}</td>
                        <td>
                          <select
                            className={`status-select status-${a.status}`}
                            value={a.status}
                            disabled={saving}
                            onChange={(e) =>
                              handlePatch(
                                `/api/v1/alerts/${a.id}`,
                                { status: e.target.value },
                                'Status do alerta atualizado.'
                              )
                            }
                          >
                            <option value="open">Aberto</option>
                            <option value="acknowledged">Reconhecido</option>
                            <option value="resolved">Resolvido</option>
                          </select>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="outline btn-sm"
                            onClick={() => handleOpenOrderFromAlert(a)}
                          >
                            <Wrench size={14} /> Abrir OS
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!filteredAlerts.length && (
                <div className="empty">
                  {busy
                    ? 'Carregando alertas...'
                    : 'Nenhum alerta encontrado para os filtros aplicados.'}
                </div>
              )}
            </div>
          </section>
        )}

        {page === 'maintenance' && (
          <section className="panel">
            <div className="panelhead">
              <div>
                <h2>Ordens de serviço</h2>
                <p>Acompanhe o ciclo de execução e altere o andamento das manutenções.</p>
              </div>
              <div className="panel-tools">
                <div className="search-box">
                  <Search size={15} />
                  <input
                    type="search"
                    placeholder="Buscar por título ou equipamento..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <select
                  className="filter-select"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="all">Todos os status</option>
                  <option value="open">Abertas</option>
                  <option value="in_progress">Em andamento</option>
                  <option value="completed">Concluídas</option>
                  <option value="cancelled">Canceladas</option>
                </select>
                <span className="count">{filteredOrders.length} registros</span>
              </div>
            </div>

            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>Ordem de Serviço</th>
                    <th>Equipamento</th>
                    <th>Prioridade</th>
                    <th>Abertura / Conclusão</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.map((o) => {
                    const eq = equipmentMap.get(o.equipment_id);
                    return (
                      <tr key={o.id}>
                        <td>
                          <strong>{o.title}</strong>
                          {o.description && <small>{o.description}</small>}
                        </td>
                        <td>
                          {eq ? `${eq.name} (${eq.equipment_code})` : shortId(o.equipment_id)}
                          {o.alert_id && <small>Vinculada ao alerta {shortId(o.alert_id)}</small>}
                        </td>
                        <td>
                          <span className={`tag ${o.priority}`}>
                            {PRIORITY_LABEL[o.priority] || o.priority}
                          </span>
                        </td>
                        <td>
                          {formatDateTime(o.created_at)}
                          {o.completed_at && (
                            <small>Concluída: {formatDateTime(o.completed_at)}</small>
                          )}
                        </td>
                        <td>
                          <select
                            className={`status-select status-${o.status}`}
                            value={o.status}
                            disabled={saving}
                            onChange={(e) =>
                              handlePatch(
                                `/api/v1/maintenance-orders/${o.id}`,
                                { status: e.target.value },
                                `Ordem "${o.title}" marcada como ${STATUS_LABEL[e.target.value] || e.target.value}.`
                              )
                            }
                          >
                            <option value="open">Aberta</option>
                            <option value="in_progress">Em andamento</option>
                            <option value="completed">Concluída</option>
                            <option value="cancelled">Cancelada</option>
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!filteredOrders.length && (
                <div className="empty">
                  {busy ? 'Carregando ordens de manutenção...' : 'Nenhuma ordem cadastrada.'}
                </div>
              )}
            </div>
          </section>
        )}

        <footer>
          <span>INDUSTRIAL GUARD · SUITE OPERACIONAL 2.0</span>
          <span>Telemetria em tempo real (3s) · Auditoria por organização</span>
        </footer>
      </main>

      <CreateModal
        page={modalPage}
        refs={refs}
        initialValues={modalInitial}
        saving={saving}
        onClose={() => {
          if (!saving) {
            setModalPage(null);
            setModalInitial(undefined);
          }
        }}
        onSubmit={handleCreateSubmit}
      />

      <AccountModal
        open={accountModalOpen}
        user={user}
        saving={saving}
        onClose={() => {
          if (!saving) setAccountModalOpen(false);
        }}
        onSave={handleAccountUpdate}
      />

      {confirmDeleteEq && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setConfirmDeleteEq(null);
          }}
        >
          <div className="modal modal-sm">
            <div className="modal-head">
              <div>
                <h2>Excluir equipamento</h2>
                <p>Esta ação remove permanentemente o ativo se não houver sensores vinculados.</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setConfirmDeleteEq(null)}
                disabled={saving}
              >
                <X size={18} />
              </button>
            </div>
            <div className="modal-body-text">
              Deseja realmente excluir <strong>{confirmDeleteEq.name}</strong> (
              <code>{confirmDeleteEq.equipment_code}</code>)?
            </div>
            <div className="modal-foot">
              <button
                type="button"
                className="outline"
                onClick={() => setConfirmDeleteEq(null)}
                disabled={saving}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="danger-btn"
                disabled={saving}
                onClick={() => handleDeleteEquipment(confirmDeleteEq)}
              >
                {saving ? 'Excluindo...' : 'Confirmar exclusão'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="toast-stack" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.kind}`}>
            <span>{t.text}</span>
            <button
              type="button"
              aria-label="Fechar notificação"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
