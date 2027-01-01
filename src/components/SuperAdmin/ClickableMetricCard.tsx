import React from "react";
import { ArrowRight } from "lucide-react";
import { Card, CardContent } from "../ui/card";

type ClickableMetricCardProps = {
  label: string;
  value: React.ReactNode;
  note?: string;
  icon?: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  attention?: boolean;
  className?: string;
  actionLabel?: string;
};

/** Accessible KPI card whose whole surface opens the underlying records or view. */
export function ClickableMetricCard({
  label, value, note, icon: Icon, onClick, attention = false, className = "", actionLabel = "View details",
}: ClickableMetricCardProps) {
  return (
    <Card className={`rounded-2xl border-slate-200 p-0 shadow-sm transition hover:border-indigo-300 hover:shadow-md focus-within:ring-2 focus-within:ring-indigo-500 ${attention ? "border-rose-200" : ""} ${className}`}>
      <CardContent className="p-0">
        <button
          type="button"
          onClick={onClick}
          aria-label={`${label}: ${typeof value === "string" || typeof value === "number" ? value : "view"}; ${actionLabel}`}
          className="flex h-full min-h-full w-full flex-col rounded-2xl p-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500"
        >
          <span className="flex w-full items-center justify-between gap-3">
            <span className="text-xs font-bold text-slate-500">{label}</span>
            {Icon && <Icon className={`h-5 w-5 shrink-0 ${attention ? "text-rose-600" : "text-indigo-600"}`} aria-hidden="true" />}
          </span>
          <span className={`mt-3 text-3xl font-black tracking-tight ${attention ? "text-rose-600" : "text-slate-950 dark:text-white"}`}>{value}</span>
          {note && <span className="mt-2 text-xs font-semibold text-slate-500">{note}</span>}
          <span className="mt-3 inline-flex items-center gap-1 text-xs font-black text-indigo-600">{actionLabel}<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /></span>
        </button>
      </CardContent>
    </Card>
  );
}
