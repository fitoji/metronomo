import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { position } from '@ui-sdk/core';
import { BarChart3, Maximize2, Spline, TrendingUp } from 'lucide-react';
import { formatDuration } from '@/hooks/usePracticeTimer';
import type { DailyPracticeStat } from '@/lib/practiceStats';
import { cn } from '@/lib/utils';

export type PracticeChartStyle = 'bar' | 'line' | 'curve';

const CHART_STYLE_STORAGE_KEY = 'metronomo:practice-chart-style:v1';

const CHART_STYLE_OPTIONS: readonly {
  id: PracticeChartStyle;
  label: string;
  title: string;
}[] = [
  { id: 'bar', label: 'Barras', title: 'Estilo barras' },
  { id: 'line', label: 'Línea', title: 'Estilo línea recta' },
  { id: 'curve', label: 'Curva', title: 'Estilo curva suave' },
];

function readStoredChartStyle(): PracticeChartStyle {
  try {
    const raw = window.localStorage.getItem(CHART_STYLE_STORAGE_KEY);
    return raw === 'bar' || raw === 'line' || raw === 'curve' ? raw : 'bar';
  } catch {
    return 'bar';
  }
}

function writeStoredChartStyle(style: PracticeChartStyle): void {
  try {
    window.localStorage.setItem(CHART_STYLE_STORAGE_KEY, style);
  } catch {
    // Ignore storage errors.
  }
}

function formatHours(totalSeconds: number): string {
  const hours = totalSeconds / 3600;
  if (hours >= 10) return `${hours.toFixed(0)} h`;
  if (hours >= 1) return `${hours.toFixed(1)} h`;
  const mins = Math.round(totalSeconds / 60);
  return `${mins} min`;
}

interface ChartPoint {
  x: number;
  y: number;
}

function buildLinePath(points: readonly ChartPoint[]): string {
  if (points.length === 0) return '';
  return points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
    .join(' ');
}

