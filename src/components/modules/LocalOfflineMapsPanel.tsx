import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Compass,
  Crosshair,
  MapPin,
  Maximize2,
  Navigation,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  INDIA_OUTLINE_POLYGON,
  KARNATAKA_OUTLINE_POLYGON,
  LOCAL_MAP_PLACES,
  REGION_VIEWPORTS,
  WORLD_CONTINENT_POLYGONS,
  buildZoomedViewport,
  calculateOfflineRoute,
  loadCustomOfflinePins,
  projectLatLngToSvg,
  saveCustomOfflinePins,
  searchLocalPlaces,
  type LocalMapPlace,
  type LocalMapRegion,
  type LocalMapVisualSpec,
} from '../../utils/localOfflineMaps';

interface LocalOfflineMapsPanelProps {
  compact?: boolean;
  initialSpec?: LocalMapVisualSpec | null;
  onExpandFull?: (spec: LocalMapVisualSpec) => void;
  onClose?: () => void;
}

const SVG_W = 760;
const SVG_H = 440;
const SVG_PAD = 24;

function polygonToPath(
  points: Array<[number, number]>,
  viewport: { minLat: number; maxLat: number; minLng: number; maxLng: number }
): string {
  if (points.length === 0) return '';
  return (
    points
      .map(([lat, lng], idx) => {
        const pt = projectLatLngToSvg(lat, lng, viewport, SVG_W, SVG_H, SVG_PAD);
        return `${idx === 0 ? 'M' : 'L'}${pt.x},${pt.y}`;
      })
      .join(' ') + ' Z'
  );
}

