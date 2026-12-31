import React from "react";
import { useNavigate } from "react-router-dom";
import { Eye, Inbox, Users } from "lucide-react";
import { Button } from "../ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { PreviewManager } from "./PreviewManager";
import { PreviewVisitorsPanel } from "./PreviewVisitorsPanel";

export function WebsitePreviewManagement() {
  const navigate = useNavigate();
  const openProspect = (record: any) => {
    const id = record?.prospect_id || record?.id;
    if (!id || typeof id !== "string") {
      navigate("/admin/prospect_explorer");
      return;
    }
    navigate("/admin/prospect_explorer?prospect=" + encodeURIComponent(id));
  };

  return (
    <main className="min-w-0 space-y-6 pt-4">
      <header className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-600">Super Admin / Sales &amp; CRM</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Website previews &amp; lead management</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Manage shareable website drafts, inspect preview activity, and continue from the linked prospect record. Preview visits are engagement signals, not proof of intent or permission to contact.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => navigate("/admin/inbound_leads")}><Inbox className="mr-2 h-4 w-4" />Lead management</Button>
          <Button variant="outline" onClick={() => navigate("/admin/crm")}><Users className="mr-2 h-4 w-4" />Unified CRM</Button>
          <Button onClick={() => navigate("/admin/prospect_explorer")}><Eye className="mr-2 h-4 w-4" />Prospect outreach</Button>
        </div>
      </header>

      <Card className="rounded-2xl border-slate-200">
        <CardHeader>
          <CardTitle>Website preview manager</CardTitle>
          <p className="text-sm leading-6 text-slate-600">Search and inspect drafts, copy live preview links, renew expired links, revoke links immediately, or remove eligible unused drafts. Conversion continues from the linked prospect record so existing consent and customer checks remain in place.</p>
        </CardHeader>
        <CardContent>
          <PreviewManager
            local={false}
            convert={(record) => openProspect(record)}
          />
        </CardContent>
      </Card>

      <PreviewVisitorsPanel onOpenProspect={openProspect} />
    </main>
  );
}
