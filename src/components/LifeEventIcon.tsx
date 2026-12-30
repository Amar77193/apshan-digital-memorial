import React from 'react';
import {
  Award,
  BookOpen,
  Briefcase,
  Circle,
  Compass,
  Feather,
  Gem,
  GraduationCap,
  Heart,
  Home,
  MapPin,
  Plane,
  Sunrise,
  Trophy,
  Users,
  Waypoints,
} from 'lucide-react';
import type {
  LifeEventCategory,
  LifeEventImportance,
  LifeMarkerIconKey,
  LifeMarkerShape,
} from '../types/memorial';
import { LIFE_EVENT_CATEGORIES } from '../lib/lifeTimelineService';

interface LifeEventIconProps {
  category: LifeEventCategory;
  title?: string;
  iconKey?: LifeMarkerIconKey;
  className?: string;
  strokeWidth?: number;
}

/**
 * Returns a consistent-stroke Lucide line icon.
 * Honors explicit admin-configured `iconKey` when set; otherwise selects contextually from category & title,
 * returning null for generic events ('other' / 'none') so icons are never forced where unneeded.
 */
export function LifeEventIcon({
  category,
  title = '',
  iconKey = 'auto',
  className = 'w-3.5 h-3.5',
  strokeWidth = 1.65,
}: LifeEventIconProps) {
  if (iconKey === 'none') return null;

  if (iconKey !== 'auto') {
    switch (iconKey) {
      case 'sunrise':
        return <Sunrise className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
      case 'feather':
        return <Feather className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
      case 'book':
        return <BookOpen className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
      case 'graduation':
        return <GraduationCap className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
      case 'briefcase':
        return <Briefcase className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
      case 'award':
        return <Award className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
      case 'trophy':
        return <Trophy className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
      case 'compass':
        return <Compass className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
      case 'plane':
        return <Plane className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
      case 'map_pin':
        return <MapPin className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
      case 'home':
        return <Home className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
      case 'users':
        return <Users className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
      case 'heart':
        return <Heart className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
      case 'gem':
        return <Gem className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
      case 'circle':
        return <Circle className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
      case 'waypoints':
        return <Waypoints className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
      default:
        break;
    }
  }

  const lower = title.toLowerCase();

  switch (category) {
    case 'life_beginning':
      return <Sunrise className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'childhood':
      if (/\b(home|house|born|family|village)\b/.test(lower)) {
        return <Home className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
      }
      return <Feather className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'education':
      if (/\b(graduat|degree|diploma|university|college|bachelor|master|phd|commencement)\b/.test(lower)) {
        return <GraduationCap className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
      }
      return <BookOpen className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'career':
      return <Briefcase className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'achievements':
      if (/\b(prize|trophy|championship|medal|first place|winner)\b/.test(lower)) {
        return <Trophy className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
      }
      return <Award className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'experiences':
      if (/\b(travel|trip|journey|flight|abroad|tour|voyage|visit)\b/.test(lower)) {
        return <Plane className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
      }
      if (/\b(relocat|moved|residence|city|town)\b/.test(lower)) {
        return <MapPin className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
      }
      return <Compass className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'relationships':
      if (/\b(marr|wedding|engaged|love|anniversary|partner|spouse)\b/.test(lower)) {
        return <Heart className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
      }
      return <Users className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'personal_milestone':
      if (/\b(home|house|moved|relocat|bought|residence)\b/.test(lower)) {
        return <Home className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
      }
      return <Gem className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'end_of_life':
      return <Circle className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'custom':
      return <Waypoints className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'other':
    default:
      if (/\b(relocat|moved|home|house)\b/.test(lower)) {
        return <Home className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
      }
      if (/\b(travel|trip|journey|flight)\b/.test(lower)) {
        return <Plane className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
      }
      return null;
  }
}

