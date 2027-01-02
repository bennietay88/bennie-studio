import InternalRoleTester from "./InternalRoleTester";
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Link, useLocation } from "react-router-dom";
import { cn } from "@/src/lib/utils";
import { supabase } from "../lib/supabase";
import { useAuth } from "../contexts/AuthContext";
import { useFeatures } from "../hooks/useFeatures";
import { UserRole } from "../types";
import {
  LayoutDashboard,
  Layout,
  Globe,
  Users,
  User,
  FileText,
  Settings,
  BarChart3,
  LogOut,
  CreditCard,
  Rocket,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Calendar as CalendarIcon,
  MessageSquare,
  Mail,
  Zap,
  Headphones,
  Sparkles,
  Gift,
  Briefcase,
  Shield,
  ShieldCheck,
  MapPin,
  ExternalLink,
  BriefcaseBusiness,
  Inbox,
  Search,
  CircleDollarSign,
  Megaphone,
  Waypoints,
} from "lucide-react";
import { Star, GripVertical, ChevronUp, X, History } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "./ui/dialog";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuLabel, DropdownMenuItem } from "./ui/dropdown-menu";
import { activeNavigationPath, visibleShortcuts, moveFavorite, rememberRecent, type NavigationPreferences } from "../lib/workspaceNavigation";
import { useWorkspaceSalesCounts } from "../hooks/useWorkspaceSalesCounts";

import { useNavigate } from "react-router-dom";
import { getEcosystemLink } from "../constants/businessEcosystem";
import { DEFAULT_ADMIN_MODULE_VISIBILITY } from "../constants/adminModules";

interface SidebarProps {
  role: UserRole;
  onLogout: () => void;
  onClose?: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  preferences: NavigationPreferences;
  updatePreferences: (fn:(p:NavigationPreferences)=>NavigationPreferences)=>void;
}

