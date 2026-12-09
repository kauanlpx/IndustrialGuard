export type PageId =
  | 'dashboard'
  | 'units'
  | 'equipment'
  | 'sensors'
  | 'telemetry'
  | 'alerts'
  | 'maintenance';

export type FormPageId = Exclude<PageId, 'dashboard' | 'alerts'>;

export type EquipmentStatus = 'operational' | 'maintenance' | 'stopped';
export type AlertStatus = 'open' | 'acknowledged' | 'resolved';
export type OrderStatus = 'open' | 'in_progress' | 'completed' | 'cancelled';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: string;
  company_id: string;
}

export interface IndustrialUnit {
  id: string;
  name: string;
  location: string | null;
}

export interface Equipment {
  id: string;
  unit_id: string;
  name: string;
  equipment_code: string;
  equipment_type: string;
  manufacturer: string | null;
  model: string | null;
  status: EquipmentStatus | string;
}

export interface Sensor {
  id: string;
  equipment_id: string;
  code: string;
  sensor_type: string;
  unit: string;
  min_limit: number | null;
  max_limit: number | null;
  is_active: boolean;
}

export interface TelemetryPoint {
  id: string;
  equipment_id: string;
  sensor_id: string;
  value: number;
  measured_at: string;
}

export interface AlertItem {
  id: string;
  equipment_id: string;
  sensor_id: string;
  alert_type: string;
  severity: string;
  description: string;
  status: AlertStatus | string;
  created_at: string;
}

export interface MaintenanceOrder {
  id: string;
  equipment_id: string;
  alert_id: string | null;
  title: string;
  description: string | null;
  priority: string;
  status: OrderStatus | string;
  created_at: string;
  completed_at: string | null;
}

export interface DashboardOverview {
  equipment_total: number;
  sensor_total: number;
  open_alerts: number;
  critical_alerts: number;
  open_maintenance_orders: number;
}

export interface ToastMessage {
  id: number;
  kind: 'success' | 'error';
  text: string;
}

export interface ReferenceData {
  units: IndustrialUnit[];
  equipment: Equipment[];
  sensors: Sensor[];
  alerts: AlertItem[];
}
