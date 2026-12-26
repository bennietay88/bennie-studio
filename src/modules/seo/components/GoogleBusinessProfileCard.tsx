import React from "react";
import { Activity, CheckCircle2, ExternalLink, Link2, MapPin, RefreshCw, Unplug } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { disconnectGoogleBusinessProfile } from "../api";
import {
  getGoogleBusinessReviewSummary,
  isGoogleBusinessProfileTokenActive,
  listGoogleBusinessAccounts,
  listGoogleBusinessLocations,
  listGoogleBusinessReviews,
  requestGoogleBusinessProfileAccessToken,
  type GoogleBusinessProfileLocation,
} from "../googleBusinessProfileClient";

type Props = { projectId: string };

const formatDate = (value?: string | null) => value ? new Date(value).toLocaleString() : "Not retrieved yet";

export function GoogleBusinessProfileCard({ projectId }: Props) {
  const [accessToken, setAccessToken] = React.useState<string | null>(null);
  const [expiresAt, setExpiresAt] = React.useState(0);
  const [locations, setLocations] = React.useState<GoogleBusinessProfileLocation[]>([]);
  const [selectedLocation, setSelectedLocation] = React.useState("");
  const [reviews, setReviews] = React.useState<Array<Record<string, any>>>([]);
  const [summary, setSummary] = React.useState<Record<string, any> | null>(null);
  const [busy, setBusy] = React.useState<"connect" | "locations" | "reviews" | "disconnect" | null>(null);

  const connected = Boolean(accessToken && isGoogleBusinessProfileTokenActive(expiresAt));
  const clientId = import.meta.env.VITE_GOOGLE_BUSINESS_PROFILE_CLIENT_ID as string | undefined;

  const handleConnect = async () => {
    if (!clientId) {
      toast.error("Google Business Profile is not configured yet. Set VITE_GOOGLE_BUSINESS_PROFILE_CLIENT_ID in the production environment.");
      return;
    }
    setBusy("connect");
    try {
      const result = await requestGoogleBusinessProfileAccessToken(clientId);
      setAccessToken(result.accessToken);
      setExpiresAt(result.expiresAt);
      setLocations([]);
      setSelectedLocation("");
      setReviews([]);
      setSummary(null);
      toast.success("Google Business Profile signed in. Access is temporary and remains in this browser session only.");
    } catch (error: any) {
      toast.error(error?.message || "Google sign-in failed.");
    } finally {
      setBusy(null);
    }
  };

  const loadLocations = async () => {
    if (!accessToken || !connected) {
      toast.error("Sign in to Google again to continue.");
      return;
    }
    setBusy("locations");
    try {
      const accounts = await listGoogleBusinessAccounts(accessToken);
      const rows: GoogleBusinessProfileLocation[] = [];
      for (const account of accounts.slice(0, 100)) {
        const accountName = String(account.name || "");
        if (!accountName) continue;
        const accountLocations = await listGoogleBusinessLocations(accessToken, accountName);
        rows.push(...accountLocations);
      }
      setLocations(rows);
      if (!rows.length) toast.info("No Business Profile locations are accessible to this Google account.");
    } catch (error: any) {
      toast.error(error?.message || "Could not load Business Profile locations.");
    } finally {
      setBusy(null);
    }
  };

  const handleSelectLocation = () => {
    if (!locations.some((location) => location.name === selectedLocation)) return;
    setReviews([]);
    setSummary(null);
    toast.success("Business Profile location selected for this session.");
  };

  const handleReviews = async () => {
    if (!accessToken || !connected || !selectedLocation) {
      toast.error("Sign in and select a Business Profile location first.");
      return;
    }
    setBusy("reviews");
    try {
      const [nextReviews, nextSummary] = await Promise.all([
        listGoogleBusinessReviews(accessToken, selectedLocation),
        getGoogleBusinessReviewSummary(accessToken, selectedLocation),
      ]);
      setReviews(nextReviews);
      setSummary(nextSummary);
    } catch (error: any) {
      toast.error(error?.message || "Could not retrieve current reviews.");
    } finally {
      setBusy(null);
    }
  };

  const handleDisconnect = async () => {
    setBusy("disconnect");
    setAccessToken(null);
    setExpiresAt(0);
    setLocations([]);
    setSelectedLocation("");
    setReviews([]);
    setSummary(null);
    try {
      await disconnectGoogleBusinessProfile(projectId);
      toast.success("Google Business Profile session ended and any legacy stored token was removed.");
    } catch (error: any) {
      toast.error(error?.message || "Session ended, but legacy credential cleanup could not be confirmed.");
    } finally {
      setBusy(null);
    }
  };

  const chosenLocation = locations.find((location) => location.name === selectedLocation);

  return (
    <Card className="overflow-hidden rounded-3xl border-slate-200 shadow-sm">
      <CardHeader className="flex flex-row items-start justify-between gap-4 bg-white">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-950 text-white"><MapPin className="h-6 w-6" /></div>
          <div>
            <CardTitle className="text-lg font-black">Google Business Profile</CardTitle>
            <CardDescription className="mt-1">Manually signed-in, read-only profile and review insights.</CardDescription>
          </div>
        </div>
        <Badge variant={connected ? "default" : "secondary"}>{connected ? "Signed in" : "Sign-in required"}</Badge>
      </CardHeader>
      <CardContent className="space-y-5 p-6">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-slate-700">
          <p className="font-bold text-slate-900">Online-only Google access</p>
          <p className="mt-1">You sign in directly with Google and initiate each data request. The temporary access token stays in browser memory only; Bennie Studio does not store refresh tokens or run background Business Profile requests. Sign in again when the token expires or you reload this page.</p>
        </div>
        {connected ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900">
              <div className="flex items-center gap-2 font-semibold"><CheckCircle2 className="h-5 w-5" />Google account signed in for this session</div>
              <a href="https://business.google.com/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold underline">Open Business Profile <ExternalLink className="h-3.5 w-3.5" /></a>
            </div>
            <Button variant="outline" onClick={loadLocations} disabled={busy !== null} className="rounded-full font-bold"><RefreshCw className={"mr-2 h-4 w-4 " + (busy === "locations" ? "animate-spin" : "")} />{busy === "locations" ? "Loading locations…" : "Load authorized locations"}</Button>
            {locations.length > 0 && (
              <div className="flex flex-col gap-3 sm:flex-row">
                <select value={selectedLocation} onChange={(event) => setSelectedLocation(event.target.value)} className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm">
                  <option value="">Choose a Business Profile location</option>
                  {locations.map((location) => <option key={location.name} value={location.name}>{location.title || location.name}{location.websiteUri ? " — " + location.websiteUri : ""}</option>)}
                </select>
                <Button onClick={handleSelectLocation} disabled={!selectedLocation || busy !== null} className="rounded-full bg-slate-950 font-bold text-white">Use this location</Button>
              </div>
            )}
            {chosenLocation && (
              <div className="rounded-2xl border border-slate-200 p-4">
                <p className="text-sm font-bold text-slate-900">{chosenLocation.title}</p>
                <p className="mt-1 break-all text-xs text-slate-600">{chosenLocation.name}</p>
                <Button onClick={handleReviews} disabled={busy !== null || !connected} className="mt-4 rounded-full bg-slate-950 font-bold text-white"><Activity className="mr-2 h-4 w-4" />{busy === "reviews" ? "Retrieving…" : "Retrieve current reviews"}</Button>
                {summary && (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs font-bold uppercase text-slate-500">Average rating</p><p className="mt-1 text-2xl font-black text-slate-950">{summary.averageRating ?? "—"}</p></div>
                    <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs font-bold uppercase text-slate-500">Review count</p><p className="mt-1 text-2xl font-black text-slate-950">{summary.reviewCount ?? summary.totalReviewCount ?? "—"}</p></div>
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
            <p className="text-xs leading-5 text-slate-500">Review content is displayed live and is not stored by Bennie Studio. No review replies or profile edits are automated.</p>
            <Button variant="outline" onClick={handleDisconnect} disabled={busy !== null} className="rounded-full font-bold"><Unplug className="mr-2 h-4 w-4" />Sign out</Button>
          </>
        ) : (
          <>
            <p className="text-sm leading-6 text-slate-600">Google requires a person to sign in before Business Profile API requests are made. This read-only connection does not use offline access or refresh tokens.</p>
            <div className="flex flex-wrap gap-3">
              <Button onClick={handleConnect} disabled={busy !== null} className="rounded-full bg-slate-950 font-bold text-white"><Link2 className="mr-2 h-4 w-4" />{busy === "connect" ? "Opening Google sign-in…" : "Sign in with Google"}</Button>
              <Button variant="outline" onClick={handleDisconnect} disabled={busy !== null || !projectId} className="rounded-full font-bold"><Unplug className="mr-2 h-4 w-4" />Clear previous connection</Button>
            </div>
            {!clientId && <p className="text-xs text-amber-700">Production setup is incomplete: VITE_GOOGLE_BUSINESS_PROFILE_CLIENT_ID is not configured.</p>}
          </>
        )}
      </CardContent>
    </Card>
  );
}
