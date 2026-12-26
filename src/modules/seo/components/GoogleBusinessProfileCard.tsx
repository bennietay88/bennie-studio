import React from "react";
import { Activity, CheckCircle2, ExternalLink, Link2, MapPin, RefreshCw, Unplug } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import {
  disconnectGoogleBusinessProfile,
  getGoogleBusinessProfileConnectUrl,
  getGoogleBusinessProfileLocations,
  getGoogleBusinessProfileReviews,
  getGoogleBusinessProfileStatus,
  selectGoogleBusinessProfileLocation,
} from "../api";

type Props = { businessId: string; projectId: string };
type Location = Record<string, any>;

const formatDate = (value?: string | null) => value ? new Date(value).toLocaleString() : "Not retrieved yet";

export function GoogleBusinessProfileCard({ businessId, projectId }: Props) {
  const [integration, setIntegration] = React.useState<Record<string, any> | null>(null);
  const [locations, setLocations] = React.useState<Location[]>([]);
  const [selectedLocation, setSelectedLocation] = React.useState("");
  const [reviews, setReviews] = React.useState<Array<Record<string, any>>>([]);
  const [summary, setSummary] = React.useState<Record<string, any> | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState<"connect" | "locations" | "select" | "reviews" | "disconnect" | null>(null);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const result = await getGoogleBusinessProfileStatus(projectId);
      const next = result.integration || null;
      setIntegration(next);
      setSelectedLocation(String(next?.configuration?.selectedLocationName || ""));
    } catch (error: any) {
      toast.error(error?.message || "Could not load Google Business Profile status.");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  React.useEffect(() => { void refresh(); }, [refresh]);
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get("googleBusiness");
    if (result === "connected") toast.success("Google Business Profile connected.");
    if (result === "error") toast.error("Google Business Profile connection failed: " + (params.get("reason") || "please check API access and try again"));
    if (result) {
      params.delete("googleBusiness");
      params.delete("reason");
      params.delete("projectId");
      const query = params.toString();
      window.history.replaceState({}, "", window.location.pathname + (query ? "?" + query : ""));
    }
  }, []);

  const connected = integration?.status === "connected";
  const loadLocations = async () => {
    setBusy("locations");
    try {
      const result = await getGoogleBusinessProfileLocations(projectId);
      setLocations(result.locations || []);
      if (!result.locations?.length) toast.info("No accessible Business Profile locations were returned.");
    } catch (error: any) {
      toast.error(error?.message || "Could not load Business Profile locations. Confirm Google API approval and permissions.");
    } finally {
      setBusy(null);
    }
  };

  const handleConnect = async () => {
    setBusy("connect");
    try {
      const result = await getGoogleBusinessProfileConnectUrl(businessId, projectId);
      const target = new URL(result.url);
      if (target.origin !== "https://accounts.google.com") throw new Error("The Google authorization URL was invalid.");
      window.location.assign(target.toString());
    } catch (error: any) {
      toast.error(error?.message || "Could not start Google authorization.");
      setBusy(null);
    }
  };

  const handleSelect = async () => {
    const location = locations.find((item) => item.name === selectedLocation);
    if (!location?.accountName) return;
    setBusy("select");
    try {
      await selectGoogleBusinessProfileLocation(projectId, location.accountName, location.name);
      toast.success("Business Profile location selected.");
      await refresh();
    } catch (error: any) {
      toast.error(error?.message || "Could not select this location.");
    } finally {
      setBusy(null);
    }
  };

  const handleReviews = async () => {
    setBusy("reviews");
    try {
      const result = await getGoogleBusinessProfileReviews(projectId);
      setReviews(result.reviews || []);
      setSummary(result.summary || null);
    } catch (error: any) {
      toast.error(error?.message || "Could not retrieve current reviews.");
    } finally {
      setBusy(null);
    }
  };

  const handleDisconnect = async () => {
    if (!window.confirm("Disconnect Google Business Profile for this website?")) return;
    setBusy("disconnect");
    try {
      await disconnectGoogleBusinessProfile(projectId);
      setLocations([]);
      setReviews([]);
      setSummary(null);
      toast.success("Google Business Profile disconnected.");
      await refresh();
    } catch (error: any) {
      toast.error(error?.message || "Could not disconnect Google Business Profile.");
    } finally {
      setBusy(null);
    }
  };

  const configuration = integration?.configuration || {};
  const chosen = locations.find((item) => item.name === configuration.selectedLocationName);

  return (
    <Card className="overflow-hidden rounded-3xl border-slate-200 shadow-sm">
      <CardHeader className="flex flex-row items-start justify-between gap-4 bg-white">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-950 text-white"><MapPin className="h-6 w-6" /></div>
          <div>
            <CardTitle className="text-lg font-black">Google Business Profile</CardTitle>
            <CardDescription className="mt-1">Verified profile locations, current review summaries and recent reviews.</CardDescription>
          </div>
        </div>
        <Badge variant={connected ? "default" : "secondary"}>{loading ? "Checking" : connected ? "Connected" : "Not connected"}</Badge>
      </CardHeader>
      <CardContent className="space-y-5 p-6">
        {connected ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900">
              <div className="flex items-center gap-2 font-semibold"><CheckCircle2 className="h-5 w-5" />Google account authorized</div>
              <a href="https://business.google.com/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold underline">Open Business Profile <ExternalLink className="h-3.5 w-3.5" /></a>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button variant="outline" onClick={loadLocations} disabled={busy !== null || loading} className="rounded-full font-bold"><RefreshCw className={"mr-2 h-4 w-4 " + (busy === "locations" ? "animate-spin" : "")} />{busy === "locations" ? "Loading locations…" : "Load authorized locations"}</Button>
            </div>
            {locations.length > 0 && (
              <div className="flex flex-col gap-3 sm:flex-row">
                <select value={selectedLocation} onChange={(event) => setSelectedLocation(event.target.value)} className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm">
                  <option value="">Choose a Business Profile location</option>
                  {locations.map((location) => <option key={location.name} value={location.name}>{location.title || location.name}{location.websiteUri ? " — " + location.websiteUri : ""}</option>)}
                </select>
                <Button onClick={handleSelect} disabled={!selectedLocation || busy !== null} className="rounded-full bg-slate-950 font-bold text-white">Use this location</Button>
              </div>
            )}
            {configuration.selectedLocationName && (
              <div className="rounded-2xl border border-slate-200 p-4">
                <p className="text-sm font-bold text-slate-900">Selected location</p>
                <p className="mt-1 break-all text-xs text-slate-600">{configuration.selectedLocationName}</p>
                <Button onClick={handleReviews} disabled={busy !== null} className="mt-4 rounded-full bg-slate-950 font-bold text-white"><Activity className="mr-2 h-4 w-4" />{busy === "reviews" ? "Retrieving…" : "Retrieve current reviews"}</Button>
                {summary && (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs font-bold uppercase text-slate-500">Average rating</p><p className="mt-1 text-2xl font-black text-slate-950">{summary.averageRating ?? "—"}</p></div>
                    <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs font-bold uppercase text-slate-500">Review count</p><p className="mt-1 text-2xl font-black text-slate-950">{summary.reviewCount ?? "—"}</p></div>
                  </div>
                )}
                {reviews.length > 0 && (
                  <div className="mt-4 space-y-3">
                    {reviews.slice(0, 8).map((review, index) => (
                      <div key={String(review.name || index)} className="rounded-xl border border-slate-100 p-3">
                        <div className="flex items-start justify-between gap-3"><p className="text-sm font-bold text-slate-900">{review.reviewer?.displayName || "Google reviewer"}</p><p className="shrink-0 text-xs font-bold text-amber-700">{review.starRating || "Rating unavailable"}</p></div>
                        {review.comment && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{review.comment}</p>}
                        <p className="mt-2 text-xs text-slate-400">{formatDate(review.updateTime || review.createTime)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            <p className="text-xs leading-5 text-slate-500">Review content is fetched live and not stored by Bennie Studio. Replies and profile edits are not automated.</p>
            <Button variant="outline" onClick={handleDisconnect} disabled={busy !== null || loading} className="rounded-full font-bold"><Unplug className="mr-2 h-4 w-4" />Disconnect</Button>
          </>
        ) : (
          <>
            <p className="text-sm leading-6 text-slate-600">Authorize access to the Google Business Profile locations you manage. This integration requires Google to approve the Business Profile APIs for the Bennie Studio Cloud project; connecting an account alone does not grant API access to every listing.</p>
            {integration?.last_error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{integration.last_error}</p>}
            <Button onClick={handleConnect} disabled={busy !== null || loading} className="rounded-full bg-slate-950 font-bold text-white"><Link2 className="mr-2 h-4 w-4" />{busy === "connect" ? "Connecting…" : "Connect Google Business Profile"}</Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
