import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Bike,
  BookOpen,
  Car,
  Compass,
  Footprints,
  Loader2,
  MapPin,
  Navigation,
  Pencil,
  Printer,
  RefreshCw,
  Route as RouteIcon,
  Star,
  X,
} from 'lucide-react';
import { useAutocompleteSuggestions } from '../../hooks/useAutocompleteSuggestions';
import {
  type DeliveryTravelMode,
  type RouteEndpoint,
  formatRouteDistance,
  formatRouteDuration,
  isMapsQuotaError,
  serializeRouteEndpoint,
} from '../../utils/deliveryRouteRules';

export interface DeliveryRoutePlan {
  pickupAddress: string;
  pickupPlaceId: string;
  dropoffAddress: string;
  dropoffPlaceId: string;
  travelMode: DeliveryTravelMode;
  estimatedDistanceText: string;
  estimatedDurationText: string;
}

export interface DeliveryMapExternalSelection {
  requestId: number;
  label?: string;
  pickupAddress?: string;
  pickupPlaceId?: string;
  dropoffAddress?: string;
  dropoffPlaceId?: string;
  travelMode?: DeliveryTravelMode;
}

interface DeliveryMapWorkspaceProps {
  appearance?: 'dark' | 'light';
  externalSelection?: DeliveryMapExternalSelection | null;
  onRoutePlanChange?: (plan: DeliveryRoutePlan) => void;
}

interface PlaceSelectionResult {
  address: string;
  placeId: string;
  location?: { lat: number; lng: number };
}

interface NearbyStoreResult {
  id: string;
  name: string;
  address: string;
  location: { lat: number; lng: number };
  rating?: number;
}

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';
const ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];
const DEFAULT_CENTER = { lat: 37.4275, lng: -122.1697 };

const TRAVEL_MODES: {
  id: DeliveryTravelMode;
  label: string;
  Icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'DRIVING', label: 'Drive', Icon: Car },
  { id: 'BICYCLING', label: 'Bike', Icon: Bike },
  { id: 'WALKING', label: 'Walk', Icon: Footprints },
];

const NEARBY_CATEGORIES: {
  id: string;
  label: string;
  query: string;
  Icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'bookstores', label: 'Bookstores', query: 'university bookstore', Icon: BookOpen },
  { id: 'print', label: 'Print Shops', query: 'print and copy shop', Icon: Printer },
  { id: 'stationery', label: 'Stationery', query: 'stationery and office supplies', Icon: Pencil },
];

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

interface PlaceSearchFieldProps {
  id: string;
  label: string;
  badgeLetter: string;
  badgeClass: string;
  placeholder: string;
  value: string;
  onInputChange: (val: string) => void;
  onPlaceSelected: (place: PlaceSelectionResult) => void;
  onClear: () => void;
  extraAction?: React.ReactNode;
}

