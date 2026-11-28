import React, { useMemo, useState } from 'react';
import { Award, ChevronDown, Flame, Target, TrendingUp, Trophy, X } from 'lucide-react';
import { Exercise, WorkoutSessionRecord } from '../types/kora';
import { computeExerciseAnalytics, thinAxisIndices } from '../services/gamification';
import { ExerciseIllustration } from './ExerciseIllustration';
import { Segmented } from './ui';

interface ExerciseHistoryModalProps {
  exercise: Exercise | null;
  history: WorkoutSessionRecord[];
  onClose: () => void;
}

type ChartMetric = 'maxWeight' | 'estimated1RM' | 'volumeKg';

export const ExerciseHistoryModal: React.FC<ExerciseHistoryModalProps> = ({
  exercise,
  history,
  onClose
}) => {
  const [metric, setMetric] = useState<ChartMetric>('maxWeight');

  const analytics = useMemo(() => {
    if (!exercise) return null;
    return computeExerciseAnalytics(exercise, history);
  }, [exercise, history]);

  if (!exercise || !analytics) return null;

  const { points } = analytics;
  const chartWidth = 340;
  const chartHeight = 148;
  const padLeft = 40;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 24;
  const innerW = chartWidth - padLeft - padRight;
  const innerH = chartHeight - padTop - padBottom;

  const values = points.map((p) => p[metric]);
  const rawMin = values.length > 0 ? Math.min(...values) : 0;
  const rawMax = values.length > 0 ? Math.max(...values) : 100;
  const span = rawMax - rawMin;
  const minVal = span === 0 ? Math.max(0, rawMin * 0.85) : Math.max(0, rawMin - span * 0.14);
  const maxVal = span === 0 ? rawMax * 1.15 || 50 : rawMax + span * 0.14;
  const valRange = Math.max(1, maxVal - minVal);

  const coords = points.map((pt, idx) => {
    const x =
      points.length <= 1
        ? padLeft + innerW / 2
        : padLeft + (idx / (points.length - 1)) * innerW;
    const y = padTop + innerH - ((pt[metric] - minVal) / valRange) * innerH;
    return { x, y, pt, idx };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`
      : '';

  const yTicks = [maxVal, (maxVal + minVal) / 2, minVal].map((v) =>
    metric === 'volumeKg' ? Math.round(v) : Math.round(v * 2) / 2
  );
  const xIndices = thinAxisIndices(points.length, 4);

  const bestCoord = coords.reduce(
    (best, c) => (c.pt[metric] >= best.pt[metric] ? c : best),
    coords[0]
  );

  const unit = metric === 'volumeKg' ? 'kg' : 'kg';
  const metricLabel =
    metric === 'maxWeight' ? 'Top-Gewicht' : metric === 'estimated1RM' ? 'e1RM' : 'Volumen';

  const tierTone =
    analytics.tierLabel === 'PR-Modus'
      ? 'liquid-pill text-accent border-accent/30'
      : 'liquid-pill text-accent';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass-elevated kora-sheet rounded-3xl p-5 w-full max-w-md space-y-4 max-h-[88vh] overflow-y-auto overflow-x-hidden"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-14 h-12 rounded-2xl liquid-pill flex items-center justify-center p-1.5 shrink-0">
              <ExerciseIllustration pattern={exercise.pattern} className="w-full h-full" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${tierTone}`}>
                  {analytics.tierLabel === 'PR-Modus' ? '🏆 PR-Modus' : analytics.tierLabel}
                </span>
                <span className="text-xs kora-muted">{exercise.category}</span>
              </div>
              <h3 className="text-[17px] font-bold tracking-tight leading-snug mt-1">
                {exercise.name}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Verlauf schließen"
            className="liquid-pill w-11 h-11 rounded-full flex items-center justify-center cursor-pointer active:scale-95 transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3 Gamified PR Hero Tiles */}
        <div className="grid grid-cols-3 gap-2">
          <div className="liquid-pill rounded-2xl p-3 space-y-1">
            <div className="flex items-center gap-1 text-[11px] kora-muted">
              <Trophy className="w-3.5 h-3.5 text-accent shrink-0" />
              <span className="truncate">All-Time PR</span>
            </div>
            <p className="text-lg font-bold tabular-nums leading-tight">
              {analytics.allTimePR > 0 ? `${analytics.allTimePR} kg` : '—'}
            </p>
            <p className="text-[11px] kora-muted tabular-nums">
              e1RM {analytics.best1RM > 0 ? `${analytics.best1RM} kg` : '—'}
            </p>
          </div>

          <div className="liquid-pill rounded-2xl p-3 space-y-1">
            <div className="flex items-center gap-1 text-[11px] kora-muted">
              <TrendingUp className="w-3.5 h-3.5 text-accent shrink-0" />
              <span className="truncate">Kraft-Basis</span>
            </div>
            <p className="text-lg font-bold tabular-nums leading-tight">
              {analytics.peakRatioPct > 0 ? `${analytics.peakRatioPct}%` : `${analytics.currentWeight} kg`}
            </p>
            <p className="text-[11px] kora-muted tabular-nums">
              {analytics.trendPercent > 0
                ? `+${analytics.trendPercent}% Trend`
                : analytics.trendPercent < 0
                  ? `${analytics.trendPercent}% Trend`
                  : 'Aktuell stabil'}
            </p>
          </div>

          <div className="liquid-pill rounded-2xl p-3 space-y-1">
            <div className="flex items-center gap-1 text-[11px] kora-muted">
              <Flame className="w-3.5 h-3.5 text-accent shrink-0" />
              <span className="truncate">Sessions</span>
            </div>
            <p className="text-lg font-bold tabular-nums leading-tight">
              {analytics.sessionsCount}
            </p>
            <p className="text-[11px] kora-muted tabular-nums">
              {analytics.bestVolumeKg > 0 ? `Top ${analytics.bestVolumeKg} kg` : `${exercise.sets.length} Sätze`}
            </p>
          </div>
        </div>

        {/* Chart Card */}
        <div className="liquid-pill rounded-2xl p-3.5 space-y-3">
          <Segmented
            size="sm"
            options={[
              { id: 'maxWeight', label: 'Max kg' },
              { id: 'estimated1RM', label: 'e1RM' },
              { id: 'volumeKg', label: 'Volumen' }
            ]}
            value={metric}
            onChange={setMetric}
          />

          <div className="w-full overflow-hidden">
            <svg
              viewBox={`0 0 ${chartWidth} ${chartHeight}`}
              className="w-full h-40"
              role="img"
              aria-label={`Kraft-Verlauf für ${exercise.name}: ${metricLabel}`}
            >
              <defs>
                <linearGradient id={`koraGrad_${exercise.id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--kora-accent)" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="var(--kora-accent)" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {/* Horizontal grid lines + max 3 clean Y-axis labels */}
              {[0, 0.5, 1].map((t, i) => {
                const y = padTop + t * innerH;
                return (
                  <g key={i}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={chartWidth - padRight}
                      y2={y}
                      stroke="currentColor"
                      strokeOpacity="0.1"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padLeft - 6}
                      y={y + 3.5}
                      textAnchor="end"
                      fill="currentColor"
                      opacity="0.55"
                      fontSize="10"
                      fontFamily="ui-monospace, monospace"
                    >
                      {yTicks[i]}
                    </text>
                  </g>
                );
              })}

              {areaPath && (
                <path d={areaPath} fill={`url(#koraGrad_${exercise.id})`} />
              )}

              {coords.length > 1 && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="var(--kora-accent)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Data points */}
              {coords.map((c) => {
                const isBest = bestCoord && c.idx === bestCoord.idx;
                return (
                  <g key={c.idx}>
                    {isBest && (
                      <circle
                        cx={c.x}
                        cy={c.y}
                        r="8"
                        fill="var(--kora-accent)"
                        fillOpacity="0.18"
                      />
                    )}
                    <circle
                      cx={c.x}
                      cy={c.y}
                      r={isBest ? '4.5' : '3.2'}
                      fill={isBest ? 'var(--kora-accent)' : 'var(--kora-bg)'}
                      stroke="var(--kora-accent)"
                      strokeWidth="2"
                    />
                  </g>
                );
              })}

              {/* Best point callout */}
              {bestCoord && (
                <text
                  x={Math.min(chartWidth - padRight - 4, Math.max(padLeft + 4, bestCoord.x))}
                  y={Math.max(11, bestCoord.y - 10)}
                  textAnchor={
                    bestCoord.x > chartWidth - 70
                      ? 'end'
                      : bestCoord.x < padLeft + 40
                        ? 'start'
                        : 'middle'
                  }
                  fill="var(--kora-accent)"
                  fontSize="10.5"
                  fontWeight="700"
                >
                  {bestCoord.pt[metric]} {unit}
                </text>
              )}

              {/* Thinned X-axis dates (max 4, never colliding) */}
              {xIndices.map((idx) => {
                const c = coords[idx];
                if (!c) return null;
                return (
                  <text
                    key={idx}
                    x={c.x}
                    y={chartHeight - 4}
                    textAnchor={
                      idx === 0 && coords.length > 1
                        ? 'start'
                        : idx === coords.length - 1 && coords.length > 1
                          ? 'end'
                          : 'middle'
                    }
                    fill="currentColor"
                    opacity="0.55"
                    fontSize="10"
                  >
                    {c.pt.dateShort}
                  </text>
                );
              })}
            </svg>
          </div>

          <table className="sr-only">
            <caption>{exercise.name} Verlauf</caption>
            <thead>
              <tr>
                <th>Datum</th>
                <th>Max kg</th>
                <th>e1RM</th>
                <th>Volumen</th>
              </tr>
            </thead>
            <tbody>
              {points.map((p, i) => (
                <tr key={i}>
                  <td>{p.fullDate}</td>
                  <td>{p.maxWeight}</td>
                  <td>{p.estimated1RM}</td>
                  <td>{p.volumeKg}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Next Milestone Quest Card */}
        <div className="liquid-pill rounded-2xl p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold flex items-center gap-1.5">
              <Target className="w-4 h-4 text-accent shrink-0" />
              <span>Nächster Meilenstein</span>
            </span>
            {analytics.prSession && (
              <span className="text-[11px] kora-muted flex items-center gap-1 truncate">
                <Award className="w-3.5 h-3.5 text-accent shrink-0" />
                <span className="truncate">{analytics.prSession.gym}</span>
              </span>
            )}
          </div>
          <p className="text-[13px] leading-snug">{analytics.milestoneLabel}</p>
          {analytics.allTimePR > 0 && (
            <div className="h-2 rounded-full kora-liquid-bar-track overflow-hidden">
              <div
                className="h-full rounded-full kora-liquid-bar-fill"
                style={{ width: `${Math.max(8, analytics.peakRatioPct)}%` }}
              />
            </div>
          )}
        </div>

        {/* Collapsible Compact Session Summary (collapsed by default) */}
        <details className="liquid-pill rounded-2xl p-3.5 group">
          <summary className="flex items-center justify-between cursor-pointer list-none text-[13px] font-semibold">
            <span>Kompakt-Historie ({points.length})</span>
            <ChevronDown className="w-4 h-4 kora-muted transition-transform group-open:rotate-180" />
          </summary>

          <div className="mt-3 divide-y kora-hairline-divider">
            {points
              .slice()
              .reverse()
              .slice(0, 8)
              .map((p, idx) => (
                <div
                  key={idx}
                  className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium truncate">
                      {p.fullDate}
                    </p>
                    <p className="text-[11px] kora-muted truncate">
                      {p.gym} • {p.sets} Sätze
                    </p>
                  </div>
                  <div className="text-right shrink-0 tabular-nums font-mono">
                    <p className="font-semibold text-[13px]">
                      {p.isPR ? '🏆 ' : ''}
                      {p.maxWeight} kg
                    </p>
                    <p className="text-[11px] kora-muted">{p.volumeKg} kg Vol.</p>
                  </div>
                </div>
              ))}
          </div>
        </details>
      </div>
    </div>
  );
};
