import React from "react";
import { ExternalLink, Eye, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { createSeoAiVisibilityObservation, getSeoAiVisibilityObservations } from "../api";

type Observation = Record<string, any>;
const providers = ["ChatGPT", "Gemini", "Perplexity", "Claude", "Other"];

export function SeoAiVisibilityView({ projectId }: { projectId: string }) {
  const [observations, setObservations] = React.useState<Observation[]>([]);
  const [provider, setProvider] = React.useState("ChatGPT");
  const [query, setQuery] = React.useState("");
  const [observedAt, setObservedAt] = React.useState(new Date().toISOString().slice(0, 10));
  const [brandMentioned, setBrandMentioned] = React.useState(false);
  const [citedUrls, setCitedUrls] = React.useState("");
  const [competitorMentions, setCompetitorMentions] = React.useState("");
  const [evidenceNotes, setEvidenceNotes] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const result = await getSeoAiVisibilityObservations(projectId);
      setObservations(result.observations || []);
    } catch (error: any) {
      toast.error(error?.message || "Could not load AI visibility observations.");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  React.useEffect(() => { void refresh(); }, [refresh]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const urls = citedUrls.split(/\r?\n/).map((value) => value.trim()).filter(Boolean);
    const competitors = competitorMentions.split(/\r?\n/).map((value) => value.trim()).filter(Boolean);
    for (const value of urls) {
      try {
        const url = new URL(value);
        if (!["http:", "https:"].includes(url.protocol)) throw new Error();
      } catch {
        toast.error("Cited URLs must be valid HTTP or HTTPS links, one per line.");
        return;
      }
    }
    setSaving(true);
    try {
      await createSeoAiVisibilityObservation({
        projectId, provider, query, observedAt: new Date(observedAt + "T12:00:00Z").toISOString(),
        brandMentioned, citedUrls: urls, competitorMentions: competitors, evidenceNotes,
      });
      toast.success("AI visibility observation saved.");
      setQuery("");
      setBrandMentioned(false);
      setCitedUrls("");
      setCompetitorMentions("");
      setEvidenceNotes("");
      await refresh();
    } catch (error: any) {
      toast.error(error?.message || "Could not save the observation.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-black tracking-tight text-slate-950">AI search visibility</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Record what you actually observe when testing real buyer questions in AI search tools. These are manual observations, not automated or estimated rankings.</p>
      </div>
      <Card className="rounded-3xl border-slate-200 shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg font-black"><Eye className="h-5 w-5" />Record an AI search observation</CardTitle>
          <CardDescription>Run the prompt in the selected AI service, then record whether the business appeared and which sources were cited. Do not paste private customer data.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 text-sm font-semibold text-slate-700">AI platform
                <select value={provider} onChange={(event) => setProvider(event.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5">
                  {providers.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </label>
              <label className="space-y-1.5 text-sm font-semibold text-slate-700">Date observed
                <input type="date" value={observedAt} onChange={(event) => setObservedAt(event.target.value)} required className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5" />
              </label>
            </div>
            <label className="block space-y-1.5 text-sm font-semibold text-slate-700">Exact prompt tested
              <textarea value={query} onChange={(event) => setQuery(event.target.value)} required minLength={3} maxLength={1000} rows={3} placeholder="e.g. Who provides reliable website design for small businesses in Kuala Lumpur?" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-normal" />
            </label>
            <label className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-sm font-semibold text-slate-700">
              <input type="checkbox" checked={brandMentioned} onChange={(event) => setBrandMentioned(event.target.checked)} className="h-4 w-4" />
              Bennie Studio / this business was mentioned in the response
            </label>
            <div className="grid gap-4 lg:grid-cols-2">
              <label className="space-y-1.5 text-sm font-semibold text-slate-700">Cited URLs (one per line)
                <textarea value={citedUrls} onChange={(event) => setCitedUrls(event.target.value)} rows={4} placeholder="https://example.com/source" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-normal" />
              </label>
              <label className="space-y-1.5 text-sm font-semibold text-slate-700">Competitors mentioned (one per line)
                <textarea value={competitorMentions} onChange={(event) => setCompetitorMentions(event.target.value)} rows={4} placeholder="Competitor name or domain" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-normal" />
              </label>
            </div>
            <label className="block space-y-1.5 text-sm font-semibold text-slate-700">Evidence notes (optional)
              <textarea value={evidenceNotes} onChange={(event) => setEvidenceNotes(event.target.value)} maxLength={2000} rows={2} placeholder="Short factual summary of the answer and context." className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-normal" />
            </label>
            <Button type="submit" disabled={saving || !query.trim()} className="rounded-full bg-slate-950 font-bold text-white"><Plus className="mr-2 h-4 w-4" />{saving ? "Saving…" : "Save observed result"}</Button>
          </form>
        </CardContent>
      </Card>
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-lg font-black text-slate-950">Recent observations</h3>
          <Badge variant="outline">{observations.length} recorded</Badge>
        </div>
        {loading ? <p className="text-sm text-slate-500">Loading observations…</p> : observations.length === 0 ? (
          <Card className="rounded-3xl border-dashed border-slate-300 bg-slate-50 shadow-none"><CardContent className="p-6 text-sm text-slate-600">No observations recorded yet. Start with three to five realistic buyer questions and repeat them monthly using the same platforms and wording.</CardContent></Card>
        ) : observations.map((item) => (
          <Card key={String(item.id)} className="rounded-3xl border-slate-200 shadow-sm">
            <CardContent className="space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2"><Badge variant="outline">{item.provider}</Badge><Badge variant={item.brand_mentioned ? "default" : "secondary"}>{item.brand_mentioned ? "Brand mentioned" : "Not mentioned"}</Badge></div>
                <span className="text-xs font-medium text-slate-500">{new Date(item.observed_at).toLocaleDateString()}</span>
              </div>
              <p className="font-semibold text-slate-900">{item.query}</p>
              <div className="flex flex-wrap gap-2 text-xs text-slate-500">
                <span>{item.cited_urls?.length || 0} cited sources</span>
                <span>·</span>
                <span>{item.competitor_mentions?.length || 0} competitor mentions</span>
              </div>
              {item.cited_urls?.length > 0 && <div className="space-y-1">{item.cited_urls.slice(0, 5).map((url: string) => <a key={url} href={url} target="_blank" rel="noreferrer" className="flex items-center gap-1 break-all text-xs font-semibold text-indigo-700 hover:underline">{url} <ExternalLink className="h-3 w-3 shrink-0" /></a>)}</div>}
              {item.evidence?.notes && <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{item.evidence.notes}</p>}
            </CardContent>
          </Card>
        ))}
      </div>
      <p className="text-xs text-slate-500"><Sparkles className="mr-1 inline h-3.5 w-3.5" />No AI provider API calls are made. The recorded data reflects the actual manual observation and may vary by account, location and date.</p>
    </div>
  );
}