interface LifeMarkerNodeProps {
  category: LifeEventCategory;
  title?: string;
  color: string;
  shape?: LifeMarkerShape;
  iconKey?: LifeMarkerIconKey;
  importance: LifeEventImportance;
  isTracing?: boolean;
  isHovered?: boolean;
  compactPreview?: boolean;
  /** 'droplet' renders the calm still-water droplet marker along the Timeline stream. */
  variant?: 'default' | 'droplet';
  /** True once the associated card arrives into view (triggers one ripple). */
  arrived?: boolean;
  /** True when motion is paused or reduced-motion is preferred. */
  still?: boolean;
}

const SHAPE_CLIP_PATHS: Partial<Record<LifeMarkerShape, string>> = {
  hexagon: 'polygon(24% 4%, 76% 4%, 98% 50%, 76% 96%, 24% 96%, 2% 50%)',
  crest:
    'polygon(50% 0%, 64% 16%, 86% 14%, 84% 36%, 100% 50%, 84% 64%, 86% 86%, 64% 84%, 50% 100%, 36% 84%, 14% 86%, 16% 64%, 0% 50%, 16% 36%, 14% 14%, 36% 16%)',
  shield: 'polygon(50% 0%, 96% 28%, 82% 96%, 18% 96%, 4% 28%)',
  pentagon: 'polygon(50% 2%, 96% 38%, 78% 96%, 22% 96%, 4% 38%)',
};

/**
 * Distinct geometric spine markers combining:
 * - Semantic category color & shape (circle, petal, diamond, hexagon, crest, shield, twin_rings, pentagon, square)
 * - Calm still-water droplet variant with a single arrival ripple & slow birth ring
 * - Independent Event Significance hierarchy (Major, Important, Minor)
 */
