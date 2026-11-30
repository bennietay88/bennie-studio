/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "../lib/supabaseConfig";
import { UserProfile, UserRole } from "../types";
import { toast } from "sonner";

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

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [business, setBusiness] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);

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
    void loadSupabase().then(async (supabase) => {
      if (cancelled) return;
      const { data: { session } } = await supabase.auth.getSession();
      if (cancelled) return;
      setUser(session?.user ?? null);
      if (session?.user) {
        void fetchProfile(session.user.id, supabase);
      } else {
        setLoading(false);
        setIsAuthReady(true);
      }

      const authState = supabase.auth.onAuthStateChange((_event, nextSession) => {
        if (cancelled) return;
        const currentUser = nextSession?.user ?? null;
        setUser(currentUser);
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
    });

    return () => {
      cancelled = true;
      subscription?.unsubscribe();
    };
  }, []);

  const fetchProfile = async (uid: string, client?: Awaited<ReturnType<typeof loadSupabase>>) => {
    try {
      const supabase = client || await loadSupabase();
      const { data, error: profileError } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", uid)
        .single();

      if (profileError && profileError.code === "PGRST116") {
        // Profile provisioning is server-controlled. The browser never calls
        // the SECURITY DEFINER RPC or chooses role/business fields.
        const { data: sessionData } = await supabase.auth.getSession();
        const accessToken = sessionData.session?.access_token;
        if (!accessToken) throw new Error("AUTH_SESSION_REQUIRED");
        const response = await fetch("/api/auth/ensure-profile", {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload.profile) {
          throw new Error(payload.error || "PROFILE_PROVISIONING_FAILED");
        }
        setProfile(mapProfile(payload.profile));
        if (payload.profile.business_id) {
          const { data: bizData } = await supabase
            .from("businesses")
            .select("*")
            .eq("id", payload.profile.business_id)
            .maybeSingle();
          if (bizData) setBusiness(bizData);
        }
      } else if (profileError) {
        throw profileError;
      } else if (data) {
        setProfile(mapProfile(data));
        // Fetch business info
        if (data.business_id) {
          const { data: bizData } = await supabase
            .from("businesses")
            .select("*")
            .eq("id", data.business_id)
            .maybeSingle();
          if (bizData) setBusiness(bizData);
        }
      }
    } catch (err: any) {
      console.error("Error fetching profile:", err);
      setError(err.message);
    } finally {
      setLoading(false);
      setIsAuthReady(true);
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
      toast.error(message);
      return;
    }
    try {
      const supabase = await loadSupabase();
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      toast.success("Password reset email sent!");
    } catch (err: any) {
      console.error("Reset password error:", err);
      setError(err.message);
      toast.error(err.message);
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
      toast.error(message);
      return;
    }
    try {
      const supabase = await loadSupabase();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success("Password updated successfully!");
    } catch (err: any) {
      console.error("Update password error:", err);
      setError(err.message);
      toast.error(err.message);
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
