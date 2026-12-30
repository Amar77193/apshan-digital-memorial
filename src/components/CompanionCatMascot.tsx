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
  { tilt: -5.5, headX: -1.1, headY: -0.4, gazeX: -1.6, gazeY: -0.5 },
  { tilt: 5.2, headX: 1.1, headY: -0.3, gazeX: 1.6, gazeY: -0.4 },
  { tilt: -2.2, headX: -0.4, headY: -0.9, gazeX: -0.5, gazeY: -1.6 },
  { tilt: 2.8, headX: 0.6, headY: -0.8, gazeX: 1.2, gazeY: -1.2 },
  { tilt: 0, headX: -0.8, headY: 0.3, gazeX: -2.0, gazeY: 0.2 },
  { tilt: 0, headX: 0.8, headY: 0.3, gazeX: 2.0, gazeY: 0.2 },
  { tilt: -4.2, headX: -0.7, headY: 0.2, gazeX: 0.7, gazeY: -0.6 },
];

const THINKING_POSES: Pose[] = [
  { tilt: -6.2, headX: -1.0, headY: -1.0, gazeX: -1.2, gazeY: -1.7 },
  { tilt: 5.8, headX: 1.0, headY: -1.0, gazeX: 1.3, gazeY: -1.6 },
  { tilt: -3.0, headX: 0, headY: -1.2, gazeX: 0.3, gazeY: -1.8 },
];