export function LifeMarkerNode({
  category,
  title = '',
  color,
  shape,
  iconKey = 'auto',
  importance,
  isTracing = false,
  isHovered = false,
  compactPreview = false,
  variant = 'default',
  arrived = false,
  still = false,
}: LifeMarkerNodeProps) {
  const effectiveShape: LifeMarkerShape =
    shape || LIFE_EVENT_CATEGORIES[category]?.shape || 'square';

  const isBirth = category === 'life_beginning';
  const isEnd = category === 'end_of_life';
  const isMajor = importance === 'major';
  const isMinor = importance === 'minor';
  const active = isTracing || isHovered;

  if (variant === 'droplet' && !compactPreview) {
    const dropSize = isBirth || isEnd ? 34 : isMajor ? 28 : isMinor ? 18 : 22;
    return (
      <div
        className={`tl-droplet-wrap ${isBirth ? 'tl-droplet-birth' : ''} ${
          arrived && !still ? 'tl-droplet-arrived' : ''
        }`}
        style={
          {
            width: `${dropSize}px`,
            height: `${dropSize}px`,
            '--tl-node-color': color,
          } as React.CSSProperties
        }
      >
        {/* One slow calm ring around the Birth node */}
        {isBirth && <span aria-hidden="true" className="tl-birth-ring" />}

        {/* Single arrival ripple triggered once when the card surfaces */}
        {arrived && !still && !isBirth && (
          <span aria-hidden="true" className="tl-droplet-ripple" />
        )}

        {/* Teardrop still-water droplet */}
        <svg
          viewBox="0 0 32 38"
          aria-hidden="true"
          className="tl-droplet-svg"
          style={{
            width: `${dropSize}px`,
            height: `${Math.round(dropSize * 1.18)}px`,
            transform: active ? 'scale(1.12)' : 'scale(1)',
          }}
        >
          <path
            d="M16 2.5 C16 2.5 4.5 16.2 4.5 24 C4.5 30.6 9.65 35.5 16 35.5 C22.35 35.5 27.5 30.6 27.5 24 C27.5 16.2 16 2.5 16 2.5 Z"
            style={{
              fill: isBirth
                ? '#F4DEC9'
                : isEnd || isMajor
                  ? `var(--tl-cat, ${color})`
                  : '#FAF8F4',
              stroke: isBirth ? '#B88961' : `var(--tl-cat-edge, ${color})`,
            }}
            strokeWidth={isBirth || isMajor ? '2' : '1.75'}
          />
          <circle
            cx="16"
            cy="24.2"
            r={isMinor ? 3.2 : 4.2}
            style={{
              fill: isBirth
                ? '#B88961'
                : isEnd || isMajor
                  ? '#FAF7F2'
                  : `var(--tl-cat, ${color})`,
            }}
            opacity={isBirth ? 0.85 : 0.92}
          />
          <path
            d="M11.6 19.8 C10.4 22.1 10.6 24.4 11.4 26.2"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.4"
            strokeLinecap="round"
            opacity="0.55"
          />
        </svg>
      </div>
    );
  }

  const sizePx = compactPreview
    ? 24
    : isBirth || isEnd || isMajor
      ? 34
      : isMinor
        ? 16
        : 24;
  const borderWidth = isMajor ? '2px' : isMinor ? '1.5px' : '1.75px';
  const iconClass = isMajor || isBirth || isEnd ? 'w-3.5 h-3.5' : 'w-3 h-3';
  const showIcon = !isMinor && !compactPreview ? true : compactPreview;

  // Special Major double-ring shadow / endpoint glow
  const doubleRingShadow =
    (isMajor || isEnd) && !compactPreview
      ? `, 0 0 0 3px #F5F1E9, 0 0 0 4.5px ${color}66`
      : isBirth && !compactPreview
        ? `, 0 0 0 4px ${color}24, 0 0 18px ${color}55`
        : '';

  const baseFilter = active
    ? `drop-shadow(0 0 9px ${color}85)`
    : 'drop-shadow(0 1px 3px rgba(35,35,35,0.1))';

  const wrapperTransform = active ? 'scale(1.13)' : 'scale(1)';

  // Interlocking Twin Rings
  if (effectiveShape === 'twin_rings') {
    const ringSize = isMinor && !compactPreview ? 12 : Math.round(sizePx * 0.7);
    return (
      <div
        className="relative flex items-center justify-center transition-transform duration-300"
        style={{
          width: ringSize + 10,
          height: ringSize + 6,
          filter: baseFilter,
          transform: wrapperTransform,
        }}
      >
        {isMajor && !compactPreview && (
          <span
            aria-hidden="true"
            className="absolute -inset-1.5 rounded-full border pointer-events-none"
            style={{ borderColor: `${color}55` }}
          />
        )}
        <span
          className="absolute left-0 rounded-full border-[1.75px] bg-[#F5F1E9]/95"
          style={{ width: ringSize, height: ringSize, borderColor: color }}
        />
        <span
          className="relative ml-2 rounded-full flex items-center justify-center"
          style={{
            width: ringSize,
            height: ringSize,
            backgroundColor: isMajor || active ? color : '#FAF7F2',
            border: `${borderWidth} solid ${color}`,
            color: isMajor || active ? '#FAF7F2' : color,
          }}
        >
          {showIcon && (
            <LifeEventIcon
              category={category}
              title={title}
              iconKey={iconKey}
              className="w-2.5 h-2.5"
            />
          )}
        </span>
      </div>
    );
  }

  // Rotated Diamond
  if (effectiveShape === 'diamond') {
    const dSize = isMinor && !compactPreview ? 13 : sizePx - 3;
    return (
      <div
        className="relative flex items-center justify-center transition-transform duration-300"
        style={{ filter: baseFilter, transform: wrapperTransform }}
      >
        {isMajor && !compactPreview && (
          <span
            aria-hidden="true"
            className="absolute rotate-45 rounded-[3px] border pointer-events-none"
            style={{
              width: dSize + 8,
              height: dSize + 8,
              borderColor: `${color}66`,
            }}
          />
        )}
        <div
          className="flex items-center justify-center ring-4 ring-[#F5F1E9] rounded-[2px] rotate-45"
          style={{
            width: dSize,
            height: dSize,
            backgroundColor: isMajor || active ? color : '#FAF7F2',
            border: `${borderWidth} solid ${color}`,
            color: isMajor || active ? '#FAF7F2' : color,
          }}
        >
          {showIcon && (
            <span className="-rotate-45 flex items-center justify-center">
              <LifeEventIcon
                category={category}
                title={title}
                iconKey={iconKey}
                className={compactPreview ? 'w-3 h-3' : iconClass}
              />
            </span>
          )}
        </div>
      </div>
    );
  }

  // Soft Petal
  if (effectiveShape === 'petal') {
    return (
      <div
        className="flex items-center justify-center transition-transform duration-300 ring-4 ring-[#F5F1E9] rounded-[46%_54%_46%_54%]"
        style={{
          width: sizePx,
          height: sizePx,
          backgroundColor: isMajor || active ? color : '#FAF7F2',
          border: `${borderWidth} solid ${color}`,
          color: isMajor || active ? '#FAF7F2' : color,
          boxShadow: isMajor && !compactPreview ? `0 0 0 3px #F5F1E9, 0 0 0 4.5px ${color}66` : undefined,
          filter: baseFilter,
          transform: wrapperTransform,
        }}
      >
        {showIcon && (
          <LifeEventIcon
            category={category}
            title={title}
            iconKey={iconKey}
            className={compactPreview ? 'w-3 h-3' : iconClass}
          />
        )}
      </div>
    );
  }

  // Polygon Clip-Path Shapes (hexagon, crest, shield, pentagon)
  const clipPath = SHAPE_CLIP_PATHS[effectiveShape];
  if (clipPath) {
    return (
      <div
        className="relative flex items-center justify-center transition-transform duration-300"
        style={{
          width: sizePx + (isMajor && !compactPreview ? 10 : 4),
          height: sizePx + (isMajor && !compactPreview ? 10 : 4),
          filter: baseFilter,
          transform: wrapperTransform,
        }}
      >
        {isMajor && !compactPreview && (
          <span
            aria-hidden="true"
            className="absolute inset-0 opacity-55"
            style={{ clipPath, backgroundColor: color }}
          />
        )}
        {isMajor && !compactPreview && (
          <span
            aria-hidden="true"
            className="absolute inset-[1.5px] bg-[#F5F1E9]"
            style={{ clipPath }}
          />
        )}
        {!isMajor && (
          <span className="absolute inset-0 bg-[#F5F1E9]" style={{ clipPath }} />
        )}
        <span
          className="relative flex items-center justify-center"
          style={{ width: sizePx, height: sizePx, clipPath, backgroundColor: color }}
        >
          <span
            className="flex items-center justify-center"
            style={{
              width: isMajor || active ? sizePx : Math.max(sizePx - 3.5, 8),
              height: isMajor || active ? sizePx : Math.max(sizePx - 3.5, 8),
              clipPath,
              backgroundColor: isMajor || active ? color : '#FAF7F2',
              color: isMajor || active ? '#FAF7F2' : color,
            }}
          >
            {showIcon && (
              <LifeEventIcon
                category={category}
                title={title}
                iconKey={iconKey}
                className={compactPreview ? 'w-3 h-3' : iconClass}
              />
            )}
          </span>
        </span>
      </div>
    );
  }

  // Radiant Circle (Origin / End of Life / Circle) or Pure Rounded Square
  const isSquare = effectiveShape === 'square';
  return (
    <div
      className={`flex items-center justify-center transition-transform duration-300 ring-4 ring-[#F5F1E9] ${
        isSquare ? 'rounded-[4px]' : 'rounded-full'
      }`}
      style={{
        width: sizePx,
        height: sizePx,
        backgroundColor: isMajor || isBirth || isEnd || active ? color : '#FAF7F2',
        border: `${borderWidth} solid ${color}`,
        color: isMajor || isBirth || isEnd || active ? '#FAF7F2' : color,
        boxShadow: doubleRingShadow ? doubleRingShadow.replace(/^, /, '') : undefined,
        filter: baseFilter,
        transform: wrapperTransform,
      }}
    >
      {showIcon && (
        <LifeEventIcon
          category={category}
          title={title}
          iconKey={iconKey}
          className={compactPreview ? 'w-3 h-3' : iconClass}
        />
      )}
    </div>
  );
}
