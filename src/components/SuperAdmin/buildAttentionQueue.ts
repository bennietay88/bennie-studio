type Sources={businesses:any[];tickets:any[];projects:any[];approvals:any[];billingEvents:any[];updateRequests:any[];renewalByBusiness:Map<string,{renewal:any;days:number}>};
export function buildAttentionQueue({businesses,tickets,projects,approvals,billingEvents,updateRequests,renewalByBusiness}:Sources){
    const items: Array<{
      id: string;
      customer: string;
      business: string;
      planOrService: string;
      status: string;
      owner: string;
      dueDate: string;
      nextAction: string;
      priority: "high" | "medium" | "normal";
      dueAt?: number;
      overdue?: boolean;
      href: string;
    }> = [];
    const now = Date.now();
    const parseDueAt = (value: unknown) => {
      if (typeof value !== "string" || !value) return undefined;
      const time = new Date(value).getTime();
      return Number.isFinite(time) ? time : undefined;
    };
    const formatDueDate = (value: unknown, fallback: string) => {
      const dueAt = parseDueAt(value);
      return dueAt ? new Date(dueAt).toLocaleDateString() : fallback;
    };

    businesses.forEach((business) => {
      if (["unpaid", "past_due"].includes(String(business.subscription_status || "")) || business.status === "unpaid") {
        items.push({
          id: `payment-${business.id}`,
          customer: business.name || "Customer",
          business: business.name,
          planOrService: business.plan || "Managed website",
          status: business.subscription_status || business.status,
          owner: "Billing",
          dueDate: "Now",
          nextAction: "Recover payment or confirm grace period",
          priority: "high",
          href: "/admin/operations",
        });
      }
      if (business.custom_domain && (business.custom_domain_status !== "connected" || business.ssl_status !== "issued" || business.custom_domain_error)) {
        items.push({
          id: `domain-${business.id}`,
          customer: business.name || "Customer",
          business: business.name,
          planOrService: business.plan || "Managed website",
          status: business.custom_domain_error || business.custom_domain_status || "domain_pending",
          owner: "Delivery",
          dueDate: "Before publication",
          nextAction: "Review DNS, verification, SSL, or suspension state",
          priority: "medium",
          href: "/admin/projects",
        });
      }
      if (!business.onboarding_completed) {
        items.push({
          id: `onboarding-${business.id}`,
          customer: business.name || "Customer",
          business: business.name,
          planOrService: business.plan || "Managed website",
          status: "incomplete_onboarding",
          owner: "Customer",
          dueDate: "Before draft",
          nextAction: "Ask customer to complete onboarding",
          priority: "medium",
          href: "/admin/client-onboarding",
        });
      }
      const renewal = business.lifecycle?.renewal && business.lifecycle.renewalDays!=null
        ? {renewal:{minimum_term_end_date:business.lifecycle.renewal,commercial_product_slug:business.plan},days:business.lifecycle.renewalDays}
        : renewalByBusiness.get(business.id);
      if (renewal) {
        const renewalAt = Date.parse(renewal.renewal.minimum_term_end_date);
        items.push({
          id: `renewal-${business.id}`,
          customer: business.name || "Customer",
          business: business.name || business.id,
          planOrService: renewal.renewal.commercial_product_slug || business.plan || "Managed website",
          status: `renewal_in_${renewal.days}_days`,
          owner: "Customer Health",
          dueAt: Number.isFinite(renewalAt) ? renewalAt : undefined,
          dueDate: Number.isFinite(renewalAt) ? new Date(renewalAt).toLocaleDateString() : "Verified contract date",
          nextAction: "Review account health and verified renewal terms",
          priority: renewal.days <= 30 ? "high" : "medium",
          href: "/admin/operations",
        });
      }
    });

    projects
      .filter((project) => !["live", "launched", "cancelled", "lost"].includes(String(project.status || "")))
      .forEach((project) => {
        items.push({
          id: `project-${project.id}`,
          customer: project.businesses?.name || "Customer",
          business: project.businesses?.name || project.business_id || "Business",
          planOrService: project.type || "Website project",
          status: project.status || "open",
          owner: ["customer_review", "changes_requested"].includes(project.status) ? "Customer" : "Delivery",
          dueAt: parseDueAt(project.target_launch_date || project.due_date || project.launch_target_at),
          overdue: Boolean(parseDueAt(project.target_launch_date || project.due_date || project.launch_target_at) && parseDueAt(project.target_launch_date || project.due_date || project.launch_target_at)! < now),
          dueDate: formatDueDate(project.target_launch_date || project.due_date || project.launch_target_at, "Set due date"),
          nextAction: ["customer_review", "changes_requested"].includes(project.status) ? "Collect customer feedback or approval" : "Move project to next delivery stage",
          priority: project.priority === "high" || Boolean(parseDueAt(project.target_launch_date || project.due_date || project.launch_target_at) && parseDueAt(project.target_launch_date || project.due_date || project.launch_target_at)! < now) ? "high" : "normal",
          href: "/admin/projects",
        });
      });

    approvals
      .filter((approval) => approval.status === "pending" || approval.status === "changes_requested")
      .forEach((approval) => {
        items.push({
          id: `approval-${approval.id}`,
          customer: approval.businesses?.name || "Customer",
          business: approval.businesses?.name || approval.business_id || "Business",
          planOrService: "Website approval",
          status: approval.status,
          owner: approval.status === "pending" ? "Customer" : "Delivery",
          dueAt: parseDueAt(approval.requested_at),
          overdue: Boolean(parseDueAt(approval.requested_at) && parseDueAt(approval.requested_at)! < now - 3 * 86400000),
          dueDate: formatDueDate(approval.requested_at, "Awaiting response"),
          nextAction: approval.status === "pending" ? "Follow up for approval decision" : "Review requested changes",
          priority: approval.status === "changes_requested" || Boolean(parseDueAt(approval.requested_at) && parseDueAt(approval.requested_at)! < now - 3 * 86400000) ? "high" : "medium",
          href: "/admin/operations",
        });
      });

    updateRequests
      .filter((request) => !["completed", "declined", "cancelled"].includes(String(request.status || "")))
      .forEach((request) => {
        items.push({
          id: `update-${request.id}`,
          customer: request.businesses?.name || "Customer",
          business: request.businesses?.name || request.business_id || "Business",
          planOrService: request.businesses?.plan || "Monthly update",
          status: request.status || "submitted",
          owner: request.status === "waiting_for_customer" ? "Customer" : "Support",
          dueAt: parseDueAt(request.estimated_response_at),
          overdue: Boolean(parseDueAt(request.estimated_response_at) && parseDueAt(request.estimated_response_at)! < now),
          dueDate: formatDueDate(request.estimated_response_at, "2 business days"),
          nextAction: request.status === "submitted" ? "Acknowledge and assign update request" : "Move request to next status",
          priority: request.priority === "high" || request.priority === "launch_blocker" || Boolean(parseDueAt(request.estimated_response_at) && parseDueAt(request.estimated_response_at)! < now) ? "high" : "normal",
          href: "/admin/update-requests",
        });
      });

    billingEvents
      .filter((event) => event.status === "open")
      .forEach((event) => {
        items.push({
          id: `billing-${event.id}`,
          customer: event.businesses?.name || "Customer",
          business: event.businesses?.name || event.business_id || "Business",
          planOrService: "Billing",
          status: event.event_type,
          owner: "Billing",
          dueAt: parseDueAt(event.due_at),
          overdue: Boolean(parseDueAt(event.due_at) && parseDueAt(event.due_at)! < now),
          dueDate: formatDueDate(event.due_at, "Now"),
          nextAction: "Resolve billing lifecycle event",
          priority: "high",
          href: "/admin/operations",
        });
      });

    tickets.filter(ticket=>!["resolved","closed","cancelled","canceled"].includes(String(ticket.status).toLowerCase())).forEach(ticket=>{
      const business=businesses.find(b=>b.id===ticket.business_id);
      if(!business)return;
      items.push({id:"support-"+ticket.id,customer:business.name,business:business.name,planOrService:"Support",
        status:ticket.status,owner:"Support",dueDate:formatDueDate(ticket.created_at,"Open"),priority:"high",
        nextAction:"Review open ticket",href:"/admin/support"});
    });
    for(const customer of businesses){
      const record=customer.lifecycle;
      if(!record?.priority)continue;
      const {owner,action,href,urgent}=record.priority;
      if(!urgent && !["Retention","Delivery"].includes(owner))continue;
      const id=customer.id;
      const related=items.find(item=>item.id===({Billing:"payment-",Onboarding:"onboarding-",Retention:"renewal-"} as Record<string,string>)[owner]+id||
        (owner==="Delivery"&&item.id==="project-"+record.project_id)||
        (owner==="Support"&&tickets.some(t=>t.business_id===id&&item.id==="support-"+t.id)));
      if(related){
        if(urgent)related.priority="high";
        continue;
      }
      items.push({id:"health-"+id,customer:customer.name,business:customer.name,planOrService:customer.plan||"Customer health",
        status:record.health.status,owner,dueDate:urgent?"Today":"Next review",nextAction:action,priority:urgent?"high":"medium",href});
    }
    const priorityRank = { high: 0, medium: 1, normal: 2 };
    return items.sort((a, b) => {
      if (Boolean(a.overdue) !== Boolean(b.overdue)) return a.overdue ? -1 : 1;
      if (priorityRank[a.priority] !== priorityRank[b.priority]) return priorityRank[a.priority] - priorityRank[b.priority];
      if (a.dueAt && b.dueAt) return a.dueAt - b.dueAt;
      if (a.dueAt) return -1;
      if (b.dueAt) return 1;
      return 0;
    });
}
