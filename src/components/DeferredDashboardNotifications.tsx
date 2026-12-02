import React from "react";
import { Bell } from "lucide-react";

const NotificationCenter = React.lazy(() => import("./NotificationCenter").then(m => ({ default: m.NotificationCenter })));
export function DeferredDashboardNotifications() {
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 1000);
    return () => window.clearTimeout(timer);
  }, []);
  const placeholder = <span aria-label="Loading notifications" role="status" className="inline-flex h-9 w-9 items-center justify-center text-slate-400"><Bell className="h-5 w-5" /></span>;
  return ready ? <React.Suspense fallback={placeholder}><NotificationCenter /></React.Suspense> : placeholder;
}
