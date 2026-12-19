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
const GROWTH_REF_ANCHORS: GrowthRefAnchor[] = [
  { m: 0, w15: 2.8, w50: 3.3, w85: 3.8, h15: 47.6, h50: 49.5, h85: 51.4, hc15: 33.0, hc50: 34.2, hc85: 35.4 },
  { m: 1, w15: 3.7, w50: 4.3, w85: 5.0, h15: 52.1, h50: 54.2, h85: 56.3, hc15: 35.6, hc50: 36.9, hc85: 38.2 },
  { m: 2, w15: 4.6, w50: 5.3, w85: 6.1, h15: 55.6, h50: 57.8, h85: 60.0, hc15: 37.4, hc50: 38.7, hc85: 40.0 },
  { m: 3, w15: 5.3, w50: 6.1, w85: 7.0, h15: 58.3, h50: 60.6, h85: 62.9, hc15: 38.7, hc50: 40.0, hc85: 41.3 },
  { m: 4, w15: 5.9, w50: 6.7, w85: 7.7, h15: 60.6, h50: 63.0, h85: 65.4, hc15: 39.8, hc50: 41.1, hc85: 42.5 },
  { m: 5, w15: 6.3, w50: 7.2, w85: 8.2, h15: 62.5, h50: 65.0, h85: 67.5, hc15: 40.7, hc50: 42.0, hc85: 43.4 },
  { m: 6, w15: 6.7, w50: 7.6, w85: 8.7, h15: 64.2, h50: 66.7, h85: 69.3, hc15: 41.4, hc50: 42.8, hc85: 44.2 },
  { m: 7, w15: 7.0, w50: 8.0, w85: 9.1, h15: 65.7, h50: 68.3, h85: 70.9, hc15: 42.0, hc50: 43.4, hc85: 44.9 },
  { m: 8, w15: 7.3, w50: 8.3, w85: 9.5, h15: 67.0, h50: 69.7, h85: 72.4, hc15: 42.6, hc50: 44.0, hc85: 45.5 },
  { m: 9, w15: 7.6, w50: 8.6, w85: 9.8, h15: 68.3, h50: 71.1, h85: 73.9, hc15: 43.1, hc50: 44.5, hc85: 46.0 },
  { m: 10, w15: 7.8, w50: 8.9, w85: 10.1, h15: 69.6, h50: 72.4, h85: 75.3, hc15: 43.5, hc50: 44.9, hc85: 46.4 },
  { m: 11, w15: 8.1, w50: 9.1, w85: 10.4, h15: 70.8, h50: 73.6, h85: 76.6, hc15: 43.9, hc50: 45.3, hc85: 46.8 },
  { m: 12, w15: 8.3, w50: 9.4, w85: 10.7, h15: 72.0, h50: 74.9, h85: 77.9, hc15: 44.2, hc50: 45.6, hc85: 47.1 },
  { m: 15, w15: 8.9, w50: 10.1, w85: 11.5, h15: 75.2, h50: 78.3, h85: 81.5, hc15: 44.9, hc50: 46.4, hc85: 47.9 },
  { m: 18, w15: 9.5, w50: 10.7, w85: 12.2, h15: 78.2, h50: 81.5, h85: 84.8, hc15: 45.5, hc50: 47.0, hc85: 48.5 },
  { m: 24, w15: 10.5, w50: 11.9, w85: 13.5, h15: 83.4, h50: 87.1, h85: 90.8, hc15: 46.4, hc50: 47.9, hc85: 49.5 },
];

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

            {metric === 'weight' && (
              <>
                <Line
                  yAxisId="single"
                  type="monotone"
                  dataKey="refW85"
                  stroke="#cbd5e1"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  dot={false}
                  name="Ref P85 (kg)"
                />
                <Line
                  yAxisId="single"
                  type="monotone"
                  dataKey="refW50"
                  stroke="#7dd3fc"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={false}
                  name="Median P50 (kg)"
                />
                <Line
                  yAxisId="single"
                  type="monotone"
                  dataKey="refW15"
                  stroke="#cbd5e1"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  dot={false}
                  name="Ref P15 (kg)"
                />
                <Line
                  yAxisId="single"
                  type="monotone"
                  dataKey="weight"
                  stroke="#0ea5e9"
                  strokeWidth={3.5}
                  connectNulls
                  dot={{ r: 5, fill: '#0ea5e9', strokeWidth: 2, stroke: '#fff' }}
                  name={`${babyName} Weight (kg)`}
                />
                {hasForecast && (
                  <Line
                    yAxisId="single"
                    type="monotone"
                    dataKey="forecastWeight"
                    stroke="#ec4899"
                    strokeWidth={2.5}
                    strokeDasharray="4 4"
                    connectNulls
                    dot={{ r: 4, fill: '#ec4899', strokeWidth: 2, stroke: '#fff' }}
                    name="Forecast Weight (kg)"
                  />
                )}
              </>
            )}

            {metric === 'height' && (
              <>
                <Line
                  yAxisId="single"
                  type="monotone"
                  dataKey="refH85"
                  stroke="#cbd5e1"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  dot={false}
                  name="Ref P85 (cm)"
                />
                <Line
                  yAxisId="single"
                  type="monotone"
                  dataKey="refH50"
                  stroke="#7dd3fc"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={false}
                  name="Median P50 (cm)"
                />
                <Line
                  yAxisId="single"
                  type="monotone"
                  dataKey="refH15"
                  stroke="#cbd5e1"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  dot={false}
                  name="Ref P15 (cm)"
                />
                <Line
                  yAxisId="single"
                  type="monotone"
                  dataKey="height"
                  stroke="#37b1f5"
                  strokeWidth={3.5}
                  connectNulls
                  dot={{ r: 5, fill: '#37b1f5', strokeWidth: 2, stroke: '#fff' }}
                  name={`${babyName} Height (cm)`}
                />
                {hasForecast && (
                  <Line
                    yAxisId="single"
                    type="monotone"
                    dataKey="forecastHeight"
                    stroke="#f472b6"
                    strokeWidth={2.5}
                    strokeDasharray="4 4"
                    connectNulls
                    dot={{ r: 4, fill: '#f472b6', strokeWidth: 2, stroke: '#fff' }}
                    name="Forecast Height (cm)"
                  />
                )}
              </>
            )}

            {metric === 'head' && (
              <>
                <Line
                  yAxisId="single"
                  type="monotone"
                  dataKey="refHc85"
                  stroke="#cbd5e1"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  dot={false}
                  name="Ref P85 (cm)"
                />
                <Line
                  yAxisId="single"
                  type="monotone"
                  dataKey="refHc50"
                  stroke="#7dd3fc"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={false}
                  name="Median P50 (cm)"
                />
                <Line
                  yAxisId="single"
                  type="monotone"
                  dataKey="refHc15"
                  stroke="#cbd5e1"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  dot={false}
                  name="Ref P15 (cm)"
                />
                <Line
                  yAxisId="single"
                  type="monotone"
                  dataKey="head"
                  stroke="#64748b"
                  strokeWidth={3.5}
                  connectNulls
                  dot={{ r: 5, fill: '#64748b', strokeWidth: 2, stroke: '#fff' }}
                  name={`${babyName} Head (cm)`}
                />
                {hasForecast && (
                  <Line
                    yAxisId="single"
                    type="monotone"
                    dataKey="forecastHead"
                    stroke="#f472b6"
                    strokeWidth={2.5}
                    strokeDasharray="4 4"
                    connectNulls
                    dot={{ r: 4, fill: '#f472b6', strokeWidth: 2, stroke: '#fff' }}
                    name="Forecast Head (cm)"
                  />
                )}
              </>
            )}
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
