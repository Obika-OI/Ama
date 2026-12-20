import React, { useMemo, useState } from 'react';
import {
  LineChart,
  ResponsiveContainer,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  Line,
} from 'recharts';
import growthRefAnchorsData from '../constants/data/growthRefAnchors.json';

export type GrowthMetricFilter = 'all' | 'weight' | 'height' | 'head';

interface BabyGrowthCurveProps {
  growthLogs?: any[];
  predictedLogs?: any[];
  babyName?: string;
  babyAge?: string;
  heightClass?: string;
}

interface GrowthRefAnchor {
  m: number;
  w15: number;
  w50: number;
  w85: number;
  h15: number;
  h50: number;
  h85: number;
  hc15: number;
  hc50: number;
  hc85: number;
}

// Infant growth reference curves (0–24 months composite median & P15/P85)
const GROWTH_REF_ANCHORS: GrowthRefAnchor[] = growthRefAnchorsData as GrowthRefAnchor[];

function interpolateRefAtMonth(m: number): GrowthRefAnchor {
  const clamped = Math.max(0, Math.min(24, m));
  for (let i = 0; i < GROWTH_REF_ANCHORS.length - 1; i++) {
    const a = GROWTH_REF_ANCHORS[i];
    const b = GROWTH_REF_ANCHORS[i + 1];
    if (clamped >= a.m && clamped <= b.m) {
      const t = b.m === a.m ? 0 : (clamped - a.m) / (b.m - a.m);
      const lerp = (v1: number, v2: number) => Number((v1 + (v2 - v1) * t).toFixed(1));
      return {
        m: Number(clamped.toFixed(1)),
        w15: lerp(a.w15, b.w15),
        w50: lerp(a.w50, b.w50),
        w85: lerp(a.w85, b.w85),
        h15: lerp(a.h15, b.h15),
        h50: lerp(a.h50, b.h50),
        h85: lerp(a.h85, b.h85),
        hc15: lerp(a.hc15, b.hc15),
        hc50: lerp(a.hc50, b.hc50),
        hc85: lerp(a.hc85, b.hc85),
      };
    }
  }
  return GROWTH_REF_ANCHORS[GROWTH_REF_ANCHORS.length - 1];
}

function parseMonthValue(label?: string): number | null {
  if (!label) return null;
  const s = String(label).trim().toLowerCase();
  if (!s) return null;
  if (s.includes('newborn') || s === 'birth' || s === '0m') return 0;
  const monthMatch = /(\d{1,3}(?:\.\d{1,2})?)\s{0,3}(?:m|mo|mos|month|months)\b/.exec(s);
  if (monthMatch) return Math.min(24, Number.parseFloat(monthMatch[1]));
  const yearMatch = /(\d{1,2}(?:\.\d{1,2})?)\s{0,3}(?:y|yr|yrs|year|years)\b/.exec(s);
  if (yearMatch) return Math.min(24, Number.parseFloat(yearMatch[1]) * 12);
  const weekMatch = /(\d{1,3}(?:\.\d{1,2})?)\s{0,3}(?:w|wk|wks|week|weeks)\b/.exec(s);
  if (weekMatch) return Math.min(24, Number((Number.parseFloat(weekMatch[1]) / 4.33).toFixed(1)));
  const bareNum = /^(\d{1,3}(?:\.\d{1,2})?)$/.exec(s);
  if (bareNum) return Math.min(24, Number.parseFloat(bareNum[1]));
  return null;
}

