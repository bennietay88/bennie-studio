import { MONTHLY_WEBSITE_REPORT } from "../constants/managedGrowthModules";
import type { MonthlyWebsiteResult, WebsiteImprovement } from "../types";

// Pure report formatters: loaded only when a customer requests a download.
export function formatCurrentReport(businessName: string | undefined, measuredResults: MonthlyWebsiteResult | null, completedWebsiteImprovements: WebsiteImprovement[], recommendedConversionImprovement: string): string {
    const resultLine = (label: string, value: unknown) => `${label}: ${value ?? "Not enough data yet"}`;
    const completedChanges = completedWebsiteImprovements.length
      ? completedWebsiteImprovements.map((request) => `- ${request.title || request.details || "Website improvement completed"}`)
      : ["- No completed website updates recorded this month yet."];
    return [
      MONTHLY_WEBSITE_REPORT.title,
      `Business: ${businessName || "Your Business"}`,
      "",
      "YOUR WEBSITE THIS MONTH",
      resultLine("Enquiries received", measuredResults?.enquiries),
      resultLine("WhatsApp clicks", measuredResults?.whatsAppClicks),
      resultLine("Call clicks", measuredResults?.callClicks),
      resultLine("Bookings", measuredResults?.bookings),
      resultLine("Page views", measuredResults?.pageViews),
      resultLine("Top enquiry page", measuredResults?.topEnquiryPage),
      resultLine("Most-used enquiry path", measuredResults?.mostUsedEnquiryPath),
      "",
      "WHAT CHANGED",
      ...completedChanges,
      "",
      "WHAT WE NOTICED",
      measuredResults?.opportunity || "Not enough data yet for an evidence-based observation.",
      "",
      "RECOMMENDED NEXT IMPROVEMENT",
      recommendedConversionImprovement,
      "",
      "CUSTOMER ACTION",
      "Request this improvement from the Bennie Studio update portal.",
    ].join("\n");
}

export function formatPublishedReport(businessName: string | undefined, report: any): string {
    const measured = report.payload?.measured || {};
    const completedWork = Array.isArray(report.payload?.completedWork) ? report.payload.completedWork : [];
    return [
      MONTHLY_WEBSITE_REPORT.title,
      `Business: ${businessName || "Your Business"}`,
      `Report period: ${report.report_month}`,
      "",
      "VERIFIED WEBSITE ACTIVITY",
      `Page views: ${measured.pageViews ?? "Not enough data yet"}`,
      `Recorded sessions: ${measured.viewSessions ?? "Not enough data yet"}`,
      `Enquiries: ${measured.enquiries ?? report.lead_count ?? "Not enough data yet"}`,
      `WhatsApp clicks: ${measured.whatsappClicks ?? "Not enough data yet"}`,
      `Call clicks: ${measured.callClicks ?? "Not enough data yet"}`,
      `Bookings: ${measured.bookings ?? "Not enough data yet"}`,
      `Top enquiry page: ${measured.topEnquiryPage || "Not enough data yet"}`,
      `Most-used enquiry path: ${measured.mostUsedEnquiryPath || "Not enough data yet"}`,
      "",
      "COMPLETED WEBSITE UPDATES",
      ...(completedWork.length ? completedWork.map((item: any) => `- ${item.title}${item.details ? `: ${item.details}` : ""}`) : ["- No completed updates recorded for this period."]),
      "",
      report.summary || "Not enough verified data yet.",
      "",
      ...(report.recommendations || []).map((item: string) => "Reviewed next action: " + item),
    ].join("\n");
}

export function saveReportText(text: string, filename: string) {
  const url = URL.createObjectURL(new Blob([text], {type: "text/plain;charset=utf-8"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  // Delay revocation so the browser can finish starting the download.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