export const LocalOfflineMapsPanel: React.FC<LocalOfflineMapsPanelProps> = ({
  compact = false,
  initialSpec = null,
  onExpandFull,
  onClose,
}) => {
  const [region, setRegion] = useState<LocalMapRegion>(initialSpec?.region ?? 'karnataka');
  const [zoom, setZoom] = useState<number>(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [customPins, setCustomPins] = useState<LocalMapPlace[]>(() => loadCustomOfflinePins());
  const [selectedPlaceId, setSelectedPlaceId] = useState<string>(
    initialSpec?.focusPlaceId ?? initialSpec?.routeDestinationId ?? 'bengaluru'
  );
  const [originId, setOriginId] = useState<string>(initialSpec?.routeOriginId ?? 'bengaluru');
  const [destinationId, setDestinationId] = useState<string>(
    initialSpec?.routeDestinationId ?? (compact ? '' : 'mysuru')
  );

  // Add custom pin state
  const [pinFormOpen, setPinFormOpen] = useState(false);
  const [newPinName, setNewPinName] = useState('');
  const [newPinLat, setNewPinLat] = useState('12.9716');
  const [newPinLng, setNewPinLng] = useState('77.5946');
  const [newPinNote, setNewPinNote] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!initialSpec) return;
    setRegion(initialSpec.region);
    if (initialSpec.routeOriginId) setOriginId(initialSpec.routeOriginId);
    if (initialSpec.routeDestinationId) setDestinationId(initialSpec.routeDestinationId);
    if (initialSpec.focusPlaceId) setSelectedPlaceId(initialSpec.focusPlaceId);
    else if (initialSpec.routeDestinationId) setSelectedPlaceId(initialSpec.routeDestinationId);
    setZoom(1);
  }, [initialSpec]);

  const allPlaces = useMemo(() => [...customPins, ...LOCAL_MAP_PLACES], [customPins]);

  const filteredPlaces = useMemo(
    () => searchLocalPlaces(searchQuery, customPins),
    [searchQuery, customPins]
  );

  const selectedPlace = useMemo(
    () => allPlaces.find((p) => p.id === selectedPlaceId) ?? allPlaces[0] ?? null,
    [allPlaces, selectedPlaceId]
  );

  const originPlace = useMemo(
    () => allPlaces.find((p) => p.id === originId) ?? null,
    [allPlaces, originId]
  );

  const destinationPlace = useMemo(
    () => allPlaces.find((p) => p.id === destinationId) ?? null,
    [allPlaces, destinationId]
  );

  const activeRoute = useMemo(() => {
    if (!originPlace || !destinationPlace || originPlace.id === destinationPlace.id) return null;
    return calculateOfflineRoute(originPlace, destinationPlace);
  }, [originPlace, destinationPlace]);

  const viewport = useMemo(() => {
    const base = REGION_VIEWPORTS[region];
    const centerOverride =
      zoom > 1
        ? activeRoute
          ? activeRoute.midpoint
          : selectedPlace
            ? { lat: selectedPlace.lat, lng: selectedPlace.lng }
            : null
        : null;
    return buildZoomedViewport(base, zoom, centerOverride);
  }, [region, zoom, activeRoute, selectedPlace]);

  const visiblePlaces = useMemo(() => {
    const marginLat = (viewport.maxLat - viewport.minLat) * 0.12;
    const marginLng = (viewport.maxLng - viewport.minLng) * 0.12;
    return allPlaces.filter((p) => {
      const inBounds =
        p.lat >= viewport.minLat - marginLat &&
        p.lat <= viewport.maxLat + marginLat &&
        p.lng >= viewport.minLng - marginLng &&
        p.lng <= viewport.maxLng + marginLng;
      if (!inBounds) return false;
      if (region === 'world' && zoom < 1.8) {
        return (
          p.category === 'capital' ||
          p.category === 'tech-hub' ||
          p.category === 'custom' ||
          p.id === originId ||
          p.id === destinationId ||
          p.id === selectedPlaceId
        );
      }
      return true;
    });
  }, [allPlaces, viewport, region, zoom, originId, destinationId, selectedPlaceId]);

  const graticuleLines = useMemo(() => {
    const latStep = region === 'karnataka' ? 1 : region === 'india' ? 5 : 30;
    const lngStep = region === 'karnataka' ? 1 : region === 'india' ? 5 : 30;
    const latLines: Array<{ val: number; y: number }> = [];
    const lngLines: Array<{ val: number; x: number }> = [];

    const startLat = Math.ceil(viewport.minLat / latStep) * latStep;
    for (let lat = startLat; lat <= viewport.maxLat; lat += latStep) {
      const { y } = projectLatLngToSvg(lat, viewport.minLng, viewport, SVG_W, SVG_H, SVG_PAD);
      latLines.push({ val: lat, y });
    }
    const startLng = Math.ceil(viewport.minLng / lngStep) * lngStep;
    for (let lng = startLng; lng <= viewport.maxLng; lng += lngStep) {
      const { x } = projectLatLngToSvg(viewport.minLat, lng, viewport, SVG_W, SVG_H, SVG_PAD);
      lngLines.push({ val: lng, x });
    }
    return { latLines, lngLines };
  }, [region, viewport]);

  const routeSvg = useMemo(() => {
    if (!activeRoute) return null;
    const p1 = projectLatLngToSvg(
      activeRoute.origin.lat,
      activeRoute.origin.lng,
      viewport,
      SVG_W,
      SVG_H,
      SVG_PAD
    );
    const p2 = projectLatLngToSvg(
      activeRoute.destination.lat,
      activeRoute.destination.lng,
      viewport,
      SVG_W,
      SVG_H,
      SVG_PAD
    );
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dist = Math.hypot(dx, dy);
    const lift = Math.min(68, Math.max(18, dist * 0.22));
    const cx = (p1.x + p2.x) / 2;
    const cy = (p1.y + p2.y) / 2 - lift;
    return {
      path: `M${p1.x},${p1.y} Q${cx.toFixed(1)},${cy.toFixed(1)} ${p2.x},${p2.y}`,
      labelX: (p1.x + 2 * cx + p2.x) / 4,
      labelY: (p1.y + 2 * cy + p2.y) / 4 - 8,
      p1,
      p2,
    };
  }, [activeRoute, viewport]);

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!pinFormOpen) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * SVG_W;
    const svgY = ((e.clientY - rect.top) / rect.height) * SVG_H;
    const innerW = SVG_W - SVG_PAD * 2;
    const innerH = SVG_H - SVG_PAD * 2;
    const lng = viewport.minLng + ((svgX - SVG_PAD) / innerW) * (viewport.maxLng - viewport.minLng);
    const lat = viewport.maxLat - ((svgY - SVG_PAD) / innerH) * (viewport.maxLat - viewport.minLat);
    setNewPinLat(lat.toFixed(4));
    setNewPinLng(lng.toFixed(4));
    setPinError(null);
  };

  const handleUseDeviceGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('Device GPS unavailable in this browser.');
      return;
    }
    setGpsStatus('Reading local GPS receiver...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setNewPinLat(pos.coords.latitude.toFixed(4));
        setNewPinLng(pos.coords.longitude.toFixed(4));
        if (!newPinName.trim()) setNewPinName('My GPS Pin');
        setGpsStatus('GPS coordinates captured offline.');
      },
      () => {
        setGpsStatus('Location permission denied — click the map or type coordinates.');
      },
      { timeout: 5000, maximumAge: 60000 }
    );
  };

  const handleSaveCustomPin = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newPinName.trim();
    const lat = Number(newPinLat);
    const lng = Number(newPinLng);
    if (name.length < 2) {
      setPinError('Enter a pin name (at least 2 characters).');
      return;
    }
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      setPinError('Enter valid latitude (-90..90) and longitude (-180..180).');
      return;
    }
    const created: LocalMapPlace = {
      id: `pin-${Date.now()}`,
      name,
      region: 'Saved Pin',
      country: 'Offline Device',
      lat,
      lng,
      category: 'custom',
      highlights: newPinNote.trim() || 'Saved locally on this device (100% offline).',
    };
    const next = [created, ...customPins];
    setCustomPins(next);
    saveCustomOfflinePins(next);
    setSelectedPlaceId(created.id);
    setNewPinName('');
    setNewPinNote('');
    setPinError(null);
    setPinFormOpen(false);
  };

  const handleDeleteCustomPin = (id: string) => {
    const next = customPins.filter((p) => p.id !== id);
    setCustomPins(next);
    saveCustomOfflinePins(next);
    if (selectedPlaceId === id) setSelectedPlaceId('bengaluru');
    if (originId === id) setOriginId('bengaluru');
    if (destinationId === id) setDestinationId('mysuru');
  };

  const handleSelectPlace = (place: LocalMapPlace) => {
    setSelectedPlaceId(place.id);
    if (place.region === 'Karnataka' && region === 'world') setRegion('karnataka');
    else if (place.country === 'India' && region === 'world') setRegion('india');
    else if (place.country !== 'India' && region !== 'world') setRegion('world');
  };

  const currentSpec: LocalMapVisualSpec = {
    title: activeRoute
      ? `${activeRoute.origin.name} → ${activeRoute.destination.name} (${activeRoute.distanceKm} km)`
      : selectedPlace
        ? `Offline Local Map — ${selectedPlace.name}`
        : `Offline Local Map — ${region}`,
    region,
    focusPlaceId: selectedPlace?.id,
    routeOriginId: originPlace?.id,
    routeDestinationId: destinationPlace?.id,
    customPlaces: customPins.length > 0 ? customPins : undefined,
  };

  const mapSvgBlock = (
    <div className="relative rounded-xl border border-[var(--og-border)] bg-[#070b14] overflow-hidden select-none">
      <svg
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        onClick={handleSvgClick}
        role="img"
        aria-label={currentSpec.title}
        data-testid="local-offline-map-svg"
        className={`w-full ${compact ? 'h-56 sm:h-64' : 'h-72 sm:h-[400px]'} block ${
          pinFormOpen ? 'cursor-crosshair' : 'cursor-default'
        }`}
      >
        <defs>
          <radialGradient id="og-local-map-bg" cx="50%" cy="45%" r="65%">
            <stop offset="0%" stopColor="#121c33" />
            <stop offset="100%" stopColor="#070b14" />
          </radialGradient>
        </defs>

        <rect width={SVG_W} height={SVG_H} fill="url(#og-local-map-bg)" />

        {/* Subtle Graticule Grid */}
        <g stroke="rgba(148, 163, 184, 0.12)" strokeWidth="0.75">
          {graticuleLines.latLines.map((l) => (
            <line key={`lat-${l.val}`} x1={SVG_PAD} y1={l.y} x2={SVG_W - SVG_PAD} y2={l.y} />
          ))}
          {graticuleLines.lngLines.map((l) => (
            <line key={`lng-${l.val}`} x1={l.x} y1={SVG_PAD} x2={l.x} y2={SVG_H - SVG_PAD} />
          ))}
        </g>

        {/* World Continents Base */}
        <g fill="#131f38" stroke="rgba(148, 163, 184, 0.3)" strokeWidth="1.1">
          {WORLD_CONTINENT_POLYGONS.map((c) => (
            <path key={c.id} d={polygonToPath(c.points, viewport)} />
          ))}
        </g>

        {/* India Vector Outline */}
        <path
          d={polygonToPath(INDIA_OUTLINE_POLYGON, viewport)}
          fill={region === 'india' || region === 'karnataka' ? '#192948' : 'rgba(255, 107, 0, 0.08)'}
          stroke="rgba(255, 145, 77, 0.55)"
          strokeWidth={region === 'world' ? '1' : '1.6'}
        />

        {/* Karnataka Vector Outline */}
        <path
          d={polygonToPath(KARNATAKA_OUTLINE_POLYGON, viewport)}
          fill={region === 'karnataka' ? '#1f3358' : 'rgba(255, 107, 0, 0.16)'}
          stroke="#ff6b00"
          strokeWidth={region === 'karnataka' ? '2' : '1.1'}
        />

        {/* Active Geodesic Route Arc */}
        {routeSvg && activeRoute && (
          <g>
            <path
              d={routeSvg.path}
              fill="none"
              stroke="#ff6b00"
              strokeWidth="2.6"
              strokeDasharray="6 4"
              strokeLinecap="round"
            />
            <rect
              x={routeSvg.labelX - 44}
              y={routeSvg.labelY - 12}
              width="88"
              height="20"
              rx="6"
              fill="#0b1220"
              stroke="#ff6b00"
              strokeWidth="1"
            />
            <text
              x={routeSvg.labelX}
              y={routeSvg.labelY + 2}
              textAnchor="middle"
              fill="#ffb27d"
              fontSize="10.5"
              fontWeight="600"
              fontFamily="ui-monospace, SFMono-Regular, monospace"
            >
              {activeRoute.distanceKm} km
            </text>
          </g>
        )}

        {/* Place Markers with collision-free labels */}
        {(() => {
          const prioritized = [...visiblePlaces].sort((a, b) => {
            const rank = (p: LocalMapPlace) =>
              p.id === selectedPlace?.id
                ? 5
                : p.id === originId || p.id === destinationId
                  ? 4
                  : p.category === 'custom'
                    ? 3
                    : p.category === 'capital' || p.category === 'tech-hub'
                      ? 2
                      : 1;
            return rank(b) - rank(a);
          });

          const placedBoxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
          const labelPosById = new Map<string, { lx: number; ly: number; anchor: 'start' | 'end' } | null>();

          for (const place of prioritized) {
            const { x, y } = projectLatLngToSvg(place.lat, place.lng, viewport, SVG_W, SVG_H, SVG_PAD);
            const isOrigin = place.id === originId && Boolean(activeRoute);
            const isDest = place.id === destinationId && Boolean(activeRoute);
            const isSelected = place.id === selectedPlace?.id;
            const isCustom = place.category === 'custom';
            const wantsLabel =
              region !== 'world' ||
              isOrigin ||
              isDest ||
              isSelected ||
              isCustom ||
              place.category === 'capital';

            if (!wantsLabel) {
              labelPosById.set(place.id, null);
              continue;
            }

            const approxW = Math.max(36, place.name.length * 6.4);
            const candidates: Array<{ lx: number; ly: number; anchor: 'start' | 'end'; x1: number; y1: number; x2: number; y2: number }> = [
              { lx: x + 8, ly: y + 3.5, anchor: 'start', x1: x + 6, y1: y - 8, x2: x + 8 + approxW, y2: y + 6 },
              { lx: x + 8, ly: y - 9, anchor: 'start', x1: x + 6, y1: y - 20, x2: x + 8 + approxW, y2: y - 6 },
              { lx: x - 8, ly: y + 3.5, anchor: 'end', x1: x - 8 - approxW, y1: y - 8, x2: x - 6, y2: y + 6 },
              { lx: x + 8, ly: y + 16, anchor: 'start', x1: x + 6, y1: y + 5, x2: x + 8 + approxW, y2: y + 19 },
            ];

            let chosen: { lx: number; ly: number; anchor: 'start' | 'end' } | null = null;
            for (const c of candidates) {
              if (c.x1 < 6 || c.x2 > SVG_W - 6 || c.y1 < 28 || c.y2 > SVG_H - 6) continue;
              const overlaps = placedBoxes.some(
                (b) => !(c.x2 < b.x1 || c.x1 > b.x2 || c.y2 < b.y1 || c.y1 > b.y2)
              );
              if (!overlaps) {
                placedBoxes.push({ x1: c.x1, y1: c.y1, x2: c.x2, y2: c.y2 });
                chosen = { lx: c.lx, ly: c.ly, anchor: c.anchor };
                break;
              }
            }
            labelPosById.set(place.id, chosen);
          }

          return visiblePlaces.map((place) => {
            const { x, y } = projectLatLngToSvg(place.lat, place.lng, viewport, SVG_W, SVG_H, SVG_PAD);
            const isOrigin = place.id === originId && Boolean(activeRoute);
            const isDest = place.id === destinationId && Boolean(activeRoute);
            const isSelected = place.id === selectedPlace?.id;
            const isCustom = place.category === 'custom';
            const fill = isOrigin
              ? '#10b981'
              : isDest
                ? '#ff6b00'
                : isCustom
                  ? '#34d399'
                  : isSelected
                    ? '#fb923c'
                    : '#94a3b8';
            const radius = isOrigin || isDest || isSelected ? 5.5 : isCustom ? 5 : 3.5;
            const labelPos = labelPosById.get(place.id);

            return (
              <g
                key={place.id}
                onClick={(ev) => {
                  ev.stopPropagation();
                  setSelectedPlaceId(place.id);
                }}
                className="cursor-pointer"
              >
                <title>{place.name}</title>
                {(isOrigin || isDest || isSelected) && (
                  <circle cx={x} cy={y} r={radius + 5} fill={fill} fillOpacity="0.22" />
                )}
                <circle cx={x} cy={y} r={radius} fill={fill} stroke="#070b14" strokeWidth="1.4" />
                {labelPos && (
                  <text
                    x={labelPos.lx}
                    y={labelPos.ly}
                    textAnchor={labelPos.anchor}
                    fill={isOrigin || isDest || isSelected ? '#f8fafc' : '#cbd5e1'}
                    fontSize={isOrigin || isDest || isSelected ? '11.5' : '10'}
                    fontWeight={isOrigin || isDest || isSelected ? '600' : '500'}
                  >
                    {place.name}
                  </text>
                )}
              </g>
            );
          });
        })()}
      </svg>

      {/* Floating Map Zoom & Region Strip */}
      <div className="absolute top-2.5 left-2.5 flex items-center gap-1 bg-[#0b1220]/90 border border-white/10 rounded-lg p-1 backdrop-blur-sm">
        {(['karnataka', 'india', 'world'] as LocalMapRegion[]).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => {
              setRegion(r);
              setZoom(1);
            }}
            className={`px-2 py-0.5 rounded-md text-[11px] font-medium capitalize transition-colors cursor-pointer ${
              region === r
                ? 'bg-[#ff6b00] text-white'
                : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            {r}
          </button>
        ))}
      </div>

      <div className="absolute top-2.5 right-2.5 flex items-center gap-1 bg-[#0b1220]/90 border border-white/10 rounded-lg p-1 backdrop-blur-sm">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(5, Number((z + 0.6).toFixed(1))))}
          aria-label="Zoom in local map"
          className="p-1 rounded-md text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(1, Number((z - 0.6).toFixed(1))))}
          aria-label="Zoom out local map"
          className="p-1 rounded-md text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setZoom(1)}
          aria-label="Reset local map view"
          className="p-1 rounded-md text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );

  // Compact inline chat card mode
  if (compact) {
    return (
      <div
        data-testid="inline-local-map-card"
        className="mt-3 rounded-2xl border border-[var(--og-border-strong)] bg-[var(--og-surface)] p-3 space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Compass className="w-4 h-4 text-[#ff6b00] shrink-0" />
            <p className="text-xs font-semibold text-[var(--og-text-strong)] truncate">
              {currentSpec.title}
            </p>
          </div>
          {onExpandFull && (
            <button
              type="button"
              onClick={() => onExpandFull(currentSpec)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--og-surface-2)] hover:bg-[#ff6b00] hover:text-white border border-[var(--og-border)] text-[11px] font-medium text-[var(--og-text-strong)] transition-colors cursor-pointer shrink-0"
            >
              <Maximize2 className="w-3 h-3" />
              <span>Expand Full Map</span>
            </button>
          )}
        </div>

        {mapSvgBlock}

        {activeRoute ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            <div className="rounded-lg bg-[var(--og-surface-2)] px-2.5 py-1.5 border border-[var(--og-border)]">
              <span className="text-[var(--og-muted)] block">Geodesic</span>
              <span className="font-semibold text-[var(--og-text-strong)]">
                {activeRoute.distanceKm} km ({activeRoute.distanceMiles} mi)
              </span>
            </div>
            <div className="rounded-lg bg-[var(--og-surface-2)] px-2.5 py-1.5 border border-[var(--og-border)]">
              <span className="text-[var(--og-muted)] block">Est. Road</span>
              <span className="font-semibold text-[var(--og-text-strong)]">
                ~{activeRoute.roadEstimateKm} km
              </span>
            </div>
            <div className="rounded-lg bg-[var(--og-surface-2)] px-2.5 py-1.5 border border-[var(--og-border)]">
              <span className="text-[var(--og-muted)] block">Bearing</span>
              <span className="font-semibold text-[var(--og-text-strong)]">
                {activeRoute.bearingDeg}° {activeRoute.compassDirection}
              </span>
            </div>
            <div className="rounded-lg bg-[var(--og-surface-2)] px-2.5 py-1.5 border border-[var(--og-border)]">
              <span className="text-[var(--og-muted)] block">Drive / Train</span>
              <span className="font-semibold text-[var(--og-text-strong)]">
                {activeRoute.travelTimes.drive} · {activeRoute.travelTimes.train}
              </span>
            </div>
          </div>
        ) : selectedPlace ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--og-muted)] px-1">
            <span>
              <strong className="text-[var(--og-text-strong)]">{selectedPlace.name}</strong> ({selectedPlace.region}, {selectedPlace.country}) · {selectedPlace.lat.toFixed(4)}°, {selectedPlace.lng.toFixed(4)}°
            </span>
            <span>Offline Vector Map · Zero Internet</span>
          </div>
        ) : null}
      </div>
    );
  }

  // Full interactive Local Maps Studio modal/panel
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="OMNARIS Offline Local Maps"
      data-testid="local-maps-modal"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
    >
      <div className="w-full max-w-5xl max-h-[92vh] rounded-2xl border border-[var(--og-border-strong)] bg-[var(--og-bg)] text-[var(--og-text)] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[var(--og-border)] bg-[var(--og-surface)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#ff6b00]/15 border border-[#ff6b00]/30 flex items-center justify-center text-[#ff6b00] shrink-0">
              <Compass className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[var(--og-text-strong)] truncate">
                OMNARIS Local Maps
              </h2>
              <p className="text-[11px] text-[var(--og-muted)] truncate">
                100% Offline Vector Atlas · {allPlaces.length} places & custom pins · Zero Internet
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPinFormOpen((v) => !v)}
              data-testid="local-maps-add-pin-toggle"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                pinFormOpen
                  ? 'bg-emerald-600 text-white border-emerald-500'
                  : 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)] border-[var(--og-border)] hover:border-emerald-500/50'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{pinFormOpen ? 'Cancel Pin' : 'Add Pin'}</span>
            </button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Local Maps"
                className="p-1.5 rounded-lg text-[var(--og-muted)] hover:text-[var(--og-text-strong)] hover:bg-[var(--og-surface-2)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Body Grid */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Vector Map & Route Summary */}
          <div className="lg:col-span-8 space-y-3">
            {mapSvgBlock}

            {/* Custom Offline Pin Creator */}
            {pinFormOpen && (
              <form
                onSubmit={handleSaveCustomPin}
                className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-3 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-emerald-300">
                    Drop a Custom Offline Pin (saved on this device)
                  </p>
                  <button
                    type="button"
                    onClick={handleUseDeviceGps}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-[11px] font-medium text-emerald-200 cursor-pointer"
                  >
                    <Crosshair className="w-3 h-3" />
                    <span>Use Device GPS</span>
                  </button>
                </div>
                <p className="text-[11px] text-[var(--og-muted)]">
                  Click anywhere on the map above to auto-fill coordinates, or enter them manually.
                </p>
                {gpsStatus && <p className="text-[11px] text-emerald-300">{gpsStatus}</p>}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={newPinName}
                    onChange={(e) => setNewPinName(e.target.value)}
                    placeholder="Pin name (e.g. Home Lab)"
                    aria-label="Custom pin name"
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--og-surface)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)]"
                  />
                  <input
                    type="number"
                    step="0.0001"
                    value={newPinLat}
                    onChange={(e) => setNewPinLat(e.target.value)}
                    placeholder="Latitude"
                    aria-label="Custom pin latitude"
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--og-surface)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)]"
                  />
                  <input
                    type="number"
                    step="0.0001"
                    value={newPinLng}
                    onChange={(e) => setNewPinLng(e.target.value)}
                    placeholder="Longitude"
                    aria-label="Custom pin longitude"
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--og-surface)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)]"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newPinNote}
                    onChange={(e) => setNewPinNote(e.target.value)}
                    placeholder="Optional note (e.g. Campus hostel / study hub)"
                    aria-label="Custom pin note"
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-[var(--og-surface)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)]"
                  />
                  <button
                    type="submit"
                    data-testid="local-maps-save-pin-btn"
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    Save Pin
                  </button>
                </div>
                {pinError && <p className="text-[11px] text-rose-400">{pinError}</p>}
              </form>
            )}

            {/* Offline Route Planner */}
            <div className="rounded-xl border border-[var(--og-border)] bg-[var(--og-surface)] p-3 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--og-text-strong)]">
                <Navigation className="w-3.5 h-3.5 text-[#ff6b00]" />
                <span>Offline Distance & Route Calculator</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-2 items-center">
                <select
                  aria-label="Route origin"
                  value={originId}
                  onChange={(e) => setOriginId(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-[var(--og-surface-2)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)]"
                >
                  {allPlaces.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.region})
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => {
                    const prevOrigin = originId;
                    setOriginId(destinationId || 'bengaluru');
                    setDestinationId(prevOrigin);
                  }}
                  aria-label="Swap route origin and destination"
                  className="p-1.5 rounded-lg bg-[var(--og-surface-2)] hover:bg-[var(--og-border)] border border-[var(--og-border)] text-[var(--og-text)] cursor-pointer justify-self-center"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                </button>

                <select
                  aria-label="Route destination"
                  value={destinationId}
                  onChange={(e) => setDestinationId(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-[var(--og-surface-2)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)]"
                >
                  <option value="">— Select destination —</option>
                  {allPlaces.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.region})
                    </option>
                  ))}
                </select>
              </div>

              {activeRoute && (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1 text-[11px]">
                  <div className="rounded-lg bg-[var(--og-surface-2)] px-2.5 py-1.5 border border-[var(--og-border)]">
                    <span className="text-[var(--og-muted)] block">Straight Line</span>
                    <span className="font-semibold text-[var(--og-text-strong)]">
                      {activeRoute.distanceKm} km
                    </span>
                  </div>
                  <div className="rounded-lg bg-[var(--og-surface-2)] px-2.5 py-1.5 border border-[var(--og-border)]">
                    <span className="text-[var(--og-muted)] block">Est. Road</span>
                    <span className="font-semibold text-[var(--og-text-strong)]">
                      ~{activeRoute.roadEstimateKm} km
                    </span>
                  </div>
                  <div className="rounded-lg bg-[var(--og-surface-2)] px-2.5 py-1.5 border border-[var(--og-border)]">
                    <span className="text-[var(--og-muted)] block">Compass</span>
                    <span className="font-semibold text-[var(--og-text-strong)]">
                      {activeRoute.bearingDeg}° {activeRoute.compassDirection}
                    </span>
                  </div>
                  <div className="rounded-lg bg-[var(--og-surface-2)] px-2.5 py-1.5 border border-[var(--og-border)]">
                    <span className="text-[var(--og-muted)] block">Drive / Train</span>
                    <span className="font-semibold text-[var(--og-text-strong)]">
                      {activeRoute.travelTimes.drive} / {activeRoute.travelTimes.train}
                    </span>
                  </div>
                  <div className="rounded-lg bg-[var(--og-surface-2)] px-2.5 py-1.5 border border-[var(--og-border)]">
                    <span className="text-[var(--og-muted)] block">
                      {activeRoute.travelTimes.flight ? 'Flight' : 'Cycle / Walk'}
                    </span>
                    <span className="font-semibold text-[var(--og-text-strong)]">
                      {activeRoute.travelTimes.flight ??
                        `${activeRoute.travelTimes.cycle} / ${activeRoute.travelTimes.walk}`}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: Offline Search, Place Inspector & Custom Pins */}
          <div className="lg:col-span-4 flex flex-col gap-3 min-h-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--og-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search offline places..."
                aria-label="Search offline map places"
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-[var(--og-surface)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[#ff6b00]"
              />
            </div>

            {selectedPlace && (
              <div className="rounded-xl border border-[#ff6b00]/30 bg-[var(--og-surface)] p-3 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-[var(--og-text-strong)]">
                      {selectedPlace.name}
                    </h3>
                    <p className="text-[11px] text-[var(--og-muted)]">
                      {selectedPlace.region}, {selectedPlace.country}
                    </p>
                  </div>
                  {selectedPlace.category === 'custom' && (
                    <button
                      type="button"
                      onClick={() => handleDeleteCustomPin(selectedPlace.id)}
                      aria-label={`Delete pin ${selectedPlace.name}`}
                      className="p-1 rounded-md text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <p className="text-[11px] font-mono text-[#ffb27d]">
                  {selectedPlace.lat.toFixed(4)}° N, {selectedPlace.lng.toFixed(4)}° E
                  {selectedPlace.elevationM !== undefined ? ` · ${selectedPlace.elevationM}m` : ''}
                </p>
                <p className="text-[11px] text-[var(--og-text)] leading-relaxed">
                  {selectedPlace.highlights}
                </p>
                <div className="flex items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setOriginId(selectedPlace.id)}
                    className="flex-1 px-2 py-1 rounded-lg bg-[var(--og-surface-2)] hover:bg-emerald-600/20 border border-[var(--og-border)] text-[11px] font-medium text-[var(--og-text-strong)] cursor-pointer"
                  >
                    Set Origin
                  </button>
                  <button
                    type="button"
                    onClick={() => setDestinationId(selectedPlace.id)}
                    className="flex-1 px-2 py-1 rounded-lg bg-[var(--og-surface-2)] hover:bg-[#ff6b00]/20 border border-[var(--og-border)] text-[11px] font-medium text-[var(--og-text-strong)] cursor-pointer"
                  >
                    Set Destination
                  </button>
                </div>
              </div>
            )}

            <div className="flex-1 min-h-[180px] max-h-[280px] lg:max-h-[340px] overflow-y-auto rounded-xl border border-[var(--og-border)] bg-[var(--og-surface)] divide-y divide-[var(--og-border)]">
              {filteredPlaces.length === 0 ? (
                <p className="p-4 text-xs text-[var(--og-muted)] text-center">
                  No offline places match “{searchQuery}”.
                </p>
              ) : (
                filteredPlaces.map((place) => {
                  const active = place.id === selectedPlace?.id;
                  return (
                    <button
                      key={place.id}
                      type="button"
                      onClick={() => handleSelectPlace(place)}
                      className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        active ? 'bg-[#ff6b00]/12' : 'hover:bg-[var(--og-surface-2)]'
                      }`}
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <MapPin
                          className={`w-3.5 h-3.5 shrink-0 ${
                            place.category === 'custom'
                              ? 'text-emerald-400'
                              : active
                                ? 'text-[#ff6b00]'
                                : 'text-[var(--og-muted)]'
                          }`}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[var(--og-text-strong)] truncate">
                            {place.name}
                          </p>
                          <p className="text-[10px] text-[var(--og-muted)] truncate">
                            {place.region}, {place.country}
                          </p>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-[var(--og-muted)] shrink-0">
                        {place.lat.toFixed(1)}°, {place.lng.toFixed(1)}°
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
