export type DashboardChartDatum = {
  name: string;
  fullDate: string;
  visits: number;
  leads: number;
  x: number;
  visitsY: number;
  leadsY: number;
};

const CHART = { left: 56, right: 704, top: 20, bottom: 258 };

export function buildDashboardOverviewChart(data: Array<Record<string, unknown>>) {
  const values = data.map((item) => ({
    name: String(item.name || ""),
    fullDate: String(item.fullDate || item.name || ""),
    visits: Math.max(0, Number.isFinite(Number(item.visits)) ? Number(item.visits) : 0),
    leads: Math.max(0, Number.isFinite(Number(item.leads)) ? Number(item.leads) : 0),
  }));
  const max = Math.max(1, ...values.flatMap(({ visits, leads }) => [visits, leads]));
  const xStep = values.length > 1 ? (CHART.right - CHART.left) / (values.length - 1) : 0;
  const y = (value: number) => CHART.bottom - (value / max) * (CHART.bottom - CHART.top);
  const points: DashboardChartDatum[] = values.map((item, index) => ({
    ...item,
    x: CHART.left + index * xStep,
    visitsY: y(item.visits),
    leadsY: y(item.leads),
  }));
  const ticks = Array.from({ length: 5 }, (_, index) => {
    const value = Math.round((max * (4 - index)) / 4);
    return { value, y: y(value) };
  });
  return { points, ticks, baseline: CHART.bottom };
}
