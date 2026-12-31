import React from "react";
import { Helmet } from "react-helmet-async";
import { CheckCircle2, CircleX, Loader2 } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useAuth } from "../contexts/AuthContext";
import { PublicSiteHeader, PublicSiteFooter } from "./PublicSiteChrome";

type VerificationState = "checking" | "confirmed" | "failed" | "claiming" | "processing";

export function CheckoutStatusPage({ status }: { status: "success" | "cancel" }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const params = new URLSearchParams(location.search);
  const sessionId = params.get("session_id");
  const publicOrder = params.get("public_order") === "1";
  const directCheckout = params.get("direct_checkout") === "1";
  const previewId = params.get("preview_id") || "";
  const successful = status === "success";
  const [verification, setVerification] = React.useState<VerificationState>(successful ? "checking" : "failed");
  const [message, setMessage] = React.useState("");
  const [claimToken, setClaimToken] = React.useState("");
  const [checkoutEmail, setCheckoutEmail] = React.useState("");
  const [signedIn, setSignedIn] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) setSignedIn(Boolean(data.session));
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setSignedIn(Boolean(session));
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  React.useEffect(() => {
    if (!successful) return;
    if (!sessionId) {
      setVerification("failed");
      setMessage("Checkout confirmation reference is missing.");
      return;
    }

    let active = true;

    if (publicOrder) {
      if (!previewId) {
        setVerification("failed");
        setMessage("Checkout confirmation reference is missing.");
        return;
      }
      const verifyPaymentAndActivation = async () => {
        const deadline = Date.now() + 90_000;
        let attempt = 0;
        let lastMessage = "Payment is received and account activation is still processing.";

        while (active && Date.now() < deadline) {
          try {
            const response = await fetch(`/api/public/preview-checkout/status?session_id=${encodeURIComponent(sessionId)}&preview_id=${encodeURIComponent(previewId)}`, {
              cache: "no-store",
            });
            const payload = await response.json().catch(() => ({}));

            if (response.ok && payload.complete === true && payload.claimToken) {
              if (!active) return;
              setClaimToken(payload.claimToken);
              setCheckoutEmail(payload.email || "");
              try { sessionStorage.setItem("bt_preview_claim_token", payload.claimToken); } catch { /* optional */ }
              setVerification("confirmed");
              return;
            }

            if (!response.ok && response.status !== 429 && response.status < 500) {
              throw new Error(payload.error || "This checkout confirmation could not be verified.");
            }

            if (payload.activationPending || payload.paymentStatus === "unpaid" || payload.status === "open") {
              lastMessage = payload.message || "Payment is being confirmed. Your account will be activated automatically.";
              if (active) setMessage(lastMessage);
            } else if (payload.error) {
              lastMessage = payload.error;
              if (active) setMessage(lastMessage);
            }
          } catch (error: any) {
            if (error?.message && !/fetch|network|timeout/i.test(error.message)) {
              if (active) {
                setVerification("failed");
                setMessage(error.message);
              }
              return;
            }
            lastMessage = "Payment confirmation is temporarily unavailable. We will keep checking; do not pay again.";
            if (active) setMessage(lastMessage);
          }

          const delay = Math.min(6000, 1500 + attempt * 500);
          attempt++;
          await new Promise((resolve) => window.setTimeout(resolve, delay));
        }

        if (active) {
          setVerification("processing");
          setMessage("Stripe has received your payment, but the account activation is taking longer than usual. Do not pay again. Refresh this page shortly or email support@bennietay.com and include your checkout reference.");
        }
      };

      void verifyPaymentAndActivation();
      return () => { active = false; };
    }

    supabase.auth.getSession().then(async ({ data }) => {
      const token = data.session?.access_token;
      if (!token) throw new Error("Sign in to verify this checkout.");
      const businessId = new URLSearchParams(window.location.search).get("business_id") || profile?.businessId;
      if (!businessId) throw new Error("Your business could not be identified. Refresh the page or contact support.");
      const response = await fetch(`/api/checkout-session/status?session_id=${encodeURIComponent(sessionId)}&business_id=${encodeURIComponent(businessId)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload.status !== "complete") throw new Error(payload.error || "Checkout is not complete yet.");
      if (active) {
        setVerification("confirmed");
        localStorage.removeItem("bt_checkout_intent");
      }
    }).catch((error) => {
      if (active) {
        setVerification("failed");
        setMessage(error.message || "Checkout could not be verified.");
      }
    });

    return () => { active = false; };
  }, [previewId, profile?.businessId, publicOrder, sessionId, successful]);

  const activatePaidWebsite = React.useCallback(async () => {
    const token = claimToken || (() => {
      try { return sessionStorage.getItem("bt_preview_claim_token") || ""; } catch { return ""; }
    })();
    if (!token) {
      setVerification("failed");
      setMessage("Account activation token is missing. Reopen the payment confirmation page.");
      return;
    }
    const { data } = await supabase.auth.getSession();
    const accessToken = data.session?.access_token;
    if (!accessToken) return;

    setVerification("claiming");
    try {
      const response = await fetch("/api/preview-checkout/claim", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ claimToken: token }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload.success !== true) throw new Error(payload.error || "Account activation failed.");
      try {
        sessionStorage.removeItem("bt_preview_claim_token");
        localStorage.removeItem("bt_checkout_intent");
      } catch { /* storage cleanup is best effort */ }
      navigate(payload.redirectTo || "/dashboard/onboarding", { replace: true });
    } catch (error: any) {
      setVerification("failed");
      setMessage(error.message || "Account activation could not be completed.");
    }
  }, [claimToken, navigate]);

  React.useEffect(() => {
    if (!publicOrder || !successful || verification !== "confirmed" || !signedIn || !claimToken) return;
    void activatePaidWebsite();
  }, [activatePaidWebsite, claimToken, publicOrder, signedIn, successful, verification]);

  const confirmed = successful && verification === "confirmed";
  const claiming = verification === "claiming";
  const redirectBack = `${location.pathname}${location.search}`;
  const checkoutEmailParam = checkoutEmail ? `email=${encodeURIComponent(checkoutEmail)}&` : "";
  const signupHref = `/signup?${checkoutEmailParam}redirectTo=${encodeURIComponent(redirectBack)}`;
  const signinHref = `/login?${checkoutEmailParam}redirectTo=${encodeURIComponent(redirectBack)}`;

  return (
    <div className="brand-public min-h-screen bg-[#f8f8f5] text-[#15191f]"><Helmet><title>Checkout status | Bennie Studio</title><meta name="robots" content="noindex,nofollow" /><meta name="referrer" content="no-referrer" /></Helmet><PublicSiteHeader /><main id="main-content" className="brand-shell flex min-h-[65vh] items-center justify-center py-12 sm:py-20">
      <section className="w-full max-w-2xl rounded-2xl border border-[#dbe1ea] bg-white p-6 text-center shadow-[0_20px_60px_-45px_rgba(15,23,42,.3)] sm:p-10">
        {verification === "checking" || claiming || verification === "processing"
          ? <Loader2 className="mx-auto h-12 w-12 animate-spin text-[#1741ed]" />
          : confirmed
            ? <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
            : <CircleX className="mx-auto h-12 w-12 text-amber-600" />}

        <h1 className="mt-5 text-3xl font-bold leading-tight tracking-tight text-[#15191f] sm:text-4xl">
          {verification === "checking"
            ? "Confirming checkout"
            : claiming
              ? "Activating your account"
              : confirmed
                ? publicOrder ? "Payment confirmed" : "Checkout confirmed"
                : successful ? "Confirmation needs attention" : "Checkout cancelled"}
        </h1>

        <p className="mx-auto mt-4 max-w-lg text-base leading-7 text-[#526071]">
          {verification === "checking"
            ? "Please wait while the payment is verified securely."
            : claiming
              ? "Your paid website is being connected to your Bennie Studio account."
              : verification === "processing"
                ? "Your payment has been received. Your account is being activated securely. You do not need to pay again. Refresh this page shortly, or contact support@bennietay.com if activation is still pending."
                : confirmed && publicOrder
                ? `Your payment is complete. Activate an account with ${checkoutEmail || "the checkout email"} to continue with onboarding.`
                : confirmed
                  ? "Your checkout is complete. Continue to onboarding while the payment webhook activates your plan."
                  : successful
                    ? message
                    : "No payment was taken. Your plan selection is saved so you can retry when ready."}
        </p>

        {confirmed ? (
          <div className="mt-8 rounded-xl border border-[#dbe1ea] bg-[#f4f7fc] p-5 text-left sm:p-6">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#1741ed]">Your managed project starts here</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {[
                ["1", "Activate your portal", "Use the checkout email so the paid order connects to the correct account."],
                ["2", "Complete the business brief", "Confirm services, brand assets, contacts, domain and approval details."],
                ["3", "Bennie Studio reviews the build", "The website goes through managed creative review, responsive checks and launch QA."],
                ["4", "Approve and launch", "You review the finished website, request agreed changes and approve it before publication."],
              ].map(([step, title, copy]) => (
                <div key={step} className="border-t border-slate-200 pt-3">
                  <p className="text-xs font-bold text-[#1741ed]">0{step}</p>
                  <p className="mt-1 text-sm font-bold text-slate-900">{title}</p>
                  <p className="mt-1 text-xs font-semibold leading-5 text-slate-600">{copy}</p>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          {verification === "processing" && publicOrder ? (
            <button type="button" onClick={() => window.location.reload()} className="inline-flex min-h-12 items-center justify-center rounded-lg bg-[#1741ed] px-5 py-3 text-center text-sm font-bold text-white hover:bg-[#1035c2]">
              Check activation again
            </button>
          ) : null}
          {confirmed && publicOrder && !signedIn ? (
            <>
              <Link className="inline-flex min-h-12 items-center justify-center rounded-lg bg-[#1741ed] px-5 py-3 text-center text-sm font-bold text-white hover:bg-[#1035c2]" to={signupHref}>
                Activate my account
              </Link>
              <Link className="inline-flex min-h-12 items-center justify-center rounded-lg border border-[#dbe1ea] bg-white px-5 py-3 text-center text-sm font-bold text-[#1741c9] hover:bg-[#eef3ff]" to={signinHref}>
                I already have an account
              </Link>
            </>
          ) : confirmed && !publicOrder ? (
            <Link className="inline-flex min-h-12 items-center justify-center rounded-lg bg-[#1741ed] px-5 py-3 text-center text-sm font-bold text-white hover:bg-[#1035c2]" to="/dashboard/onboarding">
              Continue Setup
            </Link>
          ) : !successful ? (
            <Link className="inline-flex min-h-12 items-center justify-center rounded-lg bg-[#1741ed] px-5 py-3 text-center text-sm font-bold text-white hover:bg-[#1035c2]" to="/preview-order">
              Return to order
            </Link>
          ) : verification === "failed" ? (
            <Link className="inline-flex min-h-12 items-center justify-center rounded-lg border border-[#dbe1ea] bg-white px-5 py-3 text-center text-sm font-bold text-[#1741c9] hover:bg-[#eef3ff]" to={publicOrder && !directCheckout ? "/preview-order" : "/pricing"}>
              Return
            </Link>
          ) : null}
        </div>

        {successful && (verification === "failed" || verification === "processing") ? (
          <p role="alert" className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs font-bold leading-6 text-amber-900">
            If you have been charged, do not submit another payment. Your payment can be reconciled using this checkout reference.
          </p>
        ) : null}
      </section>
    </main><PublicSiteFooter /></div>
  );
}
