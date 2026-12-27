import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../contexts/AuthContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Badge } from "./ui/badge";
import { toast } from "sonner";
import { Loader2, ShieldCheck, ShieldOff, Smartphone } from "lucide-react";

type TotpFactor = { id: string; friendly_name?: string | null; factor_type?: string; status: "verified" | "unverified"; created_at?: string };
type Enrollment = { id: string; qr_code: string; secret: string; uri: string };

export function AccountSecurity() {
  const { user } = useAuth();
  const [factors, setFactors] = useState<TotpFactor[]>([]);
  const [aal, setAal] = useState<string>("aal1");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [working, setWorking] = useState(false);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState("");
  const [friendlyName, setFriendlyName] = useState("Google Authenticator");
  const [challenge, setChallenge] = useState<{ factorId: string; challengeId: string } | null>(null);
  const [challengeCode, setChallengeCode] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [{ data: factorData, error: factorError }, { data: levelData, error: levelError }] = await Promise.all([
        supabase.auth.mfa.listFactors(),
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      ]);
      if (factorError) throw factorError;
      if (levelError) throw levelError;
      if (!Array.isArray(factorData.all) || !Array.isArray(factorData.totp)) throw new Error("Account security status could not be verified.");
      if (factorData.all.some((factor) => factor.status === "verified" && factor.factor_type !== "totp")) throw new Error("A verified MFA method other than Google Authenticator TOTP is active. Contact support to manage it safely.");
      setFactors(factorData.all.filter((factor) => factor.factor_type === "totp") as TotpFactor[]);
      setAal(levelData.currentLevel || "aal1");
    } catch (error: any) {
      setFactors([]);
      setAal("unknown");
      setLoadError(error?.message || "Unable to load account security settings.");
      toast.error(error?.message || "Unable to load account security settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (user) void refresh(); }, [user, refresh]);

  const beginEnrollment = async () => {
    setWorking(true);
    try {
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: friendlyName.trim() || "Authenticator app",
        issuer: "Bennie Studio",
      });
      if (error) throw error;
      setEnrollment({ id: data.id, qr_code: data.totp.qr_code, secret: data.totp.secret, uri: data.totp.uri });
      setCode("");
    } catch (error: any) {
      toast.error(error?.message || "Could not start authenticator setup.");
    } finally { setWorking(false); }
  };

  const verifyEnrollment = async () => {
    if (!enrollment || !/^\d{6,8}$/.test(code.trim())) {
      toast.error("Enter the current 6-digit authenticator code.");
      return;
    }
    setWorking(true);
    try {
      const { data: challengeData, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: enrollment.id });
      if (challengeError) throw challengeError;
      const { error } = await supabase.auth.mfa.verify({
        factorId: enrollment.id,
        challengeId: challengeData.id,
        code: code.trim(),
      });
      if (error) throw error;
      setEnrollment(null);
      setCode("");
      await refresh();
      toast.success("Authenticator app enabled for your account.");
    } catch (error: any) {
      toast.error(error?.message || "The code could not be verified. Check your device time and try again.");
    } finally { setWorking(false); }
  };

  const removeFactor = async (factorId: string) => {
    if (!window.confirm("Remove this authenticator from your account? You may need to sign in again to protect your account.")) return;
    setWorking(true);
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId });
      if (error) throw error;
      await supabase.auth.refreshSession();
      await refresh();
      toast.success("Authenticator removed.");
    } catch (error: any) {
      toast.error(error?.message || "Unable to remove authenticator.");
    } finally { setWorking(false); }
  };

  const startChallenge = async (factorId: string) => {
    setWorking(true);
    try {
      const { data, error } = await supabase.auth.mfa.challenge({ factorId });
      if (error) throw error;
      setChallenge({ factorId, challengeId: data.id });
      
    } catch (error: any) {
      toast.error(error?.message || "Could not start verification.");
    } finally { setWorking(false); }
  };

  const verifiedFactors = factors.filter((factor) => factor.status === "verified");

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 p-4 md:p-6">
      <div>
        <div className="flex items-center gap-2"><ShieldCheck className="h-6 w-6" /><h1 className="text-2xl font-semibold">Security &amp; MFA</h1></div>
        <p className="mt-2 text-sm text-muted-foreground">Add an authenticator app such as Google Authenticator or Microsoft Authenticator for an extra layer of account security. MFA is optional for all accounts at this stage.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between gap-3">Authenticator status <Badge variant={verifiedFactors.length ? "default" : "secondary"}>{verifiedFactors.length ? "Enabled" : "Not enabled"}</Badge></CardTitle>
          <CardDescription>Signed in as {user?.email || "your account"}. Current session assurance: {aal.toUpperCase()}.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {loading ? <div className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" />Loading security settings…</div> : loadError ? <div role="alert" className="space-y-3 text-sm"><p>{loadError} Your authenticator settings are locked until this can be verified.</p><Button variant="outline" onClick={() => void refresh()}>Retry</Button></div> : (
            <>
              {verifiedFactors.length > 0 ? verifiedFactors.map((factor) => (
                <div key={factor.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
                  <div className="flex items-center gap-2"><Smartphone className="h-5 w-5" /><div><p className="font-medium">{factor.friendly_name || "Authenticator app"}</p><p className="text-xs text-muted-foreground">TOTP authenticator verified</p></div></div>
                  <Button variant="outline" size="sm" disabled={working || aal !== "aal2"} onClick={() => void removeFactor(factor.id)}><ShieldOff className="mr-2 h-4 w-4" />Remove</Button>
                </div>
              )) : <p className="text-sm text-muted-foreground">No verified authenticator is connected. Your normal email and password sign-in continues to work.</p>}
              {factors.filter((factor) => factor.status === "unverified").map((factor) => (
                <div key={factor.id} className="flex items-center justify-between gap-3 rounded-lg border border-amber-300 p-3">
                  <span className="text-sm">An unfinished authenticator setup exists.</span>
                  <Button variant="outline" size="sm" disabled={working} onClick={() => void removeFactor(factor.id)}>Cancel setup</Button>
                </div>
              ))}
              {!enrollment && <Button onClick={() => void beginEnrollment()} disabled={working}>{working && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}<ShieldCheck className="mr-2 h-4 w-4" />{verifiedFactors.length ? "Add another authenticator" : "Set up authenticator"}</Button>}
            </>
          )}
        </CardContent>
      </Card>
      {enrollment && <Card>
        <CardHeader><CardTitle>Connect your authenticator app</CardTitle><CardDescription>In Google Authenticator, choose Add account and scan this QR code. If scanning is unavailable, enter the setup key manually.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex justify-center rounded-lg bg-white p-4"><img className="h-52 w-52" alt="Authenticator setup QR code" src={enrollment.qr_code} /></div>
          <div className="space-y-2"><Label>Manual setup key</Label><div className="break-all rounded-md border bg-muted p-3 font-mono text-sm">{enrollment.secret}</div><p className="text-xs text-muted-foreground">Keep this key private. Anyone with it can generate codes for your account.</p></div>
          <div className="space-y-2"><Label htmlFor="mfa-code">6-digit authenticator code</Label><Input id="mfa-code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 8))} placeholder="123456" /></div>
          <div className="flex flex-wrap gap-2"><Button onClick={() => void verifyEnrollment()} disabled={working || code.length < 6}>{working && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Verify and enable</Button><Button variant="outline" onClick={() => { setEnrollment(null); setCode(""); }}>Cancel</Button></div>
        </CardContent>
      </Card>}
      {verifiedFactors.length > 0 && aal !== "aal2" && <Card>
        <CardHeader><CardTitle>Verify this session</CardTitle><CardDescription>Your authenticator is enabled, but this session is currently at the standard assurance level. Verify to elevate it for protected account actions.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {!challenge ? <Button variant="outline" disabled={working} onClick={() => void startChallenge(verifiedFactors[0].id)}>Start verification</Button> : <>
            <Label htmlFor="mfa-session-code">Authenticator code</Label>
            <Input id="mfa-session-code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={challengeCode} onChange={(event) => setChallengeCode(event.target.value.replace(/\D/g, "").slice(0, 8))} placeholder="123456" />
            <div className="flex gap-2">
              <Button disabled={working || challengeCode.length < 6} onClick={async () => {
                setWorking(true);
                try {
                  const { error } = await supabase.auth.mfa.verify({ factorId: challenge.factorId, challengeId: challenge.challengeId, code: challengeCode });
                  if (error) throw error;
                  setChallenge(null); setChallengeCode(""); await refresh();
                  toast.success("This session is now verified.");
                } catch (error: any) { toast.error(error?.message || "Code verification failed."); }
                finally { setWorking(false); }
              }}>Verify session</Button>
              <Button variant="outline" onClick={() => { setChallenge(null); setChallengeCode(""); }}>Cancel</Button>
            </div>
          </>}
        </CardContent>
      </Card>}
      <p className="text-xs text-muted-foreground">MFA enrollment is optional for every account. Once enabled, an authenticator code is required when signing in. Keep access to your authenticator device. If you lose it, account recovery may require support to verify your identity.</p>
    </div>
  );
}
