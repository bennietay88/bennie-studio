/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "../lib/supabaseConfig";
import { publicRouteKind } from "../lib/publicRouteLoading";
import { UserProfile, UserRole } from "../types";
import { createAuthRequestGuard } from "../lib/authRequestGuard";
const notify = async (kind: "success" | "error", message: string) => { try { (await import("sonner")).toast[kind](message); } catch { /* Notification failure must not interrupt authentication. */ } };

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  business: any | null;
  loading: boolean;
  error: string | null;
  signInWithEmail: (email: string, pass: string) => Promise<void>;
  signUpWithEmail: (
    email: string,
    pass: string,
    role?: UserRole,
  ) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  isAuthReady: boolean;
  clearError: () => void;
  isSigningIn: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);
const loadSupabase = async () => (await import("../lib/supabase")).supabase;
// Auth context is shared with every authenticated screen. Keep this projection
// explicit so private payment credentials and stale credit counters never enter
// browser memory through a business-row wildcard read.
const AUTH_BUSINESS_FIELDS = "id,name,owner_id,plan,status,industry,business_type,business_nature,location,address,city,description,service1,service2,service3,email,phone,whatsapp_number,logo_url,subdomain,custom_domain,custom_domain_status,custom_domain_verified_at,custom_domain_last_checked_at,custom_domain_error,ssl_status,ssl_checked_at,domain_dns_records,trial_ends_at,subscription_status,subscription_grace_until,handover_grace_until,lifecycle_stage,onboarding_completed,onboarding_steps,commercial_product_slug,commercial_market,commercial_currency,commercial_term_months,commercial_started_at,internal_access_mode,custom_enabled_features,sales_funnels_access_mode,dashboard_visible_features,dashboard_hidden_features,dashboard_admin_only_features,dashboard_visibility_profile,dashboard_visibility_notes,stripe_customer_id,stripe_subscription_id,stripe_connected_account_id,stripe_publishable_key,ga_measurement_id,meta_pixel_id,chatbot_enabled,chatbot_welcome_message,chatbot_model,tracking_scripts_header,tracking_scripts_footer,ai_model_config,created_at,updated_at";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [business, setBusiness] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const requestGuard = useRef(createAuthRequestGuard());

  const syncSessionUser = (next: User | null) => {
    if (requestGuard.current.setUser(next?.id ?? null)) {
      setProfile(null);
      setBusiness(null);
      setLoading(Boolean(next));
      setIsAuthReady(!next);
    }
    setUser(next);
  };

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setUser(null);
      setProfile(null);
      setBusiness(null);
      setLoading(false);
      setIsAuthReady(true);
      return;
    }

    let cancelled = false;
    let subscription: { unsubscribe: () => void } | null = null;
    const initialize = () => { if (cancelled) return; void loadSupabase().then(async (supabase) => {
      if (cancelled) return;
      const { data: { session } } = await supabase.auth.getSession();
      if (cancelled) return;
      syncSessionUser(session?.user ?? null);
      if (session?.user) {
        void fetchProfile(session.user.id, supabase);
      } else {
        setLoading(false);
        setIsAuthReady(true);
      }

      const authState = supabase.auth.onAuthStateChange((_event, nextSession) => {
        if (cancelled) return;
        const currentUser = nextSession?.user ?? null;
        syncSessionUser(currentUser);
        if (currentUser) {
          void fetchProfile(currentUser.id, supabase);
        } else {
          setProfile(null);
          setBusiness(null);
          setLoading(false);
          setIsAuthReady(true);
        }
      });
      subscription = authState.data.subscription;
    }).catch((err) => {
      if (cancelled) return;
      console.error("Supabase session initialization failed:", err);
      setLoading(false);
      setIsAuthReady(true);
    }); };
    // Keep authentication immediate on private and callback routes. Public
    // marketing pages can paint before session restoration starts.
    const publicEntry = Boolean(publicRouteKind(window.location.pathname))
      && !window.location.hash && !new URLSearchParams(window.location.search).has("code");
    const timer = publicEntry ? window.setTimeout(initialize, 250) : undefined;
    if (!publicEntry) initialize();
    return () => {
      cancelled = true;
      requestGuard.current.invalidate();
      if (timer !== undefined) window.clearTimeout(timer);
      subscription?.unsubscribe();
    };
  }, []);

  const fetchProfile = async (uid: string, client?: Awaited<ReturnType<typeof loadSupabase>>) => {
    const isCurrent = requestGuard.current.begin(uid);
    if (!isCurrent) return;
    try {
      const supabase = client || await loadSupabase();
      if (!isCurrent()) return;
      const { data, error: profileError } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", uid)
        .single();

      if (!isCurrent()) return;
      let dbProfile = data;
      if (profileError && profileError.code === "PGRST116") {
        // Profile provisioning remains server-controlled and session-bound.
        const { data: sessionData } = await supabase.auth.getSession();
        if (!isCurrent()) return;
        const accessToken = sessionData.session?.access_token;
        if (!accessToken || sessionData.session?.user.id !== uid) throw new Error("AUTH_SESSION_REQUIRED");
        const response = await fetch("/api/auth/ensure-profile", {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        const payload = await response.json().catch(() => ({}));
        if (!isCurrent()) return;
        if (!response.ok || !payload.profile) {
          throw new Error(payload.error || "PROFILE_PROVISIONING_FAILED");
        }
        dbProfile = payload.profile;
      } else if (profileError) {
        throw profileError;
      }
      if (!dbProfile || dbProfile.id !== uid) throw new Error("PROFILE_IDENTITY_MISMATCH");
      let nextBusiness = null;
      if (dbProfile.business_id) {
        const { data: bizData, error: businessError } = await supabase
          .from("businesses")
          .select(AUTH_BUSINESS_FIELDS)
          .eq("id", dbProfile.business_id)
          .maybeSingle();
        if (!isCurrent()) return;
        if (businessError) throw businessError;
        if (!bizData || bizData.id !== dbProfile.business_id) throw new Error("BUSINESS_SCOPE_UNAVAILABLE");
        nextBusiness = bizData;
      }
      if (!isCurrent()) return;
      setProfile(mapProfile(dbProfile));
      setBusiness(nextBusiness);
    } catch (err: any) {
      if (!isCurrent()) return;
      console.error("Error fetching profile:", err);
      setProfile(null);
      setBusiness(null);
      setError(err.message);
    } finally {
      if (isCurrent()) {
        setLoading(false);
        setIsAuthReady(true);
      }
    }
  };

  const mapProfile = (dbProfile: any): UserProfile => ({
    uid: dbProfile.id,
    email: dbProfile.email,
    role: dbProfile.role,
    businessId: dbProfile.business_id,
    onboardingCompleted: dbProfile.onboarding_completed,
    status: dbProfile.status,
    staffPermissions: Array.isArray(dbProfile.staff_permissions)
      ? dbProfile.staff_permissions
      : [],
    createdAt: new Date(dbProfile.created_at).getTime(),
  });

  const signInWithEmail = async (email: string, pass: string) => {
    if (!isSupabaseConfigured) {
      setError("Authentication is unavailable because this preview deployment is missing Supabase configuration.");
      return;
    }
    if (isSigningIn) return;
    setError(null);
    if (!isSupabaseConfigured) {
      setError("Authentication is currently unavailable. Please try again later.");
      return;
    }
    setIsSigningIn(true);
    try {
      const supabase = await loadSupabase();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password: pass,
      });

      if (signInError) {
        throw new Error(
          "Invalid login credentials. Please check your email and password, or create an account from the sign-up page.",
        );
      }
    } catch (err: any) {
      console.error("Email sign in error:", err);
      setError(err.message);
    } finally {
      setIsSigningIn(false);
    }
  };

  const signUpWithEmail = async (
    email: string,
    pass: string,
    role?: UserRole,
  ) => {
    if (!isSupabaseConfigured) {
      setError("Authentication is unavailable because this preview deployment is missing Supabase configuration.");
      return;
    }
    if (isSigningIn) return;
    setError(null);
    if (!isSupabaseConfigured) {
      setError("Authentication is currently unavailable. Please try again later.");
      return;
    }
    setIsSigningIn(true);
    try {
      // Public signup intent is deliberately constrained to two safe account
      // classes. The server still owns the actual profile role and never
      // accepts an arbitrary role supplied by the browser.
      const signupKind = role === "affiliate" ? "affiliate" : "customer";
      const supabase = await loadSupabase();
      const { error } = await supabase.auth.signUp({
        email,
        password: pass,
        options: {
          data: { signup_kind: signupKind },
        },
      });
      if (error) {
        if (error.message.toLowerCase().includes("already registered")) {
          throw new Error(
            "This email is already registered. Please sign in instead.",
          );
        }
        throw error;
      }
    } catch (err: any) {
      console.error("Email sign up error:", err);
      setError(err.message);
    } finally {
      setIsSigningIn(false);
    }
  };

  const clearError = () => setError(null);

  const logout = async () => {
    if (!isSupabaseConfigured) return;
    try {
      const supabase = await loadSupabase();
      await supabase.auth.signOut();
    } catch (error) {
      console.error("Logout error:", error);
    }
  };

  const refreshProfile = async () => {
    if (user) {
      await fetchProfile(user.id);
    }
  };

  const resetPassword = async (email: string) => {
    if (!isSupabaseConfigured) {
      setError("Authentication is unavailable because this preview deployment is missing Supabase configuration.");
      return;
    }
    setError(null);
    if (!isSupabaseConfigured) {
      const message = "Authentication is currently unavailable. Please try again later.";
      setError(message);
      void notify("error", message);
      return;
    }
    try {
      const supabase = await loadSupabase();
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      void notify("success", "Password reset email sent!");
    } catch (err: any) {
      console.error("Reset password error:", err);
      setError(err.message);
      void notify("error", err.message);
    }
  };

  const updatePassword = async (password: string) => {
    if (!isSupabaseConfigured) {
      setError("Authentication is unavailable because this preview deployment is missing Supabase configuration.");
      return;
    }
    setError(null);
    if (!isSupabaseConfigured) {
      const message = "Authentication is currently unavailable. Please try again later.";
      setError(message);
      void notify("error", message);
      return;
    }
    try {
      const supabase = await loadSupabase();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      void notify("success", "Password updated successfully!");
    } catch (err: any) {
      console.error("Update password error:", err);
      setError(err.message);
      void notify("error", err.message);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        business,
        loading,
        error,
        signInWithEmail,
        signUpWithEmail,
        logout,
        refreshProfile,
        resetPassword,
        updatePassword,
        isAuthReady,
        clearError,
        isSigningIn,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
