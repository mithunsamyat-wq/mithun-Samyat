export type DeliveryTravelMode = 'DRIVING' | 'BICYCLING' | 'WALKING';

export type DeliveryLifecycleStatus =
  | 'self_pickup'
  | 'pending_pickup'
  | 'courier_assigned'
  | 'in_transit'
  | 'delivered';

export interface RouteEndpoint {
  address?: string;
  placeId?: string;
  location?: { lat: number; lng: number };
}

export const DELIVERY_MILESTONES: DeliveryLifecycleStatus[] = [
  'pending_pickup',
  'courier_assigned',
  'in_transit',
  'delivered',
];

export function formatRouteDistance(distanceMeters: number): string {
  if (!Number.isFinite(distanceMeters) || distanceMeters <= 0) return '';
  if (distanceMeters < 1000) {
    return `${Math.round(distanceMeters)} m`;
  }
  return `${(distanceMeters / 1000).toFixed(1)} km`;
}

export function formatRouteDuration(durationMillis: number): string {
  if (!Number.isFinite(durationMillis) || durationMillis <= 0) return '';
  const totalMinutes = Math.max(1, Math.round(durationMillis / 60000));
  if (totalMinutes < 60) {
    return `${totalMinutes} min`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours} hr ${mins} min` : `${hours} hr`;
}

/**
 * Strictly detects Google Maps Platform quota exhaustion errors without
 * triggering false positives on empty results, address-not-found, or network blips.
 */
export function isMapsQuotaError(err: unknown): boolean {
  if (!err) return false;
  if (typeof err === 'object') {
    const record = err as Record<string, unknown>;
    if (record.status === 429 || record.code === 429) return true;
    if (record.status === 'RESOURCE_EXHAUSTED' || record.status === 'OVER_QUERY_LIMIT') {
      return true;
    }
  }
  const msg = err instanceof Error ? err.message : String(err);
  return /OverQuotaMapError|QuotaExceededError|RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|\b429\b/i.test(
    msg
  );
}

export function serializeRouteEndpoint(endpoint: RouteEndpoint | null | undefined): string {
  if (!endpoint) return '';
  if (endpoint.location && Number.isFinite(endpoint.location.lat) && Number.isFinite(endpoint.location.lng)) {
    return `ll:${endpoint.location.lat.toFixed(6)},${endpoint.location.lng.toFixed(6)}`;
  }
  if (endpoint.placeId && endpoint.placeId.trim()) {
    return `pid:${endpoint.placeId.trim()}`;
  }
  if (endpoint.address && endpoint.address.trim()) {
    return `addr:${endpoint.address.trim().toLowerCase()}`;
  }
  return '';
}

export function getNextDeliveryStatus(current: string): DeliveryLifecycleStatus | null {
  const idx = DELIVERY_MILESTONES.indexOf(current as DeliveryLifecycleStatus);
  if (idx === -1 || idx >= DELIVERY_MILESTONES.length - 1) return null;
  return DELIVERY_MILESTONES[idx + 1];
}

export function formatDeliveryStatusLabel(status: string): string {
  switch (status) {
    case 'self_pickup':
      return 'Self Pickup';
    case 'pending_pickup':
      return 'Pending Pickup';
    case 'courier_assigned':
      return 'Courier Assigned';
    case 'in_transit':
      return 'In Transit';
    case 'delivered':
      return 'Delivered';
    default:
      return status.replace(/_/g, ' ');
  }
}