export function Sidebar({
  role,
  onLogout,
  onClose,
  isCollapsed,
  onToggleCollapse,
  preferences,
  updatePreferences,
}: SidebarProps) {
  const { profile } = useAuth();
  const { isFeatureEnabled, isFeatureVisible, isMarketingCapabilityEnabled } = useFeatures();
  const location = useLocation();
  const navigate = useNavigate();
  const [adminModuleVisibility, setAdminModuleVisibility] = React.useState<Record<string, boolean>>(
    DEFAULT_ADMIN_MODULE_VISIBILITY,
  );
  const expandedSections:Record<string,boolean> = {
    "Command Centre": true,
    "Sales & CRM": false,
    "Customers": false,
    "Service Delivery": false,
    "Marketing & Content": false,
    "Settings": false,
    "Overview": true,
    "Website Studio": true,
    "Growth & Marketing": false,
    "Service & Support": false,
    "Account & Settings": false,
    "Sales & Leads": false,
    "Daily Operations": true,
    "Daily": true,
    "Website": true,
    "Enquiries": true,
    "Customers & Delivery": false,
    "Content & CMS": false,
    "Plans & Revenue": false,
    "Platform & System": false,
    "Growth": false,
    "Service": false,
    "Account": false,
    "Website Builder": false,
    "Sales & Marketing": false,
    "Business Ops": false,
    "Platform Hub": false,
    "Management": false,
    "AI Systems": false,
    "Core Settings": false,
    "Finance": false,
    "Support": false,
    ...preferences.expanded,
  };

  const toggleSection = (label: string) => {
    updatePreferences(p=>({...p,expanded:{...p.expanded,[label]:!expandedSections[label]}}));
  };

  React.useEffect(() => {
    if (role !== "super_admin") return;

    const applyModuleSettings = (content?: Record<string, any> | null) => {
      setAdminModuleVisibility({
        ...DEFAULT_ADMIN_MODULE_VISIBILITY,
        ...(content?.adminModules || {}),
      });
    };

    const fetchModuleSettings = async () => {
      const { data } = await supabase
        .from("settings")
        .select("content")
        .eq("id", "platform")
        .maybeSingle();
      applyModuleSettings(data?.content);
    };

    void fetchModuleSettings();
    const channel = supabase
      .channel("superadmin-module-visibility")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "settings", filter: "id=eq.platform" },
        (payload) => applyModuleSettings((payload.new as any)?.content),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [role]);

  const navGroups = React.useMemo(() => {
    if (role === "super_admin") {
      return [
        {
          label: "Command Centre",
          items: [
            { to: "/admin", icon: LayoutDashboard, label: "Command Centre", className: "tour-dashboard" },
            { to: "/admin/daily_operations", icon: CalendarIcon, label: "Daily priorities" },
            { to: "/admin/growth_operations", icon: Rocket, label: "Growth Operations", moduleId: "growth_operations" },
            { to: "/businessos", icon: Rocket, label: "Business Growth OS" },
          ]
        },
        { label: "Sales & CRM", items: [
            { to: "/admin/crm", icon: Users, label: "Unified CRM" },
            { to: "/admin/prospect_explorer", icon: Users, label: "Prospect Outreach" },
            { to: "/admin/inbound_leads", icon: Inbox, label: "Lead Management" },
            { to: "/admin/website_previews", icon: Globe, label: "Website Preview Manager" },
            { to: "/admin/overdue_followups", icon: CalendarIcon, label: "Prospect Follow-ups" },
            { to: "/admin/hostinger_mail", icon: Mail, label: "Hostinger Mail Inbox" },
            { to: "/admin/website_reviews", icon: Globe, label: "Website Reviews", moduleId: "website_reviews" },
            { to: "/admin/outreach_lab", icon: MessageSquare, label: "Compose Outreach", moduleId: "outreach" },
            { to: "/admin/email_templates", icon: Mail, label: "Email Templates" },
            { to: "/admin/sales_automation", icon: Zap, label: "Sales Automation", moduleId: "outreach" },
            { to: "/admin/proposals_deals", icon: FileText, label: "Sales Pipeline", moduleId: "sales_pipeline" },
          ]
        },
        {
          label: "Customers",
          items: [
            { to: "/admin/businesses", icon: Globe, label: "Active Sites", className: "tour-businesses" },
             { to: "/admin/website_operations", icon: Globe, label: "Website Management" },
            { to: "/admin/users", icon: Users, label: "Users & Access" },
          ]
        },
        { label: "Service Delivery", items: [
            { to: "/admin/operations_control", icon: BriefcaseBusiness, label: "Operations Control", moduleId: "operations_control" },
            { to: "/admin/projects", icon: Briefcase, label: "Service Projects", moduleId: "service_projects" },
            { to: "/admin/funnels", icon: Waypoints, label: "Sales Funnels", moduleId: "sales_funnels" },
            { to: "/admin/client_onboarding", icon: Sparkles, label: "Client Handover", moduleId: "client_handover" },
            { to: "/admin/seo_management", icon: Search, label: "SEO Operations", moduleId: "seo_management" },
            { to: "/admin/update_requests", icon: FileText, label: "Update Queue", moduleId: "update_queue" },
          ]
        },
        { label: "Support", items: [
            { to: "/admin/support", icon: Headphones, label: "Support Desk", moduleId: "support" },
          ]
        },
        {
          label: "Marketing & Content",
          items: [
            { to: "/admin/platform_site_cms", icon: Globe, label: "Website CMS", moduleId: "platform_site_cms" },
            { to: "/admin/portfolio_cms", icon: Layout, label: "Portfolio CMS", moduleId: "portfolio_cms" },
            { to: "/admin/templates", icon: Layout, label: "Website Templates", moduleId: "website_templates" },
            { to: "/admin/studio_showcases", icon: FileText, label: "Studio Showcase CMS" },
            { to: "/admin/blog", icon: FileText, label: "Blog CMS", moduleId: "blog_cms" },
            { to: "/admin/local_seo", icon: MapPin, label: "Local SEO", moduleId: "local_seo" },
            { to: "/admin/policies", icon: FileText, label: "Policies CMS", moduleId: "policies_cms" },
          ]
        },
        {
          label: "Finance",
          items: [
            { to: "/admin/plans", icon: CreditCard, label: "Plans & Pricing", moduleId: "plans_pricing" },
            { to: "/admin/revenue", icon: CreditCard, label: "Revenue", moduleId: "revenue" },
            { to: "/admin/affiliates", icon: Gift, label: "Partners & Affiliates", moduleId: "partners_affiliates" },
            { to: "/admin/finance", icon: CircleDollarSign, label: "Finance", permission: "finance" },
          ]
        },
        {
          label: "Settings",
          items: [
            { to: "/admin/growth_os_config", icon: Settings, label: "Feature Controls" },
            { to: "/admin/traffic", icon: BarChart3, label: "Traffic Analytics", moduleId: "traffic_analytics" },
            { to: "/admin/status", icon: Shield, label: "System Status" },
            { to: "/admin/ecosystem_architect", icon: ShieldCheck, label: "Ecosystem Architect", moduleId: "ecosystem_architect" },
            { to: "/admin/settings", icon: Settings, label: "Platform Settings" },
            { to: "/admin/security", icon: ShieldCheck, label: "Security & MFA" },
          ]
        }
      ];
    }

    if (role === "platform_staff") {
      return [
        {
          label: "Daily Operations",
          items: [
            { to: "/admin/daily_operations", icon: CalendarIcon, label: "Customer Operations" },
            { to: "/admin/inbound_leads", icon: Inbox, label: "Lead Inbox", permission: "sales" },
            { to: "/admin", icon: LayoutDashboard, label: "Daily Operations" },
          ],
        },
        {
          label: "Sales Ops",
          items: [
            { to: "/admin/sales_home", icon: Rocket, label: "Sales Home", permission: "sales" },
            { to: "/admin/prospect_explorer", icon: Users, label: "Prospecting", permission: "prospects" },
            { to: "/admin/website_reviews", icon: Globe, label: "Website Audits", permission: "prospects" },
            { to: "/admin/outreach_lab", icon: MessageSquare, label: "Outreach Hub", permission: "prospects" },
            { to: "/admin/email_templates", icon: Mail, label: "Email Templates", permission: "sales" },
            { to: "/admin/proposals_deals", icon: FileText, label: "Sales Pipeline", permission: "sales" },
          ],
        },
        {
          label: "Delivery Ops",
          items: [
            { to: "/admin/projects", icon: Briefcase, label: "Service Projects", permission: "delivery" },
            { to: "/admin/website_operations", icon: Globe, label: "Website Operations", permission: "delivery" },
            { to: "/admin/client_onboarding", icon: Sparkles, label: "Client Handover", permission: "delivery" },
            { to: "/admin/seo_management", icon: Search, label: "SEO Operations", permission: "delivery" },
            { to: "/admin/support", icon: Headphones, label: "Support Desk", permission: "support" },
            { to: "/admin/update_requests", icon: FileText, label: "Update Queue", permission: "support" },
            { to: "/admin/status", icon: Shield, label: "System Status", permission: "customer_health" },
          ],
        },
        { label: "Account", items: [
          { to: "/admin/security", icon: ShieldCheck, label: "Security & MFA" },
        ]},
      ];
    }

    if (role === "staff" || role === "client") {
      return [
        { label: "Daily", items: [
          { to: "/dashboard", icon: LayoutDashboard, label: "Growth Home" },
          { to: "/dashboard/leads", icon: Users, label: "Leads", featureId: "lead_crm" },
          { to: "/dashboard/appointments", icon: CalendarIcon, label: "Appointments", featureId: "booking" },
          { to: "/dashboard/funnels", icon: Waypoints, label: "Sales Funnels", featureId: "sales_funnels" },
          { to: "/dashboard/blog", icon: FileText, label: "Blog CMS", featureId: "blog", marketingCapabilityId: "blog" },
          { to: "/dashboard/approvals", icon: ShieldCheck, label: "Review & Approvals" },
          { to: "/dashboard/update-requests", icon: FileText, label: "Update Requests" },
          { to: "/dashboard/support", icon: Headphones, label: "Support" },
          { to: "/dashboard/security", icon: ShieldCheck, label: "Security & MFA" },
          { to: "/dashboard/insights", icon: BarChart3, label: "Performance Insights" },
        ]},
      ];
    }

    if (role === "business_admin") {
      return [
        { label: "Overview", items: [
          { to: "/dashboard", icon: LayoutDashboard, label: "Growth Home" },
        ]},
        { label: "Website Studio", items: [
          { to: "/dashboard/my-website", icon: Globe, label: "Website Studio" },
          { to: "/dashboard/websites", icon: Globe, label: "Website Portfolio" },
          { to: "/dashboard/approvals", icon: ShieldCheck, label: "Review & Approvals" },
          { to: "/dashboard/website", icon: Layout, label: "Website Editor", featureId: "ai_synthesis" },
        ]},
        { label: "Enquiries", items: [
          { to: "/dashboard/leads", icon: Users, label: "Leads", featureId: "lead_crm" },
          { to: "/dashboard/appointments", icon: CalendarIcon, label: "Appointments", featureId: "booking" },
        ]},
        { label: "Growth & Marketing", items: [
          { to: "/dashboard/funnels", icon: Waypoints, label: "Sales Funnels", featureId: "sales_funnels" },
          ...(import.meta.env.VITE_UNIFIED_FUNNEL_TIERS_ENABLED === "true"
            ? [{ to: "/dashboard/funnels/plans", icon: CreditCard, label: "Funnel Plans", featureId: "sales_funnels" }]
            : []),
          { to: "/dashboard/blog", icon: FileText, label: "Blog CMS", featureId: "blog", marketingCapabilityId: "blog" },
          { to: "/dashboard/marketing-hub", icon: Megaphone, label: "Marketing Pro" },
          { to: "/dashboard/insights", icon: BarChart3, label: "Performance Insights" },
        ]},
        { label: "Service & Support", items: [
          { to: "/dashboard/update-requests", icon: FileText, label: "Update Requests" },
          { to: "/dashboard/support", icon: Headphones, label: "Support" },
        ]},
        { label: "Account & Settings", items: [
          { to: "/dashboard/billing", icon: CreditCard, label: "Billing" },
          { to: "/dashboard/team", icon: Users, label: "Team & Access" },
          { to: "/dashboard/settings", icon: Settings, label: "Business Settings" },
          { to: "/dashboard/profile", icon: User, label: "Account & Export" },
          { to: "/dashboard/security", icon: ShieldCheck, label: "Security & MFA" },
        ]},
      ];
    }

    if (role === "affiliate") {
      return [{ label: "Affiliate", items: [
        { to: "/dashboard", icon: LayoutDashboard, label: "Overview" },
        { to: "/dashboard/profile", icon: User, label: "Profile" },
        { to: "/dashboard/security", icon: ShieldCheck, label: "Security & MFA" },
        { to: "/dashboard/support", icon: Headphones, label: "Support" },
      ] }];
    }

    return [{
       label: "Navigation",
       items: [
         { to: "/dashboard", icon: LayoutDashboard, label: "Overview" },
         { to: "/dashboard/leads", icon: Users, label: "My Leads" },
       ]
    }];
  }, [role, isFeatureEnabled, isFeatureVisible]);

  const isCustomerRole = role === "business_admin" || role === "staff" || role === "client";
  const visibleNavGroups = React.useMemo(
    () =>
      navGroups
        .map((group) => ({
          ...group,
          items: group.items.filter((link: any) => {
            if (!link) return false;
            if (Array.isArray(link.roles) && !link.roles.includes(role)) return false;
            if (
              role === "super_admin" &&
              link.moduleId &&
              adminModuleVisibility[link.moduleId] === false
            ) {
              return false;
            }
            if (
              role === "platform_staff" &&
              link.permission &&
              !(profile?.staffPermissions || []).includes(link.permission)
            ) {
              return false;
            }
            if (
              role === "platform_staff" &&
              Array.isArray(link.permissions) &&
              !link.permissions.some((permission: string) =>
                (profile?.staffPermissions || []).includes(permission),
              )
            ) {
              return false;
            }
            if (link.devOnly && isCustomerRole) {
              return false;
            }
            if (isCustomerRole && link.marketingCapabilityId && !isMarketingCapabilityEnabled(link.marketingCapabilityId)) return false;
            if (isCustomerRole && link.featureId && (!isFeatureEnabled(link.featureId) || !isFeatureVisible(link.featureId))) {
              return false;
            }
            return true;
          }).filter((link,index,items)=>items.findIndex(item=>item.to===link.to)===index),
        }))
        .filter((group) => group.items.length > 0),
    [adminModuleVisibility, isCustomerRole, isFeatureEnabled, isFeatureVisible, isMarketingCapabilityEnabled, navGroups, profile?.staffPermissions, role],
  );

  const allLinks=React.useMemo(()=>visibleNavGroups.flatMap(group=>group.items.map(link=>({...link,group:group.label}))),[visibleNavGroups]);
  const activePath=activeNavigationPath(location.pathname,allLinks.map(link=>link.to));
  const favorites=visibleShortcuts(preferences.favorites,allLinks);
  const recent=visibleShortcuts(preferences.recent,allLinks).filter(link=>link.to!==activePath);
  const [paletteOpen,setPaletteOpen]=React.useState(false);
  const [query,setQuery]=React.useState("");
  const [selection,setSelection]=React.useState(0);
  const [dragged,setDragged]=React.useState("");
  const salesCounts=useWorkspaceSalesCounts(role==="super_admin"||role==="platform_staff"&&Boolean(profile?.staffPermissions?.includes("sales")),profile?.uid||"");
  // Stable, per-instance IDs for accessible navigation disclosure panels.
  const navigationId=React.useId();
  const paletteInput=React.useRef<HTMLInputElement>(null);
  const paletteResults=React.useRef<HTMLDivElement>(null);
  const matches=(label:string)=>label.toLowerCase().includes(query.trim().toLowerCase());
  const normalizedQuery=query.trim().toLowerCase();
  // Prefer an exact module name to a match on its parent workspace. Keep
  // group matches available, but make Enter open the most relevant page.
  const searchRank=(link: {label:string;to:string})=>{
    const label=link.label.toLowerCase();
    if(!normalizedQuery||label===normalizedQuery)return 0;
    if(label.startsWith(normalizedQuery))return 1;
    if(label.includes(normalizedQuery))return 2;
    if(link.to.toLowerCase().includes(normalizedQuery))return 3;
    return 4;
  };
  const results=allLinks.filter(link=>matches(link.label+" "+link.group+" "+link.to)).sort((a,b)=>searchRank(a)-searchRank(b));
  const actions=[
    ...(activePath?[{id:"pin-current",label:preferences.favorites.includes(activePath)?"Unpin current page":"Pin current page",run:()=>toggleFavorite(activePath)}]:[]),
    {id:"reset-width",label:"Reset sidebar width",run:()=>updatePreferences(p=>({...p,width:288}))},
  ].filter(action=>matches(action.label));
  const resultCount=results.length+actions.length;
  const runAction=(run:()=>void)=>{run();setPaletteOpen(false);};
  const chooseResult=(index:number)=>{if(index<results.length){const link=results[index];if(link)visit(link.to);}else{const action=actions[index-results.length];if(action)runAction(action.run);}};
  React.useEffect(()=>{if(paletteOpen)paletteResults.current?.querySelector('[data-selected="true"]')?.scrollIntoView({block:"nearest"});},[paletteOpen,selection]);
  const badgeFor=(path:string)=>path==="/admin/prospect_explorer"?{count:salesCounts.due,label:"Due follow-up tasks"}:path==="/admin/outreach_lab"?{count:salesCounts.replies,label:"Unread reply tasks"}:null;
  const openPalette=React.useCallback(()=>{setQuery("");setSelection(0);setPaletteOpen(true);},[]);
  React.useEffect(()=>{
    const listener=(event:KeyboardEvent)=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="k"&&!event.altKey){event.preventDefault();openPalette();}};
    window.addEventListener("keydown",listener);
    window.addEventListener("workspace:search",openPalette);
    return()=>{window.removeEventListener("keydown",listener);window.removeEventListener("workspace:search",openPalette);};
  },[openPalette]);
  React.useEffect(()=>{if(activePath)updatePreferences(p=>p.recent[0]===activePath?p:{...p,recent:rememberRecent(p.recent,activePath)});},[activePath,updatePreferences]);
  React.useEffect(()=>{setPaletteOpen(false);},[location.pathname]);
  const toggleFavorite=(to:string)=>updatePreferences(p=>({...p,favorites:p.favorites.includes(to)?p.favorites.filter(path=>path!==to):[...p.favorites,to].slice(0,12)}));
  const visit=(to:string)=>{if(!allLinks.some(link=>link.to===to))return;setPaletteOpen(false);onClose?.();navigate(to);};
  const displayBadge=(to:string)=>{const badge=badgeFor(to);return badge?.count!=null&&badge.count>0?<span aria-label={badge.label+": "+badge.count} title={badge.label+": "+badge.count} className="shrink-0 rounded-md bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-indigo-700 dark:bg-indigo-900 dark:text-indigo-200">{badge.count>999?"999+":badge.count}</span>:null;};
  const renderLink=(link:typeof allLinks[number])=>{
    const active=activePath===link.to;
    const starred=preferences.favorites.includes(link.to);
    return <div key={link.to} className="group/nav flex min-w-0 items-center gap-0.5">
      <Link to={link.to} onClick={onClose} aria-current={active?"page":undefined}
        className={cn("relative flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors duration-150",active?"bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300":"text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800",("className" in link?link.className:undefined))}>
        {active&&<span aria-hidden="true" className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-indigo-600 dark:bg-indigo-400"/>}
        <link.icon className={cn("h-[18px] w-[18px] shrink-0",active?"text-indigo-600 dark:text-indigo-400":"text-slate-400")}/>
        <span className="min-w-0 flex-1 truncate" title={link.label}>{link.label}</span>{displayBadge(link.to)}
      </Link>
      <button type="button" aria-label={(starred?"Unpin ":"Pin ")+link.label} aria-pressed={starred} title={(starred?"Unpin ":"Pin ")+link.label} onClick={()=>toggleFavorite(link.to)}
        className={cn("shrink-0 rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 focus-visible:opacity-100 dark:hover:bg-slate-800",starred?"text-indigo-600":"opacity-60 group-hover/nav:opacity-100")}><Star className={cn("h-3.5 w-3.5",starred&&"fill-current")}/></button>
    </div>;
  };

  const mainWebsiteLink = getEcosystemLink("main");
  const portfolioLink = getEcosystemLink("portfolio");

  return (
    <div
      className={cn(
        "flex h-full w-full flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 relative",
      )}
    >
      <button
        onClick={onToggleCollapse}
        aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        className="hidden xl:flex absolute -right-3 top-24 h-6 w-6 items-center justify-center rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-400 hover:text-indigo-600 shadow-sm z-50 transition-colors"
      >
        {isCollapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
      </button>

      <div className={cn("flex h-20 shrink-0 items-center justify-between",isCollapsed?"px-4":"px-5")}>
        <button type="button" aria-label="Close sidebar navigation" onClick={onClose} className="absolute right-2 top-2 rounded-lg p-2 text-slate-500 xl:hidden"><X className="h-5 w-5"/></button>
        <div className="flex items-center gap-3 font-bold text-slate-900 dark:text-white overflow-hidden">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-lg shadow-indigo-200 dark:shadow-indigo-900/20">
            <Globe className="h-6 w-6" />
          </div>
          {!isCollapsed && (
            <div className="flex flex-col whitespace-nowrap">
              <span className="text-lg leading-none tracking-tight">Bennie Studio</span>
              <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">Operations</span>
            </div>
          )}
        </div>
      </div>


      <div className={cn("flex-1 overflow-y-auto py-3 scrollbar-hide",isCollapsed?"px-2":"px-3")}>
        <nav aria-label="Workspace navigation" className="space-y-4">
          <button type="button" aria-label="Search workspace" title="Search workspace (Ctrl/⌘ + K)" onClick={openPalette} className={cn("flex w-full items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 text-sm text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800",isCollapsed&&"justify-center")}>
            <Search className="h-4 w-4 shrink-0"/>{!isCollapsed&&<><span className="flex-1 text-left">Search workspace</span><kbd className="rounded border px-1 text-[10px]">⌘ K</kbd></>}
          </button>
          {favorites.length>0&&(isCollapsed?<DropdownMenu><DropdownMenuTrigger aria-label="Favourites" title="Favourites" className="flex w-full justify-center rounded-lg p-3 text-indigo-600 hover:bg-indigo-50 dark:hover:bg-slate-800"><Star className="h-5 w-5"/></DropdownMenuTrigger><DropdownMenuContent side="right" align="start" className="w-64 min-w-56"><DropdownMenuLabel>Favourites</DropdownMenuLabel>{favorites.map(link=><DropdownMenuItem key={link.to} onClick={()=>visit(link.to)}><link.icon/>{link.label}{displayBadge(link.to)}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>:<section aria-label="Favourites" className="space-y-1">
            <p className="px-2 text-xs font-semibold text-slate-500">Favourites</p>
            {favorites.map((link,index)=><div key={link.to} draggable onDragStart={event=>{setDragged(link.to);event.dataTransfer.effectAllowed="move";event.dataTransfer.setData("text/plain",link.to);}} onDragEnd={()=>setDragged("")} onDragOver={event=>{if(dragged){event.preventDefault();event.dataTransfer.dropEffect="move";}}} onDrop={event=>{event.preventDefault();if(dragged)updatePreferences(p=>({...p,favorites:moveFavorite(p.favorites,dragged,link.to)}));setDragged("");}} className="flex min-w-0 items-center gap-1 rounded-lg px-1 hover:bg-slate-50 dark:hover:bg-slate-800">
              <GripVertical aria-hidden="true" className="h-3.5 w-3.5 shrink-0 cursor-grab text-slate-400"/>
              <button type="button" aria-label={"Open favourite "+link.label} onClick={()=>visit(link.to)} className="flex min-w-0 flex-1 items-center gap-2 rounded-md py-2 text-left text-xs"><link.icon className="h-4 w-4 shrink-0"/><span className="truncate">{link.label}</span></button>
              <button type="button" aria-label={"Move "+link.label+" up"} disabled={index===0} onClick={()=>updatePreferences(p=>({...p,favorites:moveFavorite(p.favorites,link.to,favorites[index-1].to)}))} className="rounded p-1 text-slate-500 disabled:opacity-25"><ChevronUp className="h-3.5 w-3.5"/></button>
              <button type="button" aria-label={"Move "+link.label+" down"} disabled={index===favorites.length-1} onClick={()=>updatePreferences(p=>({...p,favorites:moveFavorite(p.favorites,link.to,favorites[index+1].to)}))} className="rounded p-1 text-slate-500 disabled:opacity-25"><ChevronDown className="h-3.5 w-3.5"/></button>
              <button type="button" aria-label={"Remove favourite "+link.label} onClick={()=>toggleFavorite(link.to)} className="rounded p-1 text-slate-500"><X className="h-3.5 w-3.5"/></button>
            </div>)}
          </section>)}
          {visibleNavGroups.map((group,index)=>{
            const active=group.items.some(link=>link.to===activePath);
            const expanded=Boolean(active||expandedSections[group.label]);
            const Icon=group.items[0].icon;
            const id=navigationId+"-section-"+index;
            if(isCollapsed)return <DropdownMenu key={group.label}><DropdownMenuTrigger aria-label={group.label} title={group.label} className={cn("relative flex w-full items-center justify-center rounded-lg p-3 transition-colors",active?"bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300":"text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800")}>{active&&<span className="absolute inset-y-1 left-0 w-[3px] rounded-full bg-indigo-600"/>}<Icon className="h-5 w-5"/><ChevronRight className="absolute right-0.5 h-3 w-3"/></DropdownMenuTrigger><DropdownMenuContent side="right" align="start" sideOffset={8} className="w-64 min-w-56"><DropdownMenuLabel>{group.label}</DropdownMenuLabel>{allLinks.filter(link=>link.group===group.label).map(link=><DropdownMenuItem key={link.to} onClick={()=>visit(link.to)} className={cn("gap-2 py-2",link.to===activePath&&"font-semibold text-indigo-600")}><link.icon/><span className="flex-1">{link.label}</span>{displayBadge(link.to)}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>;
            return <section key={group.label} className="space-y-1">
              <button type="button" aria-expanded={expanded} aria-controls={id} onClick={()=>toggleSection(group.label)} disabled={active} title={active?"Current section stays expanded":undefined} className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs font-semibold text-slate-500 hover:text-indigo-600 disabled:cursor-default">
                <span className="truncate">{group.label}</span><ChevronDown className={cn("h-3.5 w-3.5 shrink-0 transition-transform duration-150",!expanded&&"-rotate-90")}/>
              </button>
              <div id={id} hidden={!expanded} className="space-y-0.5">{expanded&&allLinks.filter(link=>link.group===group.label).map(renderLink)}</div>
            </section>;
          })}
          {!isCollapsed&&recent.length>0&&<section aria-label="Recently visited" className="space-y-1"><p className="px-2 text-xs font-semibold text-slate-500">Recently visited</p>{recent.map(link=><button type="button" key={link.to} aria-label={"Open recent "+link.label} onClick={()=>visit(link.to)} className="flex w-full min-w-0 items-center gap-2 rounded-lg px-2 py-2 text-left text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><History className="h-3.5 w-3.5 shrink-0"/><span className="truncate">{link.label}</span></button>)}</section>}
        </nav>
      </div>
      <Dialog open={paletteOpen} onOpenChange={setPaletteOpen}>
        <DialogContent className="z-[90] max-w-lg gap-2" initialFocus={paletteInput}>
          <DialogTitle>Search workspace</DialogTitle>
          <DialogDescription>Find modules and navigation actions available to your account.</DialogDescription>
          <input ref={paletteInput} aria-label="Search modules" value={query} onChange={event=>{setQuery(event.target.value);setSelection(0);}} placeholder="Search by page or section..." className="w-full rounded-lg border border-slate-200 bg-transparent p-3 text-sm dark:border-slate-700" onKeyDown={event=>{
            if(event.key==="ArrowDown"){event.preventDefault();setSelection(i=>Math.min(i+1,Math.max(0,resultCount-1)));}
            if(event.key==="ArrowUp"){event.preventDefault();setSelection(i=>Math.max(0,i-1));}
            if(event.key==="Enter"&&resultCount){event.preventDefault();chooseResult(selection);}
          }}/>
          <div ref={paletteResults} className="max-h-[55vh] overflow-y-auto space-y-1" aria-label="Matching modules and actions">
            {results.map((link,i)=><button type="button" key={link.to} data-selected={i===selection} onClick={()=>visit(link.to)} className={cn("flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm",i===selection?"bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200":"hover:bg-slate-100 dark:hover:bg-slate-800")}><link.icon className="h-4 w-4 shrink-0"/><span className="flex-1">{link.label}<span className="block text-xs text-slate-500">{link.group}</span></span>{displayBadge(link.to)}</button>)}
            {actions.map((action,i)=><button key={action.id} data-selected={selection===results.length+i} type="button" onClick={()=>runAction(action.run)} className={cn("flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm",selection===results.length+i?"bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200":"hover:bg-slate-100 dark:hover:bg-slate-800")}><Zap className="h-4 w-4 shrink-0"/><span>{action.label}<span className="block text-xs text-slate-500">Action</span></span></button>)}
            {!resultCount&&<p className="p-4 text-sm text-slate-500">No matching modules.</p>}
          </div>
          <p className="text-xs text-slate-500">↑ ↓ Navigate · Enter Open · Esc Close</p>
        </DialogContent>
      </Dialog>
      <div className="mt-auto border-t border-slate-200 dark:border-slate-800 p-4">
        <div
          className={cn(
            "mb-4 flex items-center gap-3 px-2 py-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 transition-all duration-300",
            isCollapsed ? "justify-center" : "",
          )}
        >
          <div className="h-10 w-10 shrink-0 rounded-lg bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-sm shadow-inner">
            {profile?.email?.charAt(0).toUpperCase() || "U"}
          </div>
          {!isCollapsed && (
            <div
              className="flex flex-col min-w-0 bt-workspace-enter"
            >
              <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                {profile?.email?.split("@")[0]}
              </span>
              <span className="truncate text-xs text-slate-500 dark:text-slate-400">
                {(profile?.role || "").replace("_", " ")}
              </span>
            </div>
          )}
        </div>
        {!isCollapsed&&<InternalRoleTester/>}
        {!isCollapsed && (mainWebsiteLink || portfolioLink) && (
          <div className="mb-3 grid grid-cols-2 gap-2">
            {mainWebsiteLink && (
              <a
                href={mainWebsiteLink.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs font-semibold text-slate-500 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-indigo-900/20"
              >
                <Globe className="h-3.5 w-3.5" />
                Main
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
            {portfolioLink && (
              <a
                href={portfolioLink.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs font-semibold text-slate-500 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-indigo-900/20"
              >
                <BriefcaseBusiness className="h-3.5 w-3.5" />
                Work
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        )}
        <button
          aria-label="Sign Out"
          onClick={onLogout}
          className={cn(
            "flex w-full items-center rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-red-50 dark:hover:bg-red-900/20 hover:text-red-700 dark:hover:text-red-400 transition-all duration-200",
            isCollapsed ? "justify-center" : "",
          )}
        >
          <LogOut
            className={cn("h-5 w-5 transition-all", isCollapsed ? "" : "mr-3")}
          />
          {!isCollapsed && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );
}
