import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  Minus, Plus, X, Trash2, LogOut, RefreshCw, LayoutGrid, Store, CalendarDays, Mail, Gift, Star,
  QrCode, ChartNoAxesColumn, Users, Clock, Database, UtensilsCrossed, Armchair, Image as ImageIcon, Lock, MapPin, User, Info, MessageCircle, Sparkles, Search, Filter, ChevronRight, ChevronDown, CircleCheck, CreditCard, CalendarClock, Sun, Moon, Landmark, Pencil, Upload,
} from "lucide-react";
import { api, assetUrl, formatApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { HoursEditor } from "@/components/HoursEditor";
import { BrandLockup } from "@/components/BrandLockup";
import { StatusIndicator, queueLabel } from "@/components/StatusIndicator";
import { QRDisplay } from "@/components/QRDisplay";
import { PayoutDetailsForm } from "@/components/PayoutDetailsForm";
import { MenuEditor } from "@/components/MenuEditor";
import { cn } from "@/lib/utils";

const STATUS_OPTIONS = ["Quiet", "Filling In", "At Capacity"];

const AVAILABILITY_OPTIONS = [
  { key: "accepting", label: "Accepting walk-ins" },
  { key: "fully_booked", label: "Fully booked" },
  { key: "closed", label: "Closed for the night" },
];

const CONCIERGE_TYPE_LABEL = {
  hold_table: "Hold a table",
  preview_menu: "Preview the menu",
  request: "A request",
};

const STATUS_DOT = { Quiet: "bg-[#4ADE80]", "Filling In": "bg-[#FACC15]", "At Capacity": "bg-[#F87171]" };

const NAV_ITEMS = [
  { k: "overview", l: "Overview", icon: LayoutGrid },
  { k: "profile", l: "Venue Profile", icon: Store },
  { k: "bookings", l: "Bookings", icon: CalendarDays },
  { k: "correspondence", l: "Correspondence", icon: Mail },
  { k: "redemptions", l: "Redemptions", icon: Gift },
  { k: "loyalty", l: "Loyalty", icon: Star },
  { k: "events", l: "Events", icon: CalendarDays },
  { k: "qr", l: "QR Code", icon: QrCode },
  { k: "payouts", l: "Payouts", icon: Landmark },
];

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

function Panel({ icon: Icon, title, children }) {
  return (
    <section className="rounded-2xl border border-[color:var(--st-border)] bg-[color:var(--st-card)] p-6">
      <div className="flex items-center gap-4 mb-5">
        <Icon strokeWidth={1.5} className="h-6 w-6 text-[color:var(--st-gold)]" />
        <div className="overline text-[color:var(--st-text)]">{title}</div>
      </div>
      {children}
    </section>
  );
}

// Staff booking filters: "Active" (default) is what still needs attention; the rest is history.
const BOOKING_FILTERS = [
  { k: "active", l: "Active", match: (b) => b.status === "pending" || b.status === "confirmed" },
  { k: "done", l: "Completed", match: (b) => b.status === "seated" || b.status === "no_show" },
  { k: "closed", l: "Expired & cancelled", match: (b) => ["expired", "declined", "cancelled"].includes(b.status) },
  { k: "all", l: "All", match: () => true },
];
const bookingStart = (b) => `${b.date} ${b.time}`;

const STAFF_TABS = ["overview", "profile", "bookings", "correspondence", "redemptions", "loyalty", "events", "qr", "payouts"];

const BOOKING_STATUS_COLOR = {
  pending: "text-[color:var(--st-muted)]",
  confirmed: "text-[color:var(--st-gold)]",
  declined: "text-[color:var(--st-warn)]",
  seated: "text-[color:var(--st-ok)]",
  no_show: "text-[color:var(--st-warn)]",
  expired: "text-[color:var(--st-faint)]",
  cancelled: "text-[color:var(--st-faint)]",
};

function BookingRow({ booking, onAct }) {
  const [reply, setReply] = useState(booking.staff_reply || "");
  const [busy, setBusy] = useState(false);
  const isPending = booking.status === "pending";

  const act = async (status) => {
    setBusy(true);
    try {
      await api.patch(`/staff/bookings/${booking.id}`, {
        status,
        staff_reply: reply.trim() || null,
      });
      toast.success("Response sent.");
      onAct?.();
    } catch {
      toast.error("Could not update just now.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="p-6 sm:p-8 rounded-2xl border border-[color:var(--st-border)] bg-[color:var(--st-card)]"
      data-testid={`booking-row-${booking.id}`}
    >
      <div className="flex items-baseline justify-between gap-3 flex-wrap">
        <div>
          <div className="overline">
            {new Date(booking.date + "T00:00:00").toLocaleDateString(undefined, {
              weekday: "short",
              month: "short",
              day: "numeric",
            })}
            {" · "}
            {booking.time}
            {" · Party of "}
            {booking.party_size}
          </div>
          <div className="font-serif-display text-xl mt-1">
            {booking.member_name}{" "}
            <span className="text-[color:var(--st-gold)]">· {booking.member_tier}</span>
          </div>
        </div>
        <div className={cn("text-xs tracking-widest uppercase", BOOKING_STATUS_COLOR[booking.status])}>
          {booking.status}
        </div>
      </div>

      <div className="mt-3 flex items-baseline gap-3 flex-wrap">
        <div className="overline">Code</div>
        <div className="font-mono tracking-[0.28em] text-[color:var(--st-gold)] text-sm">{booking.code}</div>
        {booking.payment_status === "paid" && (
          <span className="overline text-[color:var(--st-ok)]">₹{booking.deposit_amount} deposit paid</span>
        )}
        {booking.payment_status === "refunded" && (
          <span className="overline text-[color:var(--st-muted)]">₹{booking.deposit_amount} deposit refunded</span>
        )}
      </div>

      {booking.note && (
        <p className="mt-3 font-serif italic text-[color:var(--st-text)] leading-relaxed">
          {`"${booking.note}"`}
        </p>
      )}

      {booking.staff_reply && !isPending && (
        <div className="mt-4 pt-4 border-t border-[color:var(--st-border)]">
          <div className="overline-accent mb-1">Your reply</div>
          <p className="text-sm text-[color:var(--st-text)] font-light">{booking.staff_reply}</p>
        </div>
      )}

      {isPending && (
        <div className="mt-5 space-y-3">
          <textarea
            rows={2}
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            placeholder="A quiet reply (optional)"
            data-testid={`booking-reply-${booking.id}`}
            className="w-full bg-transparent border border-[color:var(--st-border)] p-3 text-sm text-[color:var(--st-text)] font-light focus:border-[color:var(--st-gold)] outline-none transition-colors duration-300 resize-none placeholder:text-[color:var(--st-faint)]"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => act("confirmed")}
              disabled={busy}
              data-testid={`booking-confirm-${booking.id}`}
              className="btn-primary"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={() => act("declined")}
              disabled={busy}
              data-testid={`booking-decline-${booking.id}`}
              className="overline text-[color:var(--st-muted)] hover:text-[color:var(--st-warn)] transition-colors duration-300"
            >
              Send regrets
            </button>
          </div>
        </div>
      )}

      {booking.status === "confirmed" && (
        <div className="mt-5">
          <button
            type="button"
            onClick={() => act("seated")}
            disabled={busy}
            data-testid={`booking-seat-${booking.id}`}
            className="btn-ghost"
          >
            Mark seated
          </button>
          <button
            type="button"
            onClick={() => act("no_show")}
            disabled={busy}
            data-testid={`booking-noshow-${booking.id}`}
            className="overline ml-5 text-[color:var(--st-muted)] hover:text-[color:var(--st-warn)] transition-colors duration-300"
            title="Guest never arrived. Counts toward their booking limit and the deposit is kept."
          >
            Didn't arrive
          </button>
        </div>
      )}
    </div>
  );
}

function BookingDepositControl({ venueId, amount, onSaved }) {
  const [value, setValue] = useState(amount || 0);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      await api.patch(`/staff/venues/${venueId}/booking-deposit`, { amount: Number(value) || 0 });
      toast.success("Deposit requirement updated.");
      onSaved?.();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Could not save the deposit amount.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="rounded-2xl border border-[color:var(--st-dep-border)] bg-gradient-to-r from-[color:var(--st-dep-from)] to-[color:var(--st-dep-to)] p-6 grid grid-cols-1 lg:grid-cols-[auto_1fr_auto] gap-6 items-start"
      data-testid="booking-deposit-control"
    >
      <span className="grid h-[4.5rem] w-[4.5rem] place-items-center rounded-full bg-[color:var(--st-dep-circle)]">
        <CreditCard strokeWidth={1.5} className="h-8 w-8 text-[color:var(--st-dep-icon)]" />
      </span>
      <div>
        <label htmlFor="deposit" className="block text-sm font-semibold tracking-[0.15em] uppercase text-[color:var(--st-text)]">
          Booking deposit (₹, same for every booking)
        </label>
        <p className="mt-2 text-[15px] text-[color:var(--st-soft)]">
          Charged via Razorpay when a guest reserves a table, adjusted against their final bill.
        </p>
        <input
          id="deposit"
          type="number"
          min={0}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          data-testid="booking-deposit-input"
          className="mt-4 w-full max-w-md rounded-xl border border-[color:var(--st-dep-fieldborder)] bg-[color:var(--st-dep-field)] px-5 py-4 text-lg outline-none focus:border-[color:var(--st-gold)] transition-colors"
        />
      </div>
      <div className="flex flex-col gap-4 lg:items-stretch lg:w-60">
        <div className="flex items-center gap-3 rounded-xl border border-[color:var(--st-dep-border)] bg-[color:var(--st-dep-note)] px-4 py-3 text-sm text-[color:var(--st-soft)]">
          <Info strokeWidth={1.4} className="h-5 w-5 shrink-0 text-[color:var(--st-dep-icon)]" />
          Set to 0 to require no deposit.
        </div>
        <button
          type="button"
          onClick={save}
          disabled={busy}
          data-testid="booking-deposit-save"
          className="rounded-xl bg-gradient-to-r from-[#CE6A4A] to-[#B5573A] px-8 py-3.5 text-xs font-semibold tracking-[0.2em] uppercase text-[#0B0A0A] hover:brightness-110 disabled:opacity-50 transition"
        >
          {busy ? "Saving" : "Save"}
        </button>
      </div>
    </div>
  );
}

function AutoConfirmControl({ venueId, enabled, onSaved }) {
  const [on, setOn] = useState(!!enabled);
  const [busy, setBusy] = useState(false);

  const flip = async () => {
    const next = !on;
    setBusy(true);
    try {
      await api.patch(`/staff/venues/${venueId}/auto-confirm`, { enabled: next });
      setOn(next);
      toast.success(next ? "Bookings are now confirmed instantly." : "You'll confirm each booking yourself.");
      onSaved?.();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Could not change this setting.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[color:var(--st-border)] bg-[color:var(--st-card)] p-6" data-testid="auto-confirm-control">
      <div className="flex items-start justify-between gap-6">
        <div>
          <div className="text-sm font-semibold tracking-[0.15em] uppercase text-[color:var(--st-text)]">Confirm bookings instantly</div>
          <p className="mt-2 max-w-2xl text-[15px] text-[color:var(--st-soft)]">
            {on
              ? "On. Guests get a confirmed table the moment they book, as long as seats are free. Nothing to approve."
              : "Off. Each new booking waits for you to press Confirm or Send regrets. Requests nobody answers are closed automatically 90 minutes after the booking time, and any deposit is refunded."}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Confirm bookings instantly"
          disabled={busy}
          onClick={flip}
          data-testid="auto-confirm-switch"
          className={cn(
            "relative mt-1 h-8 w-14 shrink-0 rounded-full border transition-colors disabled:opacity-60",
            on ? "border-[color:var(--st-gold)] bg-[color:var(--st-gold)]" : "border-[color:var(--st-border)] bg-[color:var(--st-dep-field)]",
          )}
        >
          <span className={cn("absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all", on ? "left-[1.7rem]" : "left-0.5")} />
        </button>
      </div>
    </div>
  );
}

function SlotSeatsControl({ venueId, seats, onSaved }) {
  const [value, setValue] = useState(seats || 20);
  const [busy, setBusy] = useState(false);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [slots, setSlots] = useState([]);

  const loadSlots = useCallback(async () => {
    try {
      const { data } = await api.get(`/venues/${venueId}/availability`, { params: { date } });
      setSlots(data.slots || []);
    } catch {
      setSlots([]);
    }
  }, [venueId, date]);
  useEffect(() => {
    loadSlots();
  }, [loadSlots]);

  const save = async () => {
    setBusy(true);
    try {
      await api.patch(`/staff/venues/${venueId}/slot-seats`, { seats: Number(value) || 1 });
      toast.success("Seats per slot updated.");
      onSaved?.();
      loadSlots();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Could not save seats.");
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (s) => {
    try {
      await api.post(`/staff/venues/${venueId}/closed-slots`, { date, time: s.time, closed: !s.closed });
      loadSlots();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Could not update that time.");
    }
  };

  return (
    <div className="rounded-2xl border border-[color:var(--st-border)] bg-[color:var(--st-card)] p-6" data-testid="slot-seats-control">
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <label htmlFor="slot-seats" className="block text-sm font-semibold tracking-[0.15em] uppercase text-[color:var(--st-text)]">
            Seats per 30-minute slot
          </label>
          <p className="mt-2 max-w-xl text-[15px] text-[color:var(--st-soft)]">
            How many guests you can seat at the same time. A party of 4 uses 4 seats; the slot shows Full when they run out.
          </p>
          <input
            id="slot-seats"
            type="number"
            min={1}
            max={500}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            data-testid="slot-seats-input"
            className="mt-4 w-40 rounded-xl border border-[color:var(--st-dep-fieldborder)] bg-[color:var(--st-dep-field)] px-5 py-3 text-lg outline-none focus:border-[color:var(--st-gold)] transition-colors"
          />
        </div>
        <button
          type="button"
          onClick={save}
          disabled={busy}
          data-testid="slot-seats-save"
          className="rounded-xl bg-gradient-to-r from-[#CE6A4A] to-[#B5573A] px-8 py-3.5 text-xs font-semibold tracking-[0.2em] uppercase text-[#0B0A0A] hover:brightness-110 disabled:opacity-50 transition"
        >
          {busy ? "Saving" : "Save"}
        </button>
      </div>

      <div className="mt-8 border-t border-[color:var(--st-border)] pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold tracking-[0.15em] uppercase text-[color:var(--st-text)]">Open or close a time</div>
            <p className="mt-1 text-sm text-[color:var(--st-soft)]">Tap a time to stop taking bookings for it (private event, staff shortage). Tap again to reopen.</p>
          </div>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            data-testid="slot-date-input"
            className="rounded-xl border border-[color:var(--st-dep-fieldborder)] bg-[color:var(--st-dep-field)] px-4 py-2.5 outline-none focus:border-[color:var(--st-gold)]"
          />
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
          {slots.length === 0 && <div className="col-span-full text-sm text-[color:var(--st-soft)]">No bookable times on this date.</div>}
          {slots.map((s) => (
            <button
              key={s.time}
              type="button"
              disabled={s.passed}
              onClick={() => toggle(s)}
              data-testid={`slot-toggle-${s.time}`}
              className={cn(
                "rounded-xl border px-2 py-2.5 text-center text-sm tabular-nums transition-colors",
                s.passed
                  ? "cursor-not-allowed border-[color:var(--st-border)] opacity-40"
                  : s.closed
                    ? "border-[color:var(--st-warn)] text-[color:var(--st-warn)]"
                    : "border-[color:var(--st-border)] hover:border-[color:var(--st-gold)]",
              )}
            >
              <span className="block font-semibold">{s.time}</span>
              <span className="block text-[10px] uppercase tracking-[0.1em]">
                {s.passed ? "Passed" : s.closed ? "Closed" : `${s.remaining} seats left`}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function StatusControl({ current, onChange }) {
  return (
    <div className="grid grid-cols-3 gap-3" data-testid="status-control">
      {STATUS_OPTIONS.map((s) => (
        <button
          key={s}
          onClick={() => onChange(s)}
          data-testid={`status-btn-${s.replace(/\s+/g, "-").toLowerCase()}`}
          className={cn(
            "px-3 sm:px-5 py-5 sm:py-6 rounded-xl border transition-colors duration-300 text-left",
            current === s
              ? "border-[color:var(--st-gold)] bg-[color:var(--st-sel)]"
              : "border-[color:var(--st-border)] bg-[color:var(--st-inner)] hover:border-[color:var(--st-muted)]",
          )}
        >
          <span className={cn("block h-2.5 w-2.5 rounded-full", STATUS_DOT[s])} />
          <div className="mt-4 text-[17px] font-medium text-[color:var(--st-text)]">
            {s}
          </div>
        </button>
      ))}
    </div>
  );
}

function QueueControl({ current, onChange }) {
  const [busy, setBusy] = useState(false);
  const value = current ?? 0;

  const step = async (delta) => {
    const next = Math.max(0, value + delta);
    if (next === value) return;
    setBusy(true);
    try {
      await onChange(next);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center justify-between gap-6 px-8 py-6 rounded-xl bg-[color:var(--st-inner)]" data-testid="queue-control">
      <button
        onClick={() => step(-1)}
        disabled={busy || value === 0}
        data-testid="queue-decrement"
        aria-label="Decrease waitlist"
        className="h-14 w-14 flex items-center justify-center rounded-xl bg-[color:var(--st-border)] text-[color:var(--st-gold)] hover:bg-[color:var(--st-hover)] disabled:opacity-30 transition-colors duration-300"
      >
        <Minus strokeWidth={1.4} className="h-4 w-4" />
      </button>
      <div className="text-center min-w-[8rem]">
        <div className="text-4xl font-bold tabular-nums" data-testid="queue-value">
          {value}
        </div>
        <div className="overline mt-2">{queueLabel(value)}</div>
      </div>
      <button
        onClick={() => step(1)}
        disabled={busy}
        data-testid="queue-increment"
        aria-label="Increase waitlist"
        className="h-14 w-14 flex items-center justify-center rounded-xl bg-[color:var(--st-border)] text-[color:var(--st-gold)] hover:bg-[color:var(--st-hover)] disabled:opacity-30 transition-colors duration-300"
      >
        <Plus strokeWidth={1.4} className="h-4 w-4" />
      </button>
    </div>
  );
}

function AvailabilityControl({ current, onChange }) {
  const value = current || "accepting";
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" data-testid="availability-control">
      {AVAILABILITY_OPTIONS.map((o) => (
        <button
          key={o.key}
          onClick={() => onChange(o.key)}
          data-testid={`availability-btn-${o.key}`}
          className={cn(
            "px-4 sm:px-5 py-5 sm:py-6 rounded-xl border transition-colors duration-300 text-left text-base sm:text-[17px] font-medium",
            value === o.key
              ? "border-[color:var(--st-gold)] bg-[color:var(--st-sel)] text-[color:var(--st-text)]"
              : "border-[color:var(--st-border)] bg-[color:var(--st-inner)] hover:border-[color:var(--st-muted)] text-[color:var(--st-text)]",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function WaitMinutesControl({ current, onChange }) {
  const [busy, setBusy] = useState(false);
  const value = current ?? 0;

  const step = async (delta) => {
    const next = Math.max(0, value + delta);
    if (next === value) return;
    setBusy(true);
    try {
      await onChange(next);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center justify-between gap-6 px-8 py-6 rounded-xl bg-[color:var(--st-inner)]" data-testid="wait-minutes-control">
      <button
        onClick={() => step(-5)}
        disabled={busy || value === 0}
        data-testid="wait-minutes-decrement"
        aria-label="Decrease estimated wait"
        className="h-14 w-14 flex items-center justify-center rounded-xl bg-[color:var(--st-border)] text-[color:var(--st-gold)] hover:bg-[color:var(--st-hover)] disabled:opacity-30 transition-colors duration-300"
      >
        <Minus strokeWidth={1.4} className="h-4 w-4" />
      </button>
      <div className="text-center min-w-[8rem]">
        <div className="text-4xl font-bold tabular-nums" data-testid="wait-minutes-value">
          {value}
        </div>
        <div className="overline mt-2">Minutes est.</div>
      </div>
      <button
        onClick={() => step(5)}
        disabled={busy}
        data-testid="wait-minutes-increment"
        aria-label="Increase estimated wait"
        className="h-14 w-14 flex items-center justify-center rounded-xl bg-[color:var(--st-border)] text-[color:var(--st-gold)] hover:bg-[color:var(--st-hover)] disabled:opacity-30 transition-colors duration-300"
      >
        <Plus strokeWidth={1.4} className="h-4 w-4" />
      </button>
    </div>
  );
}

function LastUpdated({ timestamp }) {
  const [, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  if (!timestamp) {
    return <div className="rounded-full bg-black/60 px-4 py-2 text-xs font-semibold text-[#D9D2C6]">Not updated yet</div>;
  }

  const minutesAgo = Math.max(0, Math.round((Date.now() - new Date(timestamp).getTime()) / 60_000));
  const label =
    minutesAgo === 0 ? "Updated just now" : `Updated ${minutesAgo} min${minutesAgo === 1 ? "" : "s"} ago`;
  const stale = minutesAgo >= 15;

  return (
    <div
      data-testid="last-updated"
      className="inline-flex items-center gap-2 rounded-full bg-black/60 backdrop-blur px-4 py-2 text-xs font-semibold text-[#F2EDE7]"
    >
      {label}
      {stale && " · Check the floor"}
      <RefreshCw strokeWidth={2} className="h-3.5 w-3.5" />
    </div>
  );
}

function StatCard({ label, value, hint }) {
  return (
    <div className="p-6 rounded-2xl border border-[color:var(--st-border)] bg-[color:var(--st-card)]">
      <div className="overline mb-4">{label}</div>
      <div className="text-3xl font-bold tabular-nums">{value}</div>
      {hint && <div className="overline mt-3">{hint}</div>}
    </div>
  );
}

function TagListInput({ label, hint, items, onChange, testId }) {
  const [draft, setDraft] = useState("");

  const add = (e) => {
    e.preventDefault();
    const value = draft.trim();
    if (!value || items.includes(value)) {
      setDraft("");
      return;
    }
    onChange([...items, value]);
    setDraft("");
  };

  const remove = (value) => onChange(items.filter((i) => i !== value));

  return (
    <div>
      <label className="block mb-2 text-xs font-semibold tracking-[0.18em] uppercase text-[color:var(--st-gold)]">{label}</label>
      {hint && <p className="text-xs text-[color:var(--st-faint)] mb-2">{hint}</p>}
      <div className="flex flex-wrap gap-2 mb-3" data-testid={testId}>
        {items.map((item) => (
          <span
            key={item}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[color:var(--st-border)] bg-[color:var(--st-card)] text-sm text-[color:var(--st-text)]"
          >
            {item}
            <button
              type="button"
              onClick={() => remove(item)}
              aria-label={`Remove ${item}`}
              className="text-[color:var(--st-faint)] hover:text-[color:var(--st-warn)] transition-colors duration-300"
            >
              <X strokeWidth={1.4} className="h-3 w-3" />
            </button>
          </span>
        ))}
      </div>
      <form onSubmit={add} className="flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Add and press enter"
          className="flex-1 rounded-xl border border-[color:var(--st-border)] bg-[color:var(--st-card)] px-4 py-2.5 focus:border-[color:var(--st-gold)] outline-none text-sm transition-colors duration-300 placeholder:text-[color:var(--st-faint)]"
        />
        <button type="submit" className="btn-ghost text-sm px-4 rounded-xl">
          Add
        </button>
      </form>
    </div>
  );
}

function PublishCard({ venue, onSaved }) {
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    setBusy(true);
    try {
      await api.patch(`/staff/venues/${venue.id}/publish`, { published: !venue.published });
      toast.success(venue.published ? "Venue unpublished." : "Venue is live on Table.");
      onSaved?.();
    } catch {
      toast.error("Could not update publish status.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 w-full sm:w-auto rounded-2xl border border-[color:var(--st-border)] bg-[color:var(--st-card)] px-5 sm:px-6 py-4">
      <div>
        <div className="flex items-center gap-2.5 font-medium">
          <span className={cn("h-2.5 w-2.5 rounded-full", venue.published ? "bg-[#4ADE80]" : "bg-[color:var(--st-faint)]")} />
          {venue.published ? "Live on Table" : "Draft"}
        </div>
        <div className="mt-1 text-sm text-[color:var(--st-muted)]">
          {venue.published ? "Your venue is visible to members." : "Not visible to guests."}
        </div>
      </div>
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        data-testid="publish-toggle-button"
        className={cn(
          "rounded-xl px-6 py-3 text-xs font-semibold tracking-[0.18em] uppercase transition disabled:opacity-50",
          venue.published
            ? "border border-[color:var(--st-gold)] text-[color:var(--st-text)] hover:bg-[rgb(var(--st-gold-rgb)/0.1)]"
            : "bg-gradient-to-r from-[#CE6A4A] to-[#B5573A] text-[#0B0A0A] hover:brightness-110",
        )}
      >
        {busy ? "One moment" : venue.published ? "Unpublish" : "Publish"}
      </button>
    </div>
  );
}

// Live check-in QR: embeds a short-lived signed code that the backend refreshes every minute.
function LiveCheckinQr({ venue }) {
  const [token, setToken] = useState(null);
  const [left, setLeft] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stopped = false;
    let timer;
    const load = async () => {
      try {
        const { data } = await api.get(`/staff/venues/${venue.id}/checkin-token`);
        if (stopped) return;
        setToken(data.token);
        setLeft(data.expires_in);
        setFailed(false);
        timer = setTimeout(load, data.expires_in * 1000 + 400);
      } catch {
        if (stopped) return;
        setFailed(true);
        timer = setTimeout(load, 5000);
      }
    };
    load();
    const tick = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearInterval(tick);
    };
  }, [venue.id]);

  if (!token) {
    return (
      <div className="grid aspect-square w-full max-w-[328px] place-items-center rounded-2xl border border-[color:var(--st-border)] text-sm text-[color:var(--st-muted)]">
        {failed ? "Could not load the live code. Retrying…" : "Loading live code…"}
      </div>
    );
  }
  const url = `${window.location.origin}/checkin/${venue.qr_slug || venue.id}?t=${token}`;
  return (
    <div className="flex flex-col items-center" data-testid="live-checkin-qr">
      <QRDisplay value={url} size={280} label={venue.name} />
      <div className="mt-3 text-xs text-[color:var(--st-muted)] tabular-nums" role="status">
        {failed ? "Connection lost, retrying…" : `Live code · refreshes in ${left}s`}
      </div>
    </div>
  );
}

function VenueProfileForm({ venue, onSaved }) {
  const [form, setForm] = useState({
    name: venue.name || "",
    cuisine: venue.cuisine || "",
    price_level: venue.price_level || 2,
    neighborhood: venue.neighborhood || "",
    hours: venue.hours || "",
    tagline: venue.tagline || "",
    description: venue.description || "",
    image_url: venue.image_url || "",
    chef: venue.chef || "",
    vibes: venue.vibes || [],
    regulars_order: venue.regulars_order || [],
  });
  const [busy, setBusy] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const coverRef = useRef(null);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const pickCover = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setCoverBusy(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const { data } = await api.post(`/staff/venues/${venue.id}/event-image`, body);
      setForm((f) => ({ ...f, image_url: data.url }));
      toast.success("Cover photo uploaded. Save the profile to publish it.");
    } catch (err) {
      toast.error(formatApiError(err.response?.data?.detail) || "Could not upload that photo.");
    } finally {
      setCoverBusy(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!form.image_url) {
      toast.error("Upload a cover photo first.");
      return;
    }
    setBusy(true);
    try {
      await api.patch(`/staff/venues/${venue.id}/profile`, {
        ...form,
        price_level: Number(form.price_level),
      });
      toast.success("Venue profile saved.");
      onSaved?.();
    } catch (err) {
      toast.error(formatApiError(err.response?.data?.detail) || "Could not save the profile.");
    } finally {
      setBusy(false);
    }
  };

  const box =
    "w-full rounded-xl border border-[color:var(--st-border)] bg-[color:var(--st-card)] py-3.5 pr-4 text-[15px] text-[color:var(--st-text)] outline-none focus:border-[color:var(--st-gold)] transition-colors placeholder:text-[color:var(--st-faint)]";
  const label = "block mb-2 text-xs font-semibold tracking-[0.18em] uppercase text-[color:var(--st-gold)]";
  const renderField = ({ icon: Icon, name, testId, required, placeholder }) => (
    <div className="relative">
      <Icon strokeWidth={1.5} className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[color:var(--st-muted)]" />
      <input
        type="text"
        required={required}
        value={form[name]}
        onChange={set(name)}
        placeholder={placeholder}
        data-testid={testId}
        className={cn(box, "pl-12")}
      />
    </div>
  );

  return (
    <div data-testid="venue-profile-tab">
      <form onSubmit={submit} className="space-y-6" data-testid="venue-profile-form">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-6 gap-y-6">
          <div>
            <label className={label}>Venue name</label>
            {renderField({ icon: Store, name: "name", required: true, testId: "profile-name-input" })}
          </div>
          <div>
            <label className={label}>Cuisine type</label>
            {renderField({ icon: UtensilsCrossed, name: "cuisine", testId: "profile-cuisine-input" })}
          </div>
          <div>
            <label className={label}>Neighborhood</label>
            {renderField({ icon: MapPin, name: "neighborhood", required: true, testId: "profile-neighborhood-input" })}
          </div>
          <div className="lg:col-span-2">
            <label className={label}>Opening hours</label>
            <HoursEditor value={form.hours} onChange={(hours) => setForm((f) => ({ ...f, hours }))} />
          </div>
          <div>
            <label className={label}>Chef</label>
            {renderField({ icon: User, name: "chef", testId: "profile-chef-input" })}
          </div>
          <div>
            <label className={label}>Price tier</label>
            <div className="grid grid-cols-4 gap-3">
              {[1, 2, 3, 4].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, price_level: lvl }))}
                  data-testid={`profile-price-${lvl}`}
                  className={cn(
                    "rounded-xl border py-3.5 font-medium transition-colors duration-300",
                    Number(form.price_level) === lvl
                      ? "border-[color:var(--st-gold)] bg-gradient-to-r from-[#CE6A4A] to-[#B5573A] text-[#0B0A0A]"
                      : "border-[color:var(--st-border)] bg-[color:var(--st-card)] text-[color:var(--st-text)] hover:border-[color:var(--st-muted)]",
                  )}
                >
                  {"₹".repeat(lvl)}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <label className={label}>Tagline</label>
          <div className="relative">
            <input
              type="text"
              required
              maxLength={140}
              value={form.tagline}
              onChange={set("tagline")}
              data-testid="profile-tagline-input"
              className={cn(box, "pl-5 pr-20")}
            />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-[color:var(--st-faint)] tabular-nums">
              {form.tagline.length}/140
            </span>
          </div>
        </div>

        <div>
          <label className={label}>Description</label>
          <div className="relative">
            <textarea
              required
              rows={4}
              maxLength={1000}
              value={form.description}
              onChange={set("description")}
              data-testid="profile-description-input"
              className={cn(box, "pl-5 resize-none pb-8")}
            />
            <span className="absolute right-4 bottom-3 text-xs text-[color:var(--st-faint)] tabular-nums">
              {form.description.length}/1000
            </span>
          </div>
        </div>

        <div data-testid="profile-cover-field">
          <label className={label}>Cover photo</label>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="grid aspect-video w-full max-w-xs shrink-0 place-items-center overflow-hidden rounded-xl border border-[color:var(--st-border)] bg-[color:var(--st-card)]">
              {form.image_url ? (
                <img src={assetUrl(form.image_url)} alt="Cover preview" className="h-full w-full object-contain" />
              ) : (
                <span className="text-xs text-[color:var(--st-faint)]">No cover photo yet</span>
              )}
            </div>
            <div>
              <input
                ref={coverRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={pickCover}
                className="hidden"
                data-testid="profile-cover-input"
              />
              <button
                type="button"
                disabled={coverBusy}
                onClick={() => coverRef.current?.click()}
                data-testid="profile-cover-upload"
                className="inline-flex items-center gap-2 rounded-xl border border-[color:var(--st-gold)] px-6 py-3 text-xs font-semibold tracking-[0.18em] uppercase text-[color:var(--st-text)] transition hover:bg-[rgb(var(--st-gold-rgb)/0.1)] disabled:opacity-50"
              >
                <Upload strokeWidth={1.75} className="h-4 w-4" />
                {coverBusy ? "Uploading" : form.image_url ? "Change cover photo" : "Upload cover photo"}
              </button>
              <p className="mt-2 max-w-xs text-xs text-[color:var(--st-faint)]">
                The first photo guests see. Upload from your device (JPG, PNG, WebP or GIF, up to 8 MB). Add more photos in the Photos section below.
              </p>
            </div>
          </div>
        </div>

        <TagListInput
          label="Tags"
          hint="Shown as pills on Discover — e.g. Date Night, Buzzing, Chef's Pick."
          items={form.vibes}
          onChange={(vibes) => setForm((f) => ({ ...f, vibes }))}
          testId="profile-vibes"
        />

        <TagListInput
          label="What regulars order"
          hint="A short curated list — shown on your venue page."
          items={form.regulars_order}
          onChange={(regulars_order) => setForm((f) => ({ ...f, regulars_order }))}
          testId="profile-regulars-order"
        />

        <button
          type="submit"
          disabled={busy}
          data-testid="profile-save-button"
          className="rounded-xl bg-gradient-to-r from-[#CE6A4A] to-[#B5573A] px-10 py-4 text-xs font-semibold tracking-[0.18em] uppercase text-[#0B0A0A] hover:brightness-110 disabled:opacity-50 transition"
        >
          {busy ? "Saving" : "Save changes"}
        </button>
      </form>
    </div>
  );
}

const PHOTO_CATEGORIES = [
  { key: "food", label: "Food item" },
  { key: "recipe", label: "Recipe" },
  { key: "restaurant", label: "Restaurant" },
  { key: "menu", label: "Menu page" },
];

function VenuePhotosPanel({ venue, onSaved }) {
  const [category, setCategory] = useState("food");
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("all");
  const [progress, setProgress] = useState("");
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef(null);
  const photos = venue.photos || [];
  const shown = filter === "all" ? photos : photos.filter((p) => p.category === filter);

  const upload = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    return uploadFiles(files);
  };

  const uploadFiles = async (all) => {
    const files = all.filter((f) => f.type.startsWith("image/"));
    if (all.length && !files.length) toast.error("Only image files can be uploaded.");
    if (!files.length) return;
    setBusy(true);
    let ok = 0;
    let n = 0;
    for (const file of files) {
      n += 1;
      setProgress(`${n} of ${files.length}`);
      const body = new FormData();
      body.append("file", file);
      body.append("category", category);
      body.append("caption", caption);
      try {
        await api.post(`/staff/venues/${venue.id}/photos`, body);
        ok += 1;
      } catch (err) {
        toast.error(`${file.name}: ${formatApiError(err.response?.data?.detail)}`);
      }
    }
    setBusy(false);
    setProgress("");
    if (ok) {
      toast.success(ok === 1 ? "Photo uploaded." : `${ok} photos uploaded.`);
      setCaption("");
      onSaved?.();
    }
  };

  const remove = async (photo) => {
    try {
      await api.delete(`/staff/venues/${venue.id}/photos/${photo.id}`);
      toast.success("Photo removed.");
      onSaved?.();
    } catch {
      toast.error("Could not remove the photo.");
    }
  };

  const pill = (active) =>
    cn(
      "rounded-full border px-4 py-2 text-xs font-semibold tracking-[0.12em] uppercase transition-colors",
      active
        ? "border-[color:var(--st-gold)] text-[color:var(--st-gold)]"
        : "border-[color:var(--st-border)] text-[color:var(--st-muted)] hover:text-[color:var(--st-text)]"
    );

  return (
    <div className="mt-14 max-w-3xl" data-testid="venue-photos-panel">
      <h3 className="font-serif text-2xl text-[color:var(--st-text)]">Photos</h3>
      <p className="mt-1 text-sm text-[color:var(--st-muted)]">
        Upload as many photos as you like, several at a time. Food, Recipe and Restaurant photos play as the slideshow at the top of your
        page; Menu photos appear in the Menu section. JPG, PNG, WebP or GIF, up to 8 MB each.
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {PHOTO_CATEGORIES.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => setCategory(c.key)}
            className={pill(category === c.key)}
            data-testid={`photo-category-${c.key}`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <input
          type="text"
          value={caption}
          maxLength={140}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="Caption (optional) — e.g. Truffle risotto"
          data-testid="photo-caption-input"
          className="flex-1 rounded-xl border border-[color:var(--st-border)] bg-[color:var(--st-card)] px-4 py-3.5 text-[15px] text-[color:var(--st-text)] outline-none focus:border-[color:var(--st-gold)] transition-colors placeholder:text-[color:var(--st-faint)]"
        />
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          multiple
          onChange={upload}
          className="hidden"
          data-testid="photo-file-input"
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          data-testid="upload-photo-button"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#CE6A4A] to-[#B5573A] px-8 py-3.5 text-xs font-semibold tracking-[0.18em] uppercase text-[#0B0A0A] hover:brightness-110 disabled:opacity-50 transition"
        >
          <Upload strokeWidth={1.75} className="h-4 w-4" />
          {busy ? `Uploading ${progress}` : "Upload photos"}
        </button>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!busy) uploadFiles(Array.from(e.dataTransfer.files || []));
        }}
        onClick={() => !busy && fileRef.current?.click()}
        data-testid="photo-dropzone"
        className={cn(
          "mt-4 cursor-pointer rounded-xl border border-dashed px-6 py-8 text-center text-sm transition-colors",
          dragging
            ? "border-[color:var(--st-gold)] bg-[rgb(var(--st-gold-rgb)/0.08)] text-[color:var(--st-text)]"
            : "border-[color:var(--st-border)] text-[color:var(--st-muted)] hover:border-[color:var(--st-gold)]",
        )}
      >
        {busy ? `Uploading ${progress}…` : "Drag and drop photos here, or click to choose several at once"}
      </div>

      {photos.length > 0 && (
        <div className="mt-8 flex flex-wrap gap-2">
          {[{ key: "all", label: "All" }, ...PHOTO_CATEGORIES].map((c) => (
            <button key={c.key} type="button" onClick={() => setFilter(c.key)} className={pill(filter === c.key)}>
              {c.label}
            </button>
          ))}
        </div>
      )}

      {shown.length > 0 ? (
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3" data-testid="photo-grid">
          {shown.map((p) => (
            <figure key={p.id} className="group relative overflow-hidden rounded-xl border border-[color:var(--st-border)]">
              <img src={assetUrl(p.thumb_url || p.url)} alt={p.caption || p.category} className="aspect-square w-full object-cover" />
              <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 text-xs text-white">
                <span className="uppercase tracking-[0.12em] opacity-80">{p.category}</span>
                {p.caption && <span className="block truncate">{p.caption}</span>}
              </figcaption>
              <button
                type="button"
                onClick={() => remove(p)}
                aria-label="Remove photo"
                data-testid={`photo-delete-${p.id}`}
                className="absolute right-2 top-2 rounded-full bg-black/60 p-1.5 text-white opacity-100 sm:opacity-0 transition group-hover:opacity-100 focus:opacity-100 hover:bg-black/80"
              >
                <Trash2 strokeWidth={1.75} className="h-4 w-4" />
              </button>
            </figure>
          ))}
        </div>
      ) : (
        <p className="mt-6 text-sm text-[color:var(--st-faint)]">No photos here yet.</p>
      )}
    </div>
  );
}

const TIER_LABEL = {
  "": "Open to all members",
  Regular: "Regular and above",
  Insider: "Insider and above",
  "Inner Circle": "Inner Circle only",
};

function EventForm({ venueId, onCreated }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [tier, setTier] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const imageRef = useRef(null);
  const [busy, setBusy] = useState(false);

  const pickImage = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const { data } = await api.post(`/staff/venues/${venueId}/event-image`, body);
      setImageUrl(data.url);
    } catch (err) {
      toast.error(formatApiError(err) || "Could not upload that image.");
    } finally {
      setUploading(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post(`/staff/venues/${venueId}/events`, {
        title,
        description,
        date,
        time,
        tier_required: tier || null,
        image_url: imageUrl.trim() || null,
      });
      toast.success("Event posted.");
      setTitle("");
      setDescription("");
      setDate("");
      setTime("");
      setTier("");
      setImageUrl("");
      onCreated?.();
    } catch {
      toast.error("Could not post that event.");
    } finally {
      setBusy(false);
    }
  };

  const field =
    "w-full rounded-xl border border-[color:var(--st-border)] bg-[color:var(--st-card)] px-4 py-3.5 text-[15px] text-[color:var(--st-text)] outline-none focus:border-[color:var(--st-gold)] transition-colors placeholder:text-[color:var(--st-faint)]";
  const label = "text-xs font-semibold tracking-[0.18em] uppercase text-[color:var(--st-muted)]";
  const prettyDate = date
    ? new Date(`${date}T00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" })
    : "";
  const dateTime = [prettyDate, time].filter(Boolean).join(" · ") || "Date & time";

  return (
    <form onSubmit={submit} className="grid grid-cols-1 xl:grid-cols-[1.5fr_1fr] gap-10 items-start" data-testid="event-form">
      <div className="space-y-7">
        <div>
          <div className="flex items-baseline justify-between mb-2">
            <label className={label}>Event title</label>
            <span className="text-sm text-[color:var(--st-muted)] tabular-nums">{title.length}/80</span>
          </div>
          <input
            type="text"
            required
            maxLength={80}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Wine Tasting Night"
            data-testid="event-title-input"
            className={field}
          />
        </div>
        <div>
          <div className="flex items-baseline justify-between mb-2">
            <label className={label}>Description</label>
            <span className="text-sm text-[color:var(--st-muted)] tabular-nums">{description.length}/300</span>
          </div>
          <textarea
            required
            rows={4}
            maxLength={300}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Tell guests what to expect..."
            data-testid="event-description-input"
            className={cn(field, "resize-none")}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label className={cn(label, "block mb-2")}>Date</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              data-testid="event-date-input"
              className={field}
            />
          </div>
          <div>
            <label className={cn(label, "block mb-2")}>Time</label>
            <input
              type="time"
              required
              value={time}
              onChange={(e) => setTime(e.target.value)}
              data-testid="event-time-input"
              className={field}
            />
          </div>
        </div>
        <div>
          <label className={cn(label, "block mb-2")}>Tier gate (optional)</label>
          <select
            value={tier}
            onChange={(e) => setTier(e.target.value)}
            data-testid="event-tier-select"
            className={field}
          >
            {Object.entries(TIER_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          disabled={busy}
          data-testid="event-submit-button"
          className="rounded-xl bg-gradient-to-r from-[#CE6A4A] to-[#B5573A] px-12 py-4 font-semibold text-[#0B0A0A] hover:brightness-110 disabled:opacity-50 transition"
        >
          {busy ? "Posting" : "Post event"}
        </button>
      </div>

      <aside className="rounded-2xl border border-[color:var(--st-border)] bg-[color:var(--st-card)] p-6" data-testid="event-preview">
        <div className="font-semibold">Event preview</div>
        <div className="mt-5 grid aspect-video place-items-center overflow-hidden rounded-xl bg-[color:var(--st-field2)]">
          {imageUrl.trim() ? (
            <img src={assetUrl(imageUrl)} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="text-center text-[color:var(--st-muted)]">
              <ImageIcon strokeWidth={1.4} className="mx-auto h-8 w-8" />
              <div className="mt-2 text-[15px]">Add event image (optional)</div>
              <div className="text-xs text-[color:var(--st-faint)] mt-1">Recommended 16:9</div>
            </div>
          )}
        </div>
        <input ref={imageRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={pickImage} className="hidden" data-testid="event-image-input" />
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => imageRef.current?.click()}
            disabled={uploading}
            data-testid="event-image-upload"
            className={cn(field, "flex flex-1 items-center justify-center gap-2 py-2.5 text-sm font-semibold hover:brightness-110 disabled:opacity-50")}
          >
            <Upload strokeWidth={1.75} className="h-4 w-4" />
            {uploading ? "Uploading" : imageUrl ? "Change photo" : "Upload photo from device"}
          </button>
          {imageUrl && (
            <button type="button" onClick={() => setImageUrl("")} className={cn(field, "w-auto px-4 py-2.5 text-sm")}>
              Remove
            </button>
          )}
        </div>
        <div className="mt-6 flex items-center gap-3 text-sm text-[color:var(--st-faint)]">
          <CalendarDays strokeWidth={1.5} className="h-5 w-5" />
          {dateTime}
        </div>
        <div className="mt-3 text-2xl font-bold break-words">{title || "Event title"}</div>
        <p className="mt-3 text-[color:var(--st-soft)] break-words">{description || "Event description will appear here..."}</p>
        <div className="mt-5 border-t border-[color:var(--st-border)] pt-5 flex items-center gap-3 text-[color:var(--st-soft)]">
          <Lock strokeWidth={1.5} className="h-5 w-5" />
          {TIER_LABEL[tier]}
        </div>
      </aside>
    </form>
  );
}

function CorrespondenceRow({ msg, onRespond }) {
  const [response, setResponse] = useState(msg.response || "");
  const [busy, setBusy] = useState(false);

  const act = async (status) => {
    setBusy(true);
    try {
      await api.patch(`/staff/concierge/${msg.id}`, {
        status,
        response: response.trim() || null,
      });
      toast.success("Reply sent.");
      onRespond?.();
    } catch {
      toast.error("Could not reply just now.");
    } finally {
      setBusy(false);
    }
  };

  const isPending = msg.status === "pending";
  const statusColor =
    msg.status === "acknowledged"
      ? "text-[color:var(--st-gold)]"
      : msg.status === "declined"
        ? "text-[color:var(--st-warn)]"
        : msg.status === "fulfilled"
          ? "text-[color:var(--st-ok)]"
          : "text-[color:var(--st-muted)]";

  return (
    <div
      className="p-6 sm:p-8 rounded-2xl border border-[color:var(--st-border)] bg-[color:var(--st-card)]"
      data-testid={`concierge-row-${msg.id}`}
    >
      <div className="flex items-baseline justify-between gap-3 flex-wrap">
        <div>
          <div className="overline">{CONCIERGE_TYPE_LABEL[msg.request_type] || "Note"}</div>
          <div className="font-serif-display text-xl mt-1">
            {msg.member_name} · <span className="text-[color:var(--st-gold)]">{msg.member_tier}</span>
          </div>
        </div>
        <div className={`text-xs tracking-widest uppercase ${statusColor}`}>
          {msg.status}
        </div>
      </div>

      <p className="mt-4 font-serif italic text-[color:var(--st-text)] leading-relaxed">
        {`"${msg.message}"`}
      </p>
      {(msg.party_size || msg.arrival_time) && (
        <div className="overline mt-3">
          {msg.party_size ? `Party of ${msg.party_size}` : ""}
          {msg.party_size && msg.arrival_time ? " · " : ""}
          {msg.arrival_time ? `Arrival ${msg.arrival_time}` : ""}
        </div>
      )}
      <div className="overline mt-2">
        {new Date(msg.created_at).toLocaleString(undefined, {
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })}
      </div>

      {msg.response && !isPending && (
        <div className="mt-4 pt-4 border-t border-[color:var(--st-border)]">
          <div className="overline-accent mb-1">Your reply</div>
          <p className="text-sm text-[color:var(--st-text)] font-light">{msg.response}</p>
        </div>
      )}

      {isPending && (
        <div className="mt-5 space-y-3">
          <textarea
            rows={2}
            value={response}
            onChange={(e) => setResponse(e.target.value)}
            placeholder="A quiet reply (optional)"
            data-testid={`concierge-reply-${msg.id}`}
            className="w-full bg-transparent border border-[color:var(--st-border)] p-3 text-sm text-[color:var(--st-text)] font-light focus:border-[color:var(--st-gold)] outline-none transition-colors duration-300 resize-none placeholder:text-[color:var(--st-faint)]"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => act("acknowledged")}
              disabled={busy}
              data-testid={`concierge-acknowledge-${msg.id}`}
              className="btn-primary"
            >
              Acknowledge
            </button>
            <button
              type="button"
              onClick={() => act("fulfilled")}
              disabled={busy}
              data-testid={`concierge-fulfill-${msg.id}`}
              className="btn-ghost"
            >
              Mark fulfilled
            </button>
            <button
              type="button"
              onClick={() => act("declined")}
              disabled={busy}
              data-testid={`concierge-decline-${msg.id}`}
              className="overline text-[color:var(--st-muted)] hover:text-[color:var(--st-warn)] transition-colors duration-300"
            >
              Send regrets
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function slugify(raw) {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function QrSlugEditor({ venue, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(venue.qr_slug || venue.id);
  const [busy, setBusy] = useState(false);

  const cancel = () => {
    setValue(venue.qr_slug || venue.id);
    setEditing(false);
  };

  const submit = async (e) => {
    e.preventDefault();
    const slug = slugify(value);
    if (slug.length < 3) {
      toast.error("Check-in address needs at least 3 characters.");
      return;
    }
    setBusy(true);
    try {
      await api.patch(`/staff/venues/${venue.id}/qr-slug`, { qr_slug: slug });
      toast.success("Check-in address updated. The QR code below now reflects it.");
      setEditing(false);
      onSaved?.();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Could not update the check-in address.");
    } finally {
      setBusy(false);
    }
  };

  if (!editing) {
    return (
      <div className="mt-6">
        <div className="overline">Check-in address</div>
        <div className="font-mono text-xs sm:text-sm text-[color:var(--st-gold)] break-all mt-1">
          {`${window.location.origin}/checkin/${venue.qr_slug || venue.id}`}
        </div>
        <button
          type="button"
          onClick={() => setEditing(true)}
          data-testid="qr-slug-edit-button"
          className="mt-4 inline-flex items-center gap-2 rounded-xl border border-[color:var(--st-gold)] bg-[color:var(--st-gold)]/10 px-5 py-2.5 text-xs font-bold uppercase tracking-[0.15em] text-[color:var(--st-gold)] hover:bg-[color:var(--st-gold)] hover:text-[#1A1409] transition-colors duration-300"
        >
          <Pencil strokeWidth={2} className="h-4 w-4" />
          Edit address
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mt-6" data-testid="qr-slug-form">
      <label className="overline block mb-2">Check-in address</label>
      <div className="flex items-center gap-0 flex-wrap">
        <span className="font-mono text-xs sm:text-sm text-[color:var(--st-faint)]">
          {`${window.location.origin}/checkin/`}
        </span>
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          data-testid="qr-slug-input"
          className="flex-1 min-w-[8rem] bg-transparent border-b border-[color:var(--st-border)] py-1 px-1 font-mono text-xs sm:text-sm text-[color:var(--st-text)] focus:border-[color:var(--st-gold)] outline-none transition-colors duration-300"
        />
      </div>
      <div className="flex items-center gap-3 mt-4">
        <button type="submit" disabled={busy} data-testid="qr-slug-save" className="btn-primary">
          {busy ? "One moment" : "Save & regenerate QR"}
        </button>
        <button
          type="button"
          onClick={cancel}
          disabled={busy}
          data-testid="qr-slug-cancel"
          className="overline text-[color:var(--st-muted)] hover:text-[color:var(--st-text)] transition-colors duration-300"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

function LoyaltyConfigForm({ venueId, config, stats, onSaved }) {
  const [pointsPerCheckin, setPointsPerCheckin] = useState(config.points_per_checkin);
  const [pointsPerBooking, setPointsPerBooking] = useState(config.points_per_booking);
  const [rewards, setRewards] = useState(config.rewards);
  const [draft, setDraft] = useState({ name: "", description: "", cost: "", tier_required: "Guest" });
  const [busy, setBusy] = useState(false);

  const addReward = (e) => {
    e.preventDefault();
    const cost = Number(draft.cost);
    if (!draft.name.trim() || !cost || cost <= 0) return;
    setRewards((r) => [...r, { name: draft.name.trim(), description: draft.description.trim(), cost, tier_required: draft.tier_required }]);
    setDraft({ name: "", description: "", cost: "", tier_required: "Guest" });
  };

  const removeReward = (idx) => setRewards((r) => r.filter((_, i) => i !== idx));

  const save = async () => {
    setBusy(true);
    try {
      await api.patch(`/staff/venues/${venueId}/loyalty`, {
        points_per_checkin: Number(pointsPerCheckin) || 0,
        points_per_booking: Number(pointsPerBooking) || 0,
        rewards,
      });
      toast.success("Loyalty program updated.");
      onSaved?.();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Could not save the loyalty program.");
    } finally {
      setBusy(false);
    }
  };

  const field =
    "w-full rounded-xl border border-[color:var(--st-border)] bg-[color:var(--st-side)] px-4 py-3.5 text-[15px] outline-none focus:border-[color:var(--st-gold)] transition-colors placeholder:text-[color:var(--st-faint)]";

  const LoyaltyStat = ({ icon: Icon, label, value }) => (
    <div className="flex items-center gap-5 rounded-2xl border border-[color:var(--st-border)] bg-[color:var(--st-card)] p-6">
      <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full border border-[rgb(var(--st-gold-rgb)/0.4)] bg-[rgb(var(--st-gold-rgb)/0.05)]">
        <Icon strokeWidth={1.4} className="h-7 w-7 text-[color:var(--st-gold)]" />
      </span>
      <div>
        <div className="text-[15px] text-[color:var(--st-muted)]">{label}</div>
        <div className="mt-1 text-3xl font-bold tabular-nums">{value}</div>
      </div>
    </div>
  );

  return (
    <div className="space-y-10" data-testid="loyalty-tab">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <LoyaltyStat icon={Users} label="Members enrolled" value={stats.members_enrolled} />
        <LoyaltyStat icon={Database} label="Points issued" value={stats.points_issued.toLocaleString()} />
        <LoyaltyStat icon={Gift} label="Points redeemed" value={stats.points_redeemed.toLocaleString()} />
      </div>

      <section>
        <h2 className="text-2xl font-bold">Points per visit</h2>
        <p className="mt-1 text-[color:var(--st-muted)]">Set how many points guests earn for different ways of visiting.</p>
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-2 rounded-2xl border border-[color:var(--st-border)] bg-[color:var(--st-card)] p-6 gap-6 lg:gap-0">
          <div className="flex flex-col items-start sm:flex-row sm:items-center gap-4 sm:gap-5 lg:pr-8 lg:border-r lg:border-[color:var(--st-border)]">
            <UtensilsCrossed strokeWidth={1.4} className="h-9 w-9 shrink-0 text-[color:var(--st-gold)]" />
            <div className="flex-1">
              <label htmlFor="ppc" className="font-semibold">Dining check-in</label>
              <p className="text-sm text-[color:var(--st-muted)] mt-1">Points awarded when a guest checks in in person.</p>
            </div>
            <input
              id="ppc"
              type="number"
              min={0}
              value={pointsPerCheckin}
              onChange={(e) => setPointsPerCheckin(e.target.value)}
              data-testid="loyalty-points-checkin-input"
              className={cn(field, "w-full sm:w-28")}
            />
          </div>
          <div className="flex flex-col items-start sm:flex-row sm:items-center gap-4 sm:gap-5 lg:pl-8">
            <Armchair strokeWidth={1.4} className="h-9 w-9 shrink-0 text-[color:var(--st-gold)]" />
            <div className="flex-1">
              <label htmlFor="ppb" className="font-semibold">Seated booking</label>
              <p className="text-sm text-[color:var(--st-muted)] mt-1">Points awarded for a confirmed table booking.</p>
            </div>
            <input
              id="ppb"
              type="number"
              min={0}
              value={pointsPerBooking}
              onChange={(e) => setPointsPerBooking(e.target.value)}
              data-testid="loyalty-points-booking-input"
              className={cn(field, "w-full sm:w-28")}
            />
          </div>
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-bold">Guest rewards</h2>
        <p className="mt-1 text-[color:var(--st-muted)]">
          Create rewards that guests can redeem with their points. Redeemable only at your venue.
        </p>

        {rewards.length > 0 && (
          <div className="mt-5 space-y-3">
            {rewards.map((r, idx) => (
              <div
                key={r.id || idx}
                className="flex items-center justify-between gap-4 rounded-xl border border-[color:var(--st-border)] bg-[color:var(--st-card)] px-5 py-4"
                data-testid={`loyalty-reward-row-${idx}`}
              >
                <div className="min-w-0">
                  <div className="font-semibold">{r.name}</div>
                  {r.description && <p className="text-sm text-[color:var(--st-muted)]">{r.description}</p>}
                  <p className="text-xs text-[color:var(--st-faint)]">Available to {r.tier_required || "Guest"}+</p>
                </div>
                <div className="flex items-center gap-4 flex-shrink-0">
                  <span className="text-[color:var(--st-gold)] font-semibold">{r.cost} pts</span>
                  <button
                    type="button"
                    onClick={() => removeReward(idx)}
                    aria-label={`Remove ${r.name}`}
                    data-testid={`loyalty-reward-remove-${idx}`}
                    className="text-[color:var(--st-faint)] hover:text-[color:var(--st-warn)] transition-colors duration-300"
                  >
                    <Trash2 strokeWidth={1.4} className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <form
          onSubmit={addReward}
          className="mt-5 grid grid-cols-1 xl:grid-cols-[1.4fr_0.6fr_0.8fr_1.4fr_auto] gap-4 items-end rounded-2xl border border-[color:var(--st-border)] bg-[color:var(--st-card)] p-6"
        >
          <div>
            <label className="block mb-2 text-sm text-[color:var(--st-muted)]">Reward name</label>
            <input
              type="text"
              value={draft.name}
              onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
              placeholder="Free Dessert"
              data-testid="loyalty-reward-name-input"
              className={field}
            />
          </div>
          <div>
            <label className="block mb-2 text-sm text-[color:var(--st-muted)]">Points cost</label>
            <input
              type="number"
              min={1}
              value={draft.cost}
              onChange={(e) => setDraft((d) => ({ ...d, cost: e.target.value }))}
              placeholder="150"
              data-testid="loyalty-reward-cost-input"
              className={field}
            />
          </div>
          <div>
            <label className="block mb-2 text-sm text-[color:var(--st-muted)]">Minimum tier</label>
            <select
              value={draft.tier_required}
              onChange={(e) => setDraft((d) => ({ ...d, tier_required: e.target.value }))}
              data-testid="loyalty-reward-tier-select"
              className={field}
            >
              {["Guest", "Regular", "Insider", "Inner Circle"].map((t) => (
                <option key={t} value={t}>{t}+</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block mb-2 text-sm text-[color:var(--st-muted)]">Short description (optional)</label>
            <input
              type="text"
              value={draft.description}
              onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
              placeholder="A special dessert on us."
              data-testid="loyalty-reward-description-input"
              className={field}
            />
          </div>
          <button
            type="submit"
            data-testid="loyalty-reward-add-button"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#CE6A4A] to-[#B5573A] px-6 py-3.5 font-semibold text-[#0B0A0A] hover:brightness-110 transition"
          >
            <Plus strokeWidth={2} className="h-4 w-4" />
            Add reward
          </button>
        </form>
      </section>

      <button
        type="button"
        onClick={save}
        disabled={busy}
        data-testid="loyalty-save-button"
        className="rounded-xl bg-gradient-to-r from-[#CE6A4A] to-[#B5573A] px-10 py-4 font-semibold text-[#0B0A0A] hover:brightness-110 disabled:opacity-50 transition"
      >
        {busy ? "Saving" : "Save changes"}
      </button>
    </div>
  );
}

function LoyaltyRedemptionRow({ redemption, onToggled, kind = "loyalty" }) {
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    setBusy(true);
    try {
      const base = kind === "perk" ? "redemptions" : "loyalty/redemptions";
      await api.patch(`/staff/venues/${redemption.venue_id}/${base}/${redemption.id}`, {
        redeemed: !redemption.redeemed,
      });
      onToggled?.();
    } catch {
      toast.error("Could not update this redemption.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="flex items-center justify-between gap-4 p-6 rounded-2xl border border-[color:var(--st-border)] bg-[color:var(--st-card)]"
      data-testid={`loyalty-redemption-${redemption.id}`}
    >
      <div className="min-w-0">
        <div className="font-serif-display text-xl">{redemption.reward_name || redemption.perk_name}</div>
        <div className="overline mt-1">
          {redemption.member_name}
          {redemption.member_tier ? ` · ${redemption.member_tier}` : ""}
        </div>
        <div className="text-xs text-[color:var(--st-faint)] mt-1">
          {new Date(redemption.timestamp).toLocaleString()}
        </div>
      </div>
      <div className="flex items-center gap-4 flex-shrink-0">
        <div className="font-mono tracking-widest text-[color:var(--st-gold)] text-sm">{redemption.code}</div>
        <button
          type="button"
          onClick={toggle}
          disabled={busy}
          data-testid={`loyalty-redemption-toggle-${redemption.id}`}
          className={redemption.redeemed ? "btn-ghost text-sm py-2 px-3" : "btn-primary text-sm py-2 px-3"}
        >
          {redemption.redeemed ? "Redeemed" : "Mark redeemed"}
        </button>
      </div>
    </div>
  );
}

function RedemptionsTab({ venue, perkRedemptions, loyaltyRedemptions, onChanged, goTab }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [range, setRange] = useState("all");

  // Normalise both kinds: venue loyalty rewards (staff can mark these redeemed) and cross-venue perks (read-only).
  const items = useMemo(
    () => [
      ...loyaltyRedemptions.map((r) => ({ ...r, kind: "loyalty", title: r.reward_name })),
      ...perkRedemptions.map((r) => ({ ...r, kind: "perk", title: r.perk_name })),
    ].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)),
    [perkRedemptions, loyaltyRedemptions],
  );

  const startOfToday = new Date().setHours(0, 0, 0, 0);
  const pending = items.filter((r) => !r.redeemed).length;
  const redeemedToday = items.filter((r) => r.redeemed_at && new Date(r.redeemed_at).getTime() >= startOfToday).length;
  const totalRedeemed = items.filter((r) => r.redeemed).length;

  const rangeStart = { today: startOfToday, week: Date.now() - 7 * 864e5, month: Date.now() - 30 * 864e5 }[range];
  const q = query.trim().toLowerCase();
  const visible = items.filter((r) => {
    if (status === "pending" && r.redeemed) return false;
    if (status === "redeemed" && !r.redeemed) return false;
    if (rangeStart && new Date(r.timestamp).getTime() < rangeStart) return false;
    if (q && ![r.title, r.member_name, r.code].some((v) => (v || "").toLowerCase().includes(q))) return false;
    return true;
  });

  const stats = [
    { icon: Clock, label: "Pending", value: pending, onClick: () => { setStatus("pending"); setRange("all"); } },
    { icon: CircleCheck, label: "Redeemed today", value: redeemedToday, onClick: () => { setStatus("redeemed"); setRange("today"); } },
    { icon: Gift, label: "Total redeemed", value: totalRedeemed, onClick: () => { setStatus("redeemed"); setRange("all"); } },
  ];
  const box =
    "w-full rounded-xl border border-[color:var(--st-border)] bg-[color:var(--st-card)] py-3.5 text-[15px] text-[color:var(--st-text)] outline-none focus:border-[color:var(--st-gold)] transition-colors placeholder:text-[color:var(--st-faint)]";

  return (
    <div className="space-y-6 animate-fade-up" data-testid="redemptions-tab">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {stats.map((st) => (
          <button
            key={st.label}
            type="button"
            onClick={st.onClick}
            className="flex items-center gap-5 rounded-2xl border border-[color:var(--st-border)] bg-[color:var(--st-card)] p-5 text-left hover:border-[rgb(var(--st-gold-rgb)/0.5)] transition-colors"
          >
            <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-[rgb(var(--st-gold-rgb)/0.1)]">
              <st.icon strokeWidth={1.4} className="h-7 w-7 text-[color:var(--st-gold)]" />
            </span>
            <span className="flex-1">
              <span className="block text-xs font-semibold tracking-[0.18em] uppercase text-[color:var(--st-muted)]">{st.label}</span>
              <span className="block mt-1 text-3xl font-bold tabular-nums">{st.value}</span>
            </span>
            <ChevronRight strokeWidth={1.5} className="h-5 w-5 text-[color:var(--st-muted)]" />
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,0.8fr)_minmax(0,0.8fr)] gap-4">
        <div className="relative">
          <Search strokeWidth={1.5} className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[color:var(--st-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search member or reward"
            data-testid="redemptions-search"
            className={`${box} pl-12 pr-4`}
          />
        </div>
        <div className="relative">
          <Filter strokeWidth={1.5} className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[color:var(--st-muted)]" />
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            data-testid="redemptions-status"
            className={`${box} appearance-none pl-12 pr-10`}
          >
            <option value="all">All statuses</option>
            <option value="pending">Pending</option>
            <option value="redeemed">Redeemed</option>
          </select>
          <ChevronDown strokeWidth={1.5} className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[color:var(--st-muted)]" />
        </div>
        <div className="relative">
          <CalendarDays strokeWidth={1.5} className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[color:var(--st-muted)]" />
          <select
            value={range}
            onChange={(e) => setRange(e.target.value)}
            data-testid="redemptions-range"
            className={`${box} appearance-none pl-12 pr-10`}
          >
            <option value="all">Select date range</option>
            <option value="today">Today</option>
            <option value="week">Last 7 days</option>
            <option value="month">Last 30 days</option>
          </select>
          <ChevronDown strokeWidth={1.5} className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[color:var(--st-muted)]" />
        </div>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-[color:var(--st-border)] bg-[color:var(--st-card)] px-8 pt-12 pb-8 text-center" data-testid="redemptions-empty">
          <div className="relative mx-auto grid h-32 w-32 place-items-center rounded-full bg-[rgb(var(--st-gold-rgb)/0.1)]">
            <Gift strokeWidth={1.3} className="h-14 w-14 text-[color:var(--st-gold)]" />
            <Sparkles strokeWidth={1.2} className="absolute -left-7 top-2 h-4 w-4 text-[rgb(var(--st-gold-rgb)/0.6)]" />
            <Sparkles strokeWidth={1.2} className="absolute -right-7 top-6 h-4 w-4 text-[rgb(var(--st-gold-rgb)/0.6)]" />
          </div>
          <h2 className="font-serif-display text-4xl font-medium mt-8">No redemptions yet</h2>
          <p className="mt-3 text-lg text-[color:var(--st-soft)]">
            When members redeem rewards at {venue.name}, their activity will appear here.
          </p>
          <button
            type="button"
            onClick={() => goTab("loyalty")}
            data-testid="redemptions-manage-rewards"
            className="mt-8 rounded-xl border border-[color:var(--st-gold)] px-8 py-3.5 font-medium text-[color:var(--st-gold)] hover:bg-[rgb(var(--st-gold-rgb)/0.1)] transition-colors"
          >
            Manage rewards
          </button>
          <div className="mx-auto mt-8 max-w-xl border-t border-[color:var(--st-border)] pt-6 flex items-center justify-center gap-3 text-sm text-[color:var(--st-muted)]">
            <Info strokeWidth={1.4} className="h-5 w-5 shrink-0" />
            <span>
              Create rewards in <span className="text-[color:var(--st-gold)]">Loyalty</span> to give members something to redeem.
            </span>
          </div>
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-[color:var(--st-border)] bg-[color:var(--st-card)] p-10 text-center text-[color:var(--st-muted)]">
          No redemptions match your filters.
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((r) =>
            r.kind === "loyalty" ? (
              <LoyaltyRedemptionRow key={r.id} redemption={r} onToggled={onChanged} />
            ) : (
              <LoyaltyRedemptionRow key={r.id} redemption={r} onToggled={onChanged} kind="perk" />
            ),
          )}
        </div>
      )}
    </div>
  );
}

export default function StaffDashboard() {
  const [venues, setVenues] = useState([]);
  const [venuesLoaded, setVenuesLoaded] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [redemptions, setRedemptions] = useState([]);
  const [correspondence, setCorrespondence] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loyalty, setLoyalty] = useState(null);
  const [loyaltyRedemptions, setLoyaltyRedemptions] = useState([]);
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("staff-theme") === "light" ? "light" : "dark";
    } catch {
      return "dark";
    }
  });

  // Theme tokens live in index.css under html.staff-light; scope the class to the staff area only.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("staff-light", theme === "light");
    root.style.colorScheme = theme;
    try {
      localStorage.setItem("staff-theme", theme);
    } catch {
      /* ignore */
    }
    return () => {
      root.classList.remove("staff-light");
      root.style.colorScheme = "";
    };
  }, [theme]);
  const { tab: tabParam } = useParams();
  const tab = STAFF_TABS.includes(tabParam) ? tabParam : "overview";
  const mobileTabsRef = useRef(null);
  useEffect(() => {
    mobileTabsRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [tab]);
  const setTab = (next) => navigate(next === "overview" ? "/staff" : `/staff/${next}`);

  const loadVenues = useCallback(async () => {
    try {
      const { data } = await api.get("/staff/venues");
      setVenues(data);
      if (data.length > 0) {
        setSelectedId((prev) => prev || data[0].id);
      }
    } finally {
      setVenuesLoaded(true);
    }
  }, []);

  const loadData = useCallback(async (vid) => {
    if (!vid) return;
    const [a, r, c, b, l, lr] = await Promise.all([
      api.get(`/staff/venues/${vid}/analytics`),
      api.get(`/staff/venues/${vid}/redemptions`),
      api.get(`/staff/venues/${vid}/concierge`),
      api.get(`/staff/venues/${vid}/bookings`),
      api.get(`/staff/venues/${vid}/loyalty`),
      api.get(`/staff/venues/${vid}/loyalty/redemptions`),
    ]);
    setAnalytics(a.data);
    setRedemptions(r.data);
    setCorrespondence(c.data);
    setBookings(b.data);
    setLoyalty(l.data);
    setLoyaltyRedemptions(lr.data);
  }, []);

  useEffect(() => {
    loadVenues();
  }, [loadVenues]);

  useEffect(() => {
    loadData(selectedId);
  }, [selectedId, loadData]);

  const selectedVenue = useMemo(
    () => venues.find((v) => v.id === selectedId),
    [venues, selectedId],
  );

  // Live alerts: check for new reservations every 20s and say which restaurant received them.
  const seenBookings = useRef({ venue: null, ids: new Set() });
  const seenNotes = useRef({ venue: null, ids: new Set() });
  useEffect(() => {
    if (!selectedId) return undefined;
    let stop = false;
    const venueName = venues.find((v) => v.id === selectedId)?.name || "your restaurant";
    const check = async () => {
      try {
        const { data } = await api.get(`/staff/venues/${selectedId}/bookings`);
        if (stop) return;
        const seen = seenBookings.current;
        if (seen.venue !== selectedId) {
          seenBookings.current = { venue: selectedId, ids: new Set(data.map((b) => b.id)) };
          return;
        }
        const fresh = data.filter((b) => !seen.ids.has(b.id) && b.status === "pending");
        data.forEach((b) => seen.ids.add(b.id));
        setBookings(data);
        if (fresh.length) {
          fresh.slice(0, 3).forEach((b) =>
            toast.success(`New table booking at ${venueName}`, {
              description: `${b.member_name} · party of ${b.party_size} · ${b.date} at ${b.time}`,
              duration: 12000,
              action: { label: "View", onClick: () => setTab("bookings") },
            }),
          );
          if (fresh.length > 3) toast.info(`${fresh.length - 3} more new bookings at ${venueName}`);
        }
      } catch {
        /* a failed poll is retried on the next tick */
      }
      try {
        const { data } = await api.get(`/staff/venues/${selectedId}/concierge`);
        if (stop) return;
        const seen = seenNotes.current;
        if (seen.venue !== selectedId) {
          seenNotes.current = { venue: selectedId, ids: new Set(data.map((m) => m.id)) };
          return;
        }
        const fresh = data.filter((m) => !seen.ids.has(m.id) && m.status === "pending");
        data.forEach((m) => seen.ids.add(m.id));
        setCorrespondence(data);
        if (fresh.length) {
          fresh.slice(0, 3).forEach((m) =>
            toast.info(`New message at ${venueName}`, {
              description: `${m.member_name || "A member"}: ${String(m.message).slice(0, 90)}`,
              duration: 12000,
              action: { label: "View", onClick: () => setTab("correspondence") },
            }),
          );
          if (fresh.length > 3) toast.info(`${fresh.length - 3} more new messages at ${venueName}`);
        }
      } catch {
        /* retried on the next tick */
      }
    };
    check();
    const t = setInterval(check, 20000);
    return () => {
      stop = true;
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, venues]);

  const pendingCount = correspondence.filter((c) => c.status === "pending").length;
  const pendingBookings = bookings.filter((b) => b.status === "pending").length;
  const [bookingFilter, setBookingFilter] = useState("active");
  const shownBookings = bookings
    .filter(BOOKING_FILTERS.find((f) => f.k === bookingFilter).match)
    .sort((a, b) =>
      bookingFilter === "active"
        ? bookingStart(a).localeCompare(bookingStart(b)) // soonest table first
        : bookingStart(b).localeCompare(bookingStart(a)), // history: most recent first
    );

  const updateStatus = async (newStatus) => {
    if (!selectedId) return;
    try {
      await api.patch(`/staff/venues/${selectedId}/status`, { status: newStatus });
      toast.success(`Room set to ${newStatus}.`);
      await loadVenues();
      await loadData(selectedId);
    } catch {
      toast.error("Could not update status.");
    }
  };

  const patchQueue = async (partial) => {
    if (!selectedId || !selectedVenue) return;
    const body = {
      queue_length:
        partial.queue_length !== undefined ? partial.queue_length : selectedVenue.queue_length ?? 0,
      wait_minutes:
        partial.wait_minutes !== undefined ? partial.wait_minutes : selectedVenue.wait_minutes ?? null,
    };
    try {
      await api.patch(`/staff/venues/${selectedId}/queue`, body);
      await loadVenues();
    } catch {
      toast.error("Could not update the waitlist.");
    }
  };

  const updateQueue = (queueLength) => patchQueue({ queue_length: queueLength });
  const updateWaitMinutes = (minutes) => patchQueue({ wait_minutes: minutes });

  const updateAvailability = async (availability) => {
    if (!selectedId) return;
    try {
      await api.patch(`/staff/venues/${selectedId}/availability`, { availability });
      toast.success("Availability updated.");
      await loadVenues();
    } catch {
      toast.error("Could not update availability.");
    }
  };

  if (venuesLoaded && venues.length === 0) {
    return (
      <div className="mx-auto max-w-lg px-5 py-24 text-center" data-testid="staff-no-venue">
        <h1 className="text-3xl font-extrabold tracking-tight">No restaurant linked</h1>
        <p className="mt-3 text-[color:var(--st-muted)]">
          This staff account isn&apos;t connected to a restaurant, so there&apos;s no dashboard to show. Sign in with
          a restaurant&apos;s own login, or register a restaurant.
        </p>
        <button
          onClick={async () => {
            await logout();
            navigate("/restaurant-login", { replace: true });
          }}
          data-testid="staff-no-venue-signout"
          className="mt-8 rounded-full bg-[#F07F5E] px-7 py-3.5 text-[15px] font-semibold text-[#2A0F07] transition-colors hover:bg-[#F59273]"
        >
          Sign out
        </button>
      </div>
    );
  }

  if (!analytics || !selectedVenue) {
    return <div className="mx-auto max-w-4xl px-5 py-16 overline text-center">Loading dashboard…</div>;
  }

  return (
    <div data-testid="staff-dashboard" className="staff-scope">
      <div className="hidden sm:flex flex-col fixed left-0 top-0 h-screen w-[17rem] border-r border-[color:var(--st-border)] bg-[color:var(--st-side)] z-30 overflow-y-auto">
        <div className="flex justify-center py-8 border-b border-[color:var(--st-border)]">
          <BrandLockup />
        </div>
        <div className="flex flex-col gap-2 p-4" role="tablist">
          {NAV_ITEMS.map((t) => {
            const badge = t.k === "bookings" ? pendingBookings : t.k === "correspondence" ? pendingCount : 0;
            const Icon = t.icon;
            return (
              <button
                key={t.k}
                onClick={() => setTab(t.k)}
                role="tab"
                data-testid={`tab-${t.k}`}
                className={cn(
                  "flex items-center gap-4 rounded-xl px-5 py-3.5 text-[15px] font-medium text-left transition-colors duration-300",
                  tab === t.k
                    ? "bg-gradient-to-r from-[#CE6A4A] to-[#B5573A] text-[#0B0A0A]"
                    : "text-[color:var(--st-soft)] hover:bg-[rgb(var(--st-gold-rgb)/0.08)]",
                )}
              >
                <Icon strokeWidth={1.6} className="h-5 w-5 shrink-0" />
                <span className="flex-1">{t.l}</span>
                {badge > 0 && (
                  <span className="inline-flex items-center justify-center h-5 min-w-5 px-1.5 rounded-full text-[10px] font-semibold bg-[#CE6A4A] text-[#121110]">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mx-auto max-w-[90rem] px-5 sm:px-10 py-8 sm:py-14 sm:pl-[20.5rem]">
      <div className="flex items-start justify-between gap-x-6 gap-y-4 flex-wrap animate-fade-up">
        <div className="min-w-0 basis-full sm:basis-80 sm:flex-1">
          {(tab === "events" || tab === "profile" || tab === "correspondence" || tab === "redemptions" || tab === "bookings" || tab === "qr" || tab === "payouts") && (
            <div className="overline mb-3">
              {{ events: "Events", profile: "Venue profile", correspondence: "Correspondence", redemptions: "Redemptions", bookings: "Bookings", qr: "QR code", payouts: "Payouts" }[tab]}
            </div>
          )}
          <h1
            className={cn(
              "text-4xl sm:text-5xl tracking-tight",
              tab === "profile" || tab === "correspondence" || tab === "redemptions"
                ? "font-serif-display font-medium sm:text-6xl"
                : "font-extrabold",
            )}
          >
            {tab === "loyalty"
              ? "Loyalty"
              : tab === "events"
              ? "Create an event"
              : tab === "profile"
              ? selectedVenue.name
              : tab === "correspondence"
              ? "Member messages"
              : tab === "redemptions"
              ? "Redemptions"
              : tab === "qr"
              ? "Check-in QR code"
              : tab === "payouts"
              ? "Payout details"
              : `${greeting()}, ${selectedVenue.name}.`}
          </h1>
          <p className="mt-2 text-lg text-[color:var(--st-soft)]">
            {tab === "loyalty"
              ? "Manage points and guest rewards."
              : tab === "correspondence"
              ? "Questions and notes from your guests, all in one place."
              : tab === "redemptions"
              ? "Track rewards claimed by members at your venue."
              : tab === "bookings"
              ? "Manage your table reservations and settings."
              : tab === "qr"
              ? "Display this at your venue so members can check in."
              : tab === "payouts"
              ? "Where Table sends booking deposits collected for your restaurant."
              : tab === "profile"
              ? "Keep your venue details up to date. This information appears to members on Table."
              : tab === "events"
              ? "Share what\u2019s happening at your restaurant."
              : "Here\u2019s what\u2019s happening at your restaurant."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 sm:gap-4 w-full sm:w-auto lg:shrink-0">
          {tab === "profile" && (
            <PublishCard
              venue={selectedVenue}
              onSaved={() => {
                loadVenues();
                loadData(selectedId);
              }}
            />
          )}
          {venues.length > 1 && (
            <select
              value={selectedId || ""}
              onChange={(e) => setSelectedId(e.target.value)}
              data-testid="venue-select"
              aria-label="Managing venue"
              className="bg-[color:var(--st-inner)] border border-[color:var(--st-border)] rounded-xl py-3 px-4 text-base focus:border-[color:var(--st-gold)] outline-none text-[color:var(--st-text)]"
            >
              {venues.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
            aria-label={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}
            title={theme === "light" ? "Dark theme" : "Light theme"}
            data-testid="theme-toggle"
            className="grid h-11 w-11 sm:h-14 sm:w-14 place-items-center rounded-xl border border-[color:var(--st-border)] bg-[color:var(--st-card)] text-[color:var(--st-gold)] hover:border-[color:var(--st-gold)] transition-colors"
          >
            {theme === "light" ? <Moon strokeWidth={1.6} className="h-6 w-6" /> : <Sun strokeWidth={1.6} className="h-6 w-6" />}
          </button>
          <button
            onClick={async () => {
              await logout();
              navigate("/login", { replace: true });
            }}
            aria-label="Sign out"
            data-testid="staff-logout-button"
            className="hidden sm:grid h-14 w-14 place-items-center rounded-xl border border-[rgb(var(--st-gold-rgb)/0.6)] text-[color:var(--st-gold)] hover:bg-[rgb(var(--st-gold-rgb)/0.1)] transition-colors"
          >
            <LogOut strokeWidth={1.6} className="h-6 w-6" />
          </button>
        </div>
      </div>

      <div ref={mobileTabsRef} className="mt-6 flex sm:hidden items-center gap-1 border-b border-[color:var(--st-border)] overflow-x-auto" role="tablist">
        {NAV_ITEMS.map((t) => {
          const badge = t.k === "bookings" ? pendingBookings : t.k === "correspondence" ? pendingCount : 0;
          return (
            <button
              key={t.k}
              onClick={() => setTab(t.k)}
              role="tab"
              aria-selected={tab === t.k}
              data-testid={`tab-${t.k}-mobile`}
              className={cn(
                "px-5 py-3 overline transition-colors duration-300 border-b -mb-px whitespace-nowrap inline-flex items-center gap-2",
                tab === t.k
                  ? "text-[color:var(--st-gold)] border-[color:var(--st-gold)]"
                  : "text-[color:var(--st-muted)] border-transparent hover:text-[color:var(--st-text)]",
              )}
            >
              {t.l}
              {badge > 0 && (
                <span className="inline-flex items-center justify-center h-4 min-w-4 px-1 text-[9px] font-medium bg-[#CE6A4A] text-[#121110]">
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-10 sm:mt-14">
      {tab === "overview" && (
        <div className="space-y-6 animate-fade-up">
          <div className="relative overflow-hidden rounded-2xl border border-[color:var(--st-border)] bg-[#171614] text-[#F2EDE7] min-h-[15rem] [&_.overline]:text-[#D9D2C6]">
            {selectedVenue.image_url && (
              <img src={assetUrl(selectedVenue.image_url)} alt="" className="absolute inset-0 h-full w-full object-cover" />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/55 to-transparent" />
            <div className="relative z-10 p-4 pb-0 lg:p-0 lg:absolute lg:top-4 lg:right-4">
              <LastUpdated timestamp={selectedVenue.last_status_update} />
            </div>
            <div className="relative p-8 sm:p-10">
              <div className="overline">Staff dashboard</div>
              <h2 className="font-serif-display text-5xl sm:text-6xl mt-4 font-medium">{selectedVenue.name}</h2>
              <div className="mt-2 text-lg text-[#E4DED3]">
                {selectedVenue.type} · {selectedVenue.neighborhood}
              </div>
              <div className="mt-6 inline-flex items-center gap-2.5 rounded-xl bg-black/50 px-4 py-2.5 text-sm font-medium">
                <span className="h-2 w-2 rounded-full bg-[#4ADE80]" />
                Live floor
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Panel icon={ChartNoAxesColumn} title="Room energy">
              <StatusControl current={selectedVenue.status} onChange={updateStatus} />
            </Panel>
            <Panel icon={CalendarDays} title="Availability">
              <AvailabilityControl current={selectedVenue.availability} onChange={updateAvailability} />
            </Panel>
            <Panel icon={Users} title="Waitlist">
              <QueueControl current={selectedVenue.queue_length} onChange={updateQueue} />
            </Panel>
            <Panel icon={Clock} title="Estimated wait">
              <WaitMinutesControl current={selectedVenue.wait_minutes} onChange={updateWaitMinutes} />
            </Panel>
          </div>

          <div>
            <div className="overline mb-5">At a glance</div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
              <StatCard label="Check-ins · week" value={analytics.checkins_week} hint={`${analytics.checkins_total} total`} />
              <StatCard label="Points issued" value={analytics.points_issued.toLocaleString()} />
              <StatCard label="Points redeemed" value={analytics.points_redeemed.toLocaleString()} />
              <StatCard label="Room energy" value={selectedVenue.status} hint={`${selectedVenue.capacity_percent ?? 0}% capacity`} />
            </div>
          </div>

          <div>
            <div className="overline mb-6">What regulars return for</div>
            {analytics.top_offerings.length === 0 ? (
              <div className="text-[color:var(--st-muted)] font-light p-8 border border-[color:var(--st-border)] bg-[color:var(--st-inner)]">
                No returns recorded yet — check-in feedback will populate this.
              </div>
            ) : (
              <div className="space-y-3">
                {analytics.top_offerings.map((o, i) => (
                  <div
                    key={o.name}
                    className="flex items-baseline justify-between border border-[color:var(--st-border)] bg-[color:var(--st-inner)] px-6 py-5"
                  >
                    <div className="flex items-baseline gap-4">
                      <span className="font-serif text-[color:var(--st-gold)] tabular-nums w-8">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span className="font-serif-display text-xl">{o.name}</span>
                    </div>
                    <div className="overline">{o.return_count} returned</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "profile" && (
        <div className="mt-12 animate-fade-up">
          <VenueProfileForm
            key={selectedVenue.id}
            venue={selectedVenue}
            onSaved={() => {
              loadVenues();
              loadData(selectedId);
            }}
          />
          <MenuEditor
            key={`menu-${selectedVenue.id}`}
            venue={selectedVenue}
            onSaved={() => {
              loadVenues();
              loadData(selectedId);
            }}
          />
          <VenuePhotosPanel
            key={`photos-${selectedVenue.id}`}
            venue={selectedVenue}
            onSaved={() => {
              loadVenues();
              loadData(selectedId);
            }}
          />
        </div>
      )}

      {tab === "bookings" && (
        <div className="space-y-6 animate-fade-up" data-testid="staff-bookings-tab">
          <BookingDepositControl
            key={selectedVenue.id}
            venueId={selectedId}
            amount={selectedVenue.booking_deposit_amount}
            onSaved={() => loadVenues()}
          />
          <AutoConfirmControl
            key={`auto-${selectedVenue.id}`}
            venueId={selectedId}
            enabled={selectedVenue.auto_confirm}
            onSaved={() => loadVenues()}
          />
          <SlotSeatsControl
            key={`seats-${selectedVenue.id}`}
            venueId={selectedId}
            seats={selectedVenue.slot_seats}
            onSaved={() => loadVenues()}
          />
          {bookings.length === 0 ? (
            <div
              className="rounded-2xl border border-[color:var(--st-border)] bg-[color:var(--st-card)] px-8 py-16 text-center"
              data-testid="bookings-empty"
            >
              <div className="relative mx-auto grid h-36 w-36 place-items-center rounded-full bg-[rgb(var(--st-gold-rgb)/0.1)]">
                <CalendarClock strokeWidth={1.3} className="h-16 w-16 text-[color:var(--st-gold)]" />
                <Sparkles strokeWidth={1.4} className="absolute -left-8 top-1 h-4 w-4 text-[rgb(var(--st-gold-rgb)/0.7)]" />
                <Sparkles strokeWidth={1.4} className="absolute -right-8 top-8 h-5 w-5 text-[rgb(var(--st-gold-rgb)/0.7)]" />
                <Sparkles strokeWidth={1.4} className="absolute -right-5 bottom-3 h-3 w-3 text-[rgb(var(--st-gold-rgb)/0.6)]" />
              </div>
              <h2 className="font-serif-display text-4xl font-medium mt-8">No reservations yet</h2>
              <p className="mt-3 text-lg text-[color:var(--st-soft)]">Members will book from the venue page and appear here.</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2" data-testid="bookings-filter">
                {BOOKING_FILTERS.map((f) => {
                  const count = bookings.filter(f.match).length;
                  const on = bookingFilter === f.k;
                  return (
                    <button
                      key={f.k}
                      type="button"
                      onClick={() => setBookingFilter(f.k)}
                      data-testid={`bookings-filter-${f.k}`}
                      className={`rounded-full border px-4 py-2 text-xs font-semibold uppercase tracking-[0.15em] transition-colors ${
                        on
                          ? "border-[color:var(--st-gold)] bg-[rgb(var(--st-gold-rgb)/0.15)] text-[color:var(--st-gold)]"
                          : "border-[color:var(--st-border)] text-[color:var(--st-soft)] hover:text-[color:var(--st-text)]"
                      }`}
                    >
                      {f.l} · {count}
                    </button>
                  );
                })}
              </div>
              {shownBookings.length === 0 ? (
                <p className="py-10 text-center text-[color:var(--st-soft)]" data-testid="bookings-filter-empty">
                  Nothing here.
                </p>
              ) : (
                shownBookings.map((b) => <BookingRow key={b.id} booking={b} onAct={() => loadData(selectedId)} />)
              )}
            </div>
          )}
        </div>
      )}

      {tab === "correspondence" && (
        <div className="animate-fade-up">
          {correspondence.length === 0 ? (
            <div
              className="mx-auto max-w-2xl rounded-3xl border border-[color:var(--st-border)] bg-[color:var(--st-card)] px-8 pt-12 pb-8 text-center"
              data-testid="correspondence-empty"
            >
              <div className="relative mx-auto grid h-36 w-36 place-items-center rounded-full bg-[rgb(var(--st-gold-rgb)/0.1)]">
                <Mail strokeWidth={1.3} className="h-14 w-14 text-[color:var(--st-gold)]" />
                <MessageCircle strokeWidth={1.3} className="absolute -top-1 right-0 h-10 w-10 text-[color:var(--st-gold)] fill-[color:var(--st-card)]" />
                <Sparkles strokeWidth={1.2} className="absolute -left-6 top-6 h-4 w-4 text-[rgb(var(--st-gold-rgb)/0.6)]" />
                <Sparkles strokeWidth={1.2} className="absolute -right-6 bottom-4 h-4 w-4 text-[rgb(var(--st-gold-rgb)/0.6)]" />
              </div>
              <h2 className="font-serif-display text-4xl font-medium mt-8">Your inbox is quiet</h2>
              <p className="mt-3 text-lg text-[color:var(--st-soft)]">When members send a note, you&apos;ll find it here.</p>
              <button
                type="button"
                onClick={() => setTab("bookings")}
                data-testid="correspondence-view-bookings"
                className="mt-8 inline-flex items-center gap-3 rounded-xl border border-[color:var(--st-gold)] px-8 py-3.5 font-medium text-[color:var(--st-gold)] hover:bg-[rgb(var(--st-gold-rgb)/0.1)] transition-colors"
              >
                <CalendarDays strokeWidth={1.5} className="h-5 w-5" />
                View bookings
              </button>
              <div className="mt-8 border-t border-[color:var(--st-border)] pt-6 flex items-center justify-center gap-3 text-sm text-[color:var(--st-muted)]">
                <Info strokeWidth={1.4} className="h-5 w-5 shrink-0" />
                Tip: Check back after service to respond to guest requests.
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {correspondence.map((c) => (
                <CorrespondenceRow key={c.id} msg={c} onRespond={() => loadData(selectedId)} />
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "redemptions" && (
        <RedemptionsTab
          venue={selectedVenue}
          perkRedemptions={redemptions}
          loyaltyRedemptions={loyaltyRedemptions}
          onChanged={() => loadData(selectedId)}
          goTab={setTab}
        />
      )}

      {tab === "loyalty" && loyalty && (
        <div className="space-y-14 animate-fade-up">
          <LoyaltyConfigForm
            key={selectedVenue.id}
            venueId={selectedId}
            config={loyalty.config}
            stats={loyalty}
            onSaved={() => loadData(selectedId)}
          />
        </div>
      )}

      {tab === "events" && (
        <div className="animate-fade-up">
          <EventForm venueId={selectedId} onCreated={() => loadData(selectedId)} />
        </div>
      )}

      {tab === "payouts" && <PayoutDetailsForm key={selectedId} venueId={selectedId} />}

      {tab === "qr" && (
        <div className="animate-fade-up">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-start rounded-2xl border border-[color:var(--st-border)] bg-[color:var(--st-card)] p-8 sm:p-10">
            <div>
              <div className="overline mb-4">Present at the host stand</div>
              <h2 className="font-serif-display text-3xl leading-tight">
                One live QR — every arriving member.
              </h2>
              <p className="text-[color:var(--st-muted)] font-light mt-4 leading-relaxed">
                Keep this screen open at the entrance or reservation stand. When a member scans it in the Table app,
                they are checked into {selectedVenue.name} and awarded 100 Table Points. The code changes every minute,
                so a photo or screenshot of it stops working, and each member can check in once per day. Don&apos;t print
                it: show it on a tablet or screen.
              </p>
              <QrSlugEditor
                key={selectedVenue.id}
                venue={selectedVenue}
                onSaved={() => {
                  loadVenues();
                  loadData(selectedId);
                }}
              />
            </div>
            <div className="flex justify-center lg:justify-end">
              <LiveCheckinQr key={selectedVenue.id} venue={selectedVenue} />
            </div>
          </div>
        </div>
      )}
        </div>
      </div>
    </div>
  );
}
