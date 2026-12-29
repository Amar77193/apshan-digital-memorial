import { useEffect, useId, useRef, useState } from 'react';

export type CatState = 'awake' | 'drowsy' | 'sleeping' | 'waking';

interface CompanionCatMascotProps {
  /** Whether the visitor is actively hovering/focusing/interacting with the mascot */
  active?: boolean;
  /** True when The Memory Companion is actively thinking/searching for an answer */
  isThinking?: boolean;
  /** Enable idle drowsy -> sleeping -> zzz lifecycle (best for the floating trigger) */
  allowSleep?: boolean;
  /** Optional className applied to the outer container */
  className?: string;
}

interface Pose {
  tilt: number; // degrees
  headX: number; // svg px
  headY: number; // svg px
  gazeX: number; // svg px
  gazeY: number; // svg px
}

const REST_POSE: Pose = { tilt: 0, headX: 0, headY: 0, gazeX: 0, gazeY: 0 };

const AWAKE_POSES: Pose[] = [
  { tilt: 0, headX: 0, headY: 0, gazeX: 0, gazeY: 0 },
  { tilt: -6.5, headX: -1.5, headY: -0.6, gazeX: -1.8, gazeY: -0.6 },
  { tilt: 6, headX: 1.5, headY: -0.4, gazeX: 1.8, gazeY: -0.4 },
  { tilt: -2.5, headX: -0.5, headY: -1.4, gazeX: -0.6, gazeY: -2.1 },
  { tilt: 3.2, headX: 0.8, headY: -1.1, gazeX: 1.4, gazeY: -1.5 },
  { tilt: 0, headX: -1, headY: 0.4, gazeX: -2.4, gazeY: 0.3 },
  { tilt: 0, headX: 1, headY: 0.4, gazeX: 2.4, gazeY: 0.3 },
  { tilt: -4.8, headX: -0.8, headY: 0.2, gazeX: 0.8, gazeY: -0.8 },
];

const THINKING_POSES: Pose[] = [
  { tilt: -7, headX: -1.2, headY: -1.4, gazeX: -1.4, gazeY: -2.2 },
  { tilt: 6.5, headX: 1.2, headY: -1.4, gazeX: 1.6, gazeY: -2.0 },
  { tilt: -3.5, headX: 0, headY: -1.8, gazeX: 0.4, gazeY: -2.4 },
];

const DROWSY_POSE: Pose = { tilt: 4.5, headX: 0.8, headY: 2.2, gazeX: 0, gazeY: 1.6 };
const SLEEP_POSE: Pose = { tilt: 7.5, headX: 1.2, headY: 3.2, gazeX: 0, gazeY: 1.2 };

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/**
 * Handcrafted classic cartoon blue-grey tabby cat mascot with organic
 * blinking (normal, slow affectionate blink, double-blink), independent
 * ear twitches, subtle gaze shifts, head tilts, and natural idle sleep (zzz).
 */