const PlaceSearchField: React.FC<PlaceSearchFieldProps> = ({
  id,
  label,
  badgeLetter,
  badgeClass,
  placeholder,
  value,
  onInputChange,
  onPlaceSelected,
  onClear,
  extraAction,
}) => {
  const placesLib = useMapsLibrary('places');
  const [focused, setFocused] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selectError, setSelectError] = useState<string | null>(null);

  const { suggestions, isLoading, error, retry, resetSession } = useAutocompleteSuggestions(
    value,
    focused
  );

  const handleSelect = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      setSelecting(true);
      setSelectError(null);
      try {
        const place = suggestion.placePrediction.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'id'],
        });
        const formatted =
          place.formattedAddress ||
          place.displayName ||
          suggestion.placePrediction.text.text;
        const loc = place.location
          ? { lat: place.location.lat(), lng: place.location.lng() }
          : undefined;
        onPlaceSelected({
          address: formatted,
          placeId: place.id || suggestion.placePrediction.placeId || '',
          location: loc,
        });
        resetSession();
        setFocused(false);
      } catch (err: unknown) {
        if (isMapsQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setSelectError(err instanceof Error ? err.message : 'Unable to load place details.');
        console.error('Place detail fetch failed:', err);
      } finally {
        setSelecting(false);
      }
    },
    [placesLib, onPlaceSelected, resetSession]
  );

  return (
    <div className="relative space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="text-xs font-medium text-[var(--og-muted)] flex items-center gap-1.5"
        >
          <span
            className={`inline-flex items-center justify-center w-4 h-4 rounded-full text-[0.62rem] font-semibold ${badgeClass}`}
          >
            {badgeLetter}
          </span>
          <span>{label}</span>
        </label>
        {extraAction}
      </div>

      <div className="relative">
        <input
          id={id}
          type="text"
          value={value}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            window.setTimeout(() => setFocused(false), 180);
          }}
          onChange={(e) => {
            setSelectError(null);
            onInputChange(e.target.value);
          }}
          placeholder={placeholder}
          autoComplete="off"
          className="w-full pl-3.5 pr-9 py-2.5 bg-[var(--og-bg)] border border-[var(--og-border-strong)] focus:border-[var(--og-accent)] rounded-xl text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none transition-colors"
        />

        <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {(isLoading || selecting) && (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--og-accent)]" />
          )}
          {value && !isLoading && !selecting && (
            <button
              type="button"
              onClick={() => {
                resetSession();
                setSelectError(null);
                onClear();
              }}
              aria-label={`Clear ${label}`}
              className="text-[var(--og-muted)] hover:text-[var(--og-text-strong)] p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {focused && suggestions.length > 0 && (
        <ul
          role="listbox"
          className="absolute z-30 left-0 right-0 mt-1 max-h-56 overflow-y-auto rounded-xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] shadow-2xl divide-y divide-[var(--og-border)]"
        >
          {suggestions.map((suggestion) => {
            const pred = suggestion.placePrediction;
            if (!pred) return null;
            return (
              <li key={pred.placeId || pred.text.text}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    void handleSelect(suggestion);
                  }}
                  className="w-full text-left px-3.5 py-2.5 text-xs text-[var(--og-text)] hover:bg-[var(--og-surface-hover)] hover:text-[var(--og-text-strong)] flex items-start gap-2.5 transition-colors cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5 text-[var(--og-accent)] shrink-0 mt-0.5" />
                  <span className="leading-snug">{pred.text.text}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {error && (
        <div className="flex items-center justify-between gap-2 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-3 py-1.5">
          <span>Address suggestions paused.</span>
          <button
            type="button"
            onClick={retry}
            className="inline-flex items-center gap-1 underline font-medium hover:text-amber-100 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Retry
          </button>
        </div>
      )}

      {selectError && <p className="text-xs text-rose-400">{selectError}</p>}
    </div>
  );
};

interface RouteSummaryState {
  distanceText: string;
  durationText: string;
  startLocation?: { lat: number; lng: number };
  endLocation?: { lat: number; lng: number };
}

interface DeliveryRouteLayerProps {
  pickup: RouteEndpoint | null;
  dropoff: RouteEndpoint | null;
  travelMode: DeliveryTravelMode;
  onSummaryChange: (summary: RouteSummaryState | null) => void;
  onStatusChange: (status: { loading: boolean; error: string | null }) => void;
}

const DeliveryRouteLayer: React.FC<DeliveryRouteLayerProps> = ({
  pickup,
  dropoff,
  travelMode,
  onSummaryChange,
  onStatusChange,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const placesLib = useMapsLibrary('places');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);
  const pickupRef = useRef(pickup);
  const dropoffRef = useRef(dropoff);
  const onSummaryChangeRef = useRef(onSummaryChange);
  const onStatusChangeRef = useRef(onStatusChange);

  useEffect(() => {
    pickupRef.current = pickup;
    dropoffRef.current = dropoff;
    onSummaryChangeRef.current = onSummaryChange;
    onStatusChangeRef.current = onStatusChange;
  });

  const originKey = serializeRouteEndpoint(pickup);
  const destinationKey = serializeRouteEndpoint(dropoff);

  useEffect(() => {
    if (!map) return;
    const singleLoc =
      originKey && !destinationKey
        ? pickupRef.current?.location
        : !originKey && destinationKey
          ? dropoffRef.current?.location
          : undefined;
    if (singleLoc) {
      map.panTo(singleLoc);
      map.setZoom(14);
    }
  }, [map, originKey, destinationKey]);

  useEffect(() => {
    if (!originKey || !destinationKey) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onSummaryChangeRef.current(null);
      onStatusChangeRef.current({ loading: false, error: null });
      return;
    }

    if (!routesLib || !map) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      onStatusChangeRef.current({ loading: false, error: null });
      return;
    }

    const requestKey = `${originKey}->${destinationKey}:${travelMode}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      onStatusChangeRef.current({ loading: false, error: null });
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    const toRouteWaypoint = (
      ep: RouteEndpoint | null
    ): string | google.maps.LatLngLiteral | google.maps.places.Place => {
      if (!ep) return '';
      if (ep.location) return ep.location;
      if (ep.placeId && placesLib?.Place) {
        return new placesLib.Place({ id: ep.placeId });
      }
      return ep.address ?? '';
    };

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      // Modern Routes API SDK wrapper (never legacy DirectionsService)
      // Docs: https://developers.google.com/maps/documentation/javascript/routes?utm_campaign=gmp_mcp_codeassist_v1_aistudio
      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: toRouteWaypoint(pickupRef.current),
        destination: toRouteWaypoint(dropoffRef.current),
        travelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onStatusChangeRef.current({ loading: true, error: null });

    activePromise
      .then((res) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;

        const routes = res?.routes;
        if (!routes || routes.length === 0) {
          onSummaryChangeRef.current(null);
          onStatusChangeRef.current({
            loading: false,
            error: 'No delivery route found between these two locations for this travel mode.',
          });
          return;
        }

        const primaryRoute = routes[0];
        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#ff6b00',
            strokeOpacity: 0.92,
            strokeWeight: 5,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, 48);
        }

        const pathPoints = primaryRoute.path ?? [];
        const extractLatLng = (
          pt: google.maps.LatLng | google.maps.LatLngLiteral | undefined
        ): { lat: number; lng: number } | undefined => {
          if (!pt) return undefined;
          const lat = typeof pt.lat === 'function' ? pt.lat() : pt.lat;
          const lng = typeof pt.lng === 'function' ? pt.lng() : pt.lng;
          if (typeof lat === 'number' && typeof lng === 'number') {
            return { lat, lng };
          }
          return undefined;
        };

        const startLoc = pickupRef.current?.location ?? extractLatLng(pathPoints[0]);
        const endLoc =
          dropoffRef.current?.location ?? extractLatLng(pathPoints[pathPoints.length - 1]);

        onSummaryChangeRef.current({
          distanceText: formatRouteDistance(primaryRoute.distanceMeters ?? 0),
          durationText: formatRouteDuration(primaryRoute.durationMillis ?? 0),
          startLocation: startLoc,
          endLocation: endLoc,
        });
        onStatusChangeRef.current({ loading: false, error: null });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        if (isMapsQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onSummaryChangeRef.current(null);
        onStatusChangeRef.current({
          loading: false,
          error:
            err instanceof Error
              ? err.message
              : 'Unable to calculate delivery route. Check addresses or try another mode.',
        });
        console.error('Delivery Route.computeRoutes failed:', err);
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, placesLib, map, originKey, destinationKey, travelMode]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
};

interface NearbyPlacesControllerProps {
  activeCategory: string | null;
  searchNonce: number;
  biasCenter: { lat: number; lng: number };
  onResults: (places: NearbyStoreResult[]) => void;
  onBusyChange: (busy: boolean) => void;
  onError: (msg: string | null) => void;
}

const NearbyPlacesController: React.FC<NearbyPlacesControllerProps> = ({
  activeCategory,
  searchNonce,
  biasCenter,
  onResults,
  onBusyChange,
  onError,
}) => {
  const map = useMap();
  const placesLib = useMapsLibrary('places');

  const onResultsRef = useRef(onResults);
  const onBusyChangeRef = useRef(onBusyChange);
  const onErrorRef = useRef(onError);
  const biasCenterRef = useRef(biasCenter);

  useEffect(() => {
    onResultsRef.current = onResults;
    onBusyChangeRef.current = onBusyChange;
    onErrorRef.current = onError;
    biasCenterRef.current = biasCenter;
  });

  useEffect(() => {
    if (!activeCategory || searchNonce === 0) return;
    if (!placesLib?.Place) return;

    const category = NEARBY_CATEGORIES.find((c) => c.id === activeCategory);
    if (!category) return;

    let cancelled = false;
    onBusyChangeRef.current(true);
    onErrorRef.current(null);

    const center = map?.getCenter();
    const locationBias = center
      ? { lat: center.lat(), lng: center.lng() }
      : biasCenterRef.current;

    // Places API (New) Text Search (never legacy PlacesService)
    // Docs: https://developers.google.com/maps/documentation/javascript/place-search?utm_campaign=gmp_mcp_codeassist_v1_aistudio
    placesLib.Place.searchByText({
      textQuery: category.query,
      fields: ['id', 'displayName', 'formattedAddress', 'location', 'rating'],
      locationBias,
      maxResultCount: 6,
    })
      .then((res) => {
        if (cancelled) return;
        const found: NearbyStoreResult[] = [];
        for (const p of res.places ?? []) {
          if (!p.location) continue;
          found.push({
            id: p.id || `${p.displayName ?? 'store'}-${found.length}`,
            name: p.displayName || category.label,
            address: p.formattedAddress || '',
            location: { lat: p.location.lat(), lng: p.location.lng() },
            rating: typeof p.rating === 'number' ? p.rating : undefined,
          });
        }
        onResultsRef.current(found);
        if (found.length === 0) {
          onErrorRef.current(`No ${category.label.toLowerCase()} found in this map view.`);
        } else if (map && found.length > 0) {
          map.panTo(found[0].location);
          map.setZoom(13);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (isMapsQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onResultsRef.current([]);
        onErrorRef.current('Unable to search nearby places right now.');
        console.error('Places searchByText failed:', err);
      })
      .finally(() => {
        if (!cancelled) onBusyChangeRef.current(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeCategory, searchNonce, placesLib, map]);

  return null;
};

const MapsLoadStateNotice: React.FC = () => {
  const status = useApiLoadingStatus();
  if (status === APILoadingStatus.AUTH_FAILURE || status === APILoadingStatus.FAILED) {
    return (
      <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200">
        Unable to load Google Maps JavaScript SDK right now. Please verify your network or API
        configuration.
      </div>
    );
  }
  return null;
};

const DeliveryMapInner: React.FC<DeliveryMapWorkspaceProps> = ({
  appearance = 'dark',
  externalSelection,
  onRoutePlanChange,
}) => {
  const [pickupInput, setPickupInput] = useState('');
  const [dropoffInput, setDropoffInput] = useState('');
  const [pickupEndpoint, setPickupEndpoint] = useState<RouteEndpoint | null>(null);
  const [dropoffEndpoint, setDropoffEndpoint] = useState<RouteEndpoint | null>(null);
  const [travelMode, setTravelMode] = useState<DeliveryTravelMode>('DRIVING');
  const [routeSummary, setRouteSummary] = useState<RouteSummaryState | null>(null);
  const [routeStatus, setRouteStatus] = useState<{ loading: boolean; error: string | null }>({
    loading: false,
    error: null,
  });
  const [geoBusy, setGeoBusy] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [geoInfo, setGeoInfo] = useState<string | null>(null);
  const [pinMode, setPinMode] = useState<'none' | 'pickup' | 'dropoff'>('none');
  const [contextBanner, setContextBanner] = useState<string | null>(null);

  // Live Nearby Campus Stores Search state
  const [activeNearbyCat, setActiveNearbyCat] = useState<string | null>(null);
  const [nearbySearchNonce, setNearbySearchNonce] = useState(0);
  const [nearbyStores, setNearbyStores] = useState<NearbyStoreResult[]>([]);
  const [nearbyBusy, setNearbyBusy] = useState(false);
  const [nearbyError, setNearbyError] = useState<string | null>(null);
  const [selectedStore, setSelectedStore] = useState<NearbyStoreResult | null>(null);

  const onRoutePlanChangeRef = useRef(onRoutePlanChange);
  useEffect(() => {
    onRoutePlanChangeRef.current = onRoutePlanChange;
  });

  useEffect(() => {
    if (!externalSelection) return;
    setContextBanner(externalSelection.label ?? null);
    if (externalSelection.pickupAddress !== undefined) {
      setPickupInput(externalSelection.pickupAddress);
      setPickupEndpoint(
        externalSelection.pickupAddress || externalSelection.pickupPlaceId
          ? {
              address: externalSelection.pickupAddress,
              placeId: externalSelection.pickupPlaceId || undefined,
            }
          : null
      );
    }
    if (externalSelection.dropoffAddress !== undefined) {
      setDropoffInput(externalSelection.dropoffAddress);
      setDropoffEndpoint(
        externalSelection.dropoffAddress || externalSelection.dropoffPlaceId
          ? {
              address: externalSelection.dropoffAddress,
              placeId: externalSelection.dropoffPlaceId || undefined,
            }
          : null
      );
    }
    if (externalSelection.travelMode) {
      setTravelMode(externalSelection.travelMode);
    }
  }, [externalSelection]);

  useEffect(() => {
    onRoutePlanChangeRef.current?.({
      pickupAddress: pickupEndpoint?.address ?? pickupInput.trim(),
      pickupPlaceId: pickupEndpoint?.placeId ?? '',
      dropoffAddress: dropoffEndpoint?.address ?? dropoffInput.trim(),
      dropoffPlaceId: dropoffEndpoint?.placeId ?? '',
      travelMode,
      estimatedDistanceText: routeSummary?.distanceText ?? '',
      estimatedDurationText: routeSummary?.durationText ?? '',
    });
  }, [pickupEndpoint, dropoffEndpoint, pickupInput, dropoffInput, travelMode, routeSummary]);

  const resolveAddressForCoords = async (
    lat: number,
    lng: number,
    fallbackLabel: string
  ): Promise<{ address: string; placeId: string }> => {
    try {
      const res = await fetch('/api/maps/reverse-geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat, lng }),
      });
      if (res.status === 429) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        return { address: fallbackLabel, placeId: '' };
      }
      if (res.ok) {
        const data = (await res.json()) as { formattedAddress?: string; placeId?: string };
        return {
          address: data.formattedAddress || fallbackLabel,
          placeId: data.placeId || '',
        };
      }
    } catch {
      // fall back to coordinate label
    }
    return { address: fallbackLabel, placeId: '' };
  };

  const resolveViaGoogleGeolocation = async () => {
    try {
      const res = await fetch('/api/maps/geolocate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => ({}))) as {
        location?: { lat: number; lng: number };
        formattedAddress?: string;
        placeId?: string;
        accuracyMeters?: number | null;
        quotaExceeded?: boolean;
        error?: string;
      };

      if (res.status === 429 || data.quotaExceeded) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        setGeoError('Google Maps quota reached. Search any address or click on the map to pin.');
        return;
      }

      if (!res.ok || !data.location) {
        setGeoError(
          data.error ||
            'Browser GPS was declined. Click "Pin Drop-off on Map" or search any address below.'
        );
        return;
      }

      const addr =
        data.formattedAddress ||
        `Google Located Area (${data.location.lat.toFixed(4)}, ${data.location.lng.toFixed(4)})`;
      setDropoffInput(addr);
      setDropoffEndpoint({
        address: addr,
        placeId: data.placeId || undefined,
        location: data.location,
      });
      setGeoError(null);
      setGeoInfo(
        'Located via Google Maps Geolocation API (browser GPS unavailable). You can also tap the map to fine-tune your pin.'
      );
    } catch {
      setGeoError(
        'Unable to reach Google Geolocation right now. Search any address or click the map to pin.'
      );
    } finally {
      setGeoBusy(false);
    }
  };

  const handleUseMyLocation = () => {
    setGeoBusy(true);
    setGeoError(null);
    setGeoInfo(null);

    if (!navigator.geolocation) {
      void resolveViaGoogleGeolocation();
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const fallbackLabel = `My Current Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
        const resolved = await resolveAddressForCoords(lat, lng, fallbackLabel);
        setDropoffInput(resolved.address);
        setDropoffEndpoint({
          address: resolved.address,
          placeId: resolved.placeId || undefined,
          location: { lat, lng },
        });
        setGeoInfo('Location resolved via GPS & Google Geocoding.');
        setGeoBusy(false);
      },
      () => {
        // Browser geolocation declined or blocked (e.g., iframe): seamlessly fall back to Google Geolocation API
        void resolveViaGoogleGeolocation();
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  };

  const handleMapClickToPin = async (latLng: { lat: number; lng: number } | null) => {
    if (!latLng || pinMode === 'none') return;
    const lat = Number(latLng.lat.toFixed(6));
    const lng = Number(latLng.lng.toFixed(6));
    const targetMode = pinMode;
    setPinMode('none');
    setGeoBusy(true);
    setGeoError(null);
    const resolved = await resolveAddressForCoords(
      lat,
      lng,
      `Pinned Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`
    );
    if (targetMode === 'pickup') {
      setPickupInput(resolved.address);
      setPickupEndpoint({
        address: resolved.address,
        placeId: resolved.placeId || undefined,
        location: { lat, lng },
      });
    } else {
      setDropoffInput(resolved.address);
      setDropoffEndpoint({
        address: resolved.address,
        placeId: resolved.placeId || undefined,
        location: { lat, lng },
      });
    }
    setGeoInfo(
      `${targetMode === 'pickup' ? 'Pickup' : 'Drop-off'} pinned on Google Maps.`
    );
    setGeoBusy(false);
  };

  const handleNearbySearch = (categoryId: string) => {
    setSelectedStore(null);
    setActiveNearbyCat(categoryId);
    setNearbySearchNonce((n) => n + 1);
  };

  const pickupPinPos = pickupEndpoint?.location ?? routeSummary?.startLocation ?? null;
  const dropoffPinPos = dropoffEndpoint?.location ?? routeSummary?.endLocation ?? null;
  const biasCenter = dropoffPinPos ?? pickupPinPos ?? DEFAULT_CENTER;

  return (
    <section className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-5 sm:p-6 space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[var(--og-border)] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--og-muted)]">
            <Navigation className="w-3.5 h-3.5 text-[var(--og-accent)]" />
            <span>Live Google Maps</span>
          </div>
          <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--og-text-strong)]">
            Pickup, Nearby Stores &amp; Delivery Routing
          </h2>
          <p className="text-xs text-[var(--og-muted)]">
            Find campus stores, calculate real delivery ETA, and attach routes to any Marketplace order.
          </p>
        </div>

        {/* Clean Travel Mode Segmented Control */}
        <div
          role="group"
          aria-label="Travel mode"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] self-start md:self-auto"
        >
          {TRAVEL_MODES.map(({ id, label, Icon }) => {
            const active = travelMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTravelMode(id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                    : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-[var(--og-accent)]' : ''}`} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <MapsLoadStateNotice />

      {contextBanner && (
        <div className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border-strong)] text-xs text-[var(--og-text)]">
          <span className="truncate">
            Planning delivery for:{' '}
            <strong className="text-[var(--og-text-strong)]">{contextBanner}</strong>
          </span>
          <button
            type="button"
            onClick={() => setContextBanner(null)}
            aria-label="Dismiss active delivery item banner"
            className="text-[var(--og-muted)] hover:text-[var(--og-text-strong)] shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Nearby Store Discovery Controls */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-[var(--og-muted)] mr-1">Find nearby:</span>
        {NEARBY_CATEGORIES.map(({ id, label, Icon }) => {
          const active = activeNearbyCat === id;
          return (
            <button
              key={id}
              type="button"
              disabled={nearbyBusy}
              onClick={() => handleNearbySearch(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                active
                  ? 'bg-[var(--og-surface-2)] border-[var(--og-accent)] text-[var(--og-text-strong)]'
                  : 'bg-[var(--og-bg)] border-[var(--og-border)] text-[var(--og-text)] hover:bg-[var(--og-surface-hover)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 text-[var(--og-accent)]" />
              <span>{label}</span>
            </button>
          );
        })}
        {nearbyBusy && (
          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--og-muted)]">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--og-accent)]" />
            Searching map...
          </span>
        )}
        {nearbyStores.length > 0 && !nearbyBusy && (
          <button
            type="button"
            onClick={() => {
              setNearbyStores([]);
              setSelectedStore(null);
              setActiveNearbyCat(null);
              setNearbyError(null);
            }}
            className="text-xs text-[var(--og-muted)] hover:text-[var(--og-text-strong)] ml-auto cursor-pointer"
          >
            Clear pins ({nearbyStores.length})
          </button>
        )}
      </div>

      {nearbyError && (
        <p className="text-xs text-[var(--og-muted)] bg-[var(--og-bg)] border border-[var(--og-border)] rounded-xl px-3.5 py-2">
          {nearbyError}
        </p>
      )}

      {/* Address Autocomplete Controls + Interactive Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 space-y-4">
          <PlaceSearchField
            id="delivery-pickup-input"
            label="Pickup Location"
            badgeLetter="P"
            badgeClass="bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
            placeholder="Search bookstore, print shop, or pickup address"
            value={pickupInput}
            onInputChange={(val) => {
              setPickupInput(val);
              if (!val.trim()) setPickupEndpoint(null);
            }}
            onPlaceSelected={(sel) => {
              setPickupInput(sel.address);
              setPickupEndpoint({
                address: sel.address,
                placeId: sel.placeId,
                location: sel.location,
              });
            }}
            onClear={() => {
              setPickupInput('');
              setPickupEndpoint(null);
            }}
          />

          <PlaceSearchField
            id="delivery-dropoff-input"
            label="Drop-off Destination"
            badgeLetter="D"
            badgeClass="bg-[#ff6b00]/20 text-[#ff6b00] border border-[#ff6b00]/40"
            placeholder="Search dorm, study center, or delivery address"
            value={dropoffInput}
            onInputChange={(val) => {
              setDropoffInput(val);
              if (!val.trim()) setDropoffEndpoint(null);
            }}
            onPlaceSelected={(sel) => {
              setDropoffInput(sel.address);
              setDropoffEndpoint({
                address: sel.address,
                placeId: sel.placeId,
                location: sel.location,
              });
            }}
            onClear={() => {
              setDropoffInput('');
              setDropoffEndpoint(null);
            }}
            extraAction={
              <button
                type="button"
                onClick={handleUseMyLocation}
                disabled={geoBusy}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--og-accent)] hover:opacity-80 transition-opacity disabled:opacity-50 cursor-pointer"
              >
                {geoBusy ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Compass className="w-3 h-3" />
                )}
                <span>Use My Location</span>
              </button>
            }
          />

          {/* Quick Click-Map-to-Pin Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPinMode((m) => (m === 'pickup' ? 'none' : 'pickup'))}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                pinMode === 'pickup'
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                  : 'border-[var(--og-border)] bg-[var(--og-bg)] text-[var(--og-text)] hover:border-[var(--og-border-strong)]'
              }`}
            >
              <MapPin className="w-3.5 h-3.5 text-emerald-400" />
              <span>{pinMode === 'pickup' ? 'Tap Map for Pickup...' : 'Pin Pickup on Map'}</span>
            </button>
            <button
              type="button"
              onClick={() => setPinMode((m) => (m === 'dropoff' ? 'none' : 'dropoff'))}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                pinMode === 'dropoff'
                  ? 'border-[var(--og-accent)] bg-[var(--og-accent)]/15 text-[var(--og-text-strong)]'
                  : 'border-[var(--og-border)] bg-[var(--og-bg)] text-[var(--og-text)] hover:border-[var(--og-border-strong)]'
              }`}
            >
              <MapPin className="w-3.5 h-3.5 text-[var(--og-accent)]" />
              <span>{pinMode === 'dropoff' ? 'Tap Map for Drop-off...' : 'Pin Drop-off on Map'}</span>
            </button>
          </div>

          {geoInfo && (
            <p className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3.5 py-2">
              {geoInfo}
            </p>
          )}

          {geoError && (
            <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3.5 py-2">
              {geoError}
            </p>
          )}

          {/* Live Route Summary Card */}
          <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--og-muted)] flex items-center gap-1.5">
                <RouteIcon className="w-3.5 h-3.5 text-[var(--og-accent)]" />
                <span>Estimated Route</span>
              </span>
              {routeStatus.loading && (
                <span className="inline-flex items-center gap-1.5 text-xs text-[var(--og-accent)]">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Calculating...
                </span>
              )}
            </div>

            {routeStatus.error ? (
              <p className="text-xs text-rose-400 leading-relaxed">{routeStatus.error}</p>
            ) : routeSummary && (routeSummary.distanceText || routeSummary.durationText) ? (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="p-3 rounded-xl bg-[var(--og-surface)] border border-[var(--og-border)]">
                  <p className="text-[11px] uppercase tracking-wider text-[var(--og-muted)]">
                    Distance
                  </p>
                  <p className="text-lg font-semibold text-[var(--og-text-strong)] tabular-nums mt-0.5">
                    {routeSummary.distanceText || '—'}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[var(--og-surface)] border border-[var(--og-border)]">
                  <p className="text-[11px] uppercase tracking-wider text-[var(--og-muted)]">
                    Est. ETA
                  </p>
                  <p className="text-lg font-semibold text-[var(--og-accent)] tabular-nums mt-0.5">
                    {routeSummary.durationText || '—'}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[var(--og-muted)] leading-relaxed">
                Choose a Pickup and Drop-off location—or click a nearby store pin on the map—to
                calculate live distance and ETA.
              </p>
            )}
          </div>

          <p className="text-[11px] text-[var(--og-muted)] leading-relaxed">
            Location search &amp; delivery routing are powered by Google Maps Platform (subject to{' '}
            <a
              href="https://maps.google.com/help/terms_maps/?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-[var(--og-text-strong)]"
            >
              Google Maps End User Terms
            </a>
            ).
          </p>
        </div>

        {/* Interactive Google Map Container with Explicit Non-Zero Height */}
        <div className="lg:col-span-7 w-full h-[380px] sm:h-[440px] rounded-xl overflow-hidden border border-[var(--og-border-strong)] bg-[var(--og-bg)]">
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={DEFAULT_CENTER}
            defaultZoom={12}
            gestureHandling="greedy"
            colorScheme={appearance === 'light' ? 'LIGHT' : 'DARK'}
            streetViewControl={false}
            mapTypeControl={false}
            internalUsageAttributionIds={ATTRIBUTION_IDS}
            onClick={(ev) => {
              if (pinMode !== 'none' && ev.detail?.latLng) {
                void handleMapClickToPin(ev.detail.latLng);
              }
            }}
            className="w-full h-full"
          >
            <DeliveryRouteLayer
              pickup={pickupEndpoint}
              dropoff={dropoffEndpoint}
              travelMode={travelMode}
              onSummaryChange={setRouteSummary}
              onStatusChange={setRouteStatus}
            />

            <NearbyPlacesController
              activeCategory={activeNearbyCat}
              searchNonce={nearbySearchNonce}
              biasCenter={biasCenter}
              onResults={setNearbyStores}
              onBusyChange={setNearbyBusy}
              onError={setNearbyError}
            />

            {pickupPinPos && (
              <AdvancedMarker position={pickupPinPos} title="Delivery Pickup Location">
                <Pin
                  background="#10b981"
                  borderColor="#065f46"
                  glyphColor="#ffffff"
                  glyphText="P"
                />
              </AdvancedMarker>
            )}

            {dropoffPinPos && (
              <AdvancedMarker position={dropoffPinPos} title="Delivery Drop-off Destination">
                <Pin
                  background="#ff6b00"
                  borderColor="#9a3412"
                  glyphColor="#ffffff"
                  glyphText="D"
                />
              </AdvancedMarker>
            )}

            {nearbyStores.map((store) => (
              <AdvancedMarker
                key={store.id}
                position={store.location}
                title={store.name}
                onClick={() => setSelectedStore(store)}
              >
                <Pin
                  background="#3b82f6"
                  borderColor="#1d4ed8"
                  glyphColor="#ffffff"
                  glyphText="S"
                />
              </AdvancedMarker>
            ))}

            {selectedStore && (
              <InfoWindow
                position={selectedStore.location}
                onCloseClick={() => setSelectedStore(null)}
              >
                <div className="p-1 max-w-[220px] text-slate-900 space-y-1.5">
                  <p className="font-semibold text-sm leading-tight">{selectedStore.name}</p>
                  {selectedStore.address && (
                    <p className="text-xs text-slate-600 leading-snug">{selectedStore.address}</p>
                  )}
                  {typeof selectedStore.rating === 'number' && (
                    <p className="inline-flex items-center gap-1 text-xs font-medium text-amber-600">
                      <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                      <span>{selectedStore.rating.toFixed(1)}</span>
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const addr = selectedStore.address || selectedStore.name;
                      setPickupInput(addr);
                      setPickupEndpoint({
                        address: addr,
                        placeId: selectedStore.id,
                        location: selectedStore.location,
                      });
                      setSelectedStore(null);
                    }}
                    className="w-full mt-1 px-2.5 py-1.5 rounded-lg bg-[#ff6b00] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
                  >
                    Set as Pickup
                  </button>
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        </div>
      </div>
    </section>
  );
};

export const DeliveryMapWorkspace: React.FC<DeliveryMapWorkspaceProps> = (props) => {
  if (!MAPS_API_KEY) {
    return (
      <section className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2 text-xs font-medium text-[var(--og-muted)]">
          <Navigation className="w-3.5 h-3.5 text-[var(--og-accent)]" />
          <span>Live Google Maps</span>
        </div>
        <h2 className="font-display text-lg font-semibold text-[var(--og-text-strong)]">
          Pickup, Nearby Stores &amp; Delivery Routing
        </h2>
        <p className="text-sm text-[var(--og-muted)] max-w-2xl leading-relaxed">
          Configure <code className="px-1.5 py-0.5 rounded bg-[var(--og-surface-2)] text-[var(--og-text-strong)] text-xs">VITE_GOOGLE_MAPS_API_KEY</code> in your environment to activate live Google Maps autocomplete, nearby campus store search, and real-time delivery ETA routing.
        </p>
      </section>
    );
  }

  return (
    <APIProvider apiKey={MAPS_API_KEY} language="en" region="US">
      <DeliveryMapInner {...props} />
    </APIProvider>
  );
};
