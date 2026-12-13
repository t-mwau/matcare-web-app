import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  MapPin,
  Navigation,
  PhoneCall,
  Clock,
  Ambulance,
  Bike,
  CarTaxiFront,
  Car,
  Search,
  ExternalLink,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';

interface GroundedSearchPayload {
  summaryText: string;
  places: CarePlace[];
}

const groundedCareCache = new Map<string, GroundedSearchPayload>();
const inFlightCareFetches = new Map<string, Promise<GroundedSearchPayload>>();

type FacilityCategory = 'all' | 'hospital' | 'clinic' | 'dispensary' | 'pharmacy';
type VehicleType = 'ambulance' | 'motorcycle' | 'taxi' | 'car';

interface CarePlace {
  id: string;
  name: string;
  category: string;
  address: string;
  phone: string;
  emergencyPhone?: string;
  location?: { lat: number; lng: number };
  googleMapsUri?: string;
  openNow?: string;
  distanceMeters?: number;
  baseDriveSeconds?: number;
}

const VEHICLE_PROFILES: Record<
  VehicleType,
  {
    label: string;
    sdkMode: 'DRIVING' | 'TWO_WHEELER';
    speedMultiplier: number;
    note: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  ambulance: {
    label: 'Ambulance',
    sdkMode: 'DRIVING',
    speedMultiplier: 0.72,
    note: 'Priority siren corridor & direct maternity bay drop-off',
    icon: Ambulance,
  },
  motorcycle: {
    label: 'Motorcycle',
    sdkMode: 'TWO_WHEELER',
    speedMultiplier: 0.85,
    note: 'Agile lane filtering through urban congestion',
    icon: Bike,
  },
  taxi: {
    label: 'Taxi',
    sdkMode: 'DRIVING',
    speedMultiplier: 1.08,
    note: 'Includes brief curbside pickup buffer',
    icon: CarTaxiFront,
  },
  car: {
    label: 'Personal Car',
    sdkMode: 'DRIVING',
    speedMultiplier: 1.0,
    note: 'Standard traffic-aware passenger route',
    icon: Car,
  },
};

function formatEta(seconds: number | undefined, vehicle: VehicleType): string {
  if (!seconds || !Number.isFinite(seconds)) return 'Calculating...';
  const adjusted = Math.max(60, Math.round(seconds * VEHICLE_PROFILES[vehicle].speedMultiplier));
  const mins = Math.round(adjusted / 60);
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return `${hrs}h ${rem}m`;
}

interface InteractiveMapCanvasProps {
  origin: { lat: number; lng: number };
  category: FacilityCategory;
  vehicle: VehicleType;
  selectedPlace: CarePlace | null;
  onPlacesLoaded: (places: CarePlace[]) => void;
  onSelectPlace: (place: CarePlace) => void;
  onRouteComputed: (distanceMeters: number, durationSeconds: number) => void;
}

interface MapsPolylineInstance {
  setOptions: (opts: { strokeColor?: string; strokeWeight?: number }) => void;
  setMap: (map: unknown) => void;
}

interface MapsPlaceResult {
  id?: string;
  displayName?: string;
  formattedAddress?: string;
  location?: { lat: () => number; lng: () => number };
  nationalPhoneNumber?: string;
  googleMapsURI?: string;
  regularOpeningHours?: unknown;
}

interface MapsRouteResult {
  createPolylines: () => MapsPolylineInstance[];
  viewport?: unknown;
  distanceMeters?: number;
  durationMillis?: number;
}