const DROWSY_POSE: Pose = { tilt: 3.8, headX: 0.6, headY: 1.8, gazeX: 0, gazeY: 1.4 };
const SLEEP_POSE: Pose = { tilt: 6.2, headX: 1.0, headY: 2.8, gazeX: 0, gazeY: 1.0 };

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/**
 * Handcrafted storybook blue-grey tabby kitten mascot with plump feline
 * proportions, layered fur markings, glossy eyebrow-free kitty eyes, tiny
 * front paws resting on the medallion rim, gentle hover paw wave and purr
 * wiggle, organic blinking, ear flicks, gaze shifts, and idle sleep (zzz).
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
  const [isWaving, setIsWaving] = useState(false);
  const [isPurring, setIsPurring] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const lastPoseIdxRef = useRef(0);
  const catStateRef = useRef<CatState>('awake');
  const prevActiveRef = useRef(false);
  const lastActivityRef = useRef(Date.now());
  const timersRef = useRef<number[]>([]);
  const greetTimersRef = useRef<number[]>([]);

  catStateRef.current = catState;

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

  const clearGreetTimers = () => {
    greetTimersRef.current.forEach((id) => window.clearTimeout(id));
    greetTimersRef.current = [];
  };

  const triggerGreeting = (delayMs = 0) => {
    clearGreetTimers();
    const start = () => {
      setIsWaving(true);
      setIsPurring(true);
      setWhiskerTwitch(true);
      const t1 = window.setTimeout(() => setWhiskerTwitch(false), 260);
      const t2 = window.setTimeout(() => setIsWaving(false), 1850);
      const t3 = window.setTimeout(() => setIsPurring(false), 2100);
      greetTimersRef.current.push(t1, t2, t3);
    };
    if (delayMs > 0) {
      const t0 = window.setTimeout(start, delayMs);
      greetTimersRef.current.push(t0);
    } else {
      start();
    }
  };

  useEffect(() => {
    return () => {
      clearGreetTimers();
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => setReducedMotion(mq.matches);
    apply();
    mq.addEventListener?.('change', apply);
    return () => mq.removeEventListener?.('change', apply);
  }, []);

  // Wake smoothly and greet with a gentle paw wave & purr wiggle when hovered/focused
  useEffect(() => {
    const becameActive = active && !prevActiveRef.current;
    prevActiveRef.current = active;

    if (reducedMotion) {
      setIsWaving(false);
      setIsPurring(false);
      return;
    }

    if (active || isThinking) {
      lastActivityRef.current = Date.now();
      if (catStateRef.current === 'sleeping' || catStateRef.current === 'drowsy') {
        setCatState('waking');
        setLidClose(0.28);
        setLeftEarFlick(true);
        setRightEarFlick(true);
        setWhiskerTwitch(true);
        setPose({ tilt: -4.8, headX: -0.6, headY: -1.0, gazeX: 0, gazeY: -0.6 });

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
            setPose({ tilt: -2.5, headX: 0, headY: -0.4, gazeX: 0, gazeY: -0.3 });
            if (active) triggerGreeting(60);
          }, 145);
        }, 380);
      } else if (becameActive) {
        setRightEarFlick(true);
        setPose({ tilt: -4.5, headX: -0.7, headY: -0.7, gazeX: 0, gazeY: -0.5 });
        schedule(() => setRightEarFlick(false), 165);
        if (!isThinking) {
          triggerGreeting(allowSleep ? 0 : 280);
        }
      }
    } else {
      // Smoothly lower the paw & quiet the purr wiggle after pointer leaves
      clearGreetTimers();
      setIsWaving(false);
      setIsPurring(false);
    }
  }, [active, isThinking, allowSleep, reducedMotion]);

  // Organic randomized life loop (blink, head tilt, gaze, ear twitch, drowsy -> sleep)
  useEffect(() => {
    if (reducedMotion) {
      setCatState('awake');
      setPose(REST_POSE);
      setLidClose(0);
      setIsWaving(false);
      setIsPurring(false);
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
        }, randRange(500, 720));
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
            ? randRange(2200, 3900)
            : randRange(2800, 6200);
      schedule(() => {
        if (cancelled) return;
        if (catStateRef.current === 'awake') {
          const r = Math.random();
          doBlink(r < 0.18 ? 'double' : r < 0.36 ? 'slow' : 'normal');
        } else if (catStateRef.current === 'drowsy') {
          doBlink('slow');
        }
        blinkLoop();
      }, delay);
    };

    const poseLoop = () => {
      if (cancelled) return;
      const delay = isThinking ? randRange(1800, 3000) : randRange(3400, 7200);
      schedule(() => {
        if (cancelled) return;
        if (catStateRef.current === 'awake') {
          const list = isThinking ? THINKING_POSES : AWAKE_POSES;
          let idx = Math.floor(Math.random() * list.length);
          if (idx === lastPoseIdxRef.current) idx = (idx + 1) % list.length;
          lastPoseIdxRef.current = idx;
          setPose(list[idx]);
          if (Math.random() < 0.34) {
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
        catStateRef.current === 'sleeping' ? randRange(7500, 14000) : randRange(4200, 10200);
      schedule(() => {
        if (cancelled) return;
        const left = Math.random() < 0.5;
        const setter = left ? setLeftEarFlick : setRightEarFlick;
        setter(true);
        schedule(() => {
          if (!cancelled) setter(false);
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
  const showWave = isWaving && !isSleeping && !reducedMotion;
  const showPurr = isPurring && !isSleeping && !reducedMotion;

  const circleClipId = `cat-circle-${uid}`;
  const leftEyeClipId = `cat-eye-l-${uid}`;
  const rightEyeClipId = `cat-eye-r-${uid}`;
  const headClipId = `cat-head-clip-${uid}`;

  const headTransition = isSleeping
    ? 'transform 1100ms cubic-bezier(0.25, 0.9, 0.35, 1)'
    : isDrowsy
      ? 'transform 900ms ease-in-out'
      : 'transform 560ms cubic-bezier(0.22, 1, 0.36, 1)';

  // Contoured upper eyelid travel from fully open (-20px) to closed (0px)
  const lidYShift = (lidClose - 1) * 21;

  // Almond-rounded feline eye paths (wider, gently tilted outer corners — no human ovals)
  const leftEyePath =
    'M30.5 60.5 C32.2 52.8, 39.2 49.4, 46.2 51.8 C51.2 53.5, 53.6 58.0, 52.2 63.0 C50.6 67.6, 43.8 69.5, 37.2 67.6 C32.6 66.2, 29.8 63.6, 30.5 60.5 Z';
  const rightEyePath =
    'M89.5 60.5 C87.8 52.8, 80.8 49.4, 73.8 51.8 C68.8 53.5, 66.4 58.0, 67.8 63.0 C69.4 67.6, 76.2 69.5, 82.8 67.6 C87.4 66.2, 90.2 63.6, 89.5 60.5 Z';

  // Head silhouette (plump wider-than-tall kitten face with fluffy side cheek tufts)
  const headPath =
    'M25 46 C31 32.5, 45 27.5, 60 27.5 C75 27.5, 89 32.5, 95 46 C100.5 52.5, 105.5 57.5, 103.5 64 C102.2 66.6, 98.8 67.4, 96.4 67.4 C100.8 70.6, 101.2 76.2, 95.8 79.4 C92.8 81.2, 89.6 81.6, 87.2 81.2 C82.4 89.6, 71.8 94.2, 60 94.2 C48.2 94.2, 37.6 89.6, 32.8 81.2 C30.4 81.6, 27.2 81.2, 24.2 79.4 C18.8 76.2, 19.2 70.6, 23.6 67.4 C21.2 67.4, 17.8 66.6, 16.5 64 C14.5 57.5, 19.5 52.5, 25 46 Z';

  // Slightly larger kitten pupil when curious/active/thinking
  const pupilScale = active || isThinking ? 1.1 : 1;

  return (
    <div className={`relative w-full h-full select-none pointer-events-none ${className}`}>
      <svg
        viewBox="0 0 120 120"
        className="w-full h-full overflow-hidden rounded-full"
        aria-hidden="true"
      >
        <defs>
          {/* Warm archival ivory medallion backdrop */}
          <radialGradient id={`cat-bg-${uid}`} cx="50%" cy="38%" r="64%">
            <stop offset="0%" stopColor="#FDFBF6" />
            <stop offset="68%" stopColor="#F4EEE1" />
            <stop offset="100%" stopColor="#E6DEC9" />
          </radialGradient>

          {/* Soft blue-grey tabby fur with gentle storybook volume */}
          <radialGradient id={`cat-fur-${uid}`} cx="44%" cy="30%" r="72%">
            <stop offset="0%" stopColor="#B8CCD7" />
            <stop offset="48%" stopColor="#8AA3B2" />
            <stop offset="86%" stopColor="#6B8393" />
            <stop offset="100%" stopColor="#586F7E" />
          </radialGradient>

          {/* Secondary coat shade for paws and lower flanks */}
          <linearGradient id={`cat-fur-limb-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#94ABB9" />
            <stop offset="65%" stopColor="#758D9D" />
            <stop offset="100%" stopColor="#5D7483" />
          </linearGradient>

          {/* Warm peach inner ear */}
          <linearGradient id={`cat-ear-in-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#EFCAB7" />
            <stop offset="55%" stopColor="#E3AC94" />
            <stop offset="100%" stopColor="#CD8E74" />
          </linearGradient>

          {/* Creamy muzzle, chest ruff, and paw toes */}
          <radialGradient id={`cat-cream-${uid}`} cx="50%" cy="35%" r="68%">
            <stop offset="0%" stopColor="#FFFCF7" />
            <stop offset="66%" stopColor="#F5EEE1" />
            <stop offset="100%" stopColor="#E6DAC5" />
          </radialGradient>

          {/* Glossy layered olive-amber cat iris */}
          <radialGradient id={`cat-iris-${uid}`} cx="48%" cy="40%" r="58%">
            <stop offset="0%" stopColor="#BDB860" />
            <stop offset="52%" stopColor="#888439" />
            <stop offset="88%" stopColor="#5C5824" />
            <stop offset="100%" stopColor="#3F3C17" />
          </radialGradient>

          {/* Warm rosy-espresso kitten nose */}
          <radialGradient id={`cat-nose-${uid}`} cx="42%" cy="30%" r="68%">
            <stop offset="0%" stopColor="#9E7668" />
            <stop offset="55%" stopColor="#715045" />
            <stop offset="100%" stopColor="#4A342C" />
          </radialGradient>

          {/* Soft pink toe bean pad */}
          <radialGradient id={`cat-pad-${uid}`} cx="45%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#F4C7BA" />
            <stop offset="100%" stopColor="#D78E7C" />
          </radialGradient>

          <clipPath id={circleClipId}>
            <circle cx="60" cy="60" r="59.5" />
          </clipPath>
          <clipPath id={headClipId}>
            <path d={headPath} />
          </clipPath>
          <clipPath id={leftEyeClipId}>
            <path d={leftEyePath} />
          </clipPath>
          <clipPath id={rightEyeClipId}>
            <path d={rightEyePath} />
          </clipPath>
        </defs>

        {/* Warm circular ivory backdrop */}
        <circle cx="60" cy="60" r="60" fill={`url(#cat-bg-${uid})`} />

        {/* Subtle medallion inner hairline rim for storybook warmth */}
        <circle
          cx="60"
          cy="60"
          r="56.5"
          fill="none"
          stroke="#C9BDAA"
          strokeWidth="0.9"
          opacity="0.45"
        />

        {/* Everything inside the medallion stays crisp and balanced at every icon size */}
        <g clipPath={`url(#${circleClipId})`}>
          {/* Cozy seated kitten lower flanks & fluffy cream chest ruff (zero human shoulders/neck) */}
          <g className={showPurr ? 'companion-cat-purr-soft' : undefined}>
            <path
              d="M27 123 C28 97, 36 86, 48 84 L72 84 C84 86, 92 97, 93 123 Z"
              fill={`url(#cat-fur-limb-${uid})`}
              stroke="#3B2F26"
              strokeWidth="2.0"
              strokeLinejoin="round"
            />
            {/* Soft side tabby flank bars */}
            <path
              d="M31.5 99 C35 98, 38.5 98.5, 41 100.5 M88.5 99 C85 98, 81.5 98.5, 79 100.5"
              fill="none"
              stroke="#465C6B"
              strokeWidth="2.0"
              strokeLinecap="round"
              opacity="0.52"
            />
            {/* Fluffy scalloped cream chest bib */}
            <path
              d="M39 87 C41 94, 42.5 99, 44.5 103 C47.5 101, 50.5 104.5, 53 108 C56 105.5, 58.2 108.5, 60 111.5 C61.8 108.5, 64 105.5, 67 108 C69.5 104.5, 72.5 101, 75.5 103 C77.5 99, 79 94, 81 87 Z"
              fill={`url(#cat-cream-${uid})`}
              stroke="#3B2F26"
              strokeWidth="1.5"
              strokeLinejoin="round"
              opacity="0.96"
            />
            {/* Soft lower cream tummy glow below ruff */}
            <ellipse cx="60" cy="116" rx="18" ry="11" fill={`url(#cat-cream-${uid})`} opacity="0.88" />
            {/* Delicate ruff fur wisps */}
            <path
              d="M52 96 C53.5 99, 55.5 101, 57 102 M68 96 C66.5 99, 64.5 101, 63 102"
              fill="none"
              stroke="#A5957F"
              strokeWidth="1.05"
              strokeLinecap="round"
              opacity="0.45"
            />
          </g>

          {/* Soft ambient shadow under the plump chin */}
          <ellipse cx="60" cy="91.5" rx="22" ry="6.2" fill="#3B2F26" opacity="0.16" />

          {/* Articulated Head Group: breathing + natural tilts + gentle purr wiggle */}
          <g className={isSleeping ? 'companion-cat-breathe-sleep' : 'companion-cat-breathe'} style={{ transformOrigin: '60px 92px' }}>
            <g className={showPurr ? 'companion-cat-purr' : undefined} style={{ transformOrigin: '60px 76px' }}>
              <g
                style={{
                  transformOrigin: '60px 90px',
                  transform: `translate(${pose.headX}px, ${pose.headY}px) rotate(${pose.tilt}deg)`,
                  transition: headTransition,
                }}
              >
                {/* Left Ear (triangular-rounded kitten ear with independent flick pivot) */}
                <g
                  style={{
                    transformOrigin: '34px 41px',
                    transform: leftEarFlick ? 'rotate(-11deg) scaleY(0.94)' : 'rotate(0deg)',
                    transition: 'transform 115ms cubic-bezier(0.3, 1.4, 0.5, 1)',
                  }}
                >
                  <path
                    d="M21.5 47.5 C16.8 34.5, 16.2 19.5, 21.8 16.2 C27.2 13.0, 39.2 21.5, 47.2 33.5 Z"
                    fill={`url(#cat-fur-${uid})`}
                    stroke="#3B2F26"
                    strokeWidth="2.1"
                    strokeLinejoin="round"
                  />
                  {/* Subtle darker tabby rim near ear tip */}
                  <path
                    d="M19.5 28 C18.8 21.5, 20.4 17.5, 23 17.2 C26.2 16.8, 30.8 19.8, 34.5 24"
                    fill="none"
                    stroke="#465C6B"
                    strokeWidth="2.0"
                    strokeLinecap="round"
                    opacity="0.48"
                  />
                  {/* Warm peach inner ear */}
                  <path
                    d="M25.0 43.2 C20.8 33.4, 20.6 22.8, 24.4 20.5 C28.6 18.0, 38.2 24.8, 43.2 35.0 Z"
                    fill={`url(#cat-ear-in-${uid})`}
                  />
                  {/* Soft inner ear shadow fold */}
                  <path
                    d="M24.8 37.8 C26.6 32.0, 30.8 29.8, 36.2 31.8"
                    fill="none"
                    stroke="#8F5E49"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                    opacity="0.38"
                  />
                  {/* Delicate feathery cream ear-furnishing tufts */}
                  <path
                    d="M26.5 43.2 C29.2 40.4, 31.8 39.2, 34.4 39.0 C31.8 37.2, 31.2 35.2, 32.2 34.0 C34.8 35.8, 37.4 37.6, 39.6 39.6"
                    fill={`url(#cat-cream-${uid})`}
                    stroke="#867565"
                    strokeWidth="0.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>

                {/* Right Ear (mirror with independent flick pivot) */}
                <g
                  style={{
                    transformOrigin: '86px 41px',
                    transform: rightEarFlick ? 'rotate(11deg) scaleY(0.94)' : 'rotate(0deg)',
                    transition: 'transform 115ms cubic-bezier(0.3, 1.4, 0.5, 1)',
                  }}
                >
                  <path
                    d="M98.5 47.5 C103.2 34.5, 103.8 19.5, 98.2 16.2 C92.8 13.0, 80.8 21.5, 72.8 33.5 Z"
                    fill={`url(#cat-fur-${uid})`}
                    stroke="#3B2F26"
                    strokeWidth="2.1"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M100.5 28 C101.2 21.5, 99.6 17.5, 97 17.2 C93.8 16.8, 89.2 19.8, 85.5 24"
                    fill="none"
                    stroke="#465C6B"
                    strokeWidth="2.0"
                    strokeLinecap="round"
                    opacity="0.48"
                  />
                  <path
                    d="M95.0 43.2 C99.2 33.4, 99.4 22.8, 95.6 20.5 C91.4 18.0, 81.8 24.8, 76.8 35.0 Z"
                    fill={`url(#cat-ear-in-${uid})`}
                  />
                  <path
                    d="M95.2 37.8 C93.4 32.0, 89.2 29.8, 83.8 31.8"
                    fill="none"
                    stroke="#8F5E49"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                    opacity="0.38"
                  />
                  <path
                    d="M93.5 43.2 C90.8 40.4, 88.2 39.2, 85.6 39.0 C88.2 37.2, 88.8 35.2, 87.8 34.0 C85.2 35.8, 82.6 37.6, 80.4 39.6"
                    fill={`url(#cat-cream-${uid})`}
                    stroke="#867565"
                    strokeWidth="0.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>

                {/* Plump Feline Head Base */}
                <path d={headPath} fill={`url(#cat-fur-${uid})`} />

                {/* Clipped interior fur shading, tabby markings, and cream kitten mask */}
                <g clipPath={`url(#${headClipId})`}>
                  {/* Soft crown highlight */}
                  <ellipse cx="60" cy="36" rx="26" ry="12" fill="#DCE7EE" opacity="0.26" />

                  {/* Subtle cooler shadow along lower plump cheeks */}
                  <ellipse cx="60" cy="91" rx="34" ry="13" fill="#465C6B" opacity="0.18" />

                  {/* Soft creamy lower cheeks, muzzle, and chin mask */}
                  <path
                    d="M18 66 C26 60, 35 64, 44 66 C51 67, 56 62, 60 62 C64 62, 69 67, 76 66 C85 64, 94 60, 102 66 C100 84, 84 96, 60 96 C36 96, 20 84, 18 66 Z"
                    fill={`url(#cat-cream-${uid})`}
                  />

                  {/* Fluffy cream inner cheek blends hugging around eye corners */}
                  <ellipse cx="42" cy="60.5" rx="14.5" ry="11.5" fill="#F0E8D9" opacity="0.48" />
                  <ellipse cx="78" cy="60.5" rx="14.5" ry="11.5" fill="#F0E8D9" opacity="0.48" />

                  {/* Classic Tabby Forehead "M" Markings (replaces human eyebrows) */}
                  <g fill="none" stroke="#465C6B" strokeLinecap="round" strokeLinejoin="round" opacity="0.72">
                    {/* Center prong */}
                    <path d="M60 28.5 C60 33.5, 60 39, 60 44" strokeWidth="2.7" />
                    {/* Left M wing */}
                    <path d="M51 31.5 C52.8 36.2, 54.4 40.5, 55.2 44.5" strokeWidth="2.5" />
                    <path d="M40.5 36.5 C44.5 38.5, 48.2 41.8, 51.8 46.5" strokeWidth="2.2" />
                    {/* Right M wing */}
                    <path d="M69 31.5 C67.2 36.2, 65.6 40.5, 64.8 44.5" strokeWidth="2.5" />
                    <path d="M79.5 36.5 C75.5 38.5, 71.8 41.8, 68.2 46.5" strokeWidth="2.2" />
                  </g>

                  {/* Soft tabby crown ticks */}
                  <path
                    d="M45 31 C45.8 32.8, 46.6 34.4, 47.4 35.6 M75 31 C74.2 32.8, 73.4 34.4, 72.6 35.6"
                    fill="none"
                    stroke="#465C6B"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    opacity="0.45"
                  />

                  {/* Cheek & temple tabby stripes (classic storybook cat detail) */}
                  <g fill="none" stroke="#465C6B" strokeLinecap="round" opacity="0.62">
                    <path d="M21 57 C24.5 56.5, 27.5 57.2, 29.8 58.6" strokeWidth="2.2" />
                    <path d="M21.5 64.5 C25.2 63.6, 28.5 64, 30.8 65.2" strokeWidth="1.9" />
                    <path d="M99 57 C95.5 56.5, 92.5 57.2, 90.2 58.6" strokeWidth="2.2" />
                    <path d="M98.5 64.5 C94.8 63.6, 91.5 64, 89.2 65.2" strokeWidth="1.9" />
                  </g>

                  {/* Soft blue-grey nose bridge fur taper */}
                  <path
                    d="M52 54 C54.8 47.5, 65.2 47.5, 68 54 L65 68.5 L55 68.5 Z"
                    fill="#95ACBA"
                    opacity="0.34"
                  />
                  {/* Subtle cream highlight down center of nose bridge */}
                  <path
                    d="M60 52 L60 66.5"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    opacity="0.28"
                  />

                  {/* Delicate cheek fur texture ticks */}
                  <path
                    d="M27.5 72.5 C29.5 74, 31.5 75, 33.5 75.5 M92.5 72.5 C90.5 74, 88.5 75, 86.5 75.5"
                    fill="none"
                    stroke="#6F8694"
                    strokeWidth="1.1"
                    strokeLinecap="round"
                    opacity="0.38"
                  />
                </g>

                {/* Crisp outer ink contour over clipped interior */}
                <path
                  d={headPath}
                  fill="none"
                  stroke="#3B2F26"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />

                {/* Soft dainty crown fur tuft (tiny kitten cowlick) */}
                <path
                  d="M52.5 29 C55 24, 59.5 22.8, 61.2 26.8 C63.8 24.4, 67.5 25.2, 67.5 29.2"
                  fill="#9CB4C2"
                  stroke="#3B2F26"
                  strokeWidth="1.85"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M56.5 27.6 C58 26.2, 59.8 26, 61.2 27.2"
                  fill="none"
                  stroke="#DDE8EF"
                  strokeWidth="1.1"
                  strokeLinecap="round"
                  opacity="0.65"
                />

                {/* Soft rosy kitten cheek blush */}
                <ellipse
                  cx="32.8"
                  cy="70.2"
                  rx="6.6"
                  ry="3.6"
                  fill="#ECA895"
                  opacity={isSleeping ? 0.58 : showPurr ? 0.52 : 0.36}
                  style={{ transition: 'opacity 320ms ease' }}
                />
                <ellipse
                  cx="87.2"
                  cy="70.2"
                  rx="6.6"
                  ry="3.6"
                  fill="#ECA895"
                  opacity={isSleeping ? 0.58 : showPurr ? 0.52 : 0.36}
                  style={{ transition: 'opacity 320ms ease' }}
                />

                {/* GLOSSY KITTY EYES (no human eyebrows, rich iris filling almond contour) */}
                {!isSleeping ? (
                  <>
                    {/* Left Eye */}
                    <g clipPath={`url(#${leftEyeClipId})`}>
                      {/* Subtle warm off-white corner gleam instead of stark human sclera */}
                      <path d={leftEyePath} fill="#F8F5EE" />
                      <g
                        style={{
                          transformOrigin: '42.5px 60.5px',
                          transform: `translate(${pose.gazeX}px, ${pose.gazeY}px)`,
                          transition: 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
                        }}
                      >
                        {/* Large glossy olive-amber iris filling the almond eye */}
                        <ellipse
                          cx="43.2"
                          cy="60.6"
                          rx="9.4"
                          ry="9.6"
                          fill={`url(#cat-iris-${uid})`}
                        />
                        {/* Soft luminous lower-iris bounce */}
                        <ellipse cx="43.4" cy="65.2" rx="5.8" ry="2.6" fill="#D5CF7E" opacity="0.46" />
                        {/* Friendly rounded-vertical kitten pupil */}
                        <ellipse
                          cx="43.4"
                          cy="60.2"
                          rx="4.6"
                          ry="5.8"
                          fill="#201A15"
                          style={{
                            transformOrigin: '43.4px 60.2px',
                            transform: `scale(${pupilScale})`,
                            transition: 'transform 280ms ease-out',
                          }}
                        />
                        {/* Dual crisp storybook specular catchlights */}
                        <ellipse cx="39.5" cy="56.6" rx="2.55" ry="2.1" fill="#FFFFFF" transform="rotate(-18 39.5 56.6)" />
                        <circle cx="46.6" cy="63.6" r="1.15" fill="#FFFFFF" opacity="0.9" />
                        <circle cx="38.2" cy="60.4" r="0.65" fill="#FFFFFF" opacity="0.72" />
                      </g>
                      {/* Soft upper eyelid shadow for depth */}
                      <path
                        d="M28 49 H56 V56 C49 52.5, 36 52.5, 28 56 Z"
                        fill="#2A211B"
                        opacity="0.22"
                      />
                      {/* Contoured descending eyelid for blinks & drowsiness */}
                      <g
                        style={{
                          transform: `translateY(${lidYShift}px)`,
                          transition: 'transform 115ms ease-in-out',
                        }}
                      >
                        <path
                          d="M26 44 H57 V69 Q42 74 26 69 Z"
                          fill="#9EB4C1"
                        />
                        <path
                          d="M28 69 Q42 73.5 55 69"
                          fill="none"
                          stroke="#3B2F26"
                          strokeWidth="2.3"
                          strokeLinecap="round"
                        />
                      </g>
                    </g>
                    {/* Fine upper feline lash sweep + delicate lower lid rim */}
                    <path
                      d={leftEyePath}
                      fill="none"
                      stroke="#3B2F26"
                      strokeWidth="1.55"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M29.4 59.8 C31.4 52.0, 38.8 48.6, 46.5 51.4 C50.5 52.8, 52.8 56.2, 53.1 60.0"
                      fill="none"
                      stroke="#2D231C"
                      strokeWidth="2.55"
                      strokeLinecap="round"
                    />
                    {/* Tiny soft outer kitten lash corner flick */}
                    <path
                      d="M30.2 58.6 L27.6 56.8"
                      fill="none"
                      stroke="#2D231C"
                      strokeWidth="1.65"
                      strokeLinecap="round"
                    />

                    {/* Right Eye */}
                    <g clipPath={`url(#${rightEyeClipId})`}>
                      <path d={rightEyePath} fill="#F8F5EE" />
                      <g
                        style={{
                          transformOrigin: '77.5px 60.5px',
                          transform: `translate(${pose.gazeX}px, ${pose.gazeY}px)`,
                          transition: 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
                        }}
                      >
                        <ellipse
                          cx="76.8"
                          cy="60.6"
                          rx="9.4"
                          ry="9.6"
                          fill={`url(#cat-iris-${uid})`}
                        />
                        <ellipse cx="76.6" cy="65.2" rx="5.8" ry="2.6" fill="#D5CF7E" opacity="0.46" />
                        <ellipse
                          cx="76.6"
                          cy="60.2"
                          rx="4.6"
                          ry="5.8"
                          fill="#201A15"
                          style={{
                            transformOrigin: '76.6px 60.2px',
                            transform: `scale(${pupilScale})`,
                            transition: 'transform 280ms ease-out',
                          }}
                        />
                        <ellipse cx="72.9" cy="56.6" rx="2.55" ry="2.1" fill="#FFFFFF" transform="rotate(-18 72.9 56.6)" />
                        <circle cx="80.0" cy="63.6" r="1.15" fill="#FFFFFF" opacity="0.9" />
                        <circle cx="71.6" cy="60.4" r="0.65" fill="#FFFFFF" opacity="0.72" />
                      </g>
                      <path
                        d="M64 49 H92 V56 C84 52.5, 71 52.5, 64 56 Z"
                        fill="#2A211B"
                        opacity="0.22"
                      />
                      <g
                        style={{
                          transform: `translateY(${lidYShift}px)`,
                          transition: 'transform 115ms ease-in-out',
                        }}
                      >
                        <path
                          d="M63 44 H94 V69 Q78 74 63 69 Z"
                          fill="#9EB4C1"
                        />
                        <path
                          d="M65 69 Q78 73.5 92 69"
                          fill="none"
                          stroke="#3B2F26"
                          strokeWidth="2.3"
                          strokeLinecap="round"
                        />
                      </g>
                    </g>
                    <path
                      d={rightEyePath}
                      fill="none"
                      stroke="#3B2F26"
                      strokeWidth="1.55"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M90.6 59.8 C88.6 52.0, 81.2 48.6, 73.5 51.4 C69.5 52.8, 67.2 56.2, 66.9 60.0"
                      fill="none"
                      stroke="#2D231C"
                      strokeWidth="2.55"
                      strokeLinecap="round"
                    />
                    <path
                      d="M89.8 58.6 L92.4 56.8"
                      fill="none"
                      stroke="#2D231C"
                      strokeWidth="1.65"
                      strokeLinecap="round"
                    />
                  </>
                ) : (
                  /* Peaceful sleeping curved cat lids with tiny delicate corner flicks */
                  <>
                    <path
                      d="M32.5 60.5 C36.5 66.5, 47 66.8, 51.2 61.2"
                      fill="none"
                      stroke="#3B2F26"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <path
                      d="M68.8 61.2 C73 66.8, 83.5 66.5, 87.5 60.5"
                      fill="none"
                      stroke="#3B2F26"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <path
                      d="M32.5 60.5 L29.6 59.2 M87.5 60.5 L90.4 59.2"
                      fill="none"
                      stroke="#3B2F26"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  </>
                )}

                {/* Plump soft muzzle pads (subtle contour shading beneath the nose) */}
                <path
                  d="M49.5 76.2 C51 80.5, 57.5 81.5, 60 76.5 C62.5 81.5, 69 80.5, 70.5 76.2 C71.5 80.2, 66.5 83.5, 60 80.4 C53.5 83.5, 48.5 80.2, 49.5 76.2 Z"
                  fill="#DECDB5"
                  opacity="0.52"
                />

                {/* Detailed rounded heart-triangular kitten nose */}
                <path
                  d="M55.2 69.2 C55.2 67.3, 64.8 67.3, 64.8 69.2 C64.8 71.1, 61.6 73.6, 60 74.0 C58.4 73.6, 55.2 71.1, 55.2 69.2 Z"
                  fill={`url(#cat-nose-${uid})`}
                  stroke="#3B2F26"
                  strokeWidth="1.25"
                  strokeLinejoin="round"
                />
                {/* Tiny specular highlight on top edge of nose */}
                <ellipse cx="58.4" cy="69.0" rx="2.0" ry="0.82" fill="#E8C9BD" opacity="0.72" />
                {/* Delicate nostril commas */}
                <path
                  d="M57.2 71.2 C57.8 71.8, 58.3 72.1, 58.8 72.0 M62.8 71.2 C62.2 71.8, 61.7 72.1, 61.2 72.0"
                  fill="none"
                  stroke="#35241D"
                  strokeWidth="0.9"
                  strokeLinecap="round"
                  opacity="0.85"
                />

                {/* Soft adorable kitten smile */}
                <path
                  d={
                    isSleeping
                      ? 'M60 74.0 L60 76.8 M52.8 77.8 C55.0 80.8, 58.4 80.2, 60 76.8 C61.6 80.2, 65.0 80.8, 67.2 77.8'
                      : showPurr
                        ? 'M60 74.0 L60 76.8 M49.8 76.9 C52.8 81.8, 58.0 81.0, 60 76.8 C62.0 81.0, 67.2 81.8, 70.2 76.9'
                        : 'M60 74.0 L60 76.6 M50.8 77.3 C53.4 81.4, 58.0 80.6, 60 76.6 C62.0 80.6, 66.6 81.4, 69.2 77.3'
                  }
                  fill="none"
                  stroke="#3B2F26"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* Subtle lower chin dimple shadow */}
                <path
                  d="M56.5 83.2 Q60 84.8 63.5 83.2"
                  fill="none"
                  stroke="#B6A38C"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  opacity="0.55"
                />

                {/* Fine whisker follicle dots on plump muzzle pads */}
                <g fill="#6B5445" opacity="0.62">
                  <circle cx="48.5" cy="73.2" r="0.85" />
                  <circle cx="44.8" cy="75.2" r="0.85" />
                  <circle cx="47.2" cy="77.2" r="0.8" />
                  <circle cx="71.5" cy="73.2" r="0.85" />
                  <circle cx="75.2" cy="75.2" r="0.85" />
                  <circle cx="72.8" cy="77.2" r="0.8" />
                </g>

                {/* Left Whiskers (gracefully tapered with live micro-twitch) */}
                <g
                  style={{
                    transformOrigin: '43px 74.5px',
                    transform: whiskerTwitch ? 'rotate(-3.8deg)' : 'rotate(0deg)',
                    transition: 'transform 160ms ease-out',
                  }}
                >
                  <path d="M40.5 72.8 Q24 70.0 10.5 71.2" fill="none" stroke="#3B2F26" strokeWidth="1.25" strokeLinecap="round" opacity="0.8" />
                  <path d="M40.0 75.4 Q22.5 76.2 8.5 79.8" fill="none" stroke="#3B2F26" strokeWidth="1.15" strokeLinecap="round" opacity="0.78" />
                  <path d="M42.2 78.0 Q27.5 81.8 15.5 87.2" fill="none" stroke="#3B2F26" strokeWidth="1.0" strokeLinecap="round" opacity="0.65" />
                </g>

                {/* Right Whiskers */}
                <g
                  style={{
                    transformOrigin: '77px 74.5px',
                    transform: whiskerTwitch ? 'rotate(3.8deg)' : 'rotate(0deg)',
                    transition: 'transform 160ms ease-out',
                  }}
                >
                  <path d="M79.5 72.8 Q96 70.0 109.5 71.2" fill="none" stroke="#3B2F26" strokeWidth="1.25" strokeLinecap="round" opacity="0.8" />
                  <path d="M80.0 75.4 Q97.5 76.2 111.5 79.8" fill="none" stroke="#3B2F26" strokeWidth="1.15" strokeLinecap="round" opacity="0.78" />
                  <path d="M77.8 78.0 Q92.5 81.8 104.5 87.2" fill="none" stroke="#3B2F26" strokeWidth="1.0" strokeLinecap="round" opacity="0.65" />
                </g>
              </g>
            </g>
          </g>

          {/* Left Tiny Front Paw (cozy chubby paw angled gently inward, resting on bottom rim) */}
          <g>
            {/* Soft contact shadow under left paw */}
            <ellipse cx="42.5" cy="113.5" rx="11.2" ry="3.4" fill="#3B2F26" opacity="0.16" />
            <path
              d="M32.0 123 C31.2 110.5, 33.8 97.6, 41.2 97.2 C48.2 96.8, 52.8 103.5, 52.6 112.5 C52.4 117.2, 50.8 120.5, 49.0 123 Z"
              fill={`url(#cat-fur-limb-${uid})`}
              stroke="#3B2F26"
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            {/* Delicate tabby wrist stripes */}
            <path
              d="M34.2 103.2 C36.6 102.2, 38.8 102.0, 40.8 102.4 M45.2 101.8 C47.2 101.4, 48.8 101.6, 50.2 102.2"
              fill="none"
              stroke="#465C6B"
              strokeWidth="1.55"
              strokeLinecap="round"
              opacity="0.56"
            />
            {/* Soft cream mitten toes */}
            <path
              d="M32.6 111.5 C33.0 107.6, 36.8 106.2, 38.8 108.4 C40.4 105.4, 44.6 105.0, 46.2 107.8 C48.0 105.6, 51.4 106.4, 51.9 109.8 C52.4 114.6, 49.4 118.4, 43.2 118.8 C36.6 119.2, 32.3 115.6, 32.6 111.5 Z"
              fill={`url(#cat-cream-${uid})`}
            />
            {/* Subtle outer cream paw curve & toe creases */}
            <path
              d="M38.8 111.0 C38.8 113.4, 39.2 115.4, 39.9 116.8 M45.8 110.2 C45.8 112.6, 45.4 114.6, 44.7 116.2"
              fill="none"
              stroke="#3B2F26"
              strokeWidth="1.35"
              strokeLinecap="round"
              opacity="0.68"
            />
          </g>

          {/* Right Tiny Front Paw (rests on rim, lifts & waves with pink toe beans on hover!) */}
          <g
            style={{
              transformOrigin: '80px 109px',
              transform: showWave ? 'translate(4px, -15px) rotate(-17deg)' : 'translate(0px, 0px) rotate(0deg)',
              transition: 'transform 340ms cubic-bezier(0.22, 1.25, 0.36, 1)',
            }}
          >
            <g className={showWave ? 'companion-cat-wave' : undefined} style={{ transformOrigin: '80px 109px' }}>
              {/* Ground shadow fades gently as paw lifts */}
              <ellipse
                cx="77.5"
                cy="113.5"
                rx="11.2"
                ry="3.4"
                fill="#3B2F26"
                style={{
                  opacity: showWave ? 0.05 : 0.16,
                  transition: 'opacity 260ms ease',
                }}
              />
              {/* Paw silhouette — resting extends cozy into bottom rim, waving rounds neatly as lifted mitten */}
              <path
                d={
                  showWave
                    ? 'M68.6 110.2 C68.0 101.8, 71.8 96.4, 77.8 96.2 C83.8 96.0, 88.2 101.4, 87.8 110.0 C87.4 115.8, 83.8 118.8, 78.2 118.8 C72.6 118.8, 69.0 115.8, 68.6 110.2 Z'
                    : 'M88.0 123 C88.8 110.5, 86.2 97.6, 78.8 97.2 C71.8 96.8, 67.2 103.5, 67.4 112.5 C67.6 117.2, 69.2 120.5, 71.0 123 Z'
                }
                fill={`url(#cat-fur-limb-${uid})`}
                stroke="#3B2F26"
                strokeWidth="1.9"
                strokeLinejoin="round"
              />

              {/* Resting Top-of-Paw view */}
              <g style={{ opacity: showWave ? 0 : 1, transition: 'opacity 180ms ease' }}>
                <path
                  d="M69.8 102.2 C71.2 101.6, 72.8 101.4, 74.8 101.8 M79.2 102.4 C81.2 102.0, 83.4 102.2, 85.8 103.2"
                  fill="none"
                  stroke="#465C6B"
                  strokeWidth="1.55"
                  strokeLinecap="round"
                  opacity="0.56"
                />
                <path
                  d="M87.4 111.5 C87.0 107.6, 83.2 106.2, 81.2 108.4 C79.6 105.4, 75.4 105.0, 73.8 107.8 C72.0 105.6, 68.6 106.4, 68.1 109.8 C67.6 114.6, 70.6 118.4, 76.8 118.8 C83.4 119.2, 87.7 115.6, 87.4 111.5 Z"
                  fill={`url(#cat-cream-${uid})`}
                />
                <path
                  d="M81.2 111.0 C81.2 113.4, 80.8 115.4, 80.1 116.8 M74.2 110.2 C74.2 112.6, 74.6 114.6, 75.3 116.2"
                  fill="none"
                  stroke="#3B2F26"
                  strokeWidth="1.35"
                  strokeLinecap="round"
                  opacity="0.68"
                />
              </g>

              {/* Waving Underside-of-Paw view with adorable pink toe beans */}
              <g style={{ opacity: showWave ? 1 : 0, transition: 'opacity 180ms ease' }}>
                <ellipse cx="78.2" cy="106.6" rx="8.4" ry="9.2" fill={`url(#cat-cream-${uid})`} />
                {/* Cute central heart-shaped palm pad */}
                <path
                  d="M74.7 107.8 C74.7 105.6, 76.7 104.6, 78.2 104.6 C79.7 104.6, 81.7 105.6, 81.7 107.8 C81.7 109.6, 80.0 110.6, 78.2 110.2 C76.4 110.6, 74.7 109.6, 74.7 107.8 Z"
                  fill={`url(#cat-pad-${uid})`}
                />
                {/* Three tiny oval toe beans */}
                <ellipse cx="73.1" cy="102.8" rx="1.75" ry="2.2" fill={`url(#cat-pad-${uid})`} transform="rotate(-18 73.1 102.8)" />
                <ellipse cx="78.2" cy="100.8" rx="1.8" ry="2.25" fill={`url(#cat-pad-${uid})`} />
                <ellipse cx="83.3" cy="102.8" rx="1.75" ry="2.2" fill={`url(#cat-pad-${uid})`} transform="rotate(18 83.3 102.8)" />
                {/* Soft tabby wrist cuff band beneath lifted paw */}
                <path
                  d="M71.8 113.8 C74.2 115.6, 82.2 115.6, 84.6 113.8"
                  fill="none"
                  stroke="#5B7382"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  opacity="0.45"
                />
              </g>
            </g>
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
