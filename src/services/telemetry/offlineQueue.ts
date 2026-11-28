import { TruckTelemetry } from './types';
import { getTodayDateKey } from './dateUtils';
import { toast } from '../../state/store';

const OFFLINE_TELEMETRY_QUEUE_KEY = 'rutasjamar_offline_telemetry_queue_v1';

export function saveDriverCompletedStopsToLocal(routeId: number, set: Set<number>): void {
  try {
    const today = getTodayDateKey();
    const key = `rutasjamar_driver_completed_${today}_r${routeId}`;
    localStorage.setItem(key, JSON.stringify(Array.from(set)));
  } catch (_e) {}
}

export function loadDriverCompletedStopsFromLocal(routeId: number): Set<number> {
  const set = new Set<number>();
  try {
    const today = getTodayDateKey();
    const key = `rutasjamar_driver_completed_${today}_r${routeId}`;
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach((id: any) => set.add(Number(id)));
      }
    }
  } catch (_e) {}
  return set;
}

export function enqueueOfflineTelemetry(truck: TruckTelemetry): void {
  try {
    const raw = localStorage.getItem(OFFLINE_TELEMETRY_QUEUE_KEY);
    const queue: any[] = raw ? JSON.parse(raw) : [];
    queue.push({
      truck,
      enqueuedAt: Date.now()
    });
    localStorage.setItem(OFFLINE_TELEMETRY_QUEUE_KEY, JSON.stringify(queue.slice(-40)));
  } catch (_e) {}
}

export function flushOfflineTelemetryQueue(syncFn: (truck: TruckTelemetry) => void): void {
  if (typeof syncFn !== 'function') return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  try {
    const raw = localStorage.getItem(OFFLINE_TELEMETRY_QUEUE_KEY);
    if (!raw) return;
    const queue: Array<{ truck: TruckTelemetry; enqueuedAt: number }> = JSON.parse(raw);
    if (!queue || !queue.length) return;

    localStorage.removeItem(OFFLINE_TELEMETRY_QUEUE_KEY);
    const byTruck = new Map<string, TruckTelemetry>();
    queue.forEach(item => {
      if (item?.truck?.truckId) {
        byTruck.set(item.truck.truckId, item.truck);
      }
    });

    if (byTruck.size === 0) return;

    byTruck.forEach(truck => syncFn(truck));

    toast(`📶 Conexión restablecida: ${byTruck.size} actualizaciones de entregas enviadas a Central`, 'success');
  } catch (_e) {}
}
