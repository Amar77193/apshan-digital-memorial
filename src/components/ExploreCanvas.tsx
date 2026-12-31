import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Globe,
  Headphones,
  LayoutGrid,
  Lock,
  Maximize2,
  MessageSquare,
  Minimize2,
  Moon,
  Music2,
  Play,
  RotateCcw,
  Scan,
  Sun,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ArchiveImage } from './ArchiveImage';
import { useAccessGate } from '../context/AccessGateContext';
import {
  computeExploreLayout,
  extractDomain,
  formatDuration,
  getRelatedMemories,
  resolveWallAccessTarget,
  type CanvasClusterBox,
  type WallClusterId,
  type WallMemoryItem,
} from '../lib/memoryWall';
import type { MemoryLink } from '../types/memorial';

interface ExploreCanvasProps {
  items: WallMemoryItem[];
  manualLinks: MemoryLink[];
  dark: boolean;
  focusItemKey?: string | null;
  onConsumeFocusItem?: () => void;
  onToggleDark: () => void;
  onReturnGallery: () => void;
  onSelectItem: (item: WallMemoryItem) => void;
}

const MIN_SCALE = 0.22;
const MAX_SCALE = 2.0;

export function ExploreCanvas({
  items,
  manualLinks,
  dark,
  focusItemKey,
  onConsumeFocusItem,
  onToggleDark,
  onReturnGallery,
  onSelectItem,
}: ExploreCanvasProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 1200, height: 680 });
  const [camera, setCamera] = useState({ x: 0, y: 0, scale: 0.72 });
  const [isDragging, setIsDragging] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [highlightedKey, setHighlightedKey] = useState<string | null>(null);
  const [activeCluster, setActiveCluster] = useState<WallClusterId | 'all'>('all');
  const { getPayloadForItem, getGateById, isGateUnlocked } = useAccessGate();

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragStartRef = useRef<{
    x: number;
    y: number;
    camX: number;
    camY: number;
    moved: boolean;
  } | null>(null);
  const pinchRef = useRef<{ dist: number; scale: number; midX: number; midY: number } | null>(null);
  const lastClickBlockedRef = useRef(false);

  const layout = useMemo(() => computeExploreLayout(items), [items]);
  const nodeMap = useMemo(
    () => new Map(layout.nodes.map((n) => [n.item.key, n])),
    [layout.nodes],
  );

  // Determine active node for relationship highlight lines
  const activeRelKey = highlightedKey || hoveredKey;
  const activeRelations = useMemo(() => {
    if (!activeRelKey) return [];
    const originNode = nodeMap.get(activeRelKey);
    if (!originNode) return [];
    return getRelatedMemories(originNode.item, items, manualLinks)
      .map((rel) => ({
        from: originNode,
        to: nodeMap.get(rel.target.key),
        reason: rel.reason,
      }))
      .filter((r): r is { from: typeof originNode; to: typeof originNode; reason: string } =>
        Boolean(r.to),
      );
  }, [activeRelKey, nodeMap, items, manualLinks]);

  const relatedKeySet = useMemo(() => {
    const s = new Set<string>();
    if (activeRelKey) s.add(activeRelKey);
    activeRelations.forEach((r) => s.add(r.to.item.key));
    return s;
  }, [activeRelKey, activeRelations]);

  // Measure viewport
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      const nextW = Math.round(rect.width);
      const nextH = Math.round(rect.height);
      if (nextW > 0 && nextH > 0) {
        setSize((prev) =>
          prev.width === nextW && prev.height === nextH ? prev : { width: nextW, height: nextH },
        );
      }
    };
    update();
    let rafId: number | null = null;
    const observer = new ResizeObserver(() => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        update();
      });
    });
    observer.observe(el);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  const fitBox = useCallback(
    (box: { minX: number; minY: number; width: number; height: number }, maxScale = 1.05) => {
      const scaleX = (size.width * 0.92) / Math.max(1, box.width);
      const scaleY = (size.height * 0.88) / Math.max(1, box.height);
      const scale = Math.max(MIN_SCALE, Math.min(maxScale, Math.min(scaleX, scaleY)));
      const centerX = box.minX + box.width / 2;
      const centerY = box.minY + box.height / 2;
      setCamera({
        scale,
        x: size.width / 2 - centerX * scale,
        y: size.height / 2 - centerY * scale,
      });
    },
    [size.width, size.height],
  );

  const fitAll = useCallback(() => {
    setActiveCluster('all');
    fitBox(layout.bounds, 0.92);
  }, [fitBox, layout.bounds]);

  const resetView = useCallback(() => {
    setActiveCluster('all');
    setHighlightedKey(null);
    fitBox(layout.bounds, 0.72);
  }, [fitBox, layout.bounds]);

  const focusCluster = useCallback(
    (cluster: CanvasClusterBox) => {
      setActiveCluster(cluster.id);
      fitBox(
        { minX: cluster.x, minY: cluster.y, width: cluster.width, height: cluster.height },
        1.05,
      );
    },
    [fitBox],
  );

  // Initial fit once viewport & layout exist
  const didInitRef = useRef(false);
  useEffect(() => {
    if (didInitRef.current || size.width < 100 || layout.nodes.length === 0) return;
    didInitRef.current = true;
    fitAll();
  }, [size.width, layout.nodes.length, fitAll]);

  // Focus specific memory requested from detail viewer ("Show on canvas")
  useEffect(() => {
    if (!focusItemKey) return;
    const node = nodeMap.get(focusItemKey);
    if (node) {
      setHighlightedKey(focusItemKey);
      const targetScale = Math.max(0.85, Math.min(1.1, camera.scale < 0.7 ? 0.9 : camera.scale));
      setCamera({
        scale: targetScale,
        x: size.width / 2 - (node.x + node.width / 2) * targetScale,
        y: size.height / 2 - (node.y + node.height / 2) * targetScale,
      });
    }
    onConsumeFocusItem?.();
  }, [focusItemKey, nodeMap, size.width, size.height, camera.scale, onConsumeFocusItem]);

  // Wheel zoom (centered on cursor) or trackpad pan
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    // Smooth zoom toward pointer
    if (e.ctrlKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
      const factor = e.deltaY < 0 ? 1.1 : 0.91;
      setCamera((prev) => {
        const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, prev.scale * factor));
        const wx = (mx - prev.x) / prev.scale;
        const wy = (my - prev.y) / prev.scale;
        return {
          scale: nextScale,
          x: mx - wx * nextScale,
          y: my - wy * nextScale,
        };
      });
    } else {
      setCamera((prev) => ({ ...prev, x: prev.x - e.deltaX, y: prev.y - e.deltaY }));
    }
  };

  // Pointer drag pan + 2-finger pinch zoom
  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    lastClickBlockedRef.current = false;

    if (pointersRef.current.size === 1) {
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        camX: camera.x,
        camY: camera.y,
        moved: false,
      };
      setIsDragging(true);
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dx = pts[0].x - pts[1].x;
      const dy = pts[0].y - pts[1].y;
      pinchRef.current = {
        dist: Math.hypot(dx, dy) || 1,
        scale: camera.scale,
        midX: (pts[0].x + pts[1].x) / 2,
        midY: (pts[0].y + pts[1].y) / 2,
      };
      lastClickBlockedRef.current = true;
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const rect = viewportRef.current?.getBoundingClientRect();
      if (!rect) return;
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      const nextScale = Math.max(
        MIN_SCALE,
        Math.min(MAX_SCALE, pinchRef.current.scale * (dist / pinchRef.current.dist)),
      );
      const mx = (pts[0].x + pts[1].x) / 2 - rect.left;
      const my = (pts[0].y + pts[1].y) / 2 - rect.top;
      setCamera((prev) => {
        const wx = (mx - prev.x) / prev.scale;
        const wy = (my - prev.y) / prev.scale;
        return { scale: nextScale, x: mx - wx * nextScale, y: my - wy * nextScale };
      });
      return;
    }

    if (pointersRef.current.size === 1 && dragStartRef.current) {
      if (e.pointerType === 'mouse' && e.buttons === 0) {
        pointersRef.current.delete(e.pointerId);
        dragStartRef.current = null;
        setIsDragging(false);
        return;
      }
      const start = dragStartRef.current;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (Math.hypot(dx, dy) > 6) {
        start.moved = true;
        lastClickBlockedRef.current = true;
      }
      const nextX = start.camX + dx;
      const nextY = start.camY + dy;
      setCamera((prev) => ({
        ...prev,
        x: nextX,
        y: nextY,
      }));
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    if (pointersRef.current.size === 0) {
      dragStartRef.current = null;
      setIsDragging(false);
    }
  };

  const zoomStep = (factor: number) => {
    const mx = size.width / 2;
    const my = size.height / 2;
    setCamera((prev) => {
      const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, prev.scale * factor));
      const wx = (mx - prev.x) / prev.scale;
      const wy = (my - prev.y) / prev.scale;
      return {
        scale: nextScale,
        x: mx - wx * nextScale,
        y: my - wy * nextScale,
      };
    });
  };

  const toggleFullscreen = async () => {
    const el = rootRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      setIsFullscreen((f) => !f);
    }
  };

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Minimap coordinate mapping
  const miniW = 168;
  const miniH = 104;
  const miniScale = Math.min(
    (miniW - 12) / Math.max(1, layout.bounds.width),
    (miniH - 12) / Math.max(1, layout.bounds.height),
  );
  const viewWorldX = -camera.x / camera.scale;
  const viewWorldY = -camera.y / camera.scale;
  const viewWorldW = size.width / camera.scale;
  const viewWorldH = size.height / camera.scale;

  const handleMinimapClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left - 6;
    const py = e.clientY - rect.top - 6;
    const wx = layout.bounds.minX + px / miniScale;
    const wy = layout.bounds.minY + py / miniScale;
    setCamera((prev) => ({
      ...prev,
      x: size.width / 2 - wx * prev.scale,
      y: size.height / 2 - wy * prev.scale,
    }));
  };

  const surfaceBg = dark
    ? 'bg-[#12110F] text-[#F5F2EC] border-[#2C2A24]'
    : 'bg-[#ECE7DD] text-[#252525] border-[#DED8CC]';

  const renderCanvasCard = (item: WallMemoryItem) => {
    const cardTone = dark
      ? 'bg-[#1B1A17] border-[#302D27] text-[#F5F2EC]'
      : 'bg-[#FFFFFF] border-[#E4E0D8] text-[#252525]';

    const target = resolveWallAccessTarget(item);
    const payload = target ? getPayloadForItem(target.collection, target.recordId) : null;
    const gate = payload ? getGateById(payload.gateId) : null;
    if (payload && gate && payload.appearance === 'close_preview_only' && !isGateUnlocked(gate.id)) {
      return (
        <div className={`w-full h-full border flex flex-col overflow-hidden ${cardTone}`}>
          <div
            className={`flex-1 min-h-0 flex flex-col items-center justify-center gap-1.5 px-3 text-center ${
              dark ? 'bg-[#23211D]' : 'bg-[#EFE9DF]'
            }`}
          >
            <Lock className="w-5 h-5 text-[#8B7460]" strokeWidth={1.6} />
            <span className="text-[10px] uppercase tracking-[0.12em] text-[#8B7460] font-medium">
              Close Friends Only
            </span>
          </div>
          <div className="px-2.5 py-2 space-y-0.5 shrink-0">
            <div className="font-serif text-sm leading-tight truncate">{item.title}</div>
            <div className="text-[10px] opacity-65 truncate">Click to answer &amp; unlock</div>
          </div>
        </div>
      );
    }

    if (item.category === 'photo') {
      return (
        <div className={`w-full h-full border flex flex-col overflow-hidden ${cardTone}`}>
          <div className="flex-1 min-h-0 overflow-hidden bg-[#262420]/20">
            <ArchiveImage
              src={item.thumbnailUrl || item.mediaUrl}
              alt={item.title}
              dark={dark}
              className="w-full h-full object-cover pointer-events-none"
            />
          </div>
          <div className="px-2.5 py-2 space-y-0.5 shrink-0">
            <div className="font-serif text-sm leading-tight truncate">{item.title}</div>
            <div className="text-[10px] opacity-60 tabular-nums truncate">
              {item.dateLabel || 'Photograph'}
            </div>
          </div>
        </div>
      );
    }

    if (item.category === 'video') {
      return (
        <div className={`w-full h-full border flex flex-col overflow-hidden ${cardTone}`}>
          <div className="relative flex-1 min-h-0 bg-[#181715] overflow-hidden">
            {item.thumbnailUrl ? (
              <ArchiveImage
                src={item.thumbnailUrl}
                alt={item.title}
                dark
                className="w-full h-full object-cover opacity-90 pointer-events-none"
              />
            ) : null}
            <div className="absolute inset-0 flex items-center justify-center bg-[#141412]/25">
              <span className="w-9 h-9 rounded-full bg-[#141412]/80 border border-[#F5F2EC]/60 text-[#F5F2EC] flex items-center justify-center">
                <Play className="w-3.5 h-3.5 ml-0.5 fill-current" />
              </span>
            </div>
          </div>
          <div className="px-2.5 py-2 shrink-0">
            <div className="font-serif text-sm leading-tight truncate">{item.title}</div>
            <div className="text-[10px] opacity-60 truncate">
              Video{item.durationSeconds ? ` · ${formatDuration(item.durationSeconds)}` : ''}
            </div>
          </div>
        </div>
      );
    }

    if (item.category === 'conversation') {
      return (
        <div
          className={`w-full h-full border p-3 flex flex-col justify-between overflow-hidden ${
            dark ? 'bg-[#1A1D1A] border-[#303930]' : 'bg-[#F7FAF6] border-[#D6DED3]'
          }`}
        >
          <div className="flex items-center justify-between text-[10px] opacity-70">
            <span className="inline-flex items-center gap-1 truncate">
              <MessageSquare className="w-3 h-3 shrink-0" /> {item.platform}
            </span>
            {item.messageCount ? <span className="tabular-nums">{item.messageCount} msgs</span> : null}
          </div>
          <div className="space-y-1 my-auto">
            <div className="text-[10px] px-2 py-1 bg-current/5 truncate">
              {item.people.slice(0, 2).join(', ') || 'Thread excerpt'}
            </div>
            <div className="font-serif text-base leading-tight line-clamp-2">{item.title}</div>
          </div>
          <div className="text-[10px] opacity-60 tabular-nums truncate">
            {item.dateLabel || 'Date unknown'}
          </div>
        </div>
      );
    }

    if (item.category === 'music') {
      return (
        <div className={`w-full h-full border flex flex-col overflow-hidden ${cardTone}`}>
          <div className="flex-1 min-h-0 overflow-hidden bg-[#262420]/15">
            {item.thumbnailUrl ? (
              <ArchiveImage
                src={item.thumbnailUrl}
                alt={item.title}
                dark={dark}
                fallbackTitle={item.typeLabel}
                className="w-full h-full object-cover object-top pointer-events-none"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center opacity-50">
                <Music2 className="w-7 h-7" />
              </div>
            )}
          </div>
          <div className="px-2.5 py-2 shrink-0">
            <div className="font-serif text-sm leading-tight truncate">{item.title}</div>
            <div className="text-[10px] opacity-60 truncate">{item.subtitle || item.typeLabel}</div>
          </div>
        </div>
      );
    }

    if (item.category === 'audio') {
      return (
        <div className="w-full h-full border border-[#3B3831] bg-[#201F1B] text-[#F5F2EC] p-3 flex flex-col justify-between overflow-hidden">
          <div className="flex items-center justify-between text-[10px] text-[#BEB6A7]">
            <span className="inline-flex items-center gap-1">
              <Headphones className="w-3 h-3" /> Audio
            </span>
            {item.durationSeconds ? <span className="tabular-nums">{formatDuration(item.durationSeconds)}</span> : null}
          </div>
          <div className="flex items-center gap-0.5 h-8 my-auto">
            {[35, 65, 90, 45, 78, 52, 84, 38, 70, 56, 80, 42, 62].map((h, i) => (
              <span key={i} style={{ height: `${h}%` }} className="flex-1 bg-[#B39B7E]/80" />
            ))}
          </div>
          <div className="font-serif text-sm leading-tight truncate">{item.title}</div>
        </div>
      );
    }

    if (item.category === 'link') {
      const domain = extractDomain(item.externalUrl);
      return (
        <div className={`w-full h-full border flex flex-col overflow-hidden ${cardTone}`}>
          {item.thumbnailUrl ? (
            <div className="h-24 shrink-0 overflow-hidden bg-[#262420]/15">
              <ArchiveImage
                src={item.thumbnailUrl}
                alt={item.title}
                dark={dark}
                className="w-full h-full object-cover pointer-events-none"
              />
            </div>
          ) : null}
          <div className="p-3 flex-1 flex flex-col justify-between gap-1 overflow-hidden">
            <div className="text-[10px] opacity-60 inline-flex items-center gap-1 truncate">
              <Globe className="w-3 h-3 shrink-0" /> {domain || item.platform}
            </div>
            <div className="font-serif text-sm leading-tight line-clamp-2">{item.title}</div>
          </div>
        </div>
      );
    }

    return (
      <div className={`w-full h-full border p-3 flex flex-col justify-between overflow-hidden ${cardTone}`}>
        {item.thumbnailUrl ? (
          <div className="h-24 -mx-3 -mt-3 mb-2 overflow-hidden bg-[#262420]/15">
            <ArchiveImage
              src={item.thumbnailUrl}
              alt={item.title}
              dark={dark}
              className="w-full h-full object-cover pointer-events-none"
            />
          </div>
        ) : (
          <div className="text-[10px] opacity-60 inline-flex items-center gap-1">
            <FileText className="w-3 h-3" /> {item.typeLabel}
          </div>
        )}
        <div className="font-serif text-sm leading-tight line-clamp-2">{item.title}</div>
        <div className="text-[10px] opacity-60 truncate">
          {item.dateLabel || item.subtitle || item.typeLabel}
        </div>
      </div>
    );
  };

  if (items.length === 0) {
    return (
      <div className={`border p-6 sm:p-12 text-center ${surfaceBg}`}>
        <p className="font-serif text-xl sm:text-2xl">No memories available for the Explore canvas</p>
        <p className="text-xs opacity-70 mt-1">Adjust your search or category filter to view memories.</p>
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      className={`relative border overflow-hidden select-none ${surfaceBg} ${
        isFullscreen ? 'fixed inset-0 z-50 h-dvh w-screen border-0' : 'h-[52dvh] min-h-[240px] sm:h-[70dvh] sm:min-h-[420px] max-h-[820px]'
      }`}
    >
      {/* Subtle Spatial Canvas Grid Background */}
      <div
        ref={viewportRef}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onClick={() => {
          if (!lastClickBlockedRef.current) setHighlightedKey(null);
        }}
        className={`w-full h-full relative touch-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        style={{
          backgroundImage: dark
            ? 'radial-gradient(rgba(245,242,236,0.08) 1px, transparent 1px)'
            : 'radial-gradient(rgba(37,37,37,0.085) 1px, transparent 1px)',
          backgroundSize: `${Math.max(18, 32 * camera.scale)}px ${Math.max(18, 32 * camera.scale)}px`,
          backgroundPosition: `${camera.x}px ${camera.y}px`,
        }}
      >
        {/* Transformed Infinite Surface */}
        <div
          style={{
            transform: `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.scale})`,
            transformOrigin: '0 0',
          }}
          className="absolute top-0 left-0 will-change-transform"
        >
          {/* Cluster Enclosures */}
          {layout.clusters.map((cluster) => (
            <div
              key={cluster.id}
              style={{
                left: cluster.x,
                top: cluster.y,
                width: cluster.width,
                height: cluster.height,
              }}
              className={`absolute border ${
                dark
                  ? 'border-[#2E2B25] bg-[#181714]/45'
                  : 'border-[#DCD5C8] bg-[#F5F2EC]/55'
              }`}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (!lastClickBlockedRef.current) focusCluster(cluster);
                }}
                className="px-6 pt-4 pb-2 flex items-baseline gap-2.5 text-left cursor-pointer"
              >
                <span className="font-serif text-2xl">{cluster.label}</span>
                <span className="text-xs opacity-55 tabular-nums">{cluster.count}</span>
              </button>
            </div>
          ))}

          {/* Verified Relationship Connection Curves */}
          {activeRelations.length > 0 && (
            <svg
              className="absolute pointer-events-none overflow-visible"
              style={{ left: 0, top: 0, width: 1, height: 1 }}
            >
              {activeRelations.map((rel) => {
                const x1 = rel.from.x + rel.from.width / 2;
                const y1 = rel.from.y + rel.from.height / 2;
                const x2 = rel.to.x + rel.to.width / 2;
                const y2 = rel.to.y + rel.to.height / 2;
                const cx = (x1 + x2) / 2;
                const cy = (y1 + y2) / 2 - Math.min(90, Math.hypot(x2 - x1, y2 - y1) * 0.14);
                return (
                  <path
                    key={`${rel.from.item.key}->${rel.to.item.key}`}
                    d={`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`}
                    fill="none"
                    stroke={dark ? '#D2BC9E' : '#788574'}
                    strokeWidth={2}
                    strokeOpacity={0.75}
                    strokeDasharray="6 4"
                  />
                );
              })}
            </svg>
          )}

          {/* Memory Cards */}
          {layout.nodes.map((node) => {
            const isDimmed =
              Boolean(activeRelKey) &&
              activeRelations.length > 0 &&
              !relatedKeySet.has(node.item.key);
            const isFocus = highlightedKey === node.item.key;
            return (
              <button
                key={node.item.key}
                type="button"
                style={{
                  left: node.x,
                  top: node.y,
                  width: node.width,
                  height: node.height,
                  opacity: isDimmed ? 0.34 : 1,
                }}
                onPointerEnter={() => setHoveredKey(node.item.key)}
                onPointerLeave={() =>
                  setHoveredKey((prev) => (prev === node.item.key ? null : prev))
                }
                onClick={(e) => {
                  e.stopPropagation();
                  if (lastClickBlockedRef.current) return;
                  onSelectItem(node.item);
                }}
                className={`absolute text-left transition-opacity duration-200 cursor-pointer focus-visible:outline-none ${
                  isFocus
                    ? dark
                      ? 'ring-2 ring-[#D8C5AE] shadow-2xl'
                      : 'ring-2 ring-[#788574] shadow-xl'
                    : 'hover:z-20'
                }`}
              >
                {renderCanvasCard(node.item)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Top-Left Cluster Jump Strip */}
      <div className="absolute top-[max(0.4rem,env(safe-area-inset-top))] sm:top-3 left-2 sm:left-3 right-[86px] sm:right-36 flex items-center gap-1 sm:gap-1.5 overflow-x-auto pb-0.5 sm:pb-1 pointer-events-auto">
        <button
          type="button"
          onClick={fitAll}
          className={`px-2 sm:px-3 py-1 sm:py-1.5 min-h-[24px] sm:min-h-[36px] text-[9px] sm:text-[11px] whitespace-nowrap shrink-0 border cursor-pointer transition-colors ${
            activeCluster === 'all'
              ? dark
                ? 'bg-[#F5F2EC] text-[#141311] border-[#F5F2EC]'
                : 'bg-[#252525] text-[#F5F2EC] border-[#252525]'
              : dark
                ? 'bg-[#1B1A17]/90 text-[#DFD9CE] border-[#33302A]'
                : 'bg-[#FFFFFF]/92 text-[#3F3C37] border-[#E0DBD0]'
          }`}
        >
          All ({items.length})
        </button>
        {layout.clusters.map((cl) => (
          <button
            key={cl.id}
            type="button"
            onClick={() => focusCluster(cl)}
            className={`px-2 sm:px-3 py-1 sm:py-1.5 min-h-[24px] sm:min-h-[36px] text-[9px] sm:text-[11px] whitespace-nowrap shrink-0 border cursor-pointer transition-colors ${
              activeCluster === cl.id
                ? dark
                  ? 'bg-[#F5F2EC] text-[#141311] border-[#F5F2EC]'
                  : 'bg-[#252525] text-[#F5F2EC] border-[#252525]'
                : dark
                  ? 'bg-[#1B1A17]/90 text-[#DFD9CE] border-[#33302A]'
                  : 'bg-[#FFFFFF]/92 text-[#3F3C37] border-[#E0DBD0]'
            }`}
          >
            {cl.label} ({cl.count})
          </button>
        ))}
      </div>

      {/* Top-Right Compact Action Pair */}
      <div className="absolute top-[max(0.4rem,env(safe-area-inset-top))] sm:top-3 right-2 sm:right-3 flex items-center gap-1 sm:gap-1.5">
        <button
          type="button"
          onClick={onToggleDark}
          aria-label={dark ? 'Switch to Warm Museum mode' : 'Switch to Dark Immersive mode'}
          className={`min-w-[24px] min-h-[24px] sm:min-w-[38px] sm:min-h-[38px] flex items-center justify-center border cursor-pointer ${
            dark
              ? 'bg-[#1B1A17]/92 border-[#33302A] text-[#F5F2EC]'
              : 'bg-[#FFFFFF]/92 border-[#E0DBD0] text-[#252525]'
          }`}
        >
          {dark ? <Sun className="w-3 h-3 sm:w-4 sm:h-4" /> : <Moon className="w-3 h-3 sm:w-4 sm:h-4" />}
        </button>
        <button
          type="button"
          onClick={toggleFullscreen}
          aria-label={isFullscreen ? 'Exit full screen' : 'Full screen canvas'}
          className={`min-w-[24px] min-h-[24px] sm:min-w-[38px] sm:min-h-[38px] flex items-center justify-center border cursor-pointer ${
            dark
              ? 'bg-[#1B1A17]/92 border-[#33302A] text-[#F5F2EC]'
              : 'bg-[#FFFFFF]/92 border-[#E0DBD0] text-[#252525]'
          }`}
        >
          {isFullscreen ? <Minimize2 className="w-3 h-3 sm:w-4 sm:h-4" /> : <Maximize2 className="w-3 h-3 sm:w-4 sm:h-4" />}
        </button>
        <button
          type="button"
          onClick={onReturnGallery}
          aria-label="Return to Gallery View"
          className={`min-w-[24px] min-h-[24px] sm:min-w-[38px] sm:min-h-[38px] flex items-center justify-center border cursor-pointer ${
            dark
              ? 'bg-[#1B1A17]/92 border-[#33302A] text-[#F5F2EC]'
              : 'bg-[#FFFFFF]/92 border-[#E0DBD0] text-[#252525]'
          }`}
        >
          <LayoutGrid className="w-3 h-3 sm:w-4 sm:h-4" />
        </button>
      </div>

      {/* Bottom-Left Floating Navigation Controls */}
      <div
        className={`absolute bottom-[max(0.4rem,env(safe-area-inset-bottom))] sm:bottom-3 left-2 sm:left-3 flex items-center border divide-x ${
          dark
            ? 'bg-[#1B1A17]/95 border-[#33302A] divide-[#33302A] text-[#F5F2EC]'
            : 'bg-[#FFFFFF]/95 border-[#E0DBD0] divide-[#E0DBD0] text-[#252525]'
        }`}
      >
        <button type="button" onClick={() => zoomStep(0.8)} aria-label="Zoom out" className="min-w-[26px] min-h-[26px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center cursor-pointer">
          <ZoomOut className="w-3 h-3 sm:w-4 sm:h-4" />
        </button>
        <span className="px-1.5 sm:px-2 text-[9px] sm:text-[11px] tabular-nums">{Math.round(camera.scale * 100)}%</span>
        <button type="button" onClick={() => zoomStep(1.25)} aria-label="Zoom in" className="min-w-[26px] min-h-[26px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center cursor-pointer">
          <ZoomIn className="w-3 h-3 sm:w-4 sm:h-4" />
        </button>
        <button type="button" onClick={fitAll} aria-label="Fit all memories" className="min-w-[26px] min-h-[26px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center cursor-pointer">
          <Scan className="w-3 h-3 sm:w-4 sm:h-4" />
        </button>
        <button type="button" onClick={resetView} aria-label="Reset canvas view" className="min-w-[26px] min-h-[26px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center cursor-pointer">
          <RotateCcw className="w-3 h-3 sm:w-4 sm:h-4" />
        </button>
      </div>

      {/* Bottom-Right Interactive Minimap */}
      <div
        onClick={handleMinimapClick}
        role="button"
        tabIndex={0}
        aria-label="Canvas overview minimap"
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') fitAll();
        }}
        style={{ width: miniW, height: miniH }}
        className={`hidden sm:block absolute bottom-3 right-3 border cursor-pointer overflow-hidden ${
          dark
            ? 'bg-[#141311]/92 border-[#33302A]'
            : 'bg-[#FFFFFF]/92 border-[#DCD5C8]'
        }`}
      >
        {layout.clusters.map((cl) => (
          <div
            key={cl.id}
            style={{
              left: 6 + (cl.x - layout.bounds.minX) * miniScale,
              top: 6 + (cl.y - layout.bounds.minY) * miniScale,
              width: Math.max(4, cl.width * miniScale),
              height: Math.max(4, cl.height * miniScale),
            }}
            className={`absolute ${dark ? 'bg-[#2C2922]' : 'bg-[#EAE4D9]'}`}
          />
        ))}
        {layout.nodes.map((n) => (
          <div
            key={n.item.key}
            style={{
              left: 6 + (n.x - layout.bounds.minX) * miniScale,
              top: 6 + (n.y - layout.bounds.minY) * miniScale,
              width: Math.max(2, n.width * miniScale),
              height: Math.max(2, n.height * miniScale),
            }}
            className={`absolute ${
              highlightedKey === n.item.key
                ? 'bg-[#788574]'
                : dark
                  ? 'bg-[#CFC5B4]/65'
                  : 'bg-[#6E6356]/55'
            }`}
          />
        ))}
        <div
          style={{
            left: 6 + (viewWorldX - layout.bounds.minX) * miniScale,
            top: 6 + (viewWorldY - layout.bounds.minY) * miniScale,
            width: Math.max(8, viewWorldW * miniScale),
            height: Math.max(8, viewWorldH * miniScale),
          }}
          className={`absolute border pointer-events-none ${
            dark ? 'border-[#F5F2EC]' : 'border-[#252525]'
          }`}
        />
      </div>

      {/* Subtle hint for first-time drag */}
      {highlightedKey && activeRelations.length > 0 && (
        <div
          className={`hidden md:flex items-center gap-3 absolute bottom-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 border text-[11px] ${
            dark
              ? 'bg-[#1B1A17]/95 border-[#3A362E] text-[#DFD9CE]'
              : 'bg-[#FFFFFF]/95 border-[#D8D1C6] text-[#3F3C37]'
          }`}
        >
          <span>Showing {activeRelations.length} connected memories</span>
          <button
            type="button"
            onClick={() => setHighlightedKey(null)}
            className="underline underline-offset-2 cursor-pointer"
          >
            Clear
          </button>
        </div>
      )}
    </div>
  );
}
