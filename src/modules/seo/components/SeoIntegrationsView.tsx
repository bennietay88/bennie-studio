import React from "react";
import { Activity, CheckCircle2, ExternalLink, Link2, RefreshCw, Unplug } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import {
  disconnectGoogleSearchConsole,
  getGoogleSearchConsoleConnectUrl,
  getGoogleSearchConsolePerformance,
  getGoogleSearchConsoleStatus,
  syncGoogleSearchConsole,
} from "../api";

type Props = { businessId: string; projectId: string };

const formatNumber = (value: unknown) => Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 1 });
const formatDate = (value?: string | null) => value ? new Date(value).toLocaleString() : "Not synced yet";

export function SeoIntegrationsView({ businessId, projectId }: Props) {
  const [integration, setIntegration] = React.useState<Record<string, any> | null>(null);
  const [performance, setPerformance] = React.useState<{ topQueries: Array<Record<string, any>>; topPages: Array<Record<string, any>>; dailyTrend: Array<Record<string, any>> }>({ topQueries: [], topPages: [], dailyTrend: [] });
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState<"connect" | "sync" | "disconnect" | null>(null);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const [result, performanceResult] = await Promise.all([
        getGoogleSearchConsoleStatus(projectId),
        getGoogleSearchConsolePerformance(projectId),
      ]);
      setIntegration(result.integration || null);
      setPerformance(performanceResult);
    } catch (error: any) {
      toast.error(error?.message || "Could not load integration status.");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  React.useEffect(() => { void refresh(); }, [refresh]);
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get("google");
    if (result === "connected") toast.success("Google Search Console connected.");
    if (result === "error") toast.error("Google connection failed: " + (params.get("reason") || "please try again"));
    if (result) {
      params.delete("google");
      params.delete("reason");
      params.delete("projectId");
      const query = params.toString();
      window.history.replaceState({}, "", window.location.pathname + (query ? "?" + query : ""));
    }
  }, []);

  const configuration = integration?.configuration || {};
  const connected = integration?.status === "connected";

  const handleConnect = async () => {
    setBusy("connect");
    try {
      const result = await getGoogleSearchConsoleConnectUrl(businessId, projectId);
      const target = new URL(result.url);
      if (target.origin !== "https://accounts.google.com") throw new Error("The Google authorization URL was invalid.");
      window.location.assign(target.toString());
    } catch (error: any) {
      toast.error(error?.message || "Could not start Google authorization.");
      setBusy(null);
    }
  };

  const handleSync = async () => {
    setBusy("sync");
    try {
      const result = await syncGoogleSearchConsole(projectId);
      toast.success("Search Console data synced: " + formatNumber(result.summary?.clicks) + " clicks.");
      await refresh();
    } catch (error: any) {
      toast.error(error?.message || "Search Console sync failed.");
    } finally {
      setBusy(null);
    }
  };

  const handleDisconnect = async () => {
    if (!window.confirm("Disconnect Google Search Console for this website?")) return;
    setBusy("disconnect");
    try {
      await disconnectGoogleSearchConsole(projectId);
      toast.success("Google Search Console disconnected.");
      await refresh();
    } catch (error: any) {
      toast.error(error?.message || "Could not disconnect Google Search Console.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-black tracking-tight text-slate-950">Integrations</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Connect verified provider data. Search Console metrics are measured data, not estimates or generated rankings.</p>
      </div>
      <Card className="overflow-hidden rounded-3xl border-slate-200 shadow-sm">
        <CardHeader className="flex flex-row items-start justify-between gap-4 bg-white">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-950 text-white"><Activity className="h-6 w-6" /></div>
            <div>
              <CardTitle className="text-lg font-black">Google Search Console</CardTitle>
              <CardDescription className="mt-1">Organic clicks, impressions, CTR, average position, queries and landing pages.</CardDescription>
            </div>
          </div>
          <Badge variant={connected ? "default" : "secondary"}>{loading ? "Checking" : connected ? "Connected" : "Not connected"}</Badge>
        </CardHeader>
        <CardContent className="space-y-5 p-6">
          {connected ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900">
                <div className="flex items-center gap-2 font-semibold"><CheckCircle2 className="h-5 w-5" />Property connected: <span className="font-black">{configuration.siteUrl || "Google Search Console"}</span></div>
                <a href="https://search.google.com/search-console" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold underline">Open Search Console <ExternalLink className="h-3.5 w-3.5" /></a>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ["Clicks", configuration.latestClicks],
                  ["Impressions", configuration.latestImpressions],
                  ["CTR", (Number(configuration.ctr || 0) * 100).toFixed(2) + "%"],
                  ["Average position", configuration.averagePosition],
                ].map(([label, value]) => (
                  <div key={String(label)} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p>
                    <p className="mt-2 text-2xl font-black text-slate-950">{value === undefined || value === null ? "—" : typeof value === "number" ? formatNumber(value) : value}</p>
                  </div>
                ))}
              </div>
              <div className="grid gap-5 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 p-4">
                  <h3 className="font-black text-slate-900">Top search queries</h3>
                  <div className="mt-3 space-y-3">
                    {performance.topQueries.length ? performance.topQueries.slice(0, 8).map((item) => (
                      <div key={String(item.query)} className="flex items-start justify-between gap-4 border-b border-slate-100 pb-2 text-sm last:border-0">
                        <span className="min-w-0 break-words font-semibold text-slate-700">{item.query}</span>
                        <span className="shrink-0 text-right text-slate-500">{formatNumber(item.clicks)} clicks<br />{formatNumber(item.impressions)} impressions</span>
                      </div>
                    )) : <p className="text-sm text-slate-500">No query rows returned for this reporting window.</p>}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-200 p-4">
                  <h3 className="font-black text-slate-900">Top landing pages</h3>
                  <div className="mt-3 space-y-3">
                    {performance.topPages.length ? performance.topPages.slice(0, 8).map((item) => (
                      <div key={String(item.page)} className="flex items-start justify-between gap-4 border-b border-slate-100 pb-2 text-sm last:border-0">
                        <span className="min-w-0 break-all font-semibold text-slate-700">{item.page}</span>
                        <span className="shrink-0 text-right text-slate-500">{formatNumber(item.clicks)} clicks<br />{formatNumber(item.impressions)} impressions</span>
                      </div>
                    )) : <p className="text-sm text-slate-500">No landing-page rows returned for this reporting window.</p>}
                  </div>
                </div>
              </div>
              <p className="text-xs text-slate-500">Last sync: {formatDate(integration?.last_synced_at)}. Reporting window: {configuration.dateRange?.startDate || "—"} to {configuration.dateRange?.endDate || "—"}.</p>
              <div className="flex flex-wrap gap-3">
                <Button onClick={handleSync} disabled={busy !== null || loading} className="rounded-full bg-slate-950 font-bold text-white"><RefreshCw className={"mr-2 h-4 w-4 " + (busy === "sync" ? "animate-spin" : "")} />{busy === "sync" ? "Syncing…" : "Sync Search Console"}</Button>
                <Button variant="outline" onClick={handleDisconnect} disabled={busy !== null || loading} className="rounded-full font-bold"><Unplug className="mr-2 h-4 w-4" />Disconnect</Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm leading-6 text-slate-600">Authorize read-only access to the Search Console property that matches this SEO project domain. Bennie Studio stores the refresh token encrypted and only reads Search Console performance data.</p>
              {integration?.last_error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{integration.last_error}</p>}
              <Button onClick={handleConnect} disabled={busy !== null || loading} className="rounded-full bg-slate-950 font-bold text-white"><Link2 className="mr-2 h-4 w-4" />{busy === "connect" ? "Connecting…" : "Connect Google Search Console"}</Button>
            </>
          )}
        </CardContent>
      </Card>
      <Card className="rounded-3xl border-dashed border-slate-300 bg-slate-50 shadow-none">
        <CardContent className="p-6">
          <p className="font-bold text-slate-800">Google Business Profile</p>
          <p className="mt-1 text-sm leading-6 text-slate-600">The next integration will add verified profile locations and review performance. Google Business Profile API access requires a separately approved Google Cloud project; no local rankings or review counts will be fabricated.</p>
        </CardContent>
      </Card>
    </div>
  );
}