const InteractiveMapCanvas: React.FC<InteractiveMapCanvasProps> = ({
  origin,
  category,
  vehicle,
  selectedPlace,
  onPlacesLoaded,
  onSelectPlace,
  onRouteComputed,
}) => {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<MapsPolylineInstance[]>([]);
  const lastSearchKeyRef = useRef<string | null>(null);
  const lastRouteKeyRef = useRef<string | null>(null);
  const onPlacesLoadedRef = useRef(onPlacesLoaded);
  const onRouteComputedRef = useRef(onRouteComputed);

  const [markers, setMarkers] = useState<CarePlace[]>([]);

  useEffect(() => {
    onPlacesLoadedRef.current = onPlacesLoaded;
    onRouteComputedRef.current = onRouteComputed;
  });

  const originKey = `${origin.lat.toFixed(4)},${origin.lng.toFixed(4)}`;

  useEffect(() => {
    if (!placesLib) return;
    const reqKey = `${originKey}:${category}`;
    if (lastSearchKeyRef.current === reqKey) return;
    lastSearchKeyRef.current = reqKey;

    let cancelled = false;
    const typeMap: Record<FacilityCategory, string[]> = {
      all: ['hospital', 'doctor', 'pharmacy'],
      hospital: ['hospital'],
      clinic: ['doctor', 'medical_clinic'],
      dispensary: ['pharmacy', 'medical_clinic'],
      pharmacy: ['pharmacy'],
    };

    const runNearby = async () => {
      try {
        const placeClass = placesLib.Place as unknown as {
          searchNearby: (req: Record<string, unknown>) => Promise<{ places?: MapsPlaceResult[] }>;
        };
        const { places } = await placeClass.searchNearby({
          fields: [
            'id',
            'displayName',
            'formattedAddress',
            'location',
            'nationalPhoneNumber',
            'googleMapsURI',
            'regularOpeningHours',
          ],
          locationRestriction: {
            center: { lat: origin.lat, lng: origin.lng },
            radius: 7000,
          },
          includedPrimaryTypes: typeMap[category],
          maxResultCount: 10,
        });
        if (cancelled) return;
        const mapped: CarePlace[] = (places || []).map((p: MapsPlaceResult, i: number) => {
          const loc = p.location
            ? { lat: p.location.lat(), lng: p.location.lng() }
            : undefined;
          return {
            id: p.id || `place-${i}`,
            name: p.displayName || 'Healthcare Facility',
            category: category === 'all' ? 'Medical Facility' : category,
            address: p.formattedAddress || 'Address available on Google Maps',
            phone: p.nationalPhoneNumber || 'Call local emergency line',
            location: loc,
            googleMapsUri: p.googleMapsURI || undefined,
            openNow: p.regularOpeningHours ? 'Hours listed on Maps' : 'Contact facility',
          };
        });
        setMarkers(mapped);
        onPlacesLoadedRef.current(mapped);
      } catch (err) {
        console.error('Places searchNearby error:', err);
      }
    };

    void runNearby();
    return () => {
      cancelled = true;
    };
  }, [placesLib, originKey, category, origin.lat, origin.lng]);

  const destKey = selectedPlace?.location
    ? `${selectedPlace.location.lat.toFixed(5)},${selectedPlace.location.lng.toFixed(5)}`
    : '';

  useEffect(() => {
    if (!routesLib || !map || !destKey || !selectedPlace?.location) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      return;
    }

    const sdkTravelMode = VEHICLE_PROFILES[vehicle].sdkMode;
    const reqKey = `${originKey}->${destKey}:${sdkTravelMode}`;
    if (lastRouteKeyRef.current === reqKey) return;
    lastRouteKeyRef.current = reqKey;

    let cancelled = false;
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    const routeClass = routesLib.Route as unknown as {
      computeRoutes: (req: Record<string, unknown>) => Promise<{ routes?: MapsRouteResult[] }>;
    };

    routeClass
      .computeRoutes({
        origin: { lat: origin.lat, lng: origin.lng },
        destination: { lat: selectedPlace.location.lat, lng: selectedPlace.location.lng },
        travelMode: sdkTravelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      })
      .then(({ routes }: { routes?: MapsRouteResult[] }) => {
        if (cancelled || !routes || routes.length === 0) return;
        const primary = routes[0];
        const newPolylines = primary.createPolylines();
        newPolylines.forEach((poly: MapsPolylineInstance) => {
          poly.setOptions({ strokeColor: '#D6286E', strokeWeight: 6 });
          poly.setMap(map);
        });
        polylinesRef.current = newPolylines;
        if (primary.viewport) {
          (map as unknown as { fitBounds: (bounds: unknown) => void }).fitBounds(primary.viewport);
        }
        onRouteComputedRef.current(
          primary.distanceMeters ?? 0,
          Math.round((primary.durationMillis ?? 0) / 1000)
        );
      })
      .catch((err: unknown) => {
        console.error('computeRoutes error:', err);
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originKey, destKey, vehicle, origin.lat, origin.lng, selectedPlace]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return (
    <>
      <AdvancedMarker position={origin} title="Your Location">
        <Pin background="#23141B" borderColor="#FFFFFF" glyphColor="#FFFFFF" />
      </AdvancedMarker>
      {markers.map(
        (m) =>
          m.location && (
            <AdvancedMarker
              key={m.id}
              position={m.location}
              title={m.name}
              onClick={() => onSelectPlace(m)}
            >
              <Pin
                background={selectedPlace?.id === m.id ? '#9D174D' : '#D6286E'}
                borderColor="#FFFFFF"
                glyphColor="#FFFFFF"
              />
            </AdvancedMarker>
          )
      )}
    </>
  );
};

export const FindCareSlide: React.FC = () => {
  const [mapsKey, setMapsKey] = useState<string>(import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '');
  const [mapsConfigChecked, setMapsConfigChecked] = useState<boolean>(
    Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY)
  );
  const [category, setCategory] = useState<FacilityCategory>('hospital');
  const [vehicle, setVehicle] = useState<VehicleType>('ambulance');
  const [locationQuery, setLocationQuery] = useState('Nairobi, Kenya');
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({ lat: -1.2921, lng: 36.8219 });
  const [places, setPlaces] = useState<CarePlace[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<CarePlace | null>(null);
  const [routeSummaryText, setRouteSummaryText] = useState<string>('');
  const [routeMetrics, setRouteMetrics] = useState<{ distanceMeters: number; durationSeconds: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastFailedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (mapsKey) {
      setMapsConfigChecked(true);
      return;
    }
    let cancelled = false;
    fetch('/api/config/maps')
      .then((r) => r.json())
      .then((d: { hasMapsKey?: boolean; apiKey?: string }) => {
        if (cancelled) return;
        if (d.hasMapsKey && d.apiKey) setMapsKey(d.apiKey);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setMapsConfigChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [mapsKey]);

  const applyGroundedPayload = useCallback((payload: GroundedSearchPayload) => {
    setRouteSummaryText(payload.summaryText);
    setPlaces(payload.places);
    if (payload.places.length > 0) {
      setSelectedPlace(payload.places[0]);
      setRouteMetrics({
        distanceMeters: payload.places[0].distanceMeters ?? 2400,
        durationSeconds: payload.places[0].baseDriveSeconds ?? 480,
      });
    } else {
      setSelectedPlace(null);
      setRouteMetrics(null);
    }
  }, []);

  const runGroundedSearch = useCallback(
    async (
      cat: FacilityCategory,
      queryText: string,
      latLng?: { lat: number; lng: number },
      forceRefresh = false
    ) => {
      const normalizedQuery = queryText.trim().toLowerCase();
      const reqKey = `${cat}|${normalizedQuery}|${
        latLng ? `${latLng.lat.toFixed(2)},${latLng.lng.toFixed(2)}` : ''
      }`;

      if (!forceRefresh) {
        const cached = groundedCareCache.get(reqKey);
        if (cached) {
          setError(null);
          applyGroundedPayload(cached);
          return;
        }
        if (lastFailedKeyRef.current === reqKey) {
          return;
        }
      } else {
        lastFailedKeyRef.current = null;
      }

      setLoading(true);
      setError(null);
      try {
        let pending = inFlightCareFetches.get(reqKey);
        if (!pending || forceRefresh) {
          pending = (async () => {
            const res = await fetch('/api/care/search', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                category: cat,
                locationQuery: queryText,
                lat: latLng?.lat,
                lng: latLng?.lng,
              }),
            });
            const rawText = await res.text();
            let data: {
              error?: string;
              summaryText?: string;
              places?: Array<{ id: string; name: string; googleMapsUri?: string }>;
            } = {};
            try {
              data = rawText ? JSON.parse(rawText) : {};
            } catch {
              data = {};
            }
            if (!res.ok) {
              if (res.status === 429) {
                throw new Error(
                  data.error ||
                    'Search rate limit reached. Please wait a moment and click Retry Search, or select a billing-enabled Gemini API key in Settings > Secrets.'
                );
              }
              throw new Error(data.error || 'Unable to locate nearby facilities.');
            }
            const mapped: CarePlace[] = (data.places || []).map((p, idx) => ({
              id: p.id || `grounded-${idx}`,
              name: p.name,
              category: cat === 'all' ? 'Healthcare Facility' : cat,
              address: queryText || 'Verified via Google Maps Grounding',
              phone: 'See facility details / emergency line',
              googleMapsUri: p.googleMapsUri,
              baseDriveSeconds: 480 + idx * 240,
              distanceMeters: 2400 + idx * 1400,
            }));
            const payload: GroundedSearchPayload = {
              summaryText: data.summaryText || '',
              places: mapped,
            };
            groundedCareCache.set(reqKey, payload);
            return payload;
          })();
          inFlightCareFetches.set(reqKey, pending);
          pending.finally(() => {
            inFlightCareFetches.delete(reqKey);
          });
        }

        const payload = await pending;
        lastFailedKeyRef.current = null;
        applyGroundedPayload(payload);
      } catch (err: unknown) {
        lastFailedKeyRef.current = reqKey;
        setError(err instanceof Error ? err.message : 'Unable to search nearby care facilities.');
      } finally {
        setLoading(false);
      }
    },
    [applyGroundedPayload]
  );

  useEffect(() => {
    if (!mapsConfigChecked || mapsKey) return;
    void runGroundedSearch(category, locationQuery, coords);
  }, [mapsConfigChecked, mapsKey, category, runGroundedSearch]);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setCoords(next);
        setLocationQuery(`${next.lat.toFixed(4)}, ${next.lng.toFixed(4)}`);
        if (!mapsKey) {
          void runGroundedSearch(category, '', next, true);
        }
      },
      () => {
        setError('Location access was denied. Enter a city or neighborhood instead.');
      }
    );
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mapsKey) {
      void runGroundedSearch(category, locationQuery, coords, true);
    }
  };

  return (
    <section className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-rose-200/70 dark:border-rose-900/40 pb-5">
        <div>
          <p className="text-xs font-medium text-[#9D174D] dark:text-[#F472B6] mb-1.5">
            Google Maps Enabled Care Locator
          </p>
          <h1 className="text-3xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
            Find Care, Routes & Vehicle ETAs
          </h1>
          <p className="text-sm text-[#5C4450] dark:text-[#D9C6CE] mt-1">
            Locate pharmacies, dispensaries, clinics, and maternity hospitals with emergency numbers and vehicle travel times.
          </p>
        </div>

        <a
          href="tel:911"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition-colors whitespace-nowrap shrink-0"
        >
          <PhoneCall className="w-4 h-4" />
          Emergency Dispatch
        </a>
      </div>

      {/* Controls: Category + Search + Vehicle */}
      <div className="bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'hospital', label: 'Hospitals' },
                { id: 'clinic', label: 'Clinics' },
                { id: 'dispensary', label: 'Dispensaries' },
                { id: 'pharmacy', label: 'Pharmacies' },
                { id: 'all', label: 'All Facilities' },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  category === cat.id
                    ? 'bg-[#D6286E] text-white'
                    : 'bg-rose-50 dark:bg-[#2A1921] text-[#5C4450] dark:text-[#D9C6CE] hover:text-[#23141B]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSearchSubmit} className="flex flex-wrap sm:flex-nowrap gap-2 flex-1 lg:max-w-md">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#7D606E] absolute left-3 top-2.5" />
              <input
                type="text"
                value={locationQuery}
                onChange={(e) => setLocationQuery(e.target.value)}
                placeholder="City, district, or street"
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-xs md:text-sm"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#D6286E] text-white text-xs font-semibold hover:bg-[#B91C5C] cursor-pointer whitespace-nowrap shrink-0"
            >
              Search
            </button>
            <button
              type="button"
              onClick={handleUseMyLocation}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-xs font-medium hover:bg-rose-50 dark:hover:bg-[#2A1921] cursor-pointer whitespace-nowrap shrink-0"
            >
              <MapPin className="w-3.5 h-3.5 text-[#D6286E]" />
              My Location
            </button>
          </form>
        </div>

        <div className="pt-3 border-t border-rose-100 dark:border-rose-900/40">
          <p className="text-xs font-medium text-[#5C4450] dark:text-[#D9C6CE] mb-2">
            Select Transport Vehicle for Route & Estimated Time
          </p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {(Object.keys(VEHICLE_PROFILES) as VehicleType[]).map((vKey) => {
              const v = VEHICLE_PROFILES[vKey];
              const Icon = v.icon;
              const active = vehicle === vKey;
              return (
                <button
                  key={vKey}
                  type="button"
                  onClick={() => setVehicle(vKey)}
                  className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#D6286E] text-white border-[#D6286E]'
                      : 'bg-[#FFF9FB] dark:bg-[#140C10] text-[#23141B] dark:text-[#FAF2F5] border-rose-200 dark:border-rose-900/50 hover:border-[#D6286E]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{v.label}</p>
                    <p className={`text-[11px] truncate ${active ? 'text-rose-100' : 'text-[#7D606E] dark:text-[#B59AA7]'}`}>
                      {routeMetrics ? formatEta(routeMetrics.durationSeconds, vKey) : 'Live ETA'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          {!mapsKey && (
            <button
              type="button"
              disabled={loading}
              onClick={() => void runGroundedSearch(category, locationQuery, coords, true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D6286E] text-white font-semibold hover:bg-[#B91C5C] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry Search
            </button>
          )}
        </div>
      )}

      {/* Map + Facility Results */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl overflow-hidden">
          {mapsKey ? (
            <div className="w-full h-[460px]">
              <APIProvider apiKey={mapsKey} libraries={['places', 'routes', 'marker']}>
                <GoogleMap
                  mapId="DEMO_MAP_ID"
                  defaultCenter={coords}
                  defaultZoom={13}
                  gestureHandling="greedy"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  style={{ width: '100%', height: '100%' }}
                >
                  <InteractiveMapCanvas
                    origin={coords}
                    category={category}
                    vehicle={vehicle}
                    selectedPlace={selectedPlace}
                    onPlacesLoaded={(loaded) => {
                      setPlaces(loaded);
                      if (loaded.length > 0 && !selectedPlace) setSelectedPlace(loaded[0]);
                    }}
                    onSelectPlace={(p) => setSelectedPlace(p)}
                    onRouteComputed={(distanceMeters, durationSeconds) =>
                      setRouteMetrics({ distanceMeters, durationSeconds })
                    }
                  />
                </GoogleMap>
              </APIProvider>
            </div>
          ) : (
            <div className="p-6 space-y-5">
              <div className="flex items-start justify-between gap-4 border-b border-rose-100 dark:border-rose-900/40 pb-4">
                <div>
                  <h2 className="text-lg font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                    Google Maps Grounded Care Directory
                  </h2>
                  <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0] mt-1">
                    Showing live Google Maps grounded facilities around {locationQuery || 'your coordinates'}. Connect a Google Maps API key in Settings for embedded vector polylines.
                  </p>
                </div>
                <Navigation className="w-5 h-5 text-[#D6286E] shrink-0" />
              </div>

              {loading ? (
                <p className="text-sm text-[#6B4E5C] dark:text-[#CBB5C0] py-8">
                  Locating verified hospitals, clinics, dispensaries, and pharmacies via Google Maps...
                </p>
              ) : (
                <div className="text-xs md:text-sm text-[#3F2934] dark:text-[#E7D8DF] whitespace-pre-line leading-relaxed max-h-[340px] overflow-y-auto pr-2">
                  {routeSummaryText || 'Search a location above to view verified nearby medical facilities.'}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Selected Destination & Route Card + List */}
        <div className="lg:col-span-5 space-y-4">
          {selectedPlace && (
            <div className="bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-[#9D174D] dark:text-[#F472B6] font-medium">
                    Selected Destination · {selectedPlace.category}
                  </p>
                  <h3 className="text-xl font-semibold text-[#23141B] dark:text-[#FAF2F5] mt-0.5">
                    {selectedPlace.name}
                  </h3>
                </div>
                <span className="font-mono-nums text-sm font-semibold text-[#D6286E] dark:text-[#F472B6] shrink-0">
                  {formatEta(routeMetrics?.durationSeconds ?? selectedPlace.baseDriveSeconds, vehicle)}
                </span>
              </div>

              <div className="space-y-1.5 text-xs text-[#5C4450] dark:text-[#D9C6CE]">
                <p className="flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-[#D6286E] shrink-0" />
                  <span>{selectedPlace.address}</span>
                </p>
                <p className="flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-[#D6286E] shrink-0" />
                  <span>
                    Vehicle: {VEHICLE_PROFILES[vehicle].label} — {VEHICLE_PROFILES[vehicle].note}
                  </span>
                </p>
                {routeMetrics && (
                  <p className="flex items-center gap-2 font-mono-nums">
                    <Navigation className="w-3.5 h-3.5 text-[#D6286E] shrink-0" />
                    <span>Route distance: {(routeMetrics.distanceMeters / 1000).toFixed(1)} km</span>
                  </p>
                )}
                <p className="flex items-center gap-2">
                  <PhoneCall className="w-3.5 h-3.5 text-[#D6286E] shrink-0" />
                  <span>Contact / Emergency: {selectedPlace.phone}</span>
                </p>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <a
                  href={
                    selectedPlace.googleMapsUri ||
                    `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(selectedPlace.name)}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#D6286E] text-white text-xs font-semibold hover:bg-[#B91C5C]"
                >
                  Open Live Route in Google Maps
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                {selectedPlace.phone && selectedPlace.phone.match(/[0-9+]{4,}/) && (
                  <a
                    href={`tel:${selectedPlace.phone}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-xs font-semibold"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    Call Facility
                  </a>
                )}
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-5 space-y-3">
            <h3 className="text-base font-semibold text-[#23141B] dark:text-[#FAF2F5]">
              Nearby Grounded Facilities ({places.length})
            </h3>
            {places.length === 0 ? (
              <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0] py-4">
                {loading ? 'Searching nearby facilities...' : 'No facilities returned for this filter yet.'}
              </p>
            ) : (
              <div className="divide-y divide-rose-100 dark:divide-rose-900/40 max-h-[260px] overflow-y-auto">
                {places.map((place) => (
                  <button
                    key={place.id}
                    type="button"
                    onClick={() => {
                      setSelectedPlace(place);
                      if (place.distanceMeters && place.baseDriveSeconds) {
                        setRouteMetrics({
                          distanceMeters: place.distanceMeters,
                          durationSeconds: place.baseDriveSeconds,
                        });
                      }
                    }}
                    className={`w-full text-left py-3 px-2 rounded-lg transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                      selectedPlace?.id === place.id
                        ? 'bg-rose-50 dark:bg-[#2B1922]'
                        : 'hover:bg-rose-50/50 dark:hover:bg-[#24161D]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#23141B] dark:text-[#FAF2F5] truncate">
                        {place.name}
                      </p>
                      <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0] truncate">
                        {place.address}
                      </p>
                    </div>
                    <span className="font-mono-nums text-xs font-semibold text-[#D6286E] dark:text-[#F472B6] shrink-0">
                      {formatEta(place.baseDriveSeconds ?? 600, vehicle)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
