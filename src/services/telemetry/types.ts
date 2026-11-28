export interface TruckTelemetry {
  truckId: string;
  routeId: number;
  routeName: string;
  routeColor: string;
  vehiclePlate: string;
  driverName: string;
  lat: number;
  lng: number;
  speedKmh: number;
  heading: number | null;
  accuracy: number | null;
  status: 'en_ruta' | 'entregando' | 'detenido' | 'completado';
  statusNote?: string;
  statusSince?: number;
  currentStopIndex: number;
  totalStops: number;
  completedStopIds: number[];
  nextStopClient?: string;
  nextStopAddress?: string;
  updatedAt: number;
  source: 'gps_movil' | 'demo_gps';
  trail?: Array<{ lat: number; lng: number; ts: number }>;
  eventLog?: Array<{ time: string; text: string; status: string }>;
}

export interface BitacoraEntry {
  id?: string;
  date: string;
  time: string;
  routeId: number;
  routeName: string;
  vehiclePlate: string;
  driverName: string;
  status: string;
  completedStopsCount: number;
  totalStops: number;
  text: string;
}

// Estado en memoria sincronizado con la flota en tiempo real
export const telemetryState = {
  trucks: new Map<string, TruckTelemetry>(),
  wsConnected: false,
  followingTruckId: null as string | null,
  activeRightTab: 'controls' as 'controls' | 'office' | 'driver',
  // Modo Exclusivo Conductor (bloquea paneles de edición del coordinador)
  isDriverExclusiveMode: false,
  isDriverLockedByUrl: false,
  // Casilla de seguridad del Administrador (false = bloqueado en modo solo lectura para evitar errores)
  adminOverrideUnlocked: false,
  // Disposición móvil para el conductor (< 768px): 'split' (mapa arriba + lista abajo) | 'list' (solo entregas) | 'map' (solo mapa)
  mobileDriverLayout: 'split' as 'split' | 'list' | 'map',
  // Estado del transmisor móvil del conductor
  driverWatchId: null as number | null,
  driverIntervalId: null as any,
  driverUiTickerId: null as any,
  driverIsTransmitting: false,
  driverSelectedRouteId: 0,
  driverPlate: 'JMR-101',
  driverName: 'Conductor Ruta 1',
  driverStatus: 'en_ruta' as 'en_ruta' | 'entregando' | 'detenido' | 'completado',
  driverStatusNote: 'En tránsito hacia próximo cliente',
  driverStatusSince: Date.now(),
  driverIntervalSec: 10,
  driverLastCoords: null as {
    lat: number;
    lng: number;
    speedKmh: number;
    heading: number | null;
    accuracy: number | null;
  } | null,
  driverGpsHardwareState: 'idle' as 'idle' | 'active' | 'disabled_on_device' | 'permission_denied' | 'searching',
  driverPacketsSent: 0,
  driverLastSentAt: 0,
  driverCompletedStops: new Set<number>(),
  driverEventLog: [] as Array<{ time: string; text: string; status: string }>,
  // Transmisor de prueba sobre trazado OSRM
  fleetDemoTimer: null as any,
  fleetDemoActive: false
};
