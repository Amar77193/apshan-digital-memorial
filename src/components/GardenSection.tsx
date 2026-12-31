import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Eye,
  Flame,
  Footprints,
  Map as MapIcon,
  Moon,
  Navigation,
  RotateCcw,
  Sprout,
  Sun,
  Sunrise,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ArchiveImage } from './ArchiveImage';
import { FlowerPreviewCanvas } from './garden/FlowerPreviewCanvas';
import {
  CandleDedicateModal,
  CandleInspectCard,
  CandleSelectModal,
  CandleTerraceFallback2D,
} from './garden/CandleOverlays';
import {
  MemorialGarden3D,
  type ActiveCandleIgnition,
  type ActivePlantingAnimation,
  type ParkAtmospherePreset,
  type ParkQualityPreset,
  type ParkViewMode,
  type WalkPerspective,
} from './garden/MemorialGarden3D';
import { ParkMapModal } from './garden/ParkMapModal';
import { ARCHIVE_IMAGES } from '../lib/assets';
import {
  DEFAULT_CANDLE_VARIETIES,
  getCandleCooldownRemainingMs,
  getCandleHolderById,
  getVisibleCandleHolders,
  loadLocalPendingCandles,
  markCandleSubmittedNow,
  reconcileLocalPendingCandles,
  resolveCandleVariety,
  saveLocalPendingCandle,
} from '../lib/candleCatalog';
import {
  FLOWER_CATALOG,
  FLOWER_SPECIES_LIST,
  GARDEN_LAST_PLANT_KEY,
  findSuggestedPlantingSpot,
  getPlacementMessage,
  getRemainingPlantCooldownMs,
  getSpeciesDisplayName,
  isFlowerSpecies,
  resolveVariety,
  worldToLegacyPercent,
  type GardenBedDef,
  type PlacementCheckResult,
} from '../lib/gardenCatalog';
import {
  PARK_ZONES,
  type InteractiveLandmarkDef,
  type ParkBenchDef,
  type ParkZoneId,
} from '../lib/parkLayout';
import {
  DEFAULT_PARK_TIME_CONFIG,
  TIME_OF_DAY_PRESETS,
  formatHourDecimal,
  type ParkTimeConfig,
  type ParkTimeMode,
  type TimeOfDayPreset,
} from '../lib/parkTimeSystem';
import { detectGardenDeviceProfile } from '../lib/gardenStartup';
import {
  fetchCandleHolderLocks,
  formatContributor,
  submitGardenPlant,
  submitMemorialCandle,
} from '../lib/memorialService';
import type {
  CandleHolderLock,
  CandleVarietyConfig,
  FlowerSpecies,
  GardenEvent,
  GardenPlant,
  MemorialCandle,
} from '../types/memorial';

interface GardenSectionProps {
  plants: GardenPlant[];
  events: GardenEvent[];
  candles?: MemorialCandle[];
  candleHolderLocks?: CandleHolderLock[];
  candleVarieties?: CandleVarietyConfig[];
  autoOpenForm?: boolean;
  onConsumeAutoOpen?: () => void;
  isActive?: boolean;
}

type PlantFlowStep = 'idle' | 'select' | 'place' | 'dedicate' | 'animating';
type CandleFlowStep = 'idle' | 'select_candle' | 'select_holder' | 'dedicate' | 'igniting';

/** Lightweight touch virtual thumb joystick for smooth mobile walking (zero re-renders per drag frame). */
function MobileWalkJoystick({
  moveInputRef,
  size = 'compact',
}: {
  moveInputRef: React.MutableRefObject<{ x: number; y: number }>;
  size?: 'compact' | 'large';
}) {
  const knobRef = useRef<HTMLDivElement | null>(null);
  const originRef = useRef<{ x: number; y: number } | null>(null);
  const maxR = size === 'large' ? 42 : 34;

  const updateKnob = (dx: number, dy: number) => {
    const len = Math.hypot(dx, dy);
    const scale = len > maxR ? maxR / len : 1;
    const cx = dx * scale;
    const cy = dy * scale;
    moveInputRef.current.x = cx / maxR;
    moveInputRef.current.y = -cy / maxR; // dragging up moves forward (+y)
    if (knobRef.current) {
      knobRef.current.style.transform = `translate(${cx}px, ${cy}px)`;
    }
  };

  const resetKnob = () => {
    originRef.current = null;
    moveInputRef.current.x = 0;
    moveInputRef.current.y = 0;
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate(0px, 0px)';
    }
  };

  return (
    <div
      className={`sm:hidden absolute bottom-16 left-3 z-20 ${
        size === 'large' ? 'w-[92px] h-[92px]' : 'w-[74px] h-[74px]'
      } rounded-full border border-[#D8D1C6] bg-[#FAF7F2]/80 flex items-center justify-center touch-none select-none shadow-sm`}
      aria-label="Walk joystick"
      onPointerDown={(e) => {
        e.stopPropagation();
        originRef.current = { x: e.clientX, y: e.clientY };
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore synthetic pointer errors
        }
      }}
      onPointerMove={(e) => {
        if (!originRef.current) return;
        e.stopPropagation();
        updateKnob(e.clientX - originRef.current.x, e.clientY - originRef.current.y);
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        resetKnob();
      }}
      onPointerCancel={(e) => {
        e.stopPropagation();
        resetKnob();
      }}
    >
      <div
        ref={knobRef}
        className={`${
          size === 'large' ? 'w-11 h-11' : 'w-9 h-9'
        } rounded-full bg-[#445648]/90 border border-[#F5F1E9] shadow-sm transition-transform duration-75`}
      />
    </div>
  );
}

