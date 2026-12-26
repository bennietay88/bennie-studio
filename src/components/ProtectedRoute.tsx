import React from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Loader2, Shield, Zap } from "lucide-react";
import { Button } from "./ui/button";
import { hasSubscriptionAccess } from "../lib/permissions";

export const ProtectedRoute = ({
  children,
  allowedRoles,
}: {
  children: React.ReactNode;
  allowedRoles?: string[];
}) => {
  const { user, profile, business, loading, mfaRequired, mfaError, verifyMfa } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-40 items-center justify-center rounded-3xl border border-slate-100 bg-white/80 p-8 text-slate-500 shadow-sm"
      >
        <div className="flex items-center gap-3 text-sm font-semibold">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
          Checking access…
        </div>
      </div>
    );
  }
  if (!user) {
    const redirectTo = `${location.pathname}${location.search}${location.hash}`;
    return (
      <Navigate
        to={`/login?redirectTo=${encodeURIComponent(redirectTo)}`}
        replace
        state={{ redirectTo }}
      />
    );
  }

  if (mfaError) return <div role="alert" className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-4 p-6 text-center"><Shield className="h-10 w-10 text-amber-600" /><h1 className="text-xl font-semibold">Unable to verify account security</h1><p className="text-sm text-slate-600">Your private account data remains locked until account security can be checked. {mfaError}</p><Button variant="outline" onClick={() => window.location.reload()}>Retry</Button></div>;
  if (mfaRequired) return <MfaChallenge verifyMfa={verifyMfa} />;
  if (!profile || profile.uid !== user.id) return <div role="alert" className="p-6 text-center"><p>Unable to verify account access.</p><Button variant="outline" onClick={() => window.location.reload()}>Retry</Button></div>;

  if (profile?.status === "suspended" || profile?.status === "terminated") {
    const terminated = profile.status === "terminated";
    return (
      <div className="flex h-screen flex-col items-center justify-center p-6 text-center">
        <div className="h-16 w-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mb-4">
          <Shield className="h-8 w-8" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900">
          {terminated ? "Account Terminated" : "Account Suspended"}
        </h1>
        <p className="text-slate-500 mt-2 max-w-md">
          {terminated
            ? "This account has been terminated and no longer has platform access."
            : "Your account has been suspended by an administrator. Please contact support if you believe this is a mistake."}
        </p>
        <Button
          variant="outline"
          className="mt-6"
          onClick={() => navigate("/")}
        >
          Return Home
        </Button>
      </div>
    );
  }

  if (allowedRoles && profile && !allowedRoles.includes(profile.role)) {
    return (
      <Navigate
        to={profile.role === "super_admin" || profile.role === "platform_staff" ? "/admin" : "/dashboard"}
        replace
      />
    );
  }

  const hasActiveSubscription = hasSubscriptionAccess(profile, business);
  const isTrialExpired = !!business && !hasActiveSubscription;
  const isBillingPage = location.pathname === "/dashboard/billing";
  const isSupportPage = location.pathname === "/dashboard/support";
  const isCustomer = ["business_admin", "staff", "client"].includes(profile.role);
  const hasMatchingBusiness = Boolean(profile.businessId && business?.id === profile.businessId);
  if (isCustomer && !hasMatchingBusiness && !isSupportPage && !(isBillingPage && profile.role === "business_admin")) {
    return <div role="alert" className="mx-auto max-w-xl space-y-4 p-8 text-center"><h1 className="text-xl font-bold">Business access unavailable</h1><p>Your business assignment could not be verified. Retry or contact support.</p><Button variant="outline" onClick={() => window.location.reload()}>Retry access</Button><Button onClick={() => navigate("/dashboard/support")}>Contact support</Button></div>;
  }

  if (
    isTrialExpired &&
    !isBillingPage && !isSupportPage &&
    ["business_admin", "staff", "client"].includes(profile?.role || "")
  ) {
    return (
      <div className="flex h-screen flex-col items-center justify-center p-6 text-center bg-slate-50 dark:bg-slate-950">
        <div className="h-20 w-20 bg-amber-100 text-amber-600 rounded-3xl flex items-center justify-center mb-6 shadow-xl shadow-amber-100 dark:shadow-none">
          <Zap className="h-10 w-10 fill-current" />
        </div>
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white">
          Subscription access paused
        </h1>
        <p className="text-slate-500 dark:text-slate-400 mt-3 max-w-md text-lg">
          Your account needs an active subscription to continue accessing the
          dashboard and managed website features.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 mt-8">
          <Button
            className="h-12 px-8 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-200 dark:shadow-none"
            onClick={() => navigate(profile.role === "business_admin" ? "/dashboard/billing" : "/dashboard/support")}
          >
            {profile.role === "business_admin" ? "Activate Subscription" : "Contact support about access"}
          </Button>
          <Button
            variant="outline"
            className="h-12 px-8 rounded-xl"
            onClick={() => navigate("/")}
          >
            Return Home
          </Button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

function MfaChallenge({ verifyMfa }: { verifyMfa: (code: string) => Promise<void> }) {
  const [code, setCode] = React.useState("");
  const [working, setWorking] = React.useState(false);
  const [challengeError, setChallengeError] = React.useState("");
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setWorking(true);
    setChallengeError("");
    try {
      await verifyMfa(code);
      setCode("");
    } catch (cause: any) {
      setChallengeError(cause?.message || "Verification failed. Try the latest code.");
    } finally {
      setWorking(false);
    }
  };
  return <div className="flex min-h-screen items-center justify-center bg-slate-50 p-5 dark:bg-slate-950">
    <form onSubmit={submit} className="w-full max-w-md space-y-5 rounded-2xl border bg-white p-7 shadow-sm dark:bg-slate-900">
      <div className="flex items-center gap-3"><Shield className="h-7 w-7 text-indigo-600" /><div><h1 className="text-xl font-semibold">Verify it’s you</h1><p className="text-sm text-slate-500">Your account has an authenticator enabled. Enter its current code to continue.</p></div></div>
      <label htmlFor="signin-mfa-code" className="block text-sm font-medium">Authenticator code</label>
      <input id="signin-mfa-code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]*" maxLength={8} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 8))} className="w-full rounded-lg border bg-transparent px-3 py-3 text-center text-xl tracking-[0.35em]" placeholder="123456" required />
      {challengeError && <p role="alert" className="text-sm text-red-600">{challengeError}</p>}
      <Button type="submit" disabled={working || code.length < 6} className="w-full">{working ? "Verifying…" : "Verify and continue"}</Button>
      <p className="text-xs text-slate-500">Lost access to your authenticator? Contact Bennie Studio support for identity-verified account recovery. Do not share setup keys or verification codes.</p>
    </form>
  </div>;
}
