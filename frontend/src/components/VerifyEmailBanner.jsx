import { useState } from "react";
import { toast } from "sonner";
import { api, formatApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

/** Shown to signed-in members who haven't confirmed their email yet. */
export function VerifyEmailBanner() {
  const { user } = useAuth();
  const [sending, setSending] = useState(false);
  if (!user || user.role !== "member" || user.email_verified !== false) return null;

  const resend = async () => {
    setSending(true);
    try {
      await api.post("/auth/resend-verification");
      toast.success("Verification email sent. Check your inbox and spam.");
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail) || "Could not send the email.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      data-testid="verify-email-banner"
      className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-[#E3B364]/15 px-5 py-2.5 text-center text-sm text-[#F6EBD6]"
    >
      <span>Please verify your email ({user.email}) to book tables.</span>
      <button
        type="button"
        onClick={resend}
        disabled={sending}
        data-testid="resend-verification-button"
        className="font-semibold text-[#E3B364] hover:underline disabled:opacity-50"
      >
        {sending ? "Sending…" : "Resend email"}
      </button>
    </div>
  );
}