export function CompanionCatMascot({
  active = false,
  isThinking = false,
  allowSleep = true,
  className = '',
}: CompanionCatMascotProps) {
  const uid = useId().replace(/:/g, '');
  const [catState, setCatState] = useState<CatState>('awake');
  const [pose, setPose] = useState<Pose>(REST_POSE);
  /** 0 = open, 0.52 = drowsy half-lid, 1 = fully closed */
  const [lidClose, setLidClose] = useState(0);
  const [leftEarFlick, setLeftEarFlick] = useState(false);
  const [rightEarFlick, setRightEarFlick] = useState(false);
  const [whiskerTwitch, setWhiskerTwitch] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const lastPoseIdxRef = useRef(0);
  const catStateRef = useRef<CatState>('awake');
  const prevActiveRef = useRef(active);
  const lastActivityRef = useRef(Date.now());
  const timersRef = useRef<number[]>([]);

  catStateRef.current = catState;

  // Helper to register timeouts cleanly so every effect unmounts with zero leaks
  const schedule = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  };

  const clearAllTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => setReducedMotion(mq.matches);
    apply();
    mq.addEventListener?.('change', apply);
    return () => mq.removeEventListener?.('change', apply);
  }, []);

  // Wake immediately if hovered, focused, or thinking
  useEffect(() => {
    const becameActive = active && !prevActiveRef.current;
    prevActiveRef.current = active;

    if (active || isThinking) {
      lastActivityRef.current = Date.now();
      if (catStateRef.current === 'sleeping' || catStateRef.current === 'drowsy') {
        setCatState('waking');
        setLidClose(0.25);
        setLeftEarFlick(true);
        setRightEarFlick(true);
        setWhiskerTwitch(true);
        setPose({ tilt: -5.5, headX: -0.8, headY: -1.4, gazeX: 0, gazeY: -0.8 });

        schedule(() => {
          setLeftEarFlick(false);
          setRightEarFlick(false);
          setWhiskerTwitch(false);
          setLidClose(0);
        }, 190);
        schedule(() => {
          setLidClose(1);
          schedule(() => {
            setLidClose(0);
            setCatState('awake');
            setPose({ tilt: -2.5, headX: 0, headY: -0.5, gazeX: 0, gazeY: -0.4 });
          }, 145);
        }, 380);
      } else if (becameActive && !reducedMotion) {
        // Gentle friendly perk on hover
        setRightEarFlick(true);
        setPose({ tilt: -5, headX: -1, headY: -1, gazeX: 0, gazeY: -0.8 });
        schedule(() => setRightEarFlick(false), 160);
      }
    }
  }, [active, isThinking, reducedMotion]);

  // Organic randomized life loop (blink, head tilt, gaze, ear twitch, drowsy -> sleep)
  useEffect(() => {
    if (reducedMotion) {
      setCatState('awake');
      setPose(REST_POSE);
      setLidClose(0);
      return;
    }

    let cancelled = false;

    const doBlink = (kind: 'normal' | 'slow' | 'double') => {
      if (cancelled || catStateRef.current === 'sleeping') return;
      const baseClose = catStateRef.current === 'drowsy' ? 0.56 : 0;

      if (kind === 'slow') {
        setLidClose(1);
        schedule(() => {
          if (!cancelled && catStateRef.current !== 'sleeping') setLidClose(baseClose);
        }, randRange(520, 740));
        return;
      }

      setLidClose(1);
      schedule(() => {
        if (cancelled || catStateRef.current === 'sleeping') return;
        setLidClose(baseClose);
        if (kind === 'double') {
          schedule(() => {
            if (cancelled || catStateRef.current === 'sleeping') return;
            setLidClose(1);
            schedule(() => {
              if (!cancelled && catStateRef.current !== 'sleeping') setLidClose(baseClose);
            }, randRange(120, 165));
          }, randRange(130, 210));
        }
      }, randRange(125, 175));
    };

    const blinkLoop = () => {
      if (cancelled) return;
      const delay =
        catStateRef.current === 'drowsy'
          ? randRange(1900, 3200)
          : isThinking
            ? randRange(2200, 4000)
            : randRange(2700, 6200);
      schedule(() => {
        if (cancelled) return;
        if (catStateRef.current === 'awake') {
          const r = Math.random();
          doBlink(r < 0.18 ? 'double' : r < 0.34 ? 'slow' : 'normal');
        } else if (catStateRef.current === 'drowsy') {
          doBlink('slow');
        }
        blinkLoop();
      }, delay);
    };

    const poseLoop = () => {
      if (cancelled) return;
      const delay = isThinking ? randRange(1800, 3100) : randRange(3300, 7200);
      schedule(() => {
        if (cancelled) return;
        if (catStateRef.current === 'awake') {
          const list = isThinking ? THINKING_POSES : AWAKE_POSES;
          let idx = Math.floor(Math.random() * list.length);
          if (idx === lastPoseIdxRef.current) idx = (idx + 1) % list.length;
          lastPoseIdxRef.current = idx;
          setPose(list[idx]);
          // Occasionally twitch whiskers softly when changing pose
          if (Math.random() < 0.32) {
            setWhiskerTwitch(true);
            schedule(() => {
              if (!cancelled) setWhiskerTwitch(false);
            }, 220);
          }
        }
        poseLoop();
      }, delay);
    };

    const earLoop = () => {
      if (cancelled) return;
      const delay =
        catStateRef.current === 'sleeping' ? randRange(7500, 14000) : randRange(4200, 10500);
      schedule(() => {
        if (cancelled) return;
        const left = Math.random() < 0.5;
        const setter = left ? setLeftEarFlick : setRightEarFlick;
        setter(true);
        schedule(() => {
          if (!cancelled) setter(false);
          // Occasional natural double-flick like a real cat hearing a faint sound
          if (Math.random() < 0.35 && catStateRef.current !== 'sleeping') {
            schedule(() => {
              if (cancelled) return;
              setter(true);
              schedule(() => {
                if (!cancelled) setter(false);
              }, 115);
            }, 105);
          }
        }, 135);
        earLoop();
      }, delay);
    };

    const sleepWatch = () => {
      if (cancelled || !allowSleep) return;
      schedule(() => {
        if (cancelled) return;
        const idleMs = Date.now() - lastActivityRef.current;
        if (!active && !isThinking) {
          if (catStateRef.current === 'awake' && idleMs >= 20000) {
            setCatState('drowsy');
            setPose(DROWSY_POSE);
            setLidClose(0.56);
            schedule(() => {
              if (!cancelled && catStateRef.current === 'drowsy' && !active && !isThinking) {
                setCatState('sleeping');
                setPose(SLEEP_POSE);
                setLidClose(1);
              }
            }, randRange(4200, 5600));
          }
        }
        sleepWatch();
      }, 2200);
    };

    blinkLoop();
    poseLoop();
    earLoop();
    sleepWatch();

    return () => {
      cancelled = true;
      clearAllTimers();
    };
  }, [allowSleep, active, isThinking, reducedMotion]);

  const isSleeping = catState === 'sleeping';
  const isDrowsy = catState === 'drowsy';
  const leftClipId = `cat-left-eye-${uid}`;
  const rightClipId = `cat-right-eye-${uid}`;
  const headTransition = isSleeping
    ? 'transform 1100ms cubic-bezier(0.25, 0.9, 0.35, 1)'
    : isDrowsy
      ? 'transform 900ms ease-in-out'
      : 'transform 560ms cubic-bezier(0.22, 1, 0.36, 1)';
  const lidYShift = lidClose * 24; // Travels cleanly from -24px (open) to 0px (fully closed)

  return (
    <div className={`relative w-full h-full select-none pointer-events-none ${className}`}>
      <svg
        viewBox="0 0 120 120"
        className="w-full h-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`cat-bg-${uid}`} cx="50%" cy="42%" r="60%">
            <stop offset="0%" stopColor="#FAF6EE" />
            <stop offset="100%" stopColor="#EFE8DA" />
          </radialGradient>
          <radialGradient id={`cat-fur-${uid}`} cx="45%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#A6BCC8" />
            <stop offset="58%" stopColor="#839BA9" />
            <stop offset="100%" stopColor="#657D8C" />
          </radialGradient>
          <linearGradient id={`cat-ear-in-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#E9C2AE" />
            <stop offset="100%" stopColor="#D69F87" />
          </linearGradient>
          <radialGradient id={`cat-muzzle-${uid}`} cx="50%" cy="40%" r="62%">
            <stop offset="0%" stopColor="#FCF8F0" />
            <stop offset="100%" stopColor="#EDE2CE" />
          </radialGradient>
          <clipPath id={leftClipId}>
            <ellipse cx="44.5" cy="60.5" rx="9.4" ry="10.8" />
          </clipPath>
          <clipPath id={rightClipId}>
            <ellipse cx="75.5" cy="60.5" rx="9.4" ry="10.8" />
          </clipPath>
          <clipPath id={`cat-circle-${uid}`}>
            <circle cx="60" cy="60" r="59.5" />
          </clipPath>
        </defs>

        {/* Warm circular ivory backdrop */}
        <circle cx="60" cy="60" r="60" fill={`url(#cat-bg-${uid})`} />

        {/* Subtle shoulder curve clipped cleanly inside the circular medallion */}
        <g clipPath={`url(#cat-circle-${uid})`}>
          <path
            d="M27 122 C30 104, 43 97, 60 97 C77 97, 90 104, 93 122 Z"
            fill={`url(#cat-fur-${uid})`}
            stroke="#3B2F26"
            strokeWidth="2.1"
          />
          {/* Soft cream chest patch */}
          <path
            d="M46 122 C47 107, 53 102, 60 102 C67 102, 73 107, 74 122 Z"
            fill={`url(#cat-muzzle-${uid})`}
          />
        </g>

        {/* Articulated Head Group (gentle breathing + natural tilts + drowsy droop) */}
        <g
          className={isSleeping ? 'companion-cat-breathe-sleep' : 'companion-cat-breathe'}
          style={{
            transformOrigin: '60px 96px',
            transform: `translate(${pose.headX}px, ${pose.headY}px) rotate(${pose.tilt}deg)`,
            transition: headTransition,
          }}
        >
          {/* Left Ear (independent twitch pivot) */}
          <g
            style={{
              transformOrigin: '34px 44px',
              transform: leftEarFlick ? 'rotate(-11deg) scaleY(0.95)' : 'rotate(0deg)',
              transition: 'transform 110ms cubic-bezier(0.3, 1.4, 0.5, 1)',
            }}
          >
            <path
              d="M22 49 C18 33, 21 17, 29 15 C37 14, 47 26, 48 36 Z"
              fill={`url(#cat-fur-${uid})`}
              stroke="#3B2F26"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path
              d="M26 44 C24 33, 26 23, 30 22 C35 21, 41 29, 43 37 Z"
              fill={`url(#cat-ear-in-${uid})`}
            />
            <path
              d="M28 40 C30 37, 33 36, 36 37"
              fill="none"
              stroke="#7A5A49"
              strokeWidth="1.4"
              strokeLinecap="round"
              opacity="0.45"
            />
          </g>

          {/* Right Ear (independent twitch pivot) */}
          <g
            style={{
              transformOrigin: '86px 44px',
              transform: rightEarFlick ? 'rotate(11deg) scaleY(0.95)' : 'rotate(0deg)',
              transition: 'transform 110ms cubic-bezier(0.3, 1.4, 0.5, 1)',
            }}
          >
            <path
              d="M98 49 C102 33, 99 17, 91 15 C83 14, 73 26, 72 36 Z"
              fill={`url(#cat-fur-${uid})`}
              stroke="#3B2F26"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path
              d="M94 44 C96 33, 94 23, 90 22 C85 21, 79 29, 77 37 Z"
              fill={`url(#cat-ear-in-${uid})`}
            />
            <path
              d="M92 40 C90 37, 87 36, 84 37"
              fill="none"
              stroke="#7A5A49"
              strokeWidth="1.4"
              strokeLinecap="round"
              opacity="0.45"
            />
          </g>

          {/* Classic rounded tabby head silhouette with soft cheek tufts */}
          <path
            d="M28 48 C34 31, 47 26, 60 26 C73 26, 86 31, 92 48 C96 54, 102 58, 100 66 C98 69, 95 69, 92 69 C96 73, 95 79, 90 81 C86 92, 74 98, 60 98 C46 98, 34 92, 30 81 C25 79, 24 73, 28 69 C25 69, 22 69, 20 66 C18 58, 24 54, 28 48 Z"
            fill={`url(#cat-fur-${uid})`}
            stroke="#3B2F26"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />

          {/* Soft forehead tabby tuft & subtle vintage stripes */}
          <path
            d="M52 27 C55 31, 57 36, 56 41 M60 26 C60 32, 60 37, 60 42 M68 27 C65 31, 63 36, 64 41"
            fill="none"
            stroke="#516877"
            strokeWidth="2.4"
            strokeLinecap="round"
            opacity="0.55"
          />
          <path
            d="M50 28 C53 22, 60 20, 62 25 C65 22, 71 23, 70 29"
            fill="#8EA6B4"
            stroke="#3B2F26"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Classic light cream eye masks & muzzle */}
          <path
            d="M32 62 C32 49, 41 43, 50 47 C55 49, 58 55, 60 58 C62 55, 65 49, 70 47 C79 43, 88 49, 88 62 C91 71, 88 83, 79 89 C73 93, 66 95, 60 95 C54 95, 47 93, 41 89 C32 83, 29 71, 32 62 Z"
            fill={`url(#cat-muzzle-${uid})`}
          />

          {/* Subtle nose bridge fur mark */}
          <path
            d="M55 55 C57 52, 63 52, 65 55 L63 66 L57 66 Z"
            fill="#8DA5B3"
            opacity="0.45"
          />

          {/* Soft rosy cheeks (subtle warmth) */}
          <ellipse cx="36" cy="76" rx="5.5" ry="3.1" fill="#E6B6A2" opacity={isSleeping ? 0.55 : 0.34} />
          <ellipse cx="84" cy="76" rx="5.5" ry="3.1" fill="#E6B6A2" opacity={isSleeping ? 0.55 : 0.34} />

          {/* Expressive Eyebrows */}
          <path
            d={
              isSleeping
                ? 'M37 49 Q44 48 51 50'
                : isThinking
                  ? 'M36 47 Q43 43 51 47'
                  : 'M36 48 Q44 43 52 47'
            }
            fill="none"
            stroke="#3B2F26"
            strokeWidth="2.1"
            strokeLinecap="round"
            style={{
              transform: isDrowsy ? 'translateY(1.8px)' : 'translateY(0px)',
              transition: 'transform 450ms ease, d 300ms ease',
            }}
          />
          <path
            d={
              isSleeping
                ? 'M83 49 Q76 48 69 50'
                : isThinking
                  ? 'M84 46 Q77 41 69 46'
                  : 'M84 48 Q76 43 68 47'
            }
            fill="none"
            stroke="#3B2F26"
            strokeWidth="2.1"
            strokeLinecap="round"
            style={{
              transform: isDrowsy ? 'translateY(1.8px)' : 'translateY(0px)',
              transition: 'transform 450ms ease, d 300ms ease',
            }}
          />

          {/* EYES: Awake/Drowsy clipped eye wells vs Sleeping peaceful curved lids */}
          {!isSleeping ? (
            <>
              {/* Left Eye */}
              <g clipPath={`url(#${leftClipId})`}>
                <ellipse cx="44.5" cy="60.5" rx="9.4" ry="10.8" fill="#FFFFFF" />
                <g
                  style={{
                    transform: `translate(${pose.gazeX}px, ${pose.gazeY}px)`,
                    transition: 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  <ellipse cx="45.2" cy="61.2" rx="5.6" ry="6.7" fill="#8C8941" stroke="#3B2F26" strokeWidth="1.2" />
                  <ellipse cx="45.4" cy="61.4" rx="3.1" ry="4.1" fill="#2A221C" />
                  <circle cx="43.3" cy="58.2" r="2.0" fill="#FFFFFF" />
                  <circle cx="47.2" cy="63.7" r="0.95" fill="#FFFFFF" opacity="0.85" />
                </g>
                {/* Upper eyelid that closes smoothly for blinks & drowsy droop */}
                <rect
                  x="33"
                  y="48"
                  width="23"
                  height="25"
                  rx="8"
                  fill="#F7F1E4"
                  style={{
                    transform: `translateY(${lidYShift - 24}px)`,
                    transition: 'transform 115ms ease-in-out',
                  }}
                />
                <path
                  d="M34 73 Q44.5 76 55 73"
                  fill="none"
                  stroke="#3B2F26"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  style={{
                    transform: `translateY(${lidYShift - 24}px)`,
                    transition: 'transform 115ms ease-in-out',
                    opacity: lidClose > 0.12 ? 1 : 0,
                  }}
                />
              </g>
              <ellipse
                cx="44.5"
                cy="60.5"
                rx="9.4"
                ry="10.8"
                fill="none"
                stroke="#3B2F26"
                strokeWidth="2"
              />

              {/* Right Eye */}
              <g clipPath={`url(#${rightClipId})`}>
                <ellipse cx="75.5" cy="60.5" rx="9.4" ry="10.8" fill="#FFFFFF" />
                <g
                  style={{
                    transform: `translate(${pose.gazeX}px, ${pose.gazeY}px)`,
                    transition: 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  <ellipse cx="74.8" cy="61.2" rx="5.6" ry="6.7" fill="#8C8941" stroke="#3B2F26" strokeWidth="1.2" />
                  <ellipse cx="74.6" cy="61.4" rx="3.1" ry="4.1" fill="#2A221C" />
                  <circle cx="72.8" cy="58.2" r="2.0" fill="#FFFFFF" />
                  <circle cx="76.7" cy="63.7" r="0.95" fill="#FFFFFF" opacity="0.85" />
                </g>
                <rect
                  x="64"
                  y="48"
                  width="23"
                  height="25"
                  rx="8"
                  fill="#F7F1E4"
                  style={{
                    transform: `translateY(${lidYShift - 24}px)`,
                    transition: 'transform 115ms ease-in-out',
                  }}
                />
                <path
                  d="M65 73 Q75.5 76 86 73"
                  fill="none"
                  stroke="#3B2F26"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  style={{
                    transform: `translateY(${lidYShift - 24}px)`,
                    transition: 'transform 115ms ease-in-out',
                    opacity: lidClose > 0.12 ? 1 : 0,
                  }}
                />
              </g>
              <ellipse
                cx="75.5"
                cy="60.5"
                rx="9.4"
                ry="10.8"
                fill="none"
                stroke="#3B2F26"
                strokeWidth="2"
              />
            </>
          ) : (
            /* Peaceful sleeping closed curved eyes */
            <>
              <path
                d="M36 62 C39 67.5, 49.5 67.5, 53 62"
                fill="none"
                stroke="#3B2F26"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <path
                d="M67 62 C70.5 67.5, 81 67.5, 84 62"
                fill="none"
                stroke="#3B2F26"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              {/* Tiny soft eyelash flicks */}
              <path
                d="M36 62 L33.5 63.8 M84 62 L86.5 63.8"
                fill="none"
                stroke="#3B2F26"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </>
          )}

          {/* Classic triangular nose */}
          <path
            d="M54.8 70.2 C54.8 68.4, 65.2 68.4, 65.2 70.2 C65.2 72.3, 61.8 74.8, 60 75.3 C58.2 74.8, 54.8 72.3, 54.8 70.2 Z"
            fill="#4B3B31"
            stroke="#3B2F26"
            strokeWidth="1.4"
          />
          <ellipse cx="58.2" cy="70.1" rx="2.1" ry="0.9" fill="#9A887B" opacity="0.7" />

          {/* Gentle warm smiling mouth */}
          <path
            d={
              isSleeping
                ? 'M60 75.3 L60 78.6 M52.5 80.2 C55 83.2, 58.6 82.8, 60 78.6 C61.4 82.8, 65 83.2, 67.5 80.2'
                : 'M60 75.3 L60 78.4 M48.5 79.4 C52.2 84.2, 58 83.5, 60 78.4 C62 83.5, 67.8 84.2, 71.5 79.4'
            }
            fill="none"
            stroke="#3B2F26"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Tiny freckle dots on muzzle */}
          <g fill="#6E5A4C" opacity="0.65">
            <circle cx="49" cy="74.5" r="0.95" />
            <circle cx="45.5" cy="77.2" r="0.95" />
            <circle cx="71" cy="74.5" r="0.95" />
            <circle cx="74.5" cy="77.2" r="0.95" />
          </g>

          {/* Left Whiskers (subtle live micro-twitch) */}
          <g
            style={{
              transformOrigin: '43px 76px',
              transform: whiskerTwitch ? 'rotate(-3.5deg)' : 'rotate(0deg)',
              transition: 'transform 160ms ease-out',
            }}
          >
            <path d="M41 74.5 Q24 72 10 74" fill="none" stroke="#3B2F26" strokeWidth="1.2" strokeLinecap="round" opacity="0.82" />
            <path d="M41 77.2 Q23 78.2 8 82.5" fill="none" stroke="#3B2F26" strokeWidth="1.2" strokeLinecap="round" opacity="0.82" />
            <path d="M43 80 Q28 84 14 90.5" fill="none" stroke="#3B2F26" strokeWidth="1.15" strokeLinecap="round" opacity="0.72" />
          </g>

          {/* Right Whiskers */}
          <g
            style={{
              transformOrigin: '77px 76px',
              transform: whiskerTwitch ? 'rotate(3.5deg)' : 'rotate(0deg)',
              transition: 'transform 160ms ease-out',
            }}
          >
            <path d="M79 74.5 Q96 72 110 74" fill="none" stroke="#3B2F26" strokeWidth="1.2" strokeLinecap="round" opacity="0.82" />
            <path d="M79 77.2 Q97 78.2 112 82.5" fill="none" stroke="#3B2F26" strokeWidth="1.2" strokeLinecap="round" opacity="0.82" />
            <path d="M77 80 Q92 84 106 90.5" fill="none" stroke="#3B2F26" strokeWidth="1.15" strokeLinecap="round" opacity="0.72" />
          </g>
        </g>
      </svg>

      {/* Delicate floating editorial "z z Z" while genuinely asleep */}
      {isSleeping && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-2 right-0 sm:-top-3 sm:-right-1 w-10 h-12 overflow-visible"
        >
          <span className="companion-sleep-z companion-sleep-z-1 font-serif italic font-semibold text-[11px] sm:text-[13px] text-[#6E5A4C]">
            z
          </span>
          <span className="companion-sleep-z companion-sleep-z-2 font-serif italic font-semibold text-[13px] sm:text-[16px] text-[#6E5A4C]">
            z
          </span>
          <span className="companion-sleep-z companion-sleep-z-3 font-serif italic font-semibold text-[15px] sm:text-[19px] text-[#56453A]">
            Z
          </span>
        </div>
      )}
    </div>
  );
}
