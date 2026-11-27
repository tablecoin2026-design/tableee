import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, XCircle } from "lucide-react";
import { api, formatApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

// Opened from the link in the verification email. Works signed in or out.
export default function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const { user, refresh } = useAuth();
  const [state, setState] = useState(token ? "loading" : "error");
  const [error, setError] = useState(token ? "" : "This verification link isn't valid.");
  const ran = useRef(false);

  useEffect(() => {
    if (!token || ran.current) return;
    ran.current = true;
    api
      .post("/auth/verify-email", { token })
      .then(() => {
        setState("ok");
        refresh();
      })
      .catch((e) => {
        setError(formatApiError(e.response?.data?.detail) || "Something went wrong. Please try again.");
        setState("error");
      });
  }, [token, refresh]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0B0A0A] px-5 text-[#F6EBD6]" data-testid="verify-email-page">
      <div className="w-full max-w-md rounded-2xl border border-[#E3B364]/30 bg-black/30 p-8 text-center">
        {state === "loading" && (
          <>
            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-white/10 border-t-[#E3B364]" />
            <p className="mt-4 text-[#A89C8C]">Verifying your email…</p>
          </>
        )}
        {state === "ok" && (
          <>
            <CheckCircle2 className="mx-auto h-12 w-12 text-[#E3B364]" strokeWidth={1.5} />
            <h1 className="mt-4 font-serif text-2xl">Your email is verified</h1>
            <p className="mt-2 text-[#A89C8C]">You're all set. You can now book tables.</p>
            <Link
              to={user ? "/discover" : "/login"}
              data-testid="verify-email-continue"
              className="mt-6 inline-block rounded-full bg-[#E3B364] px-6 py-3 text-sm font-semibold text-[#110C09]"
            >
              {user ? "Browse restaurants" : "Sign in"}
            </Link>
          </>
        )}
        {state === "error" && (
          <>
            <XCircle className="mx-auto h-12 w-12 text-[#CE6A4A]" strokeWidth={1.5} />
            <h1 className="mt-4 font-serif text-2xl">Couldn't verify your email</h1>
            <p className="mt-2 text-[#A89C8C]">{error}</p>
            <Link to="/login" className="mt-6 inline-block text-sm font-semibold text-[#E3B364] hover:underline">
              Go to sign in
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
