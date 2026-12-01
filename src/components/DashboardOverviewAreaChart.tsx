import { buildDashboardOverviewChart } from "../lib/dashboardOverviewChart";

export function DashboardOverviewAreaChart({ data }: { data: Array<Record<string, unknown>> }) {
  const { points, ticks, baseline } = buildDashboardOverviewChart(data);
  if (!points.length) return null;
  const visitsLine = points.map(({ x, visitsY }, index) => `${index ? "L" : "M"} ${x} ${visitsY}`).join(" ");
  const leadsLine = points.map(({ x, leadsY }, index) => `${index ? "L" : "M"} ${x} ${leadsY}`).join(" ");
  const visitsArea = `${visitsLine} L ${points.at(-1)!.x} ${baseline} L ${points[0].x} ${baseline} Z`;

  return (
    <svg
      className="h-full w-full overflow-visible"
      viewBox="0 0 720 310"
      role="img"
      aria-label="Visits and leads over the last seven days"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id="dashboard-visits-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="5%" stopColor="#4f46e5" stopOpacity="0.16" />
          <stop offset="95%" stopColor="#4f46e5" stopOpacity="0.01" />
        </linearGradient>
      </defs>
      {ticks.map((tick, index) => (
        <g key={`${tick.value}-${index}`}>
          <line x1="56" x2="704" y1={tick.y} y2={tick.y} stroke="currentColor" strokeOpacity="0.1" strokeDasharray="4 5" />
          <text x="44" y={tick.y + 4} textAnchor="end" fill="#94a3b8" fontSize="11" fontWeight="600">{tick.value}</text>
        </g>
      ))}
      <path d={visitsArea} fill="url(#dashboard-visits-fill)" />
      <path d={visitsLine} fill="none" stroke="#4f46e5" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d={leadsLine} fill="none" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="6 5" />
      {points.map((point) => (
        <g key={point.fullDate}>
          <circle cx={point.x} cy={point.visitsY} r="4" fill="#4f46e5" stroke="white" strokeWidth="2">
            <title>{`${point.fullDate}: ${point.visits} visits`}</title>
          </circle>
          <circle cx={point.x} cy={point.leadsY} r="3.5" fill="#94a3b8" stroke="white" strokeWidth="2">
            <title>{`${point.fullDate}: ${point.leads} leads`}</title>
          </circle>
          <text x={point.x} y="290" textAnchor="middle" fill="#94a3b8" fontSize="11" fontWeight="600">{point.name}</text>
        </g>
      ))}
    </svg>
  );
}
