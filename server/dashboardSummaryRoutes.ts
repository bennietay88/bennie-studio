type Dependencies = {
  app: any;
  authenticate: any;
  supabaseAdmin: any;
  safeErrorMessage: (error: unknown) => string;
};

export function registerDashboardSummaryRoutes({ app, authenticate, supabaseAdmin, safeErrorMessage }: Dependencies) {
  app.get("/api/dashboard/summary/:businessId", authenticate, async (req: any, res) => {
    const { businessId } = req.params;
    // Do not log customer or user identifiers.

    // Validate businessId is a valid UUID
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(businessId)) {
      console.warn("[Dashboard] Invalid business ID format");
      return res.status(400).json({ error: "Invalid business ID format" });
    }

    try {
      // Security check: Ensure user belongs to this business or is super_admin
      const { data: userProfile, error: profileError } = await supabaseAdmin
        .from("profiles")
        .select("business_id, role, status")
        .eq("id", req.user.id)
        .single();
      
      if (profileError) {
        console.error("[Dashboard] Profile check error");
        return res.status(500).json({ error: "Failed to verify user profile" });
      }

      if (!userProfile || String(userProfile.status || "").toLowerCase() !== "active" ||
        (userProfile.role !== 'super_admin' && (!["business_admin", "staff", "client"].includes(userProfile.role) || userProfile.business_id !== businessId))) {
        console.warn("[Dashboard] Unauthorized business access attempt");
        return res.status(403).json({ error: "Unauthorized access to business data" });
      }

      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      const monthStart = new Date();
      monthStart.setDate(1);
      monthStart.setHours(0, 0, 0, 0);

      const [
        { count: leadsCount, error: leadsError },
        { count: websitesCount, error: websitesError },
        { count: appointmentsCount, error: appointmentsError },
        { count: leadsThisMonth, error: monthlyLeadsError },
        { count: appointmentsThisMonth, error: monthlyAppointmentsError },
        { count: apiKeysCount, error: keysError },
        { data: leadsData, error: recentLeadsError },
        { data: appointmentsData, error: recentAppointmentsError },
        { data: businessData, error: businessError },
        analyticsSummaryRes,
      ] = await Promise.all([
        supabaseAdmin
          .from("leads")
          .select("id", { count: "exact", head: true })
          .eq("business_id", businessId),
        supabaseAdmin
          .from("websites")
          .select("id", { count: "exact", head: true })
          .eq("business_id", businessId),
        supabaseAdmin
          .from("appointments")
          .select("id", { count: "exact", head: true })
          .eq("business_id", businessId),
        supabaseAdmin
          .from("leads")
          .select("id", { count: "exact", head: true })
          .eq("business_id", businessId)
          .gte("created_at", monthStart.toISOString()),
        supabaseAdmin
          .from("appointments")
          .select("id", { count: "exact", head: true })
          .eq("business_id", businessId)
          .gte("created_at", monthStart.toISOString()),
        supabaseAdmin
          .from("api_keys")
          .select("id", { count: "exact", head: true })
          .eq("business_id", businessId),
        supabaseAdmin
          .from("leads")
          .select("id,name,email,phone,message,status,created_at")
          .eq("business_id", businessId)
          .order("created_at", { ascending: false })
          .limit(6),
        supabaseAdmin
          .from("appointments")
          .select("id,customer_name,service,date,time,status,created_at")
          .eq("business_id", businessId)
          .order("date", { ascending: false })
          .limit(4),
        supabaseAdmin.from("businesses").select("id,name,industry,location,email,phone,whatsapp_number,plan,subscription_status,stripe_subscription_id,trial_ends_at,commercial_product_slug,onboarding_completed,onboarding_steps,logo_url,custom_domain,custom_domain_status").eq("id", businessId).maybeSingle(),
        supabaseAdmin.rpc("get_dashboard_analytics_summary", {
          p_business_id: businessId,
          p_month_start: monthStart.toISOString(),
          p_recent_start: sevenDaysAgo.toISOString(),
          p_to: new Date().toISOString(),
        }),
      ]);

      // Do not convert database failures or missing rows into a successful all-zero summary.
      if (leadsError || websitesError || appointmentsError || monthlyLeadsError || monthlyAppointmentsError ||
          keysError || recentLeadsError || recentAppointmentsError || businessError ||
          analyticsSummaryRes.error || !businessData ||
          [leadsCount, websitesCount, appointmentsCount, leadsThisMonth, appointmentsThisMonth, apiKeysCount].some(count => count == null)) {
        console.warn("[Dashboard] One or more authoritative summary sources unavailable");
        return res.status(503).json({ error: "Dashboard data unavailable. Please retry." });
      }
      const analyticsSummary = analyticsSummaryRes.data || {};
      const dailyViews = analyticsSummary.dailyViews || {};
      const dailyLeads = analyticsSummary.dailyLeads || {};
      const eventCounts = analyticsSummary.eventCounts || {};

      // Process analytics data to group by date
      const last7Days = Array.from({ length: 7 }, (_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - (6 - i));
        return d.toISOString().split("T")[0];
      });

      const processedAnalytics = last7Days.map(date => {
        return {
          name: new Date(date).toLocaleDateString('en-US', { weekday: 'short' }),
          fullDate: date,
          visits: Number(dailyViews[date] || 0),
          leads: Number(dailyLeads[date] || 0)
        };
      });

      const countEvents = (types: string[]) =>
        types.reduce((sum, type) => sum + Number(eventCounts[type] || 0), 0);
      const conversionActions = [
        { label: "WhatsApp clicks", value: countEvents(["whatsapp_click"]) },
        { label: "Call clicks", value: countEvents(["call_click"]) },
        { label: "Email clicks", value: countEvents(["email_click"]) },
        { label: "Form submissions", value: countEvents(["lead_form_submit"]) || leadsThisMonth || 0 },
        { label: "Booking clicks", value: countEvents(["booking_click", "appointment_requested", "appointment_booked"]) || appointmentsThisMonth || 0 },
        { label: "Quote button clicks", value: countEvents(["quote_button_click", "pricing_cta_click", "checkout_click"]) },
      ];
      const topAction = conversionActions.reduce(
        (best, action) => (action.value > best.value ? action : best),
        conversionActions[0],
      );
      const topEnquiryPage = analyticsSummary.topEnquiryPage || null;
      const observedOpportunity = analyticsSummary.opportunityPage || null;
      const totalActions = conversionActions.reduce((sum, action) => sum + Number(action.value || 0), 0);
      const totalEnquiries = leadsThisMonth || 0;

      res.json({
        stats: {
          leads: leadsCount || 0,
          websites: websitesCount || 0,
          appointments: appointmentsCount || 0,
          apiKeys: apiKeysCount || 0,
          // Customer AI credits/top-ups are paused for the launch catalogue.
          // Keep the response shape for older clients, but never advertise a
          // spendable balance in the customer dashboard.
          aiCredits: 0,
          aiUsed: 0
        },
        recentLeads: leadsData || [],
        recentAppointments: appointmentsData || [],
        business: businessData,
        analytics: processedAnalytics,
        conversionInsights: {
          totalEnquiries,
          totalActions,
          actions: conversionActions,
          topCta: topAction?.value > 0 ? topAction.label : "Pending tracking",
          weakestPage: null,
          topEnquiryPage,
          pageViews: Number(analyticsSummary.monthlyPageViews || 0),
          opportunity: observedOpportunity
            ? `The page ${observedOpportunity.page_path} received ${observedOpportunity.count} measured views this month without a tracked enquiry action.`
            : null,
          recommendedImprovement:
            totalActions > 0
              ? "Double down on the top CTA and add a clearer fallback form on weaker pages."
              : "Add a visible WhatsApp, call, or quote CTA above the fold to start collecting conversion data.",
        },
        measuredResults: {
          enquiries: leadsThisMonth || 0,
          whatsAppClicks: countEvents(["whatsapp_click"]),
          callClicks: countEvents(["call_click"]),
          bookings: appointmentsThisMonth || countEvents(["appointment_requested", "appointment_booked"]),
          pageViews: Number(analyticsSummary.monthlyPageViews || 0),
          topEnquiryPage,
          mostUsedEnquiryPath: topAction?.value > 0 ? topAction.label : null,
          opportunity: observedOpportunity
            ? `The page ${observedOpportunity.page_path} received ${observedOpportunity.count} measured views this month without a tracked enquiry action.`
            : null,
        },
      });
    } catch (error: any) {
      console.error("Error fetching consolidated dashboard data:", error);
      res.status(500).json({ error: safeErrorMessage(error) });
    }
  });

}