function buildSmoothCurvePath(points: readonly ChartPoint[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  if (points.length === 2) return buildLinePath(points);

  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = Math.max(4, Math.min(96, p1.y + (p2.y - p0.y) / 6));
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = Math.max(4, Math.min(96, p2.y - (p3.y - p1.y) / 6));

    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

interface PracticeActivityChartProps {
  days: DailyPracticeStat[];
  expanded?: boolean;
  onExpand?: () => void;
  className?: string;
}

export function PracticeActivityChart({
  days,
  expanded = false,
  onExpand,
  className,
}: PracticeActivityChartProps) {
  const orderedDays = useMemo(() => [...days].reverse(), [days]);
  const maxSeconds = useMemo(
    () => Math.max(1, ...orderedDays.map((d) => d.totalSeconds)),
    [orderedDays]
  );
  const yTicks = useMemo(
    () => [formatHours(maxSeconds), formatHours(maxSeconds / 2), '0'],
    [maxSeconds]
  );

  const [chartStyle, setChartStyle] = useState<PracticeChartStyle>(readStoredChartStyle);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const markerRefs = useRef<Array<HTMLDivElement | null>>([]);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const arrowRef = useRef<HTMLDivElement | null>(null);
  const posRef = useRef<ReturnType<typeof position> | null>(null);
  const activeIndexRef = useRef<number | null>(null);

  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    const tooltipEl = tooltipRef.current;
    if (activeIndex === null || !tooltipEl) {
      posRef.current?.();
      posRef.current = null;
      return;
    }

    if (!posRef.current) {
      posRef.current = position(
        () => {
          const idx = activeIndexRef.current;
          return idx !== null ? markerRefs.current[idx] : null;
        },
        tooltipEl,
        () => ({
          side: 'top',
          align: 'center',
          sideOffset: 8,
          collisionPadding: 8,
          arrow: () => arrowRef.current,
          arrowPadding: 6,
        })
      );
    } else {
      posRef.current.follow();
    }
  }, [activeIndex, orderedDays, chartStyle]);

  useEffect(() => {
    return () => {
      posRef.current?.();
      posRef.current = null;
    };
  }, []);

  if (orderedDays.length === 0) return null;

  const handleChangeStyle = (next: PracticeChartStyle) => {
    setChartStyle(next);
    writeStoredChartStyle(next);
  };

  const activeDay = activeIndex !== null ? orderedDays[activeIndex] ?? null : null;
  const fallbackIndex = orderedDays.length - 1;
  const currentValueIndex = activeIndex ?? fallbackIndex;
  const currentValueDay = orderedDays[currentValueIndex];

  const svgPoints: ChartPoint[] = orderedDays.map((day, index) => {
    const x = ((index + 0.5) / orderedDays.length) * 100;
    const ratio = day.totalSeconds > 0 ? day.totalSeconds / maxSeconds : 0;
    const y = 92 - ratio * 76;
    return { x, y };
  });

  const linePath =
    chartStyle === 'curve' ? buildSmoothCurvePath(svgPoints) : buildLinePath(svgPoints);
  const areaPath =
    svgPoints.length > 0
      ? `${linePath} L ${svgPoints[svgPoints.length - 1].x.toFixed(2)} 96 L ${svgPoints[0].x.toFixed(2)} 96 Z`
      : '';

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (orderedDays.length === 0) return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setActiveIndex((prev) => {
        const base = prev ?? orderedDays.length - 1;
        return Math.max(0, base - 1);
      });
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setActiveIndex((prev) => {
        const base = prev ?? -1;
        return Math.min(orderedDays.length - 1, base + 1);
      });
    } else if (event.key === 'Home') {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setActiveIndex(orderedDays.length - 1);
    } else if (event.key === 'Escape') {
      setActiveIndex(null);
    }
  };

  return (
    <div
      data-testid="practice-activity-chart"
      data-chart-style={chartStyle}
      className={cn(
        'rounded-xl border border-stone-800/70 bg-stone-950/45',
        expanded ? 'p-4 sm:p-5' : 'mb-3 p-2.5',
        onExpand && 'cursor-pointer transition-colors hover:border-amber-400/35',
        className
      )}
    >
      <div
        className={cn(
          'flex flex-wrap items-center justify-between gap-2',
          expanded ? 'mb-4 text-xs' : 'mb-2 text-[10px]'
        )}
      >
        <span className="font-medium uppercase tracking-wider text-stone-500">
          Actividad
        </span>

        <div className="flex items-center gap-1.5">
          <div
            role="group"
            aria-label="Estilo del gráfico"
            className="inline-flex items-center rounded-lg border border-stone-800 bg-stone-900/70 p-0.5"
          >
            {CHART_STYLE_OPTIONS.map((opt) => {
              const selected = chartStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleChangeStyle(opt.id)}
                  aria-label={opt.title}
                  aria-pressed={selected}
                  title={opt.title}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                    selected
                      ? 'bg-amber-400/20 text-amber-200'
                      : 'text-stone-400 hover:text-stone-200'
                  )}
                >
                  {opt.id === 'bar' ? (
                    <BarChart3 className="h-3 w-3" aria-hidden="true" />
                  ) : opt.id === 'line' ? (
                    <TrendingUp className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <Spline className="h-3 w-3" aria-hidden="true" />
                  )}
                  {expanded && <span className="text-[11px]">{opt.label}</span>}
                </button>
              );
            })}
          </div>

          {onExpand && (
            <button
              type="button"
              onClick={onExpand}
              aria-label="Ampliar gráfico de actividad"
              title="Ampliar gráfico"
              className="inline-flex h-5 w-5 items-center justify-center rounded-md border border-stone-800 bg-stone-900/70 text-stone-400 transition-colors hover:border-amber-400/40 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
            >
              <Maximize2 className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="flex items-stretch gap-1.5 sm:gap-2">
        {/* Y-axis labels */}
        <div
          aria-hidden="true"
          className={cn(
            'flex shrink-0 flex-col justify-between text-right tabular-nums text-stone-500 select-none',
            expanded ? 'w-11 pb-6 pt-6 text-[11px]' : 'w-8 pb-4 pt-3 text-[8px]'
          )}
        >
          {yTicks.map((tick, idx) => (
            <span key={`${idx}-${tick}`} className="leading-none">
              {tick}
            </span>
          ))}
        </div>

        <div
          role="slider"
          tabIndex={0}
          aria-label="Actividad de práctica por fecha"
          aria-valuemin={0}
          aria-valuemax={Math.max(0, orderedDays.length - 1)}
          aria-valuenow={currentValueIndex}
          aria-valuetext={
            currentValueDay
              ? `${currentValueDay.label}: ${formatDuration(currentValueDay.totalSeconds)}, ${currentValueDay.pomodoros} pomodoro${currentValueDay.pomodoros === 1 ? '' : 's'}`
              : ''
          }
          onKeyDown={handleKeyDown}
          onFocus={() => setActiveIndex((prev) => prev ?? orderedDays.length - 1)}
          onBlur={() => setActiveIndex(null)}
          onPointerLeave={() => setActiveIndex(null)}
          className={cn(
            'relative min-w-0 flex-1 rounded-lg px-1 outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
            expanded ? 'h-72 pt-6 sm:h-80' : 'h-24 pt-3'
          )}
        >
          {/* Horizontal gridlines + Y-axis / X-axis lines */}
          <div
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute inset-x-1 flex flex-col justify-between border-l border-b border-stone-800/90',
              expanded ? 'bottom-6 top-6' : 'bottom-4 top-3'
            )}
          >
            <div className="w-full border-t border-dashed border-stone-800/60" />
            <div className="w-full border-t border-dashed border-stone-800/50" />
            <div className="w-full" />
          </div>

          {chartStyle === 'bar' ? (
            <div className="relative z-10 flex h-full items-end justify-between gap-1.5 pl-1 sm:gap-3">
              {orderedDays.map((day, index) => {
                const heightPct =
                  day.totalSeconds > 0
                    ? Math.max(12, Math.round((day.totalSeconds / maxSeconds) * 100))
                    : 4;
                const isActive = activeIndex === index;

                return (
                  <div
                    key={day.dateKey}
                    data-testid={`chart-bar-${day.dateKey}`}
                    onPointerEnter={() => setActiveIndex(index)}
                    onPointerMove={() => setActiveIndex(index)}
                    onClick={() => {
                      setActiveIndex(index);
                      onExpand?.();
                    }}
                    className="flex h-full flex-1 flex-col items-center justify-end gap-1.5 select-none"
                  >
                    <div className="relative flex w-full flex-1 items-end justify-center">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={cn(
                          'relative flex w-full flex-col items-center justify-start rounded-t-md transition-all duration-150',
                          expanded ? 'max-w-16 rounded-t-lg' : 'max-w-8',
                          day.totalSeconds > 0
                            ? isActive
                              ? 'bg-gradient-to-t from-amber-500 to-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.45)]'
                              : 'bg-gradient-to-t from-amber-500/65 to-amber-300/80 hover:from-amber-500 hover:to-amber-200'
                            : 'bg-stone-800/70'
                        )}
                      >
                        {expanded && day.totalSeconds > 0 && (
                          <span className="pointer-events-none absolute -top-6 whitespace-nowrap text-[10px] font-medium tabular-nums text-stone-300">
                            {formatHours(day.totalSeconds)} · {day.pomodoros}p
                          </span>
                        )}
                        <div
                          ref={(el) => {
                            markerRefs.current[index] = el;
                          }}
                          className={cn(
                            '-translate-y-1/2 rounded-full border transition-transform',
                            expanded ? 'h-3 w-3' : 'h-2.5 w-2.5',
                            day.pomodoros > 0
                              ? isActive
                                ? 'scale-125 border-amber-100 bg-amber-300'
                                : 'border-amber-200/90 bg-stone-950'
                              : 'border-transparent bg-transparent'
                          )}
                          aria-hidden="true"
                        />
                      </div>
                    </div>
                    <span
                      className={cn(
                        'w-full truncate text-center tabular-nums transition-colors',
                        expanded ? 'h-4 text-xs leading-4' : 'h-3 text-[9px] leading-3',
                        isActive ? 'font-semibold text-amber-200' : 'text-stone-500'
                      )}
                    >
                      {day.label}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="relative z-10 flex h-full flex-col pl-1">
              <div className="relative min-h-0 flex-1">
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="pointer-events-none h-full w-full overflow-visible"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="practice-chart-area" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.32" />
                      <stop offset="100%" stopColor="#fbbf24" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  {areaPath && <path d={areaPath} fill="url(#practice-chart-area)" />}
                  {linePath && (
                    <path
                      d={linePath}
                      fill="none"
                      stroke="#fbbf24"
                      strokeWidth={expanded ? 1.5 : 2.2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                </svg>

                <div className="absolute inset-0 flex">
                  {orderedDays.map((day, index) => {
                    const point = svgPoints[index];
                    const isActive = activeIndex === index;
                    return (
                      <div
                        key={day.dateKey}
                        data-testid={`chart-bar-${day.dateKey}`}
                        onPointerEnter={() => setActiveIndex(index)}
                        onPointerMove={() => setActiveIndex(index)}
                        onClick={() => {
                          setActiveIndex(index);
                          onExpand?.();
                        }}
                        className="relative flex-1 select-none"
                      >
                        {isActive && (
                          <div
                            className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-amber-400/25"
                            aria-hidden="true"
                          />
                        )}
                        <div
                          ref={(el) => {
                            markerRefs.current[index] = el;
                          }}
                          style={{ top: `${point.y}%` }}
                          className={cn(
                            'absolute left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-transform',
                            expanded ? 'h-3.5 w-3.5' : 'h-2.5 w-2.5',
                            isActive
                              ? 'scale-125 border-amber-100 bg-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.65)]'
                              : 'border-amber-300 bg-stone-950'
                          )}
                        />
                        {expanded && day.totalSeconds > 0 && (
                          <span
                            style={{ top: `calc(${point.y}% - 22px)` }}
                            className="pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] font-medium tabular-nums text-stone-300"
                          >
                            {formatHours(day.totalSeconds)} · {day.pomodoros}p
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-1.5 flex">
                {orderedDays.map((day, index) => (
                  <span
                    key={day.dateKey}
                    className={cn(
                      'flex-1 truncate text-center tabular-nums transition-colors',
                      expanded ? 'h-4 text-xs leading-4' : 'h-3 text-[9px] leading-3',
                      activeIndex === index ? 'font-semibold text-amber-200' : 'text-stone-500'
                    )}
                  >
                    {day.label}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {activeDay && (
        <div
          ref={tooltipRef}
          role="tooltip"
          data-testid="practice-chart-tooltip"
          className="pointer-events-none z-50 rounded-xl border border-amber-400/35 bg-[#191613]/96 px-2.5 py-2 text-[11px] text-stone-100 shadow-xl backdrop-blur-md"
        >
          <p className="font-semibold text-amber-200">{activeDay.label}</p>
          <p className="mt-0.5 tabular-nums text-stone-200">
            {formatDuration(activeDay.totalSeconds)}{' '}
            <span className="text-stone-400">({formatHours(activeDay.totalSeconds)})</span>
          </p>
          <p className="tabular-nums text-amber-300">
            {activeDay.pomodoros} pomodoro{activeDay.pomodoros === 1 ? '' : 's'}
          </p>
          {activeDay.topics.length > 0 && (
            <p className="mt-0.5 max-w-44 truncate text-[10px] text-stone-400">
              {activeDay.topics.join(' · ')}
            </p>
          )}
          <div
            ref={arrowRef}
            className="h-2 w-2 rotate-45 border-b border-r border-amber-400/35 bg-[#191613] data-[side=bottom]:-top-1 data-[side=bottom]:border-b-0 data-[side=bottom]:border-r-0 data-[side=bottom]:border-l data-[side=bottom]:border-t data-[side=top]:-bottom-1"
            aria-hidden="true"
          />
        </div>
      )}
    </div>
  );
}
