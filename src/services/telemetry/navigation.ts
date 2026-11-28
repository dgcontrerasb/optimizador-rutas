/**
 * Utilidades de navegación asistida GPS (Google Maps & Waze) para paradas de Cendis Siberia
 */

export function getGoogleMapsNavigationUrl(stop: any): string {
  if (!stop) return 'https://maps.google.com';
  const lat = Number(stop.lat);
  const lng = Number(stop.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
    return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving&dir_action=navigate`;
  }
  const addrClean = `${stop.direccion || ''}, ${stop.ciudad || 'Bogotá'}, Colombia`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addrClean)}`;
}

export function getWazeNavigationUrl(stop: any): string {
  if (!stop) return 'https://waze.com';
  const lat = Number(stop.lat);
  const lng = Number(stop.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
    return `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`;
  }
  const addrClean = `${stop.direccion || ''}, ${stop.ciudad || 'Bogotá'}, Colombia`;
  return `https://waze.com/ul?q=${encodeURIComponent(addrClean)}&navigate=yes`;
}