export const BabyGrowthCurve: React.FC<BabyGrowthCurveProps> = ({
  growthLogs = [],
  predictedLogs = [],
  babyName = 'Baby',
  babyAge = '',
  heightClass = 'h-56',
}) => {
  const [metric, setMetric] = useState<GrowthMetricFilter>('all');

  const chartData = useMemo(() => {
    const parsedAgeFallback = parseMonthValue(babyAge);
    const pointMap = new Map<number, any>();

    // Determine max month to render (default 0..12m, extend to 18m/24m if logs exist above 12m)
    const parsedEntries: Array<{
      monthNum: number;
      label: string;
      weight?: number;
      height?: number;
      head?: number;
      isPrediction?: boolean;
    }> = [];

    const sortedLogs = [...(growthLogs || [])].sort((a, b) => {
      const ta = a?.date ? new Date(a.date).getTime() : 0;
      const tb = b?.date ? new Date(b.date).getTime() : 0;
      return ta - tb;
    });

    sortedLogs.forEach((g, idx) => {
      let m = parseMonthValue(g?.month);
      if (m === null) {
        if (parsedAgeFallback !== null) {
          m = parsedAgeFallback;
        } else {
          m = Math.min(24, idx);
        }
      }
      const roundedM = Math.round(m * 10) / 10;
      parsedEntries.push({
        monthNum: roundedM,
        label: g?.month || `${roundedM}m`,
        weight: typeof g?.weight === 'number' && g.weight > 0 ? g.weight : undefined,
        height: typeof g?.height === 'number' && g.height > 0 ? g.height : undefined,
        head:
          typeof (g?.head ?? g?.headCircumference) === 'number' && (g?.head ?? g?.headCircumference) > 0
            ? (g?.head ?? g?.headCircumference)
            : undefined,
      });
    });

    const lastActualMonth = parsedEntries.length > 0 ? parsedEntries[parsedEntries.length - 1].monthNum : 0;

    (predictedLogs || []).forEach((p, idx) => {
      let m = parseMonthValue(p?.month);
      if (m === null) {
        m = Math.min(24, Math.round((lastActualMonth + idx + 1) * 10) / 10);
      }
      const roundedM = Math.round(m * 10) / 10;
      parsedEntries.push({
        monthNum: roundedM,
        label: p?.month || `${roundedM}m (Forecast)`,
        weight: typeof p?.weight === 'number' && p.weight > 0 ? p.weight : undefined,
        height: typeof p?.height === 'number' && p.height > 0 ? p.height : undefined,
        head:
          typeof (p?.head ?? p?.headCircumference) === 'number' && (p?.head ?? p?.headCircumference) > 0
            ? (p?.head ?? p?.headCircumference)
            : undefined,
        isPrediction: true,
      });
    });

    const maxEntryMonth = parsedEntries.reduce((acc, item) => Math.max(acc, item.monthNum), 0);
    const maxDisplayMonth = maxEntryMonth > 18 ? 24 : maxEntryMonth > 12 ? 18 : 12;

    for (let m = 0; m <= maxDisplayMonth; m++) {
      const ref = interpolateRefAtMonth(m);
      pointMap.set(m, {
        monthNum: m,
        label: `${m}m`,
        refW15: ref.w15,
        refW50: ref.w50,
        refW85: ref.w85,
        refH15: ref.h15,
        refH50: ref.h50,
        refH85: ref.h85,
        refHc15: ref.hc15,
        refHc50: ref.hc50,
        refHc85: ref.hc85,
      });
    }

    parsedEntries.forEach((entry) => {
      const existing = pointMap.get(entry.monthNum) || (() => {
        const ref = interpolateRefAtMonth(entry.monthNum);
        return {
          monthNum: entry.monthNum,
          label: entry.label || `${entry.monthNum}m`,
          refW15: ref.w15,
          refW50: ref.w50,
          refW85: ref.w85,
          refH15: ref.h15,
          refH50: ref.h50,
          refH85: ref.h85,
          refHc15: ref.hc15,
          refHc50: ref.hc50,
          refHc85: ref.hc85,
        };
      })();

      if (entry.isPrediction) {
        if (entry.weight !== undefined) existing.forecastWeight = entry.weight;
        if (entry.height !== undefined) existing.forecastHeight = entry.height;
        if (entry.head !== undefined) existing.forecastHead = entry.head;
      } else {
        if (entry.weight !== undefined) existing.weight = entry.weight;
        if (entry.height !== undefined) existing.height = entry.height;
        if (entry.head !== undefined) existing.head = entry.head;
        if (entry.label) existing.babyLabel = entry.label;
      }
      pointMap.set(entry.monthNum, existing);
    });

    return Array.from(pointMap.values()).sort((a, b) => a.monthNum - b.monthNum);
  }, [growthLogs, predictedLogs, babyAge]);

  const hasForecast = (predictedLogs || []).length > 0;
  const hasLogs = (growthLogs || []).length > 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {([
            { id: 'all', label: 'All Metrics' },
            { id: 'weight', label: 'Weight (kg)' },
            { id: 'height', label: 'Height (cm)' },
            { id: 'head', label: 'Head (cm)' },
          ] as Array<{ id: GrowthMetricFilter; label: string }>).map((tab) => {
            const active = metric === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMetric(tab.id)}
                className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider cursor-pointer transition-all border ${
                  active
                    ? 'bg-primary text-white border-primary shadow-2xs'
                    : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[10px] font-bold text-gray-500">
          {(metric === 'all' || metric === 'weight') && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0ea5e9] inline-block" />
              Weight
            </span>
          )}
          {(metric === 'all' || metric === 'height') && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#37b1f5] inline-block" />
              Height
            </span>
          )}
          {(metric === 'all' || metric === 'head') && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#64748b] inline-block" />
              Head
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-0 border-t-2 border-dashed border-sky-300 inline-block" />
            Reference
          </span>
        </div>
      </div>

      <div className={`${heightClass} w-full pr-2`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 10, fill: '#6b7280', fontWeight: 600 }}
            />

            {metric === 'all' ? (
              <>
                <YAxis
                  yAxisId="left"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 9, fill: '#0ea5e9' }}
                  domain={['auto', 'auto']}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 9, fill: '#64748b' }}
                  domain={['auto', 'auto']}
                />
              </>
            ) : (
              <YAxis
                yAxisId="single"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 10, fill: '#6b7280' }}
                domain={['auto', 'auto']}
              />
            )}

            <RechartsTooltip
              contentStyle={{
                borderRadius: '16px',
                border: '1px solid #f1f5f9',
                boxShadow: '0 4px 12px rgb(0 0 0 / 0.08)',
                fontSize: '11px',
              }}
              labelFormatter={(label, payload) => {
                const babyLabel = payload?.[0]?.payload?.babyLabel;
                return babyLabel && babyLabel !== label ? `${label} (${babyLabel})` : `${label}`;
              }}
            />

            {metric === 'all' && (
              <>
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="refW50"
                  stroke="#bae6fd"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={false}
                  name="Ref Weight P50 (kg)"
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="refH50"
                  stroke="#e0f2fe"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={false}
                  name="Ref Height P50 (cm)"
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="weight"
                  stroke="#0ea5e9"
                  strokeWidth={3.5}
                  connectNulls
                  dot={{ r: 5, fill: '#0ea5e9', strokeWidth: 2, stroke: '#fff' }}
                  name={`${babyName} Weight (kg)`}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="height"
                  stroke="#37b1f5"
                  strokeWidth={3}
                  connectNulls
                  dot={{ r: 4, fill: '#37b1f5', strokeWidth: 2, stroke: '#fff' }}
                  name={`${babyName} Height (cm)`}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="head"
                  stroke="#64748b"
                  strokeWidth={2.5}
                  connectNulls
                  dot={{ r: 3.5, fill: '#64748b', strokeWidth: 2, stroke: '#fff' }}
                  name={`${babyName} Head (cm)`}
                />
                {hasForecast && (
                  <>
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="forecastWeight"
                      stroke="#ec4899"
                      strokeWidth={2.5}
                      strokeDasharray="4 4"
                      connectNulls
                      dot={{ r: 4, fill: '#ec4899', strokeWidth: 2, stroke: '#fff' }}
                      name="Forecast Weight (kg)"
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="forecastHeight"
                      stroke="#f472b6"
                      strokeWidth={2.5}
                      strokeDasharray="4 4"
                      connectNulls
                      dot={{ r: 4, fill: '#f472b6', strokeWidth: 2, stroke: '#fff' }}
                      name="Forecast Height (cm)"
                    />
                  </>
                )}
              </>
            )}

            {metric !== 'all' && (() => {
              const singleMetricConfig = {
                weight: {
                  ref85: 'refW85',
                  ref50: 'refW50',
                  ref15: 'refW15',
                  dataKey: 'weight',
                  forecastKey: 'forecastWeight',
                  unit: 'kg',
                  label: 'Weight',
                  stroke: '#0ea5e9',
                  forecastStroke: '#ec4899',
                },
                height: {
                  ref85: 'refH85',
                  ref50: 'refH50',
                  ref15: 'refH15',
                  dataKey: 'height',
                  forecastKey: 'forecastHeight',
                  unit: 'cm',
                  label: 'Height',
                  stroke: '#37b1f5',
                  forecastStroke: '#f472b6',
                },
                head: {
                  ref85: 'refHc85',
                  ref50: 'refHc50',
                  ref15: 'refHc15',
                  dataKey: 'head',
                  forecastKey: 'forecastHead',
                  unit: 'cm',
                  label: 'Head',
                  stroke: '#64748b',
                  forecastStroke: '#f472b6',
                },
              }[metric];
              return (
                <>
                  <Line yAxisId="single" type="monotone" dataKey={singleMetricConfig.ref85} stroke="#cbd5e1" strokeWidth={1.5} strokeDasharray="4 4" dot={false} name={`Ref P85 (${singleMetricConfig.unit})`} />
                  <Line yAxisId="single" type="monotone" dataKey={singleMetricConfig.ref50} stroke="#7dd3fc" strokeWidth={2} strokeDasharray="5 4" dot={false} name={`Median P50 (${singleMetricConfig.unit})`} />
                  <Line yAxisId="single" type="monotone" dataKey={singleMetricConfig.ref15} stroke="#cbd5e1" strokeWidth={1.5} strokeDasharray="4 4" dot={false} name={`Ref P15 (${singleMetricConfig.unit})`} />
                  <Line
                    yAxisId="single"
                    type="monotone"
                    dataKey={singleMetricConfig.dataKey}
                    stroke={singleMetricConfig.stroke}
                    strokeWidth={3.5}
                    connectNulls
                    dot={{ r: 5, fill: singleMetricConfig.stroke, strokeWidth: 2, stroke: '#fff' }}
                    name={`${babyName} ${singleMetricConfig.label} (${singleMetricConfig.unit})`}
                  />
                  {hasForecast && (
                    <Line
                      yAxisId="single"
                      type="monotone"
                      dataKey={singleMetricConfig.forecastKey}
                      stroke={singleMetricConfig.forecastStroke}
                      strokeWidth={2.5}
                      strokeDasharray="4 4"
                      connectNulls
                      dot={{ r: 4, fill: singleMetricConfig.forecastStroke, strokeWidth: 2, stroke: '#fff' }}
                      name={`Forecast ${singleMetricConfig.label} (${singleMetricConfig.unit})`}
                    />
                  )}
                </>
              );
            })()}
          </LineChart>
        </ResponsiveContainer>
      </div>

      {!hasLogs && (
        <p className="text-[11px] text-gray-500 font-medium text-center">
          Showing standard infant growth reference curve. Log measurements to plot {babyName}&apos;s growth.
        </p>
      )}
    </div>
  );
};