export function GardenSection({
  plants,
  events,
  candles = [],
  candleHolderLocks = [],
  candleVarieties = DEFAULT_CANDLE_VARIETIES,
  autoOpenForm = false,
  onConsumeAutoOpen,
  isActive = true,
}: GardenSectionProps) {
  const [step, setStep] = useState<PlantFlowStep>(autoOpenForm ? 'select' : 'idle');
  const [species, setSpecies] = useState<FlowerSpecies>('rose');
  const [varietyId, setVarietyId] = useState<string>(FLOWER_CATALOG.rose.varieties[0].id);

  // Track which bed the visitor walked near or clicked to approach
  const [nearbyBed, setNearbyBed] = useState<GardenBedDef | null>(null);
  const [preferredBedId, setPreferredBedId] = useState<string | null>(null);
  const [approachBedSignal, setApproachBedSignal] = useState<{ bedId: string; seq: number }>({
    bedId: 'new-south',
    seq: 0,
  });

  const [placementCoords, setPlacementCoords] = useState<{ x: number; z: number }>({ x: -1.8, z: 4.9 });
  const [placementPinned, setPlacementPinned] = useState(false);
  const [findOpenSpotSignal, setFindOpenSpotSignal] = useState(0);
  const [placementCheck, setPlacementCheck] = useState<PlacementCheckResult>({
    valid: true,
    reason: 'ok',
    bedId: 'new-south',
    bedName: 'South Planting Bed',
    zone: 'new_planting',
  });

  // Step 6 optional dedication form
  const [contributorName, setContributorName] = useState('');
  const [dedication, setDedication] = useState('');
  const [memoryText, setMemoryText] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [isPrivate, setIsPrivate] = useState(false);
  const [consentGiven, setConsentGiven] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const submitLockRef = useRef(false);

  // Locally planted flowers from this session
  const [sessionPlants, setSessionPlants] = useState<GardenPlant[]>([]);
  const [selectedPlant, setSelectedPlant] = useState<GardenPlant | null>(null);
  const [plantingAnimation, setPlantingAnimation] = useState<ActivePlantingAnimation | null>(null);
  const [confirmationToast, setConfirmationToast] = useState<string | null>(null);
  const [confirmationSubtext, setConfirmationSubtext] = useState<string>('');

  // Walk & camera navigation controls
  const [viewMode, setViewMode] = useState<ParkViewMode>('walk');
  const [walkPerspective, setWalkPerspective] = useState<WalkPerspective>('first');
  const moveInputRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dockOpen, setDockOpen] = useState(false);
  const [activeZone, setActiveZone] = useState<ParkZoneId>('entrance');
  const [resetSignal, setResetSignal] = useState(0);
  const [zoomSignal, setZoomSignal] = useState<{ dir: 1 | -1; seq: number }>({ dir: 1, seq: 0 });
  const [focusZoneSignal, setFocusZoneSignal] = useState<{ zone: ParkZoneId; seq: number }>({
    zone: 'entrance',
    seq: 0,
  });

  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  // Expanded park exploration state
  const [mapOpen, setMapOpen] = useState(false);
  const [dockTab, setDockTab] = useState<'places' | 'time' | 'walk'>('places');
  const [playerPos, setPlayerPos] = useState<{ x: number; z: number; yaw: number }>({ x: 0, z: 61.5, yaw: 0 });
  const deviceProfile = useMemo(() => detectGardenDeviceProfile(), []);
  const [atmospherePreset, setAtmospherePreset] = useState<ParkAtmospherePreset>('day');
  const [qualityPreset, setQualityPreset] = useState<ParkQualityPreset>(
    () => deviceProfile.defaultQuality,
  );
  const [loadStage, setLoadStage] = useState<{ progress: number; label: string; ready: boolean }>({
    progress: 0.08,
    label: 'Gathering sanctuary materials',
    ready: false,
  });
  const [posterHidden, setPosterHidden] = useState(false);
  const [contextLossVersion, setContextLossVersion] = useState(0);
  const contextRecoveryNeededRef = useRef(false);

  const handleLoadProgress = useCallback(
    (next: { progress: number; label: string; ready: boolean }) => {
      setLoadStage((prev) => ({
        progress: next.ready ? 1 : Math.max(prev.progress, next.progress),
        label: next.label,
        ready: prev.ready || next.ready,
      }));
    },
    [],
  );

  const handleContextLostRecoveryNeeded = useCallback(() => {
    contextRecoveryNeededRef.current = true;
  }, []);

  useEffect(() => {
    if (!isActive || !contextRecoveryNeededRef.current) return;
    contextRecoveryNeededRef.current = false;
    setPosterHidden(false);
    setLoadStage({
      progress: 0.1,
      label: 'Restoring sanctuary view',
      ready: false,
    });
    setContextLossVersion((v) => v + 1);
  }, [isActive]);

  useEffect(() => {
    if (!loadStage.ready && !webglUnavailable) return;
    if (webglUnavailable || reducedMotion) {
      setPosterHidden(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setPosterHidden(true);
    }, 920);
    return () => window.clearTimeout(timer);
  }, [loadStage.ready, webglUnavailable, reducedMotion]);
  const [districtBanner, setDistrictBanner] = useState<{ name: string; subtitle: string; seq: number } | null>(null);
  const [nearbyLandmark, setNearbyLandmark] = useState<InteractiveLandmarkDef | null>(null);
  const [activeLandmarkCard, setActiveLandmarkCard] = useState<InteractiveLandmarkDef | null>(null);
  const districtTimerRef = useRef<number | null>(null);

  // Dynamic Park Time-of-Day, Movement, Sound, Bench Sit & Guided Navigation state
  const [timeConfig, setTimeConfig] = useState<ParkTimeConfig>(DEFAULT_PARK_TIME_CONFIG);
  const [timePreviewPreset, setTimePreviewPreset] = useState<TimeOfDayPreset | null>(null);
  const [timeSnapshot, setTimeSnapshot] = useState<{
    formattedTime: string;
    phaseId: TimeOfDayPreset;
    phaseLabel: string;
    isNight: boolean;
    moonPhaseName: string;
    isPreviewActive: boolean;
  }>({
    formattedTime: '12:00',
    phaseId: 'midday',
    phaseLabel: 'Midday',
    isNight: false,
    moonPhaseName: 'Waxing Gibbous',
    isPreviewActive: false,
  });
  const [movementSpeed, setMovementSpeed] = useState<number>(1.6);
  const [cameraSensitivity, setCameraSensitivity] = useState<number>(1.0);
  const [joystickSize, setJoystickSize] = useState<'compact' | 'large'>('compact');
  const [envAudioEnabled, setEnvAudioEnabled] = useState<boolean>(false);
  const [envAudioVolume, setEnvAudioVolume] = useState<number>(0.45);
  const [highContrastMarkers, setHighContrastMarkers] = useState<boolean>(false);
  const [nearbyBench, setNearbyBench] = useState<ParkBenchDef | null>(null);
  const [sittingBenchId, setSittingBenchId] = useState<string | null>(null);
  const [sitCommandSeq, setSitCommandSeq] = useState<{ benchId: string | null; seq: number }>({
    benchId: null,
    seq: 0,
  });
  const [guidedNavTargetZone, setGuidedNavTargetZone] = useState<ParkZoneId | null>(null);
  const [guidedNavActive, setGuidedNavActive] = useState<boolean>(false);
  const [guidedNavRecalcSeq, setGuidedNavRecalcSeq] = useState<number>(0);
  const [guidedNavRemainingM, setGuidedNavRemainingM] = useState<number>(0);
  const [guidedNavWaypoints, setGuidedNavWaypoints] = useState<{ x: number; z: number }[]>([]);

  const handleGuidedNavUpdate = useCallback(
    (info: {
      active: boolean;
      targetZone: ParkZoneId | null;
      remainingM: number;
      arrived: boolean;
      waypoints: { x: number; z: number }[];
    }) => {
      setGuidedNavActive(info.active);
      setGuidedNavRemainingM(info.remainingM);
      setGuidedNavWaypoints(info.waypoints);
      if (info.arrived && info.targetZone) {
        const dest = PARK_ZONES.find((z) => z.id === info.targetZone);
        setGuidedNavTargetZone(null);
        setConfirmationToast(`Arrived at ${dest?.label || 'your destination'}.`);
        setConfirmationSubtext('');
      } else if (!info.active) {
        setGuidedNavTargetZone(null);
      }
    },
    [],
  );

  const handleStartGuidedWalk = useCallback((zoneId: ParkZoneId) => {
    setViewMode('walk');
    setSelectedPlant(null);
    setGuidedNavTargetZone(zoneId);
    setGuidedNavActive(true);
    setGuidedNavRecalcSeq((n) => n + 1);
  }, []);

  const handleDistrictChange = useCallback((zoneId: string, name: string, subtitle: string) => {
    setActiveZone(zoneId as ParkZoneId);
    setDistrictBanner((prev) => ({ name, subtitle, seq: (prev?.seq || 0) + 1 }));
    if (districtTimerRef.current) window.clearTimeout(districtTimerRef.current);
    districtTimerRef.current = window.setTimeout(() => {
      setDistrictBanner(null);
    }, 3400);
  }, []);

  useEffect(() => {
    return () => {
      if (districtTimerRef.current) window.clearTimeout(districtTimerRef.current);
    };
  }, []);

  // Candle Remembrance Terrace state (independent & mutually exclusive with flower planting)
  const [candleStep, setCandleStep] = useState<CandleFlowStep>('idle');
  const [nearCandleTerrace, setNearCandleTerrace] = useState(false);
  const [selectedCandleType, setSelectedCandleType] = useState<string>(
    candleVarieties.find((v) => v.enabled !== false)?.id || 'ivory_white',
  );
  const [selectedHolderId, setSelectedHolderId] = useState<string | null>(null);
  const [candleTitle, setCandleTitle] = useState('');
  const [candleMessage, setCandleMessage] = useState('');
  const [candleName, setCandleName] = useState('');
  const [candleAnonymous, setCandleAnonymous] = useState(false);
  const [candlePrivate, setCandlePrivate] = useState(false);
  const [candleConsent, setCandleConsent] = useState(true);
  const [candleSubmitting, setCandleSubmitting] = useState(false);
  const [candleError, setCandleError] = useState('');
  const candleSubmitLockRef = useRef(false);
  const [localLocksExtra, setLocalLocksExtra] = useState<CandleHolderLock[]>([]);
  const [localPendingCandles, setLocalPendingCandles] = useState<MemorialCandle[]>(() =>
    loadLocalPendingCandles(),
  );
  const [selectedCandle, setSelectedCandle] = useState<MemorialCandle | null>(null);
  const [activeCandleIgnition, setActiveCandleIgnition] = useState<ActiveCandleIgnition | null>(null);
  const [focusCandleTerraceSignal, setFocusCandleTerraceSignal] = useState(0);
  const [fallbackCandleView, setFallbackCandleView] = useState<'garden' | 'candles'>('garden');

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, []);

  useEffect(() => {
    if (autoOpenForm) {
      setStep('select');
      setSelectedPlant(null);
      onConsumeAutoOpen?.();
    }
  }, [autoOpenForm, onConsumeAutoOpen]);

  const allPlants = useMemo(() => {
    const seen = new Set(plants.map((p) => p.id));
    const extras = sessionPlants.filter((p) => !seen.has(p.id));
    return [...plants, ...extras];
  }, [plants, sessionPlants]);

  const effectiveVarieties = useMemo(
    () => (candleVarieties && candleVarieties.length > 0 ? candleVarieties : DEFAULT_CANDLE_VARIETIES),
    [candleVarieties],
  );

  const lockedHolderIds = useMemo(() => {
    const s = new Set<string>();
    for (const l of candleHolderLocks) s.add(l.holderId);
    for (const l of localLocksExtra) s.add(l.holderId);
    for (const c of candles) s.add(c.holderId);
    for (const c of localPendingCandles) s.add(c.holderId);
    return s;
  }, [candleHolderLocks, localLocksExtra, candles, localPendingCandles]);

  // Reconcile locally saved pending candles once approved or if curator frees the holder lock
  useEffect(() => {
    const loadedLockSet = new Set<string>([
      ...candleHolderLocks.map((l) => l.holderId),
      ...localLocksExtra.map((l) => l.holderId),
    ]);
    const hasLoadedLocks = candleHolderLocks.length > 0 || localLocksExtra.length > 0;
    const reconciled = reconcileLocalPendingCandles(
      localPendingCandles,
      candles,
      loadedLockSet,
      hasLoadedLocks,
    );
    if (reconciled.length !== localPendingCandles.length) {
      setLocalPendingCandles(reconciled);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candles, candleHolderLocks]);

  const allCandles = useMemo(() => {
    const approvedIds = new Set(candles.map((c) => c.id));
    const approvedHolders = new Set(candles.map((c) => c.holderId));
    const extras = localPendingCandles.filter(
      (c) => !approvedIds.has(c.id) && !approvedHolders.has(c.holderId),
    );
    return [...candles, ...extras];
  }, [candles, localPendingCandles]);

  const currentCandleVariety = useMemo(
    () => resolveCandleVariety(selectedCandleType, effectiveVarieties),
    [selectedCandleType, effectiveVarieties],
  );

  const currentSpeciesMeta = FLOWER_CATALOG[species];
  const currentVariety = resolveVariety(species, varietyId);

  const handleSelectSpecies = (next: FlowerSpecies) => {
    setSpecies(next);
    setVarietyId(FLOWER_CATALOG[next].varieties[0].id);
  };

  const handleOpenSelector = (targetBedId?: string | null) => {
    setCandleStep('idle');
    setSelectedCandle(null);
    setSelectedPlant(null);
    setErrorMsg('');
    setConfirmationToast(null);
    if (targetBedId) {
      setPreferredBedId(targetBedId);
      setApproachBedSignal((prev) => ({ bedId: targetBedId, seq: prev.seq + 1 }));
    } else if (nearbyBed) {
      setPreferredBedId(nearbyBed.id);
    } else if (!preferredBedId) {
      setPreferredBedId('community-west');
    }
    setStep('select');
  };

  const handleOpenCandleFlow = useCallback(() => {
    setStep('idle');
    setSelectedPlant(null);
    setSelectedCandle(null);
    setCandleError('');
    setConfirmationToast(null);
    setSelectedHolderId(null);
    if (webglUnavailable) setFallbackCandleView('candles');
    setFocusCandleTerraceSignal((n) => n + 1);
    setCandleStep('select_candle');
  }, [webglUnavailable]);

  const handleProceedToHolderSelect = () => {
    setCandleError('');
    // Pre-select the first open holder so visitors can inspect or pick another cleanly
    if (!selectedHolderId || lockedHolderIds.has(selectedHolderId)) {
      const visible = getVisibleCandleHolders(lockedHolderIds);
      const firstOpen = visible.find((h) => !lockedHolderIds.has(h.id));
      setSelectedHolderId(firstOpen ? firstOpen.id : null);
    }
    if (webglUnavailable) setFallbackCandleView('candles');
    setFocusCandleTerraceSignal((n) => n + 1);
    setCandleStep('select_holder');
  };

  const handleCancelCandleFlow = () => {
    setCandleStep('idle');
    setCandleError('');
    setSelectedHolderId(null);
    setCandleSubmitting(false);
    candleSubmitLockRef.current = false;
  };

  const handleSubmitCandle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (candleSubmitLockRef.current || candleSubmitting) return;
    setCandleError('');

    if (!selectedHolderId) {
      setCandleError('Please choose an open candle holder on the stone ledge.');
      setCandleStep('select_holder');
      return;
    }

    const cooldown = getCandleCooldownRemainingMs();
    if (cooldown > 0) {
      setCandleError(`Please wait ${Math.ceil(cooldown / 1000)}s before lighting another candle.`);
      return;
    }

    if (!candleConsent) {
      setCandleError('Please confirm consent before lighting this candle.');
      return;
    }

    candleSubmitLockRef.current = true;
    setCandleSubmitting(true);

    try {
      const { id, candle } = await submitMemorialCandle({
        candleType: currentCandleVariety.id,
        colorHex: currentCandleVariety.waxHex,
        holderId: selectedHolderId,
        title: candleTitle,
        message: candleMessage,
        contributorName: candleName,
        isAnonymous: candleAnonymous,
        isPrivate: candlePrivate,
        consentGiven: true,
      });

      markCandleSubmittedNow();
      saveLocalPendingCandle(candle);
      setLocalPendingCandles((prev) => [
        ...prev.filter((c) => c.id !== candle.id && c.holderId !== candle.holderId),
        candle,
      ]);
      setLocalLocksExtra((prev) => [
        ...prev,
        { holderId: candle.holderId, candleRefId: id, areaId: candle.areaId },
      ]);

      setCandleTitle('');
      setCandleMessage('');
      setCandleName('');
      setCandleAnonymous(false);
      setCandlePrivate(false);

      if (webglUnavailable || reducedMotion) {
        setCandleStep('idle');
        setSelectedHolderId(null);
        setConfirmationToast('Your candle has been lit in remembrance.');
        setConfirmationSubtext(
          'Visible to you right away and awaiting review before appearing to all visitors.',
        );
      } else {
        setCandleStep('igniting');
        setActiveCandleIgnition({
          id,
          candleType: currentCandleVariety.id,
          holderId: candle.holderId,
        });
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'holder-taken') {
        setCandleError('That holder was just lit by another visitor. Please choose an open holder.');
        try {
          const freshLocks = await fetchCandleHolderLocks();
          setLocalLocksExtra(freshLocks);
        } catch {
          // Non-fatal
        }
        setSelectedHolderId(null);
        setCandleStep('select_holder');
      } else {
        setCandleError(err instanceof Error ? err.message : 'Could not light this candle right now.');
      }
    } finally {
      setCandleSubmitting(false);
      candleSubmitLockRef.current = false;
    }
  };

  const handleCandleIgnitionComplete = useCallback(() => {
    setActiveCandleIgnition(null);
    setCandleStep('idle');
    setSelectedHolderId(null);
    setConfirmationToast('Your candle has been lit in remembrance.');
    setConfirmationSubtext(
      'Visible to you right away and awaiting review before appearing to all visitors.',
    );
  }, []);

  const handleProceedToPlace = () => {
    setSelectedPlant(null);
    setErrorMsg('');
    setPlacementPinned(false);
    if (webglUnavailable) {
      const spot = findSuggestedPlantingSpot(species, allPlants, preferredBedId);
      setPlacementCoords(spot);
      setPlacementCheck({
        valid: true,
        reason: 'ok',
        bedId: preferredBedId || 'new-south',
        bedName: 'Community Flower Bed',
        zone: 'community',
      });
    }
    setStep('place');
  };

  const handlePlacementChange = useCallback(
    (coords: { x: number; z: number }, check: PlacementCheckResult, isPinned?: boolean) => {
      setPlacementCoords(coords);
      setPlacementCheck(check);
      if (typeof isPinned === 'boolean') {
        setPlacementPinned(isPinned);
      }
    },
    [],
  );

  const handleBedClickedInWalk = useCallback((bed: GardenBedDef) => {
    setPreferredBedId(bed.id);
    setNearbyBed(bed);
    setApproachBedSignal((prev) => ({ bedId: bed.id, seq: prev.seq + 1 }));
    setSelectedPlant(null);
    setStep('select');
  }, []);

  const handleFindOpenSpot = () => {
    if (webglUnavailable) {
      const spot = findSuggestedPlantingSpot(species, allPlants, preferredBedId);
      setPlacementCoords(spot);
      setPlacementPinned(true);
      setPlacementCheck({
        valid: true,
        reason: 'ok',
        bedId: preferredBedId || 'new-south',
        bedName: 'Community Flower Bed',
        zone: 'community',
      });
      return;
    }
    setFindOpenSpotSignal((n) => n + 1);
  };

  const handleCancelFlow = () => {
    setStep('idle');
    setErrorMsg('');
    setSubmitting(false);
    submitLockRef.current = false;
  };

  const handleConfirmPlant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;
    setErrorMsg('');

    if (!placementCheck.valid) {
      setErrorMsg('Please choose an open spot inside a soil bed.');
      setStep('place');
      return;
    }

    try {
      const lastStr = window.localStorage.getItem(GARDEN_LAST_PLANT_KEY);
      const lastMs = lastStr ? Number(lastStr) : 0;
      const remaining = getRemainingPlantCooldownMs(Date.now(), lastMs);
      if (remaining > 0) {
        const secs = Math.ceil(remaining / 1000);
        setErrorMsg(`Please wait ${secs}s before planting another flower.`);
        return;
      }
    } catch {
      // Ignore restricted storage contexts
    }

    if (!consentGiven) {
      setErrorMsg('Please confirm consent before planting this flower.');
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);

    const legacyPct = worldToLegacyPercent(placementCoords.x, placementCoords.z);
    const today = new Date().toISOString().slice(0, 10);
    const trimmedDedication = dedication.trim();
    const trimmedMemory = memoryText.trim();
    const effectiveTitle = trimmedDedication || `${currentVariety.label} ${currentSpeciesMeta.commonName}`;

    try {
      const id = await submitGardenPlant({
        species,
        variety: currentVariety.id,
        colorHex: currentVariety.petalHex,
        bedId: placementCheck.bedId || preferredBedId || 'new-south',
        posX: legacyPct.posX,
        posY: legacyPct.posY,
        worldX: placementCoords.x,
        worldZ: placementCoords.z,
        dedication: effectiveTitle,
        memoryText: trimmedMemory,
        contributorName,
        isAnonymous,
        photoUrl: '',
        plantingDate: today,
        isPrivate,
        consentGiven: true,
      });

      try {
        window.localStorage.setItem(GARDEN_LAST_PLANT_KEY, String(Date.now()));
      } catch {
        // Ignore storage errors
      }

      const newPlantRecord: GardenPlant = {
        id,
        species,
        variety: currentVariety.id,
        colorHex: currentVariety.petalHex,
        bedId: placementCheck.bedId || preferredBedId || 'new-south',
        posX: legacyPct.posX,
        posY: legacyPct.posY,
        worldX: placementCoords.x,
        worldZ: placementCoords.z,
        dedication: effectiveTitle,
        memoryText: trimmedMemory,
        contributorName: isAnonymous ? '' : contributorName.trim(),
        isAnonymous,
        photoUrl: '',
        plantingDate: today,
        status: 'pending',
        isPrivate,
        consentGiven: true,
      };

      setSessionPlants((prev) => [...prev, newPlantRecord]);
      setDedication('');
      setMemoryText('');
      setContributorName('');
      setIsPrivate(false);
      setIsAnonymous(false);

      if (webglUnavailable || reducedMotion) {
        setStep('idle');
        setConfirmationToast('Your flower has been planted.');
        setConfirmationSubtext(
          isPrivate
            ? 'Saved privately for the curator.'
            : 'Saved in this exact bed and queued for review before appearing to all visitors.',
        );
      } else {
        setStep('animating');
        setPlantingAnimation({
          id,
          species,
          varietyId: currentVariety.id,
          colorHex: currentVariety.petalHex,
          x: placementCoords.x,
          z: placementCoords.z,
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save this flower right now.');
    } finally {
      setSubmitting(false);
      submitLockRef.current = false;
    }
  };

  const handlePlantAnimationComplete = useCallback(() => {
    setPlantingAnimation(null);
    setStep('idle');
    setConfirmationToast('Your flower has been planted.');
    setConfirmationSubtext('Saved in this exact bed and queued for review before appearing to all visitors.');
  }, []);

  const handleSkipAnimation = () => {
    setPlantingAnimation((prev) => (prev ? { ...prev, skipRequested: true } : null));
  };

  const handleZoneFocus = (zone: ParkZoneId) => {
    setActiveZone(zone);
    setSelectedPlant(null);
    if (zone === 'outer_loop') {
      setViewMode('overview');
    } else {
      setViewMode('walk');
    }
    setFocusZoneSignal((prev) => ({ zone, seq: prev.seq + 1 }));
  };

  const handleResetView = () => {
    setActiveZone('entrance');
    setSelectedPlant(null);
    setViewMode('walk');
    setResetSignal((n) => n + 1);
  };

  useEffect(() => {
    if (!confirmationToast) return;
    const t = window.setTimeout(() => setConfirmationToast(null), 6500);
    return () => window.clearTimeout(t);
  }, [confirmationToast]);

  const selectedVarietyMeta = useMemo(() => {
    if (!selectedPlant || !isFlowerSpecies(selectedPlant.species)) return null;
    return resolveVariety(selectedPlant.species, selectedPlant.variety, selectedPlant.colorHex);
  }, [selectedPlant]);

  const selectedBotanicalName =
    selectedPlant && isFlowerSpecies(selectedPlant.species)
      ? FLOWER_CATALOG[selectedPlant.species].botanicalName
      : null;

  return (
    <div className="bg-[#F5F1E9] text-[#232323] min-h-screen">
      {/* Section Header */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 md:px-10 pt-6 pb-4 sm:pt-8 sm:pb-5 border-b border-[#D8D1C6]">
        <div className="flex flex-col lg:flex-row items-center lg:items-end justify-between gap-4 text-center lg:text-left">
          <div className="space-y-1.5 max-w-2xl mx-auto lg:mx-0">
            <p className="text-[11px] sm:text-xs text-[#6E5B4A] tracking-[0.14em] uppercase">
              Section 05 · Living remembrance
            </p>
            <h1 className="font-serif text-[1.95rem] sm:text-[clamp(2.15rem,4.2vw,3.5rem)] leading-[1.06]">
              The Garden We Keep
            </h1>
            <p className="font-serif italic text-[1rem] sm:text-lg text-[#685545]">
              Dedicated plantings and outdoor stewardship kept in his name.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center lg:justify-end gap-2.5">
            <button
              type="button"
              onClick={handleOpenCandleFlow}
              className="inline-flex items-center justify-center gap-2 px-4 min-h-[42px] py-2.5 bg-[#5E4A36] text-[#F5F1E9] text-sm font-medium hover:bg-[#4B3A2A] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Flame className="w-4 h-4" strokeWidth={1.6} />
              <span>Light a Candle</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenSelector(null)}
              className="inline-flex items-center justify-center gap-2 px-5 min-h-[42px] py-2.5 bg-[#445648] text-[#F5F1E9] text-sm font-medium hover:bg-[#354539] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Sprout className="w-4 h-4" strokeWidth={1.6} />
              <span>Plant a Flower</span>
            </button>
          </div>
        </div>
      </section>

      {/* Interactive Full-Scale Walkable Memorial Park */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 md:px-10 py-4 sm:py-5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5E584F]">
          <span>
            {step === 'place'
              ? 'Click a soil bed or drag the flower to set its exact spot, then click Plant Here.'
              : candleStep === 'select_holder'
                ? 'Choose an open holder on the curved dark granite ledge, then continue to light your candle.'
                : viewMode === 'overview'
                  ? 'Drag to orbit the memorial park · Click any soil bed to plant or the Candle Terrace to light a candle.'
                  : 'Use W, A, S, D or arrow keys to walk · Drag to look around · Visit the beds or the northwest Candle Terrace.'}
          </span>
          <span className="tabular-nums text-[#6E5B4A]">
            {allPlants.length === 1 ? '1 flower' : `${allPlants.length} flowers`}
            {' · '}
            {allCandles.length === 1 ? '1 candle lit' : `${allCandles.length} candles lit`}
          </span>
        </div>

        <div className="relative w-full h-[420px] sm:h-[60vh] sm:min-h-[470px] sm:max-h-[620px] overflow-hidden border border-[#D8D1C6] bg-[#DCE3DE]">
          {!webglUnavailable ? (
            <MemorialGarden3D
              key={`garden-3d-${contextLossVersion}`}
              plants={allPlants}
              selectedPlantId={selectedPlant?.id || null}
              placementMode={step === 'place'}
              placementSpecies={species}
              placementVarietyId={currentVariety.id}
              placementColorHex={currentVariety.petalHex}
              preferredBedId={preferredBedId}
              plantingAnimation={plantingAnimation}
              viewMode={viewMode}
              walkPerspective={walkPerspective}
              moveInputRef={moveInputRef}
              resetCameraSignal={resetSignal}
              findOpenSpotSignal={findOpenSpotSignal}
              zoomSignal={zoomSignal}
              focusZoneSignal={focusZoneSignal}
              approachBedSignal={approachBedSignal}
              reducedMotion={reducedMotion}
              onSelectPlant={(p) => {
                if (step === 'idle' && candleStep === 'idle') {
                  setSelectedCandle(null);
                  setSelectedPlant(p);
                }
              }}
              onNearbyBedChange={setNearbyBed}
              onBedClickedInWalk={handleBedClickedInWalk}
              onPlacementChange={handlePlacementChange}
              onPlantAnimationComplete={handlePlantAnimationComplete}
              onWebGLUnavailable={() => setWebglUnavailable(true)}
              candles={allCandles}
              candleVarieties={effectiveVarieties}
              lockedHolderIds={lockedHolderIds}
              selectedCandleId={selectedCandle?.id || null}
              candleSelectHolderMode={candleStep === 'select_holder'}
              selectedCandleHolderId={selectedHolderId}
              previewCandleType={currentCandleVariety.id}
              activeCandleIgnition={activeCandleIgnition}
              focusCandleTerraceSignal={focusCandleTerraceSignal}
              controlsPaused={
                mapOpen ||
                Boolean(activeLandmarkCard) ||
                step === 'select' ||
                step === 'dedicate' ||
                candleStep === 'select_candle' ||
                candleStep === 'dedicate'
              }
              onNearbyCandleTerraceChange={setNearCandleTerrace}
              onSelectCandle={(c) => {
                if (step === 'idle' && candleStep === 'idle') {
                  setSelectedPlant(null);
                  setSelectedCandle(c);
                }
              }}
              onSelectCandleHolder={(hid) => {
                setSelectedHolderId(hid);
                setCandleError('');
              }}
              onCandleIgnitionComplete={handleCandleIgnitionComplete}
              onCandleTerraceClickedInWalk={handleOpenCandleFlow}
              atmospherePreset={atmospherePreset}
              qualityPreset={qualityPreset}
              onPlayerPositionChange={setPlayerPos}
              onDistrictChange={handleDistrictChange}
              onNearbyLandmarkChange={setNearbyLandmark}
              timeConfig={timeConfig}
              timePreviewPreset={timePreviewPreset}
              movementSpeed={movementSpeed}
              cameraSensitivity={cameraSensitivity}
              envAudioEnabled={envAudioEnabled}
              envAudioVolume={envAudioVolume}
              guidedNavTargetZone={guidedNavTargetZone}
              guidedNavActive={guidedNavActive}
              guidedNavRecalcSeq={guidedNavRecalcSeq}
              onGuidedNavUpdate={handleGuidedNavUpdate}
              onNearbyBenchChange={setNearbyBench}
              sitCommandSeq={sitCommandSeq}
              onSittingChange={setSittingBenchId}
              onTimeSnapshot={setTimeSnapshot}
              isActive={isActive}
              onLoadProgress={handleLoadProgress}
              onContextLostRecoveryNeeded={handleContextLostRecoveryNeeded}
            />
          ) : fallbackCandleView === 'candles' ? (
            <CandleTerraceFallback2D
              candles={allCandles}
              lockedHolderIds={lockedHolderIds}
              varieties={effectiveVarieties}
              selectHolderMode={candleStep === 'select_holder'}
              selectedHolderId={selectedHolderId}
              onSelectHolder={(hid) => {
                setSelectedHolderId(hid);
                setCandleError('');
              }}
              onInspectCandle={(c) => {
                setSelectedPlant(null);
                setSelectedCandle(c);
              }}
            />
          ) : (
            <div
              onClick={(e) => {
                if (step !== 'place') return;
                const rect = e.currentTarget.getBoundingClientRect();
                const nx = (e.clientX - rect.left) / rect.width;
                const nz = (e.clientY - rect.top) / rect.height;
                const wx = -10 + nx * 20;
                const wz = -4 + nz * 11;
                setPlacementCoords({ x: wx, z: wz });
                setPlacementPinned(true);
                setPlacementCheck({
                  valid: true,
                  reason: 'ok',
                  bedId: 'new-south',
                  bedName: 'Garden Bed',
                  zone: 'new_planting',
                });
              }}
              className={`relative w-full h-full ${step === 'place' ? 'cursor-crosshair' : ''}`}
            >
              <ArchiveImage
                src={ARCHIVE_IMAGES.gardenSanctuary}
                alt="Peaceful memorial garden sanctuary"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-[#232A23]/18 pointer-events-none" />
              {allPlants.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedPlant(p);
                  }}
                  style={{ left: `${p.posX}%`, top: `${p.posY}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full border-2 border-[#F5F1E9] shadow cursor-pointer"
                  aria-label={`Inspect ${getSpeciesDisplayName(p.species)}`}
                  title={getSpeciesDisplayName(p.species)}
                >
                  <span
                    className="block w-full h-full rounded-full"
                    style={{ backgroundColor: p.colorHex || '#8D9E8A' }}
                  />
                </button>
              ))}
            </div>
          )}

          {/* Soft sanctuary curtain veil dissolving gently into the live 3D garden */}
          {!webglUnavailable && !posterHidden && (
            <div
              className={`absolute inset-0 z-30 flex items-center justify-center overflow-hidden bg-[#DCE3DE] transition-opacity duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[opacity] ${
                loadStage.ready ? 'opacity-0 pointer-events-none' : 'opacity-100'
              }`}
              role="status"
              aria-live="polite"
            >
              <ArchiveImage
                src={ARCHIVE_IMAGES.gardenSanctuary}
                alt=""
                aria-hidden="true"
                className={`w-full h-full object-cover transition-transform duration-[950ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
                  loadStage.ready ? 'scale-[1.06]' : 'scale-[1.01]'
                }`}
              />
              <div
                className={`absolute inset-0 transition-colors duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  loadStage.ready ? 'bg-[#F5F1E9]/10' : 'bg-[#1F261F]/38'
                }`}
              />
              <div
                className={`relative z-10 w-[min(320px,calc(100%-2rem))] bg-[#FAF7F2]/95 border border-[#D8D1C6] px-5 py-4 text-center shadow-sm transition-[opacity,transform] duration-[420ms] ease-out ${
                  loadStage.ready ? 'opacity-0 -translate-y-1.5' : 'opacity-100 translate-y-0'
                }`}
              >
                <p className="font-serif italic text-[1.2rem] sm:text-[1.35rem] leading-snug text-[#232323]">
                  Preparing the Memorial Garden
                </p>
                <p className="text-[11px] text-[#6E5B4A] mt-1">{loadStage.label}</p>
                <div className="mt-3.5 h-[2px] w-full bg-[#DFD8CC] overflow-hidden">
                  <div
                    className="h-full bg-[#445648] transition-[width] duration-300 ease-out"
                    style={{ width: `${Math.round(loadStage.progress * 100)}%` }}
                  />
                </div>
                <p className="text-[10px] text-[#7A7165] tabular-nums mt-1.5">
                  {Math.round(loadStage.progress * 100)}%
                </p>
              </div>
            </div>
          )}

          {/* Subtle toggle between Garden and Candle Terrace in 2D fallback mode */}
          {webglUnavailable && candleStep === 'idle' && step === 'idle' && (
            <div className="absolute top-3 right-3 z-20 flex bg-[#FAF7F2] border border-[#D8D1C6] text-[11px]">
              <button
                type="button"
                onClick={() => setFallbackCandleView('garden')}
                className={`px-2.5 py-1.5 cursor-pointer ${
                  fallbackCandleView === 'garden' ? 'bg-[#445648] text-[#F5F1E9]' : 'text-[#4A4640]'
                }`}
              >
                Garden
              </button>
              <button
                type="button"
                onClick={() => setFallbackCandleView('candles')}
                className={`px-2.5 py-1.5 cursor-pointer ${
                  fallbackCandleView === 'candles' ? 'bg-[#5E4A36] text-[#F5F1E9]' : 'text-[#4A4640]'
                }`}
              >
                Candles
              </button>
            </div>
          )}

          {/* Subtle approach prompt when walking close to the Candle Remembrance Terrace */}
          <AnimatePresence>
            {step === 'idle' &&
              candleStep === 'idle' &&
              viewMode === 'walk' &&
              nearCandleTerrace &&
              !selectedPlant &&
              !selectedCandle &&
              !confirmationToast && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 bg-[#FAF7F2]/95 border border-[#6E5B4A]/45 px-4 py-2 shadow-sm max-w-[calc(100%-1.5rem)]"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#232323] truncate">Place of Remembrance</p>
                    <p className="text-[11px] text-[#5E584F] truncate">Light a candle in memory of Apshan.</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenCandleFlow}
                    className="px-3 py-1.5 bg-[#5E4A36] text-[#F5F1E9] text-[11px] font-medium hover:bg-[#4B3A2A] cursor-pointer shrink-0 inline-flex items-center gap-1.5"
                  >
                    <Flame className="w-3 h-3" />
                    <span>Light a Candle</span>
                  </button>
                </motion.div>
              )}
          </AnimatePresence>

          {/* Subtle approach prompt when walking close to a flower bed */}
          <AnimatePresence>
            {step === 'idle' &&
              candleStep === 'idle' &&
              viewMode === 'walk' &&
              nearbyBed &&
              !nearCandleTerrace &&
              !selectedPlant &&
              !selectedCandle &&
              !confirmationToast && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 bg-[#FAF7F2]/95 border border-[#445648]/40 px-4 py-2 shadow-sm max-w-[calc(100%-1.5rem)]"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#232323] truncate">{nearbyBed.name}</p>
                    <p className="text-[11px] text-[#5E584F] truncate">You can plant a flower here.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenSelector(nearbyBed.id)}
                    className="px-3 py-1.5 bg-[#445648] text-[#F5F1E9] text-[11px] font-medium hover:bg-[#354539] cursor-pointer shrink-0"
                  >
                    Plant here
                  </button>
                </motion.div>
              )}
          </AnimatePresence>

          {/* Non-blocking confirmation toast */}
          <AnimatePresence>
            {confirmationToast && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                role="status"
                className="absolute top-3 left-1/2 -translate-x-1/2 z-20 max-w-md w-[calc(100%-1.5rem)] bg-[#FAF7F2] border border-[#445648]/45 px-4 py-3 text-center shadow-sm"
              >
                <p className="font-serif text-base text-[#232323]">{confirmationToast}</p>
                {confirmationSubtext && (
                  <p className="text-[11px] text-[#5E584F] mt-0.5">{confirmationSubtext}</p>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Candle ignition progress bar + Skip */}
          {candleStep === 'igniting' && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 bg-[#FAF7F2] border border-[#D8D1C6] px-4 py-2 text-xs text-[#3C3832] shadow-sm">
              <Flame className="w-3.5 h-3.5 text-[#B47A38]" />
              <span>Lighting your {currentCandleVariety.label.toLowerCase()} candle...</span>
              <button
                type="button"
                onClick={() =>
                  setActiveCandleIgnition((prev) => (prev ? { ...prev, skipRequested: true } : null))
                }
                className="text-[#5E4A36] font-medium underline underline-offset-2 cursor-pointer"
              >
                Skip
              </button>
            </div>
          )}

          {/* Step 2 of 3 candle holder picker bottom bar */}
          {candleStep === 'select_holder' && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 w-[calc(100%-1.5rem)] max-w-2xl bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-3.5 h-5 shrink-0 border border-[#6E5B4A]/40"
                  style={{ backgroundColor: currentCandleVariety.waxHex }}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#232323] truncate">
                    {currentCandleVariety.label} candle
                  </p>
                  <p className="text-[11px] text-[#5E584F] truncate">
                    {candleError
                      ? candleError
                      : selectedHolderId
                        ? `Holder ${getCandleHolderById(selectedHolderId)?.slotNumber ?? ''} selected — tap another open ring to move`
                        : 'Tap any highlighted open holder on the curved granite ledge'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setCandleStep('select_candle')}
                  className="px-2.5 py-1.5 text-xs text-[#5E584F] border border-[#D8D1C6] bg-[#F5F1E9] hover:bg-[#EAE3D7] cursor-pointer"
                >
                  Change candle
                </button>
                <button
                  type="button"
                  onClick={handleCancelCandleFlow}
                  className="px-2.5 py-1.5 text-xs text-[#5E584F] hover:text-[#232323] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!selectedHolderId}
                  onClick={() => {
                    setCandleError('');
                    setCandleStep('dedicate');
                  }}
                  className="px-3.5 py-1.5 text-xs font-medium bg-[#5E4A36] text-[#F5F1E9] hover:bg-[#4B3A2A] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  Continue
                </button>
              </div>
            </div>
          )}

          {/* Step 5 close-up planting animation status + Skip */}
          {step === 'animating' && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 bg-[#FAF7F2] border border-[#D8D1C6] px-4 py-2 text-xs text-[#3C3832] shadow-sm">
              <span>Planting your {currentSpeciesMeta.commonName.toLowerCase()}...</span>
              <button
                type="button"
                onClick={handleSkipAnimation}
                className="text-[#445648] font-medium underline underline-offset-2 cursor-pointer"
              >
                Skip
              </button>
            </div>
          )}

          {/* Step 4 interactive placement bottom bar */}
          {step === 'place' && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 w-[calc(100%-1.5rem)] max-w-2xl bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-3.5 h-3.5 rounded-full shrink-0 border border-[#232323]/20"
                  style={{ backgroundColor: placementCheck.valid ? '#436B49' : '#A2483C' }}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#232323] truncate">
                    {currentVariety.label} {currentSpeciesMeta.commonName}
                  </p>
                  <p className="text-[11px] text-[#5E584F] truncate">
                    {placementCheck.valid
                      ? placementPinned
                        ? `Spot set in ${placementCheck.bedName || 'this bed'} — click Plant Here to confirm`
                        : `Suggested spot in ${placementCheck.bedName || 'this bed'} — click or drag to adjust`
                      : getPlacementMessage(placementCheck)}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {!placementCheck.valid && (
                  <button
                    type="button"
                    onClick={handleFindOpenSpot}
                    className="px-2.5 py-1.5 text-xs text-[#445648] border border-[#445648]/40 bg-[#E8EFE9] hover:bg-[#DCE7DE] cursor-pointer"
                  >
                    Find open spot
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setStep('select')}
                  className="px-2.5 py-1.5 text-xs text-[#5E584F] border border-[#D8D1C6] bg-[#F5F1E9] hover:bg-[#EAE3D7] cursor-pointer"
                >
                  Change flower
                </button>
                <button
                  type="button"
                  onClick={handleCancelFlow}
                  className="px-2.5 py-1.5 text-xs text-[#5E584F] hover:text-[#232323] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!placementCheck.valid}
                  onClick={() => {
                    setErrorMsg('');
                    setStep('dedicate');
                  }}
                  className="px-3.5 py-1.5 text-xs font-medium bg-[#445648] text-[#F5F1E9] hover:bg-[#354539] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  Plant Here
                </button>
              </div>
            </div>
          )}

          {/* Selected Flower Inspection Card */}
          <AnimatePresence>
            {selectedPlant && step === 'idle' && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                className="absolute top-3 left-3 z-20 w-[calc(100%-1.5rem)] max-w-sm bg-[#FAF7F2] border border-[#D8D1C6] p-4 shadow-sm space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-[0.12em] text-[#6E5B4A]">
                      {getSpeciesDisplayName(selectedPlant.species)}
                      {selectedVarietyMeta ? ` · ${selectedVarietyMeta.label}` : ''}
                    </p>
                    <h3 className="font-serif text-lg text-[#232323] leading-snug break-words mt-0.5">
                      {selectedPlant.dedication || getSpeciesDisplayName(selectedPlant.species)}
                    </h3>
                    {selectedBotanicalName && (
                      <p className="text-[11px] italic text-[#6B645A]">{selectedBotanicalName}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPlant(null)}
                    aria-label="Close flower note"
                    className="p-1 text-[#5E584F] hover:text-[#232323] hover:bg-[#ECE5DA] cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {selectedPlant.memoryText && (
                  <p className="text-xs text-[#4A4640] leading-relaxed whitespace-pre-line">
                    {selectedPlant.memoryText}
                  </p>
                )}

                <div className="pt-2 border-t border-[#E4DDD1] flex items-center justify-between gap-2 text-[11px] text-[#685545]">
                  <span>
                    Planted {selectedPlant.plantingDate}
                    {' · '}
                    {formatContributor(selectedPlant.contributorName, selectedPlant.isAnonymous)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedPlant(null)}
                    className="text-[#445648] font-medium hover:underline cursor-pointer shrink-0"
                  >
                    Continue walking
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Selected Candle Inspection Card */}
          <CandleInspectCard
            candle={step === 'idle' && candleStep === 'idle' ? selectedCandle : null}
            varieties={effectiveVarieties}
            onClose={() => setSelectedCandle(null)}
          />

          {/* Subtle Top-Center District Discovery Notification */}
          <AnimatePresence>
            {districtBanner && step === 'idle' && candleStep === 'idle' && !mapOpen && (
              <motion.div
                key={districtBanner.seq}
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.35 }}
                className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-10 rounded border border-[#D4CCC0] bg-[#FAF7F2]/92 px-4 py-1.5 text-center shadow-sm"
              >
                <div className="font-serif text-xs sm:text-sm text-[#273128] leading-tight">
                  {districtBanner.name}
                </div>
                <div className="text-[10px] text-[#5F665D] leading-tight mt-0.5">
                  {districtBanner.subtitle}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Subtle Contextual Interactive Landmark Prompt */}
          {nearbyLandmark && !activeLandmarkCard && !nearbyBed && !nearCandleTerrace && step === 'idle' && candleStep === 'idle' && !mapOpen && (
            <div className="absolute bottom-14 right-3 z-10">
              <button
                type="button"
                onClick={() => {
                  if (nearbyLandmark.kind === 'map') setMapOpen(true);
                  else setActiveLandmarkCard(nearbyLandmark);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#C9C1B3] bg-[#FAF7F2]/95 hover:bg-[#EFEAE0] text-[11px] font-medium text-[#2F3B31] shadow-sm cursor-pointer"
              >
                <MapIcon className="w-3.5 h-3.5 text-[#445648]" />
                <span>{nearbyLandmark.promptLabel}</span>
              </button>
            </div>
          )}

          {/* Landmark Info Detail Card */}
          {activeLandmarkCard && (
            <div className="absolute bottom-14 right-3 z-20 w-[265px] rounded border border-[#CFC7B9] bg-[#FAF7F2] p-3.5 shadow-md">
              <div className="flex items-start justify-between gap-2">
                <h4 className="font-serif text-sm text-[#263027]">{activeLandmarkCard.title}</h4>
                <button
                  type="button"
                  onClick={() => setActiveLandmarkCard(null)}
                  className="text-[#696E65] hover:text-[#2B332C]"
                  aria-label="Close landmark info"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[11px] text-[#555B52] mt-1.5 leading-relaxed">
                {activeLandmarkCard.description}
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveLandmarkCard(null);
                  setMapOpen(true);
                }}
                className="mt-2.5 text-[11px] font-medium text-[#3C4F40] underline"
              >
                Open Full Park Map
              </button>
            </div>
          )}

          {/* Contextual Bench Sit / Rest & Stand Up Prompt */}
          {step === 'idle' &&
            candleStep === 'idle' &&
            viewMode === 'walk' &&
            !mapOpen &&
            (sittingBenchId || nearbyBench) && (
              <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-10">
                <button
                  type="button"
                  onClick={() =>
                    setSitCommandSeq((prev) => ({
                      benchId: sittingBenchId ? null : nearbyBench?.id || null,
                      seq: prev.seq + 1,
                    }))
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#FAF7F2]/95 border border-[#445648]/45 hover:bg-[#EFEAE0] text-[11px] font-medium text-[#2F3B31] shadow-sm cursor-pointer"
                >
                  <span>{sittingBenchId ? 'Stand up' : 'Sit / Rest'}</span>
                </button>
              </div>
            )}

          {/* Active Guided Navigation Bar */}
          {guidedNavActive && guidedNavTargetZone && step === 'idle' && candleStep === 'idle' && (
            <div className="absolute top-3 right-3 z-20 flex items-center gap-2 bg-[#FAF7F2]/95 border border-[#445648]/45 px-3 py-1.5 shadow-sm text-[11px] text-[#2B352C]">
              <Navigation className="w-3.5 h-3.5 text-[#366143] shrink-0" />
              <span className="font-medium truncate max-w-[140px]">
                {PARK_ZONES.find((z) => z.id === guidedNavTargetZone)?.shortLabel || 'Destination'}
              </span>
              <span className="tabular-nums text-[#5D665B]">{guidedNavRemainingM} m</span>
              <button
                type="button"
                onClick={() => setGuidedNavRecalcSeq((n) => n + 1)}
                className="text-[#445648] underline cursor-pointer"
              >
                Recalc
              </button>
              <button
                type="button"
                onClick={() => {
                  setGuidedNavActive(false);
                  setGuidedNavTargetZone(null);
                  setGuidedNavWaypoints([]);
                }}
                aria-label="Cancel guided walk"
                className="text-[#6E5B4A] hover:text-[#232323] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Mobile virtual walk joystick */}
          {step === 'idle' && candleStep === 'idle' && viewMode === 'walk' && !webglUnavailable && (
            <MobileWalkJoystick moveInputRef={moveInputRef} size={joystickSize} />
          )}

          {/* Compact Collapsible Bottom Park Areas & Controls Dock (bottom-left, clear of corner widget) */}
          {step === 'idle' && candleStep === 'idle' && !webglUnavailable && (
            <div className="absolute bottom-3 left-3 z-10 flex flex-col items-start gap-1.5">
              {dockOpen && (
                <div className="bg-[#FAF7F2] border border-[#D8D1C6] p-2.5 shadow-sm flex flex-col gap-2 w-[calc(100vw-2rem)] sm:w-[440px] max-h-[56vh] overflow-y-auto">
                  {/* Tab Switcher */}
                  <div className="flex items-center gap-1 border-b border-[#E4DDD1] pb-1.5">
                    {(
                      [
                        { id: 'places', label: 'Places' },
                        { id: 'time', label: 'Time & Sky' },
                        { id: 'walk', label: 'Walk & Sound' },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setDockTab(t.id)}
                        className={`px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                          dockTab === t.id
                            ? 'bg-[#445648] text-[#F5F1E9]'
                            : 'bg-[#F5F1E9] text-[#4A4640] hover:bg-[#E7E0D3]'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {dockTab === 'places' && (
                    <>
                      <div className="text-[10px] uppercase tracking-wider text-[#70746B]">
                        Original Core
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {PARK_ZONES.slice(0, 8).map((z) => (
                          <button
                            key={z.id}
                            type="button"
                            onClick={() => handleZoneFocus(z.id)}
                            className={`px-2 py-1 text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                              activeZone === z.id
                                ? 'bg-[#445648] text-[#F5F1E9]'
                                : 'bg-[#F5F1E9] text-[#4A4640] hover:bg-[#E7E0D3]'
                            }`}
                          >
                            {z.shortLabel}
                          </button>
                        ))}
                      </div>
                      <div className="text-[10px] uppercase tracking-wider text-[#70746B] pt-1 border-t border-[#E4DDD1]">
                        Expanded Park Districts
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {PARK_ZONES.slice(8).map((z) => (
                          <button
                            key={z.id}
                            type="button"
                            onClick={() => handleZoneFocus(z.id)}
                            className={`px-2 py-1 text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                              activeZone === z.id
                                ? 'bg-[#7A5B36] text-[#FAF6EE]'
                                : 'bg-[#F5F1E9] text-[#4A4640] hover:bg-[#E7E0D3]'
                            }`}
                          >
                            {z.shortLabel}
                          </button>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center gap-1 pt-1.5 border-t border-[#E4DDD1]">
                        <button
                          type="button"
                          onClick={() => setViewMode((m) => (m === 'walk' ? 'overview' : 'walk'))}
                          className="px-2 py-1 text-[11px] bg-[#F5F1E9] text-[#4A4640] hover:bg-[#E7E0D3] inline-flex items-center gap-1 cursor-pointer"
                        >
                          {viewMode === 'walk' ? (
                            <>
                              <MapIcon className="w-3 h-3" />
                              <span>Aerial map</span>
                            </>
                          ) : (
                            <>
                              <Footprints className="w-3 h-3" />
                              <span>Walk park</span>
                            </>
                          )}
                        </button>
                        {viewMode === 'walk' && (
                          <button
                            type="button"
                            onClick={() => setWalkPerspective((p) => (p === 'first' ? 'third' : 'first'))}
                            className="px-2 py-1 text-[11px] bg-[#F5F1E9] text-[#4A4640] hover:bg-[#E7E0D3] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>{walkPerspective === 'first' ? '1st person' : '3rd person'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setZoomSignal((prev) => ({ dir: 1, seq: prev.seq + 1 }))}
                          aria-label="Zoom in"
                          className="px-2 py-1 text-[11px] bg-[#F5F1E9] text-[#4A4640] hover:bg-[#E7E0D3] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ZoomIn className="w-3 h-3" />
                          <span className="sr-only sm:not-sr-only">In</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setZoomSignal((prev) => ({ dir: -1, seq: prev.seq + 1 }))}
                          aria-label="Zoom out"
                          className="px-2 py-1 text-[11px] bg-[#F5F1E9] text-[#4A4640] hover:bg-[#E7E0D3] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ZoomOut className="w-3 h-3" />
                          <span className="sr-only sm:not-sr-only">Out</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleResetView}
                          aria-label="Return to entrance"
                          className="px-2 py-1 text-[11px] bg-[#F5F1E9] text-[#4A4640] hover:bg-[#E7E0D3] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Entrance</span>
                        </button>
                      </div>
                    </>
                  )}

                  {dockTab === 'time' && (
                    <div className="space-y-2.5 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1">
                          {(
                            [
                              { id: 'realtime', label: 'Live' },
                              { id: 'accelerated', label: '24m Cycle' },
                              { id: 'manual', label: 'Manual' },
                            ] as { id: ParkTimeMode; label: string }[]
                          ).map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                setTimePreviewPreset(null);
                                setTimeConfig((prev) => ({ ...prev, mode: m.id }));
                                if (m.id === 'manual') setAtmospherePreset('day');
                              }}
                              className={`px-2 py-1 cursor-pointer ${
                                !timePreviewPreset && timeConfig.mode === m.id
                                  ? 'bg-[#445648] text-[#FAF7F2]'
                                  : 'bg-[#F5F1E9] text-[#4A4640] hover:bg-[#E7E0D3]'
                              }`}
                            >
                              {m.label}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setTimePreviewPreset(null);
                            setTimeConfig(DEFAULT_PARK_TIME_CONFIG);
                          }}
                          className="text-[10px] text-[#445648] underline cursor-pointer"
                        >
                          Reset to live
                        </button>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] text-[#686E65]">
                          <span>Hour ({formatHourDecimal(timeConfig.manualHour)})</span>
                          <span>Moon: {timeSnapshot.moonPhaseName}</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={23.95}
                          step={0.1}
                          value={timeConfig.manualHour}
                          onChange={(e) => {
                            const h = Number(e.target.value);
                            setTimePreviewPreset(null);
                            setTimeConfig((prev) => ({ ...prev, mode: 'manual', manualHour: h }));
                          }}
                          className="w-full accent-[#445648] cursor-pointer"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="text-[10px] uppercase tracking-wider text-[#70746B]">
                          Preview Lighting
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {TIME_OF_DAY_PRESETS.map((p) => {
                            const active = timePreviewPreset === p.id;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => setTimePreviewPreset(active ? null : p.id)}
                                className={`px-2 py-0.5 text-[10px] cursor-pointer ${
                                  active
                                    ? 'bg-[#5E4A36] text-[#FAF7F2]'
                                    : 'bg-[#F5F1E9] text-[#4A4640] hover:bg-[#E7E0D3]'
                                }`}
                              >
                                {p.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {dockTab === 'walk' && (
                    <div className="space-y-2.5 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[#5E584F]">Walking pace</span>
                        <div className="flex items-center gap-1">
                          {(
                            [
                              { v: 1.6, label: 'Calm 1.6' },
                              { v: 2.8, label: 'Brisk 2.8' },
                              { v: 4.0, label: 'Fast 4.0' },
                            ] as const
                          ).map((sp) => (
                            <button
                              key={sp.v}
                              type="button"
                              onClick={() => setMovementSpeed(sp.v)}
                              className={`px-2 py-0.5 text-[10px] cursor-pointer ${
                                Math.abs(movementSpeed - sp.v) < 0.1
                                  ? 'bg-[#445648] text-[#FAF7F2]'
                                  : 'bg-[#F5F1E9] text-[#4A4640] hover:bg-[#E7E0D3]'
                              }`}
                            >
                              {sp.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] text-[#686E65]">
                          <span>Look sensitivity</span>
                          <span className="tabular-nums">{cameraSensitivity.toFixed(1)}×</span>
                        </div>
                        <input
                          type="range"
                          min={0.6}
                          max={1.8}
                          step={0.1}
                          value={cameraSensitivity}
                          onChange={(e) => setCameraSensitivity(Number(e.target.value))}
                          className="w-full accent-[#445648] cursor-pointer"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#E4DDD1]">
                        <button
                          type="button"
                          onClick={() => setEnvAudioEnabled((v) => !v)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] cursor-pointer ${
                            envAudioEnabled
                              ? 'bg-[#445648] text-[#FAF7F2]'
                              : 'bg-[#F5F1E9] text-[#4A4640] hover:bg-[#E7E0D3]'
                          }`}
                        >
                          {envAudioEnabled ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
                          <span>Park sounds: {envAudioEnabled ? 'On' : 'Off'}</span>
                        </button>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={envAudioVolume}
                          disabled={!envAudioEnabled}
                          onChange={(e) => setEnvAudioVolume(Number(e.target.value))}
                          className="w-28 accent-[#445648] disabled:opacity-40 cursor-pointer"
                          aria-label="Park ambient sound volume"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#E4DDD1] text-[10px]">
                        <div className="flex items-center gap-1">
                          <span className="text-[#70746B]">Quality:</span>
                          {(['high', 'medium', 'low'] as ParkQualityPreset[]).map((q) => (
                            <button
                              key={q}
                              type="button"
                              onClick={() => setQualityPreset(q)}
                              className={`px-2 py-0.5 cursor-pointer capitalize ${
                                qualityPreset === q
                                  ? 'bg-[#445648] text-[#FAF7F2]'
                                  : 'bg-[#F5F1E9] text-[#4A4640] hover:bg-[#E7E0D3]'
                              }`}
                            >
                              {q === 'medium' && deviceProfile.isMobile ? 'Balanced' : q}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setJoystickSize((s) => (s === 'compact' ? 'large' : 'compact'))}
                            className="sm:hidden px-2 py-0.5 bg-[#F5F1E9] text-[#4A4640] cursor-pointer"
                          >
                            Pad: {joystickSize}
                          </button>
                          <label className="inline-flex items-center gap-1 text-[#555B52] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={highContrastMarkers}
                              onChange={(e) => setHighContrastMarkers(e.target.checked)}
                              className="accent-[#445648]"
                            />
                            <span>Bold map pins</span>
                          </label>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDockOpen((v) => !v)}
                  aria-expanded={dockOpen}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#FAF7F2] border border-[#D8D1C6] text-[11px] text-[#3C3832] hover:bg-[#EFEAE0] shadow-sm cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5 text-[#445648]" />
                  <span>Park areas</span>
                  {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setMapOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#FAF7F2] border border-[#D8D1C6] text-[11px] text-[#3C3832] hover:bg-[#EFEAE0] shadow-sm cursor-pointer"
                >
                  <MapIcon className="w-3.5 h-3.5 text-[#445648]" />
                  <span>Full Park Map</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDockTab('time');
                    setDockOpen(true);
                  }}
                  title="Park time & sky settings"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#FAF7F2]/95 border border-[#D8D1C6] text-[11px] text-[#3C3832] hover:bg-[#EFEAE0] shadow-sm cursor-pointer"
                >
                  {timeSnapshot.isNight ? (
                    <Moon className="w-3 h-3 text-[#465E82]" />
                  ) : timeSnapshot.phaseId === 'sunrise' || timeSnapshot.phaseId === 'sunset' || timeSnapshot.phaseId === 'golden_hour' ? (
                    <Sunrise className="w-3 h-3 text-[#B6733A]" />
                  ) : (
                    <Sun className="w-3 h-3 text-[#9B7E3A]" />
                  )}
                  <span className="tabular-nums font-medium">{timeSnapshot.formattedTime}</span>
                  <span className="hidden sm:inline text-[#666C63]">· {timeSnapshot.phaseLabel}</span>
                  {timeSnapshot.isPreviewActive && (
                    <Clock className="w-2.5 h-2.5 text-[#8C5B36]" />
                  )}
                </button>
              </div>
            </div>
          )}
        </div>

        <ParkMapModal
          open={mapOpen}
          onClose={() => setMapOpen(false)}
          playerPos={playerPos}
          activeZone={activeZone}
          onJumpToZone={(z) => handleZoneFocus(z)}
          onStartGuidedWalk={handleStartGuidedWalk}
          activeGuideWaypoints={guidedNavWaypoints}
          highContrastMarkers={highContrastMarkers}
        />

        <p className="text-[11px] text-[#6B645A]">
          This is a digital memorial park dedicated to Apshan Thapa Magar. No flowers here represent physical plantings; real-world stewardship is documented separately below.
        </p>
      </section>

      {/* Real-World Tree Planting & Gardening Stewardship (Strictly Separate) */}
      <section className="border-t border-[#D8D1C6] bg-[#EDE6DA]">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 md:px-10 py-10 sm:py-16 space-y-6">
          <div className="space-y-1.5 text-center sm:text-left">
            <p className="text-[11px] sm:text-xs text-[#6E5B4A] tracking-[0.14em] uppercase">
              Real-world stewardship
            </p>
            <h2 className="font-serif text-[1.45rem] sm:text-3xl md:text-4xl leading-tight">
              Field notes & planting events
            </h2>
            <p className="text-xs sm:text-sm text-[#5E584F] max-w-2xl mx-auto sm:mx-0">
              Verified outdoor plantings, dates, locations, photographs, and care notes are recorded here only after they genuinely take place.
            </p>
          </div>

          {events.length === 0 ? (
            <div className="border border-[#D8D1C6] bg-[#F5F1E9] p-6 sm:p-8 text-xs sm:text-sm text-[#5E584F] text-center sm:text-left">
              No real-world planting events have been recorded yet. Confirmed dates, places, photographs, and ongoing care notes will appear here once published by the caretaker.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-7">
              {events.map((ev) => (
                <article
                  key={ev.id}
                  className="border border-[#D8D1C6] bg-[#FAF7F2] overflow-hidden flex flex-col"
                >
                  {ev.photoUrl && (
                    <div className="aspect-[16/9] overflow-hidden bg-[#E9E1D5]">
                      <ArchiveImage src={ev.photoUrl} alt={ev.title} className="w-full h-full object-cover" />
                    </div>
                  )}
                  <div className="p-5 sm:p-6 space-y-2.5 flex-1">
                    <div className="text-xs text-[#6E5B4A] tabular-nums">
                      {ev.dateLabel} · {ev.location}
                    </div>
                    <h3 className="font-serif text-xl sm:text-2xl">{ev.title}</h3>
                    <p className="text-xs sm:text-sm text-[#4A4640] leading-relaxed">{ev.description}</p>
                    {ev.progressReport && (
                      <p className="text-xs text-[#445648] pt-3 border-t border-[#E4DDD1]">
                        {ev.progressReport}
                      </p>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Step 3: Compact Flower Selector with Live Interactive 3D Preview */}
      <AnimatePresence>
        {step === 'select' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleCancelFlow}
            className="fixed inset-0 z-50 bg-[#1B1F1B]/60 flex items-end sm:items-center justify-center p-2 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="flower-selector-title"
              className="w-full max-w-3xl bg-[#F5F1E9] border border-[#D8D1C6] max-h-[92dvh] overflow-y-auto"
            >
              <div className="px-5 py-4 border-b border-[#D8D1C6] flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.14em] text-[#6E5B4A]">Step 1 of 3</p>
                  <h2 id="flower-selector-title" className="font-serif text-2xl leading-tight">
                    Choose a flower to plant
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleCancelFlow}
                  aria-label="Close flower selector"
                  className="p-2 hover:bg-[#E7E0D3] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-5">
                <div className="md:col-span-5 space-y-2.5">
                  <FlowerPreviewCanvas
                    species={species}
                    varietyId={currentVariety.id}
                    className="h-[220px] sm:h-[260px]"
                  />
                  <div className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-serif text-xl text-[#232323]">{currentSpeciesMeta.commonName}</h3>
                      <span className="text-[11px] italic text-[#685545]">{currentSpeciesMeta.botanicalName}</span>
                    </div>
                    <p className="text-xs text-[#4A4640] leading-relaxed">{currentSpeciesMeta.description}</p>
                    <p className="text-[11px] text-[#6B645A] pt-1 tabular-nums">
                      Mature height {currentSpeciesMeta.matureHeightLabel} · Spread {currentSpeciesMeta.matureWidthLabel}
                    </p>
                  </div>
                </div>

                <div className="md:col-span-7 flex flex-col justify-between gap-5">
                  <div className="space-y-4">
                    <div>
                      <p className="text-[11px] uppercase tracking-[0.12em] text-[#6E5B4A] mb-2">Species</p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {FLOWER_SPECIES_LIST.map((spKey) => {
                          const meta = FLOWER_CATALOG[spKey];
                          const active = species === spKey;
                          return (
                            <button
                              key={spKey}
                              type="button"
                              onClick={() => handleSelectSpecies(spKey)}
                              className={`p-2.5 border text-left transition-colors cursor-pointer ${
                                active
                                  ? 'border-[#445648] bg-[#E8EFE9]'
                                  : 'border-[#D8D1C6] bg-[#FAF7F2] hover:bg-[#EFEAE0]'
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0 border border-[#232323]/15"
                                  style={{ backgroundColor: meta.varieties[0].petalHex }}
                                  aria-hidden="true"
                                />
                                <span className="text-xs font-medium text-[#232323]">{meta.commonName}</span>
                              </div>
                              <p className="text-[10px] italic text-[#6B645A] mt-0.5 truncate">
                                {meta.botanicalName}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <p className="text-[11px] uppercase tracking-[0.12em] text-[#6E5B4A] mb-2">
                        Natural variety — <span className="normal-case text-[#232323]">{currentVariety.label}</span>
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {currentSpeciesMeta.varieties.map((v) => {
                          const selected = v.id === currentVariety.id;
                          return (
                            <button
                              key={v.id}
                              type="button"
                              onClick={() => setVarietyId(v.id)}
                              className={`inline-flex items-center gap-2 px-3 py-1.5 border text-xs cursor-pointer transition-colors ${
                                selected
                                  ? 'border-[#445648] bg-[#E8EFE9] text-[#232323]'
                                  : 'border-[#D8D1C6] bg-[#FAF7F2] text-[#4A4640] hover:bg-[#EFEAE0]'
                              }`}
                            >
                              <span
                                className="w-3 h-3 rounded-full border border-[#232323]/20"
                                style={{ backgroundColor: v.petalHex }}
                                aria-hidden="true"
                              />
                              <span>{v.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-[#D8D1C6] flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={handleCancelFlow}
                      className="px-3 py-2 text-xs text-[#5E584F] hover:text-[#232323] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleProceedToPlace}
                      className="px-5 py-2.5 bg-[#445648] text-[#F5F1E9] text-sm font-medium hover:bg-[#354539] cursor-pointer"
                    >
                      Position in bed
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Step 6: Optional Dedication Details */}
      <AnimatePresence>
        {step === 'dedicate' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setStep('place')}
            className="fixed inset-0 z-50 bg-[#1B1F1B]/60 flex items-end sm:items-center justify-center p-2 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="dedicate-flower-title"
              className="w-full max-w-lg bg-[#F5F1E9] border border-[#D8D1C6] max-h-[92dvh] overflow-y-auto"
            >
              <div className="px-5 py-4 border-b border-[#D8D1C6] flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.14em] text-[#6E5B4A]">Step 3 of 3</p>
                  <h2 id="dedicate-flower-title" className="font-serif text-2xl leading-tight">
                    Add an optional note
                  </h2>
                  <p className="text-xs text-[#635D54] mt-0.5">
                    {currentVariety.label} {currentSpeciesMeta.commonName}
                    {placementCheck.bedName ? ` · ${placementCheck.bedName}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStep('place')}
                  aria-label="Back to placement"
                  className="p-2 hover:bg-[#E7E0D3] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleConfirmPlant} className="p-5 space-y-4">
                <label className="block space-y-1 text-xs text-[#5E584F]">
                  <span>Your name (optional)</span>
                  <input
                    value={contributorName}
                    onChange={(e) => setContributorName(e.target.value)}
                    disabled={isAnonymous}
                    maxLength={100}
                    placeholder="Leave blank to keep quiet"
                    className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 text-sm disabled:opacity-50"
                  />
                </label>

                <label className="block space-y-1 text-xs text-[#5E584F]">
                  <span>Short dedication heading (optional)</span>
                  <input
                    value={dedication}
                    onChange={(e) => setDedication(e.target.value)}
                    maxLength={180}
                    placeholder={`e.g. For a quiet afternoon (defaults to ${currentVariety.label} ${currentSpeciesMeta.commonName})`}
                    className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 text-sm"
                  />
                </label>

                <label className="block space-y-1 text-xs text-[#5E584F]">
                  <span>Remembrance message (optional)</span>
                  <textarea
                    value={memoryText}
                    onChange={(e) => setMemoryText(e.target.value)}
                    rows={3}
                    maxLength={1600}
                    placeholder="A note kept beneath this flower, read only when someone selects it."
                    className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 text-sm"
                  />
                </label>

                <div className="space-y-2 pt-2 border-t border-[#D8D1C6]">
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isAnonymous}
                      onChange={(e) => setIsAnonymous(e.target.checked)}
                      className="accent-[#445648]"
                    />
                    <span>Plant anonymously</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isPrivate}
                      onChange={(e) => setIsPrivate(e.target.checked)}
                      className="accent-[#445648]"
                    />
                    <span>Keep note private (caretaker only)</span>
                  </label>
                  <label className="flex items-start gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={consentGiven}
                      onChange={(e) => setConsentGiven(e.target.checked)}
                      className="mt-0.5 accent-[#445648]"
                    />
                    <span>
                      I understand this is a digital flower kept in the memorial park and awaits review before appearing to all visitors.
                    </span>
                  </label>
                </div>

                {errorMsg && <p className="text-xs text-[#8C2D19]">{errorMsg}</p>}

                <div className="pt-2 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setStep('place')}
                    className="px-3 py-2 text-xs text-[#5E584F] hover:text-[#232323] cursor-pointer"
                  >
                    Move spot
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2.5 bg-[#445648] text-[#F5F1E9] text-sm font-medium hover:bg-[#354539] disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? 'Planting...' : 'Plant flower'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Candle Remembrance Modals */}
      <CandleSelectModal
        open={candleStep === 'select_candle'}
        varieties={effectiveVarieties}
        selectedType={selectedCandleType}
        onSelectType={setSelectedCandleType}
        onClose={handleCancelCandleFlow}
        onContinue={handleProceedToHolderSelect}
      />

      <CandleDedicateModal
        open={candleStep === 'dedicate'}
        variety={currentCandleVariety}
        holderId={selectedHolderId}
        title={candleTitle}
        message={candleMessage}
        contributorName={candleName}
        isAnonymous={candleAnonymous}
        isPrivate={candlePrivate}
        consentGiven={candleConsent}
        submitting={candleSubmitting}
        errorMsg={candleError}
        onChangeTitle={setCandleTitle}
        onChangeMessage={setCandleMessage}
        onChangeName={setCandleName}
        onChangeAnonymous={setCandleAnonymous}
        onChangePrivate={setCandlePrivate}
        onChangeConsent={setCandleConsent}
        onBack={() => setCandleStep('select_holder')}
        onSubmit={handleSubmitCandle}
      />
    </div>
  );
}
