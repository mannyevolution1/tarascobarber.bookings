import { useState } from "react";

export interface ChartPoint {
  label: string;
  value: number;
  secondaryValue?: number;
  hint?: string;
}

export function BarChartCard({
  title,
  subtitle,
  data,
  valuePrefix = "$",
  emptyText = "No data in selected date range",
}: {
  title: string;
  subtitle?: string;
  data: ChartPoint[];
  valuePrefix?: string;
  emptyText?: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxVal = Math.max(1, ...data.map((d) => d.value));

  return (
    <div className="bg-[#0B0B0B] border border-white/5 p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
        <div>
          <h4 className="text-sm font-bold text-white uppercase tracking-wider">{title}</h4>
          {subtitle && <p className="text-[11px] text-[#A1A1A1] font-light">{subtitle}</p>}
        </div>
        {hoveredIdx !== null && data[hoveredIdx] && (
          <span className="text-xs font-mono text-[#B11226] font-bold tabular-nums">
            {data[hoveredIdx].label}: {valuePrefix}
            {data[hoveredIdx].value.toFixed(valuePrefix === "$" ? 2 : 0)}
          </span>
        )}
      </div>

      {data.length === 0 ? (
        <div className="h-44 flex items-center justify-center border border-white/5 bg-[#070707] text-xs text-white/40 font-mono">
          {emptyText}
        </div>
      ) : (
        <div className="h-48 flex items-end gap-1.5 sm:gap-2 pt-4 pb-1 border-b border-white/10">
          {data.map((item, idx) => {
            const pct = Math.max(4, Math.round((item.value / maxVal) * 100));
            const isHovered = hoveredIdx === idx;
            return (
              <div
                key={`${item.label}-${idx}`}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => setHoveredIdx(isHovered ? null : idx)}
                className="flex-1 flex flex-col items-center justify-end h-full group cursor-pointer min-w-[14px]"
                title={`${item.label}: ${valuePrefix}${item.value}`}
              >
                <div className="w-full flex-1 flex items-end">
                  <div
                    className={`w-full transition-all duration-300 ${
                      isHovered
                        ? "bg-[#D11A2A]"
                        : item.value > 0
                        ? "bg-[#B11226]/85 group-hover:bg-[#B11226]"
                        : "bg-white/10"
                    }`}
                    style={{ height: `${pct}%` }}
                  />
                </div>
                <span className="text-[9px] text-white/45 font-mono mt-2 truncate max-w-full">
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function TrendLineChartCard({
  title,
  subtitle,
  data,
  valuePrefix = "$",
}: {
  title: string;
  subtitle?: string;
  data: ChartPoint[];
  valuePrefix?: string;
}) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const w = 520;
  const h = 150;
  const padX = 16;
  const padY = 16;
  const maxVal = Math.max(1, ...data.map((d) => d.value));

  const points = data.map((d, idx) => {
    const x =
      data.length <= 1
        ? w / 2
        : padX + (idx / (data.length - 1)) * (w - padX * 2);
    const y = h - padY - (d.value / maxVal) * (h - padY * 2);
    return { x, y, ...d };
  });

  const pathD =
    points.length > 0
      ? points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ")
      : "";

  const areaD =
    points.length > 1
      ? `${pathD} L ${points[points.length - 1].x.toFixed(1)} ${h - padY} L ${points[0].x.toFixed(1)} ${h - padY} Z`
      : "";

  return (
    <div className="bg-[#0B0B0B] border border-white/5 p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div>
          <h4 className="text-sm font-bold text-white uppercase tracking-wider">{title}</h4>
          {subtitle && <p className="text-[11px] text-[#A1A1A1] font-light">{subtitle}</p>}
        </div>
        {activeIdx !== null && points[activeIdx] && (
          <span className="text-xs font-mono text-[#B11226] font-bold tabular-nums">
            {points[activeIdx].label}: {valuePrefix}
            {points[activeIdx].value.toFixed(2)}
          </span>
        )}
      </div>

      {data.length === 0 ? (
        <div className="h-44 flex items-center justify-center border border-white/5 bg-[#070707] text-xs text-white/40 font-mono">
          No trend data available
        </div>
      ) : (
        <div>
          <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-40 overflow-visible">
            <defs>
              <linearGradient id="tarascoCrimsonArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#B11226" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#B11226" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <line x1={padX} y1={h - padY} x2={w - padX} y2={h - padY} stroke="rgba(255,255,255,0.08)" />
            <line x1={padX} y1={h / 2} x2={w - padX} y2={h / 2} stroke="rgba(255,255,255,0.04)" strokeDasharray="4 4" />
            {areaD && <path d={areaD} fill="url(#tarascoCrimsonArea)" />}
            {pathD && (
              <path
                d={pathD}
                fill="none"
                stroke="#B11226"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            {points.map((p, idx) => (
              <g
                key={`${p.label}-${idx}`}
                onMouseEnter={() => setActiveIdx(idx)}
                onMouseLeave={() => setActiveIdx(null)}
                onClick={() => setActiveIdx(idx)}
                className="cursor-pointer"
              >
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={activeIdx === idx ? 5.5 : 3.5}
                  fill={activeIdx === idx ? "#FFFFFF" : "#B11226"}
                  stroke="#050505"
                  strokeWidth="1.5"
                />
              </g>
            ))}
          </svg>
          <div className="flex justify-between text-[9px] text-white/40 font-mono mt-1 px-1">
            {data.map((d, i) => (
              <span key={i} className="truncate max-w-[64px]">
                {d.label}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

export function DonutChartCard({
  title,
  subtitle,
  slices,
}: {
  title: string;
  subtitle?: string;
  slices: DonutSlice[];
}) {
  const total = slices.reduce((s, x) => s + Math.max(0, x.value), 0);
  const r = 46;
  const c = 2 * Math.PI * r;
  let offsetAcc = 0;

  return (
    <div className="bg-[#0B0B0B] border border-white/5 p-5 sm:p-6">
      <div className="mb-4">
        <h4 className="text-sm font-bold text-white uppercase tracking-wider">{title}</h4>
        {subtitle && <p className="text-[11px] text-[#A1A1A1] font-light">{subtitle}</p>}
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-6">
        <div className="relative w-32 h-32 shrink-0">
          <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
            <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="14" />
            {total > 0 &&
              slices.map((s) => {
                const val = Math.max(0, s.value);
                if (val === 0) return null;
                const dash = (val / total) * c;
                const dashOffset = -offsetAcc;
                offsetAcc += dash;
                return (
                  <circle
                    key={s.label}
                    cx="60"
                    cy="60"
                    r={r}
                    fill="none"
                    stroke={s.color}
                    strokeWidth="14"
                    strokeDasharray={`${dash} ${c - dash}`}
                    strokeDashoffset={dashOffset}
                  />
                );
              })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-[9px] uppercase tracking-widest text-white/40 font-mono">
              Collected
            </span>
            <span className="text-sm font-black text-white font-mono tabular-nums">
              ${total.toFixed(0)}
            </span>
          </div>
        </div>

        <div className="flex-1 w-full space-y-2.5">
          {slices.map((s) => {
            const pct = total > 0 ? Math.round((s.value / total) * 100) : 0;
            return (
              <div key={s.label} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 inline-block shrink-0"
                    style={{ backgroundColor: s.color }}
                  />
                  <span className="text-white/85">{s.label}</span>
                </div>
                <span className="font-mono text-white tabular-nums">
                  ${s.value.toFixed(2)} <span className="text-white/40">({pct}%)</span>
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
