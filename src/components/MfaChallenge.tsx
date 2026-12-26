import React, { useState } from "react";
import { Shield } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { Button } from "./ui/button";

export function MfaChallenge() {
  const { mfaRequired, mfaError, verifyMfa } = useAuth();
  const [code, setCode] = useState("");
  const [working, setWorking] = useState(false);
  const [challengeError, setChallengeError] = useState("");

  if (mfaError) {
    return <div role="alert" className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-4 p-6 text-center">
      <Shield className="h-10 w-10 text-amber-600" />
      <h1 className="text-xl font-semibold">Unable to verify account security</h1>
      <p className="text-sm text-slate-600">Your private account data remains locked until account security can be checked. {mfaError}</p>
      <Button variant="outline" onClick={() => window.location.reload()}>Retry</Button>
    </div>;
  }

  if (!mfaRequired) return null;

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
      <input id="signin-mfa-code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]*" maxLength={8} value={code} onChange={(event) => setCode(event.target.value.replace(/\\D/g, "").slice(0, 8))} className="w-full rounded-lg border bg-transparent px-3 py-3 text-center text-xl tracking-[0.35em]" placeholder="123456" required />
      {challengeError && <p role="alert" className="text-sm text-red-600">{challengeError}</p>}
      <Button type="submit" disabled={working || code.length < 6} className="w-full">{working ? "Verifying…" : "Verify and continue"}</Button>
      <p className="text-xs text-slate-500">Lost access to your authenticator? Contact Bennie Studio support for identity-verified account recovery. Do not share setup keys or verification codes.</p>
    </form>
  </div>;
}
