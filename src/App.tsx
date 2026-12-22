import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import api, {
  Ride,
  Bid,
  User,
  AdminStats,
  AdminPassenger,
  DriverKYC,
  EmergencyRide,
  PLATFORM_COMMISSION_RATE,
  PLATFORM_COMMISSION_PERCENT,
  getAuthToken,
  setAuthToken,
  clearAuthToken,
  setUnauthorizedHandler,
  maskPhone,
} from "./services/api";
import { useRideWebSocket, useGlobalRidesWebSocket, WebSocketEvent } from "./services/websocket";
import { promptPwaInstall } from "./registerServiceWorker";
import HumSafarMap, { ExtraMapMarker } from "./components/HumSafarMap";
import {
  DEFAULT_DROPOFF_POINT,
  DEFAULT_PICKUP_POINT,
  PESHAWAR_PRESETS,
  GeoPoint,
  RouteResult,
  buildFallbackRoute,
  calculateDynamicFare,
  fetchRoadRoute,
  resolveKnownPoint,
  reverseGeocodePoint,
  searchPakistanLocations,
} from "./services/geo";

type IconName =
  | "home" | "rides" | "wallet" | "bell" | "user" | "pin" | "search"
  | "arrow" | "shield" | "phone" | "chat" | "star" | "car" | "bike" | "rickshaw" | "sedan" | "premium" | "clock"
  | "menu" | "chevron" | "close" | "plus" | "sos" | "sparkle" | "check"
  | "location" | "card" | "gift" | "calendar" | "users" | "chart" | "doc"
  | "settings" | "logout" | "more" | "bolt" | "box" | "moon" | "swap" | "attachment";

const paths: Record<IconName, React.ReactNode> = {
  home: <><path d="m3 11 9-8 9 8"/><path d="M5 10v10h14V10M9 20v-6h6v6"/></>,
  rides: <><path d="M5 17h14l-1.5-7a2 2 0 0 0-2-1.5h-7A2 2 0 0 0 6.5 10L5 17Z"/><path d="M7 17v3M17 17v3M7.5 13h9"/><circle cx="8" cy="17" r="1"/><circle cx="16" cy="17" r="1"/></>,
  wallet: <><path d="M3 6h16v13H3z"/><path d="M3 9h16M14 13h5v3h-5z"/></>,
  bell: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 8h18c0-1-3-1-3-8Z"/><path d="M10 21h4"/></>,
  user: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
  pin: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
  search: <><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>,
  arrow: <path d="m15 18-6-6 6-6"/>,
  shield: <><path d="M12 3 4.5 6v5c0 5 3 8.5 7.5 10 4.5-1.5 7.5-5 7.5-10V6L12 3Z"/><path d="m9 12 2 2 4-4"/></>,
  phone: <path d="M6 3h4l2 5-2.5 1.5a15 15 0 0 0 5 5L16 12l5 2v4c0 2-2 3-4 3C9 20 4 15 3 7c0-2 1-4 3-4Z"/>,
  chat: <><path d="M4 4h16v13H8l-4 4V4Z"/><path d="M8 9h8M8 13h5"/></>,
  star: <path d="m12 3 2.7 5.6 6.3.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.5l6.3-.9L12 3Z"/>,
  car: <><path d="m5 16 1.5-6h11l1.5 6"/><path d="M3 16h18v4h-3v-2H6v2H3v-4ZM8 13h8"/></>,
  bike: <><circle cx="5" cy="17" r="3"/><circle cx="19" cy="17" r="3"/><path d="m5 17 4-7h4l3 7M9 10l4 7M13 10l3-3h3M8 7h3"/></>,
  rickshaw: <><path d="M4 16V9h10l4 4v3M4 9l2-4h8v4"/><circle cx="7" cy="17" r="2.5"/><circle cx="17" cy="17" r="2.5"/><path d="M10 5v11M14 9h3"/></>,
  sedan: <><path d="M3 16h18l-2-5-4-3H9l-4 3-2 5Z"/><path d="m7 11 3-3M17 11l-3-3M3 16v3h3l1-2h10l1 2h3v-3"/><circle cx="7" cy="17" r="1"/><circle cx="17" cy="17" r="1"/></>,
  premium: <><path d="M2 16h20l-2-6-4-3H8l-4 3-2 6Z"/><path d="m6 10 3-3M18 10l-3-3M2 16v3h4l1-2h10l1 2h4v-3M9 12h6"/><path d="M12 3l1 2h-2l1-2Z"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  menu: <><path d="M4 7h16M4 12h16M4 17h16"/></>,
  chevron: <path d="m9 6 6 6-6 6"/>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  plus: <path d="M12 5v14M5 12h14"/>,
  sos: <><circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 17v.1"/></>,
  sparkle: <><path d="m12 3 1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5L12 3Z"/><path d="m19 15 .7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7L19 15Z"/></>,
  check: <path d="m5 12 4 4L19 6"/>,
  location: <><path d="M4 12h4l2-6 4 12 2-6h4"/><circle cx="12" cy="12" r="9"/></>,
  card: <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/></>,
  gift: <><path d="M4 10h16v11H4zM3 6h18v4H3zM12 6v15"/><path d="M12 6c-3 0-5-1-5-3 3-1 5 0 5 3Zm0 0c3 0 5-1 5-3-3-1-5 0-5 3Z"/></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18"/></>,
  users: <><circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2"/><path d="M3 20a6 6 0 0 1 12 0M14 15a5 5 0 0 1 7 5"/></>,
  chart: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></>,
  doc: <><path d="M5 3h10l4 4v14H5z"/><path d="M14 3v5h5M8 13h8M8 17h6"/></>,
  settings: <><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/></>,
  logout: <><path d="M10 4H4v16h6M14 8l4 4-4 4M8 12h10"/></>,
  more: <><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></>,
  bolt: <path d="m13 2-8 12h7l-1 8 8-13h-7l1-7Z"/>,
  box: <><path d="m4 7 8-4 8 4-8 4-8-4Z"/><path d="M4 7v10l8 4 8-4V7M12 11v10"/></>,
  moon: <path d="M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z"/>,
  swap: <><path d="m7 7 3-3 3 3M10 4v12"/><path d="m17 17-3 3-3-3M14 20V8"/></>,
  attachment: <path d="m20.5 11.5-8.2 8.2a6 6 0 0 1-8.5-8.5l8.8-8.8a4 4 0 0 1 5.7 5.7L9.5 17a2 2 0 0 1-2.8-2.8l8.2-8.2"/>,
};

function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

function Btn({
  children,
  variant = "primary",
  onClick,
  className = "",
  icon,
  disabled = false,
  style,
  id,
  "data-testid": testId,
  "aria-label": ariaLabel,
  title,
  type = "button",
}: {
  children?: React.ReactNode;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "dark";
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  className?: string;
  icon?: IconName;
  disabled?: boolean;
  style?: React.CSSProperties;
  id?: string;
  "data-testid"?: string;
  "aria-label"?: string;
  title?: string;
  type?: "button" | "submit" | "reset";
}) {
  return (
    <button
      id={id}
      data-testid={testId}
      aria-label={ariaLabel}
      title={title}
      type={type}
      disabled={disabled}
      style={style}
      className={`btn btn-${variant} ${className}`}
      onClick={onClick}
    >
      {icon && <Icon name={icon} size={19} />} {children}
    </button>
  );
}

function Input({
  placeholder,
  value,
  onChange,
  type = "text",
  inputMode,
  ariaLabel,
  onFocus,
  maxLength,
  required,
}: {
  placeholder: string;
  value?: string;
  onChange?: (v: string) => void;
  type?: string;
  inputMode?: "numeric";
  ariaLabel?: string;
  onFocus?: () => void;
  maxLength?: number;
  required?: boolean;
}) {
  return (
    <input
      aria-label={ariaLabel}
      className="input"
      inputMode={inputMode}
      maxLength={maxLength}
      type={type}
      required={required}
      placeholder={placeholder}
      value={value}
      onFocus={onFocus}
      onChange={(e) => onChange?.(e.target.value)}
    />
  );
}

function Logo({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  return (
    <div className={`logo ${light ? "logo-light" : ""}`}>
      <span className="logo-mark">
        <Icon name="location" size={compact ? 18 : 23} />
      </span>
      {!compact && <span>HumSafar</span>}
    </div>
  );
}

type MapProps = {
  driver?: boolean;
  active?: boolean;
  women?: boolean;
  label?: string;
  routeLabels?: boolean;
  pickupLabel?: string;
  dropoffLabel?: string;
  pickupPoint?: GeoPoint | null;
  dropoffPoint?: GeoPoint | null;
  routeInfo?: RouteResult | null;
  onMapClick?: (lat: number, lng: number) => void;
  extraMarkers?: ExtraMapMarker[];
};

function Map({
  driver = false,
  active = false,
  label,
  pickupLabel,
  dropoffLabel,
  pickupPoint,
  dropoffPoint,
  routeInfo,
  onMapClick,
  extraMarkers,
}: MapProps) {
  const resolvedPickup = useMemo(() => {
    if (pickupPoint !== undefined) return pickupPoint;
    if (pickupLabel) return resolveKnownPoint(pickupLabel, 0);
    return undefined;
  }, [pickupPoint, pickupLabel]);

  const resolvedDropoff = useMemo(() => {
    if (dropoffPoint !== undefined) return dropoffPoint;
    if (dropoffLabel) return resolveKnownPoint(dropoffLabel, 2);
    return undefined;
  }, [dropoffPoint, dropoffLabel]);

  return (
    <HumSafarMap
      pickup={resolvedPickup}
      dropoff={resolvedDropoff}
      route={routeInfo}
      animateDriver={active}
      driverMode={driver}
      label={label}
      onMapClick={onMapClick}
      extraMarkers={extraMarkers}
    />
  );
}

const passengerNav = [
  ["home", "Home"],
  ["rides", "Rides"],
  ["wallet", "Wallet"],
  ["bell", "Notifications"],
  ["user", "Profile"],
] as [IconName, string][];

const driverNav = [
  ["home", "Home"],
  ["rides", "Rides"],
  ["wallet", "Earnings"],
  ["bell", "Notifications"],
  ["user", "Profile"],
] as [IconName, string][];

function MobileNav({
  active,
  onSelect,
  driver = false,
}: {
  active: string;
  onSelect: (v: string) => void;
  driver?: boolean;
}) {
  const nav = driver ? driverNav : passengerNav;
  return (
    <div className="mobile-nav">
      {nav.map(([icon, label]) => (
        <Btn
          key={label}
          variant="ghost"
          className={active === label.toLowerCase() ? "nav-active" : ""}
          onClick={() => onSelect(label.toLowerCase())}
        >
          <Icon name={icon} />
          <span>{label}</span>
        </Btn>
      ))}
    </div>
  );
}

function StatusBar({ dark = false }: { dark?: boolean }) {
  return (
    <div className={`status-bar ${dark ? "status-dark" : ""}`}>
      <b>Peshawar</b>
      <span>● ● ◼</span>
    </div>
  );
}

function PageHeader({
  title,
  subtitle,
  back,
  action,
}: {
  title: string;
  subtitle?: string;
  back?: () => void;
  action?: React.ReactNode;
}) {
  return (
    <div className="page-header">
      {back && <Btn variant="ghost" className="icon-btn" onClick={back} icon="arrow" />}
      <div className="page-title">
        <b>{title}</b>
        {subtitle && <small>{subtitle}</small>}
      </div>
      {action || <span />}
    </div>
  );
}

function Chip({
  children,
  tone = "green",
}: {
  children: React.ReactNode;
  tone?: "green" | "amber" | "red" | "purple" | "gray";
}) {
  return <span className={`chip chip-${tone}`}>{children}</span>;
}

function BottomSheet({
  children,
  tall = false,
  className = "",
}: {
  children: React.ReactNode;
  tall?: boolean;
  className?: string;
}) {
  return (
    <div className={`bottom-sheet ${tall ? "sheet-tall" : ""} ${className}`}>
      <div className="handle" />
      {children}
    </div>
  );
}

function getInitials(name?: string | null): string {
  if (!name) return "HS";
  return (
    name
      .split(" ")
      .filter(Boolean)
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "HS"
  );
}

/**
 * Deduplicate driver bids by driver_id, keeping only the latest bid per driver.
 * Prevents duplicate cards caused by WebSocket reconnects, polling, or React StrictMode.
 */
function dedupeBidsByDriver(bids: Bid[]): Bid[] {
  const byDriver: Record<number, Bid> = {};
  for (const bid of bids) {
    const existing = byDriver[bid.driver_id];
    if (!existing) {
      byDriver[bid.driver_id] = bid;
      continue;
    }
    const existingTime = existing.created_at ? new Date(existing.created_at).getTime() : 0;
    const incomingTime = bid.created_at ? new Date(bid.created_at).getTime() : 0;
    if (incomingTime > existingTime || (incomingTime === existingTime && bid.id >= existing.id)) {
      byDriver[bid.driver_id] = bid;
    }
  }
  return Object.values(byDriver).sort((a, b) => {
    const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
    const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
    return tb - ta || b.id - a.id;
  });
}

function DriverPinInput({
  value,
  onChange,
  onComplete,
  error = false,
}: {
  value: string[];
  onChange: (pin: string[]) => void;
  onComplete?: (fullPin?: string) => void;
  error?: boolean;
}) {
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    const firstEmpty = value.findIndex((v) => !v);
    const targetIdx = firstEmpty === -1 ? 0 : firstEmpty;
    inputRefs.current[targetIdx]?.focus();
  }, []);

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      const newPin = [...value];
      if (newPin[index]) {
        newPin[index] = "";
        onChange(newPin);
      } else if (index > 0) {
        newPin[index - 1] = "";
        onChange(newPin);
        inputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < 3) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    } else if (e.key === "Enter") {
      if (value.every((d) => d.length === 1)) {
        onComplete?.(value.join(""));
      }
    }
  };

  const handleChange = (index: number, rawVal: string) => {
    const digits = rawVal.replace(/\D/g, "");
    if (!digits) {
      const newPin = [...value];
      newPin[index] = "";
      onChange(newPin);
      return;
    }

    if (digits.length > 1) {
      const newPin = [...value];
      const chars = digits.slice(0, 4).split("");
      for (let i = 0; i < 4; i++) {
        if (chars[i] !== undefined) newPin[i] = chars[i];
      }
      onChange(newPin);
      inputRefs.current[Math.min(chars.length, 3)]?.focus();
      if (newPin.every((d) => d.length === 1)) onComplete?.(newPin.join(""));
      return;
    }

    const newPin = [...value];
    newPin[index] = digits;
    onChange(newPin);
    if (index < 3) inputRefs.current[index + 1]?.focus();
    if (newPin.every((d) => d.length === 1)) onComplete?.(newPin.join(""));
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 4);
    if (!pasted) return;
    const newPin = ["", "", "", ""];
    for (let i = 0; i < pasted.length; i++) newPin[i] = pasted[i];
    onChange(newPin);
    inputRefs.current[Math.min(pasted.length, 3)]?.focus();
    if (newPin.every((d) => d.length === 1)) onComplete?.(newPin.join(""));
  };

  return (
    <div className={`driver-pin-boxes ${error ? "has-error" : ""}`}>
      {[0, 1, 2, 3].map((index) => (
        <input
          key={index}
          ref={(el) => {
            inputRefs.current[index] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={1}
          placeholder="•"
          value={value[index] || ""}
          aria-label={`PIN digit ${index + 1}`}
          className="input driver-pin-digit"
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onChange={(e) => handleChange(index, e.target.value)}
          onPaste={handlePaste}
        />
      ))}
    </div>
  );
}

function EmergencyActiveBanner({
  rideId,
  isDriver = false,
  onOpenModal,
}: {
  rideId?: number;
  isDriver?: boolean;
  onOpenModal?: () => void;
}) {
  return (
    <div className="emergency-active-banner" role="alert">
      <div className="emergency-banner-left">
        <span className="emergency-icon-box">
          <Icon name="sos" size={18} />
        </span>
        <div className="emergency-text">
          <b>EMERGENCY ACTIVE · RIDE #{rideId || "LIVE"}</b>
          <small>
            {isDriver
              ? "Emergency SOS broadcasted to Peshawar Safety Ops & Dispatch."
              : "Help requested. Peshawar GPS (34.0151° N, 71.5249° E) shared with KP Police 15."}
          </small>
        </div>
      </div>
      {onOpenModal && (
        <button
          type="button"
          className="emergency-badge"
          onClick={onOpenModal}
          title="View emergency responders"
        >
          VIEW SOS
        </button>
      )}
    </div>
  );
}

function EmergencySosModal({
  rideId,
  isOpen,
  isEmergencyActive,
  onClose,
  onTriggerSos,
}: {
  rideId?: number;
  isOpen: boolean;
  isEmergencyActive: boolean;
  onClose: () => void;
  onTriggerSos: () => Promise<void>;
}) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleTrigger = async () => {
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      await onTriggerSos();
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to trigger SOS alert");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="sos-modal-overlay" onClick={onClose}>
      <div className="sos-modal-card" onClick={(e) => e.stopPropagation()}>
        <span className="sos-modal-hero-icon">
          <Icon name="sos" size={32} />
        </span>
        <h3 className="sos-modal-title">Peshawar Emergency Assistance</h3>
        <p className="sos-modal-desc">
          {isEmergencyActive
            ? `Emergency alert is ACTIVE on Ride #${rideId || "LIVE"}. HumSafar Peshawar Safety Ops & KP Police 15 have your live coordinates.`
            : "If you feel unsafe in Peshawar, contact KP Police 15 / Rescue 1122 directly or trigger the live SOS distress beacon."}
        </p>

        {errorMsg && (
          <div className="chip chip-red" style={{ width: "100%", padding: "6px 10px" }}>
            {errorMsg}
          </div>
        )}

        <div className="sos-direct-dial-row">
          <a href="tel:15" className="sos-dial-btn police" title="Call KP Police 15">
            <Icon name="phone" size={16} /> Call Police (15)
          </a>
          <a href="tel:1122" className="sos-dial-btn rescue" title="Call Rescue 1122">
            <Icon name="phone" size={16} /> Rescue (1122)
          </a>
        </div>

        {!isEmergencyActive ? (
          <button
            type="button"
            className="sos-trigger-btn"
            disabled={isSubmitting}
            onClick={handleTrigger}
          >
            <Icon name="sos" size={19} />
            {isSubmitting ? "Broadcasting Emergency..." : "Trigger Emergency Alert"}
          </button>
        ) : (
          <div
            className="chip chip-red"
            style={{ width: "100%", height: "42px", display: "grid", placeItems: "center", fontWeight: 800 }}
          >
            ✓ LIVE SOS ACTIVE WITH PESHAWAR SAFETY OPS
          </div>
        )}

        <button type="button" className="sos-cancel-btn" onClick={onClose}>
          {isEmergencyActive ? "Close Modal" : "Cancel · I am Safe"}
        </button>
      </div>
    </div>
  );
}

function PassengerActiveTripCard({
  ride,
  onCancel,
  onChat,
  onSos,
  liveBids = [],
  onAcceptBid,
  isAcceptingBid = false,
  acceptError = null,
  onDismissError,
  vehicleName = "Mini Car",
  isEmergency = false,
}: {
  ride: Ride;
  onCancel: () => void;
  onChat?: () => void;
  onSos?: () => void;
  liveBids?: Bid[];
  onAcceptBid?: (bidId?: number) => void;
  isAcceptingBid?: boolean;
  acceptError?: string | null;
  onDismissError?: () => void;
  vehicleName?: string;
  isEmergency?: boolean;
}) {
  const isOngoing = ride.status === "ONGOING";
  const isAccepted = ride.status === "ACCEPTED";
  const isBidding = ride.status === "BIDDING";
  const isRequested = ride.status === "REQUESTED";
  const isParcel = ride.service_type === "parcel";

  const assignedDriverName = ride.driver?.name || "Assigned Driver";
  const assignedRating = ride.driver?.rating ? Number(ride.driver.rating).toFixed(2) : "4.90";
  const assignedVehicle = ride.driver?.vehicle_type || vehicleName;
  const assignedPlate = ride.driver?.plate_number || "P-1234";
  const assignedPhone = ride.driver?.phone_number || "";
  const driverInitials = getInitials(assignedDriverName);

  const pin = ride.pin_code || "7391";
  const pickup = ride.pickup_location || "Hayatabad Phase 3, Peshawar";
  const dropoff = ride.dropoff_location || "University Road, Peshawar";
  const fare = ride.final_fare || ride.initial_offer || 450;

  return (
    <div className="passenger-active-trip-content">
      {(ride.is_emergency || isEmergency) && (
        <EmergencyActiveBanner rideId={ride.id} onOpenModal={onSos} />
      )}

      {acceptError && (
        <div className="hs-inline-error-toast" role="alert">
          <span>{acceptError}</span>
          {onDismissError && (
            <button type="button" onClick={onDismissError} aria-label="Dismiss error">
              ✕
            </button>
          )}
        </div>
      )}

      <div className="active-sheet-header">
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          {isOngoing && <Chip tone="green">{isParcel ? "PARCEL IN TRANSIT" : "TRIP IN PROGRESS"}</Chip>}
          {isAccepted && <Chip tone="green">DRIVER EN ROUTE · ACCEPTED</Chip>}
          {isBidding && (
            <Chip tone="green">
              {liveBids.length > 0 ? `${liveBids.length} DRIVER BID(S) RECEIVED` : "DRIVER OFFERS READY"}
            </Chip>
          )}
          {isRequested && <Chip tone="amber">FINDING NEARBY DRIVERS</Chip>}
          {ride.women_safe_mode && (
            <span className="wsm-trip-tag">
              <Icon name="shield" size={11} /> WSM · Women Safe Mode
            </span>
          )}
          {isParcel && (
            <span className="parcel-trip-tag">
              <Icon name="box" size={11} /> Local Delivery / Parcel
            </span>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span className="ride-id-badge">RIDE #{ride.id}</span>
          {onSos && (
            <Btn
              variant="danger"
              style={{ height: 26, padding: "0 8px", fontSize: 10, borderRadius: 8 }}
              onClick={onSos}
            >
              SOS
            </Btn>
          )}
        </div>
      </div>

      {(isAccepted || isOngoing) && (
        <div className={`passenger-large-pin-card ${isOngoing ? "verified" : ""}`}>
          <div className="pin-card-header">
            <div className="pin-card-icon">
              <Icon name={isOngoing ? "check" : "shield"} size={22} />
            </div>
            <div className="pin-card-text">
              <span className="pin-title">
                Trip PIN: <strong>{pin}</strong>
              </span>
              <span className="pin-desc">
                {isOngoing
                  ? "✓ PIN verified with driver · Trip underway"
                  : "Share this PIN verbally with your driver when you board."}
              </span>
            </div>
          </div>
          <div className="pin-display-boxes" aria-label={`Ride verification PIN ${pin}`}>
            <span>{pin[0] || "7"}</span>
            <span>{pin[1] || "3"}</span>
            <span>{pin[2] || "9"}</span>
            <span>{pin[3] || "1"}</span>
          </div>
        </div>
      )}

      {(isAccepted || isOngoing) && (
        <div className="active-driver-card">
          <span className="avatar photo">{driverInitials}</span>
          <div className="driver-info-content">
            <b>
              {assignedDriverName} <Icon name="shield" size={14} />
            </b>
            <span>
              <Icon name="star" size={12} /> {assignedRating} · Verified Driver
            </span>
            <small>
              {assignedVehicle} · {assignedPlate}
            </small>
            {assignedPhone && (
              <small style={{ color: "#0f8a5f", fontWeight: 700 }}>
                Contact (Unlocked): {assignedPhone}
              </small>
            )}
          </div>
          <div className="driver-quick-actions" style={{ display: "flex", gap: 6, alignItems: "center" }}>
            {onChat && <Btn variant="secondary" className="circle-btn" icon="chat" onClick={onChat} />}
            {assignedPhone && (
              <a
                href={`tel:${assignedPhone}`}
                className="hs-call-pill"
                title={`Call ${assignedDriverName} (${assignedPhone})`}
              >
                <Icon name="phone" size={14} /> Call Driver
              </a>
            )}
          </div>
        </div>
      )}

      {isBidding && liveBids.length > 0 && (
        <div className="active-bids-preview">
          <div className="bids-preview-header">
            <small>INCOMING DRIVER OFFERS (CONTACT MASKED UNTIL ACCEPTED)</small>
          </div>
          {liveBids.slice(0, 3).map((bid) => {
            const bDriverName = bid.driver?.name || "Driver";
            const bInitials = getInitials(bDriverName);
            const bPlate = bid.driver?.plate_number || "P-1234";
            return (
              <div key={`driver-${bid.driver_id}`} className="quick-bid-item">
                <div className="quick-bid-driver">
                  <span className="avatar">{bInitials}</span>
                  <div>
                    <b>
                      {bDriverName} · ★ {bid.driver?.rating || "4.90"}
                    </b>
                    <small>
                      {bid.driver?.vehicle_type || "AC Sedan"} · {bPlate} · {maskPhone(bid.driver?.phone_number)}
                    </small>
                  </div>
                </div>
                <div className="quick-bid-action">
                  <b>PKR {bid.proposed_fare}</b>
                  <Btn
                    variant="primary"
                    className="btn-sm"
                    disabled={isAcceptingBid}
                    onClick={() => onAcceptBid?.(bid.id)}
                  >
                    {isAcceptingBid ? "Accepting..." : "Accept Bid"}
                  </Btn>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {isRequested && (
        <div className="active-searching-box">
          <span className="search-pulse-spinner">
            <Icon name={isParcel ? "box" : "car"} size={24} />
          </span>
          <div>
            <b>{isParcel ? "Finding Peshawar Courier Partner..." : "Finding your HumSafar in Peshawar..."}</b>
            <small>
              Broadcasting your PKR {ride.initial_offer} offer to nearby{" "}
              {ride.women_safe_mode ? "verified female drivers" : "verified drivers"}.
            </small>
          </div>
        </div>
      )}

      <div className="active-trip-meta-box">
        <div className="trip-route-row">
          <span className="dot pickup" />
          <span className="route-text">
            <b>From:</b> {pickup}
          </span>
        </div>
        <div className="trip-route-row">
          <span className="dot dropoff" />
          <span className="route-text">
            <b>To:</b> {dropoff}
          </span>
        </div>
        {isParcel && ride.parcel_details && (
          <div className="trip-route-row">
            <Icon name="box" size={13} />
            <span className="route-text">
              <b>Parcel:</b> {ride.parcel_details}
            </span>
          </div>
        )}
        <div className="trip-fare-row">
          <span>{isAccepted || isOngoing ? "Agreed Fare" : "Offered Fare"}</span>
          <b>
            PKR {fare} <em>(Cash)</em>
          </b>
        </div>
      </div>

      {onSos && (
        <div style={{ display: "flex", gap: 8 }}>
          <Btn variant="ghost" style={{ height: 38, fontSize: 12, padding: "0 10px" }} onClick={onSos} icon="shield">
            Peshawar Safety Center & Live Track
          </Btn>
        </div>
      )}

      <Btn variant="danger" className="cancel-active-ride-btn" onClick={onCancel} icon="close">
        {isParcel ? "Cancel Delivery" : "Cancel Ride"}
      </Btn>
    </div>
  );
}

type PassengerScreen =
  | "home" | "route" | "vehicle" | "fare" | "searching" | "offers" | "driverSelected"
  | "arriving" | "arrived" | "pin" | "active" | "chat" | "tripRating" | "completed"
  | "payment" | "rating" | "sosEmergency" | "rides" | "wallet" | "notifications"
  | "profile" | "safety" | "support" | "schedule";

type VehicleKey = "mini" | "bike" | "ev" | "ac" | "parcel";
type VehicleData = {
  key: VehicleKey;
  name: string;
  icon: IconName;
  capacity: string;
  eta: string;
  range: string;
  offer: string;
  description: string;
};

const vehicles: VehicleData[] = [
  { key: "mini", name: "Mini Car", icon: "car", capacity: "3 seats", eta: "3 min", range: "380–480", offer: "450", description: "Everyday value across Peshawar" },
  { key: "bike", name: "Bike", icon: "bike", capacity: "1 seat", eta: "2 min", range: "160–220", offer: "190", description: "Fastest on University Road traffic" },
  { key: "ev", name: "EV", icon: "bolt", capacity: "4 seats", eta: "6 min", range: "500–580", offer: "540", description: "Quiet, zero-emission city ride" },
  { key: "ac", name: "AC Car", icon: "sedan", capacity: "4 seats", eta: "5 min", range: "580–680", offer: "620", description: "Air-conditioned sedan comfort" },
  { key: "parcel", name: "Local Delivery / Parcel", icon: "box", capacity: "Quick-Commerce", eta: "4 min", range: "240–340", offer: "290", description: "Same-day Peshawar parcel & document drop" },
];

function PassengerApp({
  currentUser,
  activeRide,
  onRideUpdate,
  onLogout,
}: {
  currentUser: User;
  activeRide?: Ride | null;
  onRideUpdate?: (ride: Ride | null) => void;
  onLogout: () => void;
}) {
  const isFemalePassenger = (currentUser.gender || "").toLowerCase() === "female";
  const [screen, setScreen] = useState<PassengerScreen>("home");
  const [women, setWomen] = useState(isFemalePassenger);
  const [serviceMode, setServiceMode] = useState<"ride" | "parcel">("ride");
  const [selectedVehicle, setSelectedVehicle] = useState<VehicleKey>("mini");
  const [parcelDetails, setParcelDetails] = useState("Documents / Sealed Parcel");
  const [menuOpen, setMenuOpen] = useState(false);

  // Real OpenStreetMap / Nominatim geo points & OSRM route state
  const [pickupPoint, setPickupPoint] = useState<GeoPoint>(DEFAULT_PICKUP_POINT);
  const [dropoffPoint, setDropoffPoint] = useState<GeoPoint>(DEFAULT_DROPOFF_POINT);
  const [pickup, setPickup] = useState(DEFAULT_PICKUP_POINT.label);
  const [destination, setDestination] = useState(DEFAULT_DROPOFF_POINT.label);
  const [editingLocation, setEditingLocation] = useState<"pickup" | "destination">("destination");
  const [routeInfo, setRouteInfo] = useState<RouteResult>(() =>
    buildFallbackRoute(DEFAULT_PICKUP_POINT, DEFAULT_DROPOFF_POINT)
  );
  const [routeLoading, setRouteLoading] = useState(false);
  const [searchResults, setSearchResults] = useState<GeoPoint[]>([]);
  const [isSearchingLocations, setIsSearchingLocations] = useState(false);

  const [fare, setFare] = useState(() =>
    String(calculateDynamicFare(buildFallbackRoute(DEFAULT_PICKUP_POINT, DEFAULT_DROPOFF_POINT).distanceKm, "mini").suggestedOffer)
  );
  const [tripRating, setTripRating] = useState(5);
  const [compliments, setCompliments] = useState<string[]>(["Safe Driving"]);
  const [feedbackNote, setFeedbackNote] = useState("");
  const [chatMessage, setChatMessage] = useState("");
  const [sentMessages, setSentMessages] = useState<string[]>([]);
  const [myRides, setMyRides] = useState<Ride[]>([]);

  const vehicle = vehicles.find((item) => item.key === selectedVehicle) || vehicles[0];
  const dynamicFare = useMemo(
    () => calculateDynamicFare(routeInfo.distanceKm, selectedVehicle),
    [routeInfo.distanceKm, selectedVehicle]
  );
  const requestedFare = Number(fare || dynamicFare.suggestedOffer);

  // Live OSRM road route with graceful Haversine fallback whenever pickup/dropoff changes
  useEffect(() => {
    const controller = new AbortController();
    setRouteLoading(true);
    setRouteInfo(buildFallbackRoute(pickupPoint, dropoffPoint));
    fetchRoadRoute(pickupPoint, dropoffPoint, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setRouteInfo(res);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setRouteLoading(false);
      });
    return () => controller.abort();
  }, [pickupPoint.lat, pickupPoint.lng, dropoffPoint.lat, dropoffPoint.lng]);

  // Auto-sync suggested fare when route distance or vehicle changes
  useEffect(() => {
    setFare(String(dynamicFare.suggestedOffer));
  }, [dynamicFare.suggestedOffer]);

  // Debounced all-Pakistan Nominatim location search on the Route screen
  useEffect(() => {
    if (screen !== "route") {
      setSearchResults([]);
      return;
    }
    const activeQuery = (editingLocation === "pickup" ? pickup : destination).trim();
    const isExactPreset = PESHAWAR_PRESETS.some((p) => p.label.toLowerCase() === activeQuery.toLowerCase());
    if (activeQuery.length < 3 || isExactPreset) {
      setSearchResults([]);
      setIsSearchingLocations(false);
      return;
    }

    const controller = new AbortController();
    setIsSearchingLocations(true);
    const timer = window.setTimeout(() => {
      searchPakistanLocations(activeQuery, controller.signal)
        .then((results) => {
          if (!controller.signal.aborted) setSearchResults(results);
        })
        .finally(() => {
          if (!controller.signal.aborted) setIsSearchingLocations(false);
        });
    }, 420);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [screen, editingLocation, pickup, destination]);

  const applyGeoPoint = useCallback(
    (point: GeoPoint, target: "pickup" | "destination" = editingLocation) => {
      if (target === "pickup") {
        setPickupPoint(point);
        setPickup(point.label);
      } else {
        setDropoffPoint(point);
        setDestination(point.label);
      }
      setSearchResults([]);
    },
    [editingLocation]
  );

  const handleMapTapSelect = useCallback(
    async (lat: number, lng: number) => {
      const point = await reverseGeocodePoint(lat, lng);
      applyGeoPoint(point, editingLocation);
    },
    [applyGeoPoint, editingLocation]
  );

  const [currentRide, setCurrentRide] = useState<Ride | null>(activeRide || null);
  const [liveBids, setLiveBids] = useState<Bid[]>([]);
  const [selectedBidId, setSelectedBidId] = useState<number | null>(null);
  const [isSubmittingRide, setIsSubmittingRide] = useState(false);
  const [isAcceptingBid, setIsAcceptingBid] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [sosModalOpen, setSosModalOpen] = useState(false);
  const [isEmergencyActive, setIsEmergencyActive] = useState(false);

  const currentRideRef = useRef<Ride | null>(currentRide);
  currentRideRef.current = currentRide;

  const updateRideState = useCallback(
    (next: Ride | null) => {
      setCurrentRide(next);
      onRideUpdate?.(next);
    },
    [onRideUpdate]
  );

  useEffect(() => {
    setCurrentRide(activeRide ?? null);
  }, [activeRide]);

  useEffect(() => {
    setIsEmergencyActive(Boolean(currentRide?.is_emergency));
  }, [currentRide?.is_emergency]);

  useEffect(() => {
    const fetchInitial = async () => {
      try {
        const [active, history] = await Promise.all([
          api.getActiveRide(undefined, currentUser.id),
          api.getMyRides(),
        ]);
        setMyRides(history);
        if (active && ["REQUESTED", "BIDDING", "ACCEPTED", "ONGOING"].includes(active.status)) {
          updateRideState(active);
          if (active.is_emergency) setIsEmergencyActive(true);
        }
      } catch {
        // ignore
      }
    };
    fetchInitial();
  }, [currentUser.id]);

  const isRideActive = Boolean(
    currentRide && ["REQUESTED", "BIDDING", "ACCEPTED", "ONGOING"].includes(currentRide.status)
  );

  const handleSelectServiceMode = (mode: "ride" | "parcel") => {
    setServiceMode(mode);
    if (mode === "parcel") {
      setSelectedVehicle("parcel");
    } else if (selectedVehicle === "parcel") {
      setSelectedVehicle("mini");
    }
  };

  const handleSelectVehicle = (key: VehicleKey) => {
    setSelectedVehicle(key);
    setServiceMode(key === "parcel" ? "parcel" : "ride");
  };

  const handleCancelRide = async () => {
    if (currentRide?.id) {
      try {
        await api.cancelRide(currentRide.id);
      } catch (err) {
        console.error("Cancel ride error:", err);
      }
    }
    updateRideState(null);
    setLiveBids([]);
    setSelectedBidId(null);
    setIsEmergencyActive(false);
    setScreen("home");
  };

  const handleRequestRide = async () => {
    setIsSubmittingRide(true);
    setApiError(null);
    const offerNum = requestedFare > 0 ? requestedFare : Number(vehicle.offer);
    const isParcel = serviceMode === "parcel" || selectedVehicle === "parcel";
    try {
      const created = await api.createRide({
        passenger_id: currentUser.id,
        pickup_location: pickup,
        dropoff_location: destination,
        initial_offer: offerNum,
        women_safe_mode: isFemalePassenger && !isParcel ? Boolean(women) : false,
        service_type: isParcel ? "parcel" : "ride",
        parcel_details: isParcel ? parcelDetails.trim() || "Standard Peshawar Parcel" : null,
      });
      updateRideState(created);
      setIsEmergencyActive(Boolean(created.is_emergency));
      setScreen("searching");
    } catch (err: any) {
      console.error("Create ride error:", err);
      setApiError(err.message || "Failed to create request");
    } finally {
      setIsSubmittingRide(false);
    }
  };

  const handleTriggerSos = async () => {
    if (currentRide?.id) {
      const updated = await api.triggerSOS(currentRide.id);
      updateRideState(updated);
      setIsEmergencyActive(true);
    } else {
      setIsEmergencyActive(true);
    }
  };

  const uniqueLiveBids = useMemo(() => dedupeBidsByDriver(liveBids), [liveBids]);
  const activeBid = useMemo(
    () => uniqueLiveBids.find((b) => b.id === selectedBidId) || uniqueLiveBids[0] || null,
    [uniqueLiveBids, selectedBidId]
  );

  // Reset selectedBidId cleanly whenever ride changes
  useEffect(() => {
    setSelectedBidId(null);
    setApiError(null);
  }, [currentRide?.id]);

  const handleAcceptBid = async (bidIdOverride?: number) => {
    if (isAcceptingBid) return;
    const targetBidId = bidIdOverride ?? activeBid?.id;
    if (!targetBidId) {
      setApiError("No driver bid selected yet. Please wait for a driver offer.");
      return;
    }
    setIsAcceptingBid(true);
    setApiError(null);
    try {
      const accepted = await api.acceptBid(targetBidId);
      // Refetch full ride detail to guarantee unmasked driver contact & latest status
      const freshRide = await api.getRide(accepted.id).catch(() => accepted);
      updateRideState(freshRide);
      setScreen("driverSelected");
    } catch (err: any) {
      console.error("Accept bid error:", err);
      setApiError(err.message || "Failed to accept bid. Please try again.");
    } finally {
      setIsAcceptingBid(false);
    }
  };

  const { isConnected: isRideWsConnected } = useRideWebSocket(currentRide?.id, (event: WebSocketEvent) => {
    const latest = currentRideRef.current;
    if (event.event === "NEW_BID") {
      const newBid = event.bid;
      setLiveBids((prev) => {
        const filtered = prev.filter((b) => b.driver_id !== newBid.driver_id && b.id !== newBid.id);
        return dedupeBidsByDriver([newBid, ...filtered]);
      });
      setSelectedBidId((prev) => (prev === null ? newBid.id : prev));
      if (latest) updateRideState({ ...latest, status: "BIDDING" });
    }

    if (event.event === "BID_ACCEPTED" && latest) {
      const optimistic: Ride = {
        ...latest,
        status: "ACCEPTED",
        driver_id: event.driver_id,
        final_fare: event.fare || event.final_fare || latest.final_fare,
        driver: event.driver || latest.driver,
      };
      updateRideState(optimistic);
      if (screen === "offers" || screen === "searching" || screen === "home") {
        setScreen("driverSelected");
      }
      api
        .getRide(latest.id)
        .then((fresh) => updateRideState(fresh))
        .catch(() => {});
    }

    if ((event.event === "PIN_VERIFIED" || event.event === "RIDE_STARTED") && latest) {
      updateRideState({ ...latest, status: "ONGOING" });
      setScreen("active");
    }

    if (event.event === "RIDE_COMPLETED" && latest) {
      updateRideState({ ...latest, status: "COMPLETED" });
      setScreen("tripRating");
    }

    if (event.event === "EMERGENCY_TRIGGERED" && latest) {
      updateRideState({ ...latest, is_emergency: true });
      setIsEmergencyActive(true);
    }

    if (event.event === "EMERGENCY_RESOLVED" && latest) {
      updateRideState({ ...latest, is_emergency: false });
      setIsEmergencyActive(false);
    }
  });

  useEffect(() => {
    if (!currentRide?.id) return;
    api
      .getRideBids(currentRide.id)
      .then((bids) => {
        const deduped = dedupeBidsByDriver(bids);
        setLiveBids(deduped);
        if (deduped.length > 0 && selectedBidId === null) setSelectedBidId(deduped[0].id);
      })
      .catch(() => {});
  }, [currentRide?.id]);

  useEffect(() => {
    if (!currentRide?.id || isRideWsConnected) return;
    if (!["searching", "offers", "arriving", "arrived", "pin", "active"].includes(screen)) return;

    const interval = setInterval(async () => {
      try {
        const [bids, updated] = await Promise.all([
          api.getRideBids(currentRide.id),
          api.getRide(currentRide.id),
        ]);
        const deduped = dedupeBidsByDriver(bids);
        setLiveBids(deduped);
        if (deduped.length > 0 && selectedBidId === null) setSelectedBidId(deduped[0].id);
        updateRideState(updated);
        setIsEmergencyActive(Boolean(updated.is_emergency));
        if (screen === "pin" && updated.status === "ONGOING") setScreen("active");
        if (screen === "active" && updated.status === "COMPLETED") setScreen("tripRating");
      } catch {
        // ignore
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [screen, currentRide?.id, selectedBidId, isRideWsConnected, updateRideState]);

  useEffect(() => {
    if (screen !== "home") setMenuOpen(false);
  }, [screen]);

  const goNav = (v: string) => setScreen(v as PassengerScreen);
  const shell = (content: React.ReactNode, nav?: string, dark = false) => (
    <div className={`mobile-screen ${dark ? "screen-dark" : ""}`}>
      <StatusBar dark={dark} />
      {content}
      {nav && <MobileNav active={nav} onSelect={goNav} />}
      <EmergencySosModal
        rideId={currentRide?.id}
        isOpen={sosModalOpen}
        isEmergencyActive={Boolean(isEmergencyActive || currentRide?.is_emergency)}
        onClose={() => setSosModalOpen(false)}
        onTriggerSos={handleTriggerSos}
      />
    </div>
  );

  const menuDrawer = menuOpen && (
    <div className="drawer-overlay" onClick={() => setMenuOpen(false)}>
      <div className="passenger-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-safe-top">
          <Btn variant="ghost" className="icon-btn" onClick={() => setMenuOpen(false)} icon="close" />
        </div>
        <div className="drawer-profile">
          <span className="avatar large">{getInitials(currentUser.name)}</span>
          <div>
            <b>{currentUser.name}</b>
            <span>
              <Icon name="star" size={13} /> {currentUser.rating.toFixed(2)} passenger rating
            </span>
          </div>
        </div>
        <div className="drawer-city">
          <Icon name="pin" />
          <span>
            <small>CITY & SERVICE</small>
            <b>Peshawar, KP · {vehicle.name}</b>
          </span>
          <Icon name="chevron" size={16} />
        </div>
        <div className="drawer-links">
          <MenuRow icon="rides" title="Ride History" detail="Past Peshawar trips & deliveries" onClick={() => setScreen("rides")} />
          <MenuRow
            icon="box"
            title="Local Delivery / Parcel"
            detail="Quick-Commerce courier across Peshawar"
            onClick={() => {
              handleSelectServiceMode("parcel");
              setMenuOpen(false);
            }}
          />
          <MenuRow icon="bell" title="Notifications" detail="Offers and ride updates" onClick={() => setScreen("notifications")} />
          <MenuRow icon="shield" title="Safety Center" detail="KP Police 15, Rescue 1122 & WSM" onClick={() => setScreen("safety")} />
          <MenuRow icon="calendar" title="Schedule a Ride" detail="Plan Peshawar airport & campus trips" onClick={() => setScreen("schedule")} />
          <MenuRow icon="chat" title="Support" detail="24/7 Peshawar Help Center" onClick={() => setScreen("support")} />
        </div>
        <Btn variant="danger" onClick={onLogout} icon="logout">
          Sign Out
        </Btn>
        <small className="drawer-version">HumSafar Peshawar · Passenger v2.0</small>
      </div>
    </div>
  );

  if (screen === "home") {
    if (isRideActive && currentRide) {
      const ridePickupPt = resolveKnownPoint(currentRide.pickup_location, 0);
      const rideDropoffPt = resolveKnownPoint(currentRide.dropoff_location, 2);
      const isDriverMoving = currentRide.status === "ACCEPTED" || currentRide.status === "ONGOING";
      return shell(
        <>
          <div className="home-map home-map-full">
            <Map
              women={Boolean(currentRide.women_safe_mode)}
              active={isDriverMoving}
              pickupPoint={ridePickupPt}
              dropoffPoint={rideDropoffPt}
              routeInfo={routeInfo}
              label={
                currentRide.status === "ONGOING"
                  ? `In Progress · ${routeInfo.distanceKm.toFixed(1)} km · ~${routeInfo.durationMin} min`
                  : currentRide.status === "ACCEPTED"
                  ? `Driver En Route · ${routeInfo.distanceKm.toFixed(1)} km`
                  : `Finding Drivers · ${routeInfo.distanceKm.toFixed(1)} km`
              }
            />
            <div className="home-top-left">
              <Btn variant="secondary" className="icon-btn map-control" onClick={() => setMenuOpen(true)} icon="menu" />
            </div>
            <div className="home-brand">HumSafar · Peshawar</div>
            <Btn variant="danger" className="home-sos" onClick={() => setSosModalOpen(true)}>
              <Icon name="shield" size={16} /> SOS
            </Btn>
          </div>
          <BottomSheet className="passenger-active-trip-sheet">
            <PassengerActiveTripCard
              ride={currentRide}
              liveBids={uniqueLiveBids}
              onAcceptBid={handleAcceptBid}
              isAcceptingBid={isAcceptingBid}
              acceptError={apiError}
              onDismissError={() => setApiError(null)}
              onCancel={handleCancelRide}
              onChat={() => setScreen("chat")}
              onSos={() => setSosModalOpen(true)}
              vehicleName={vehicle.name}
              isEmergency={isEmergencyActive || Boolean(currentRide?.is_emergency)}
            />
          </BottomSheet>
          {menuDrawer}
        </>,
        "home"
      );
    }

    return shell(
      <>
        <div className="home-map home-map-full">
          <Map
            women={women}
            pickupPoint={pickupPoint}
            dropoffPoint={dropoffPoint}
            routeInfo={routeInfo}
            label={
              routeLoading
                ? "Calculating road route..."
                : `${routeInfo.distanceKm.toFixed(1)} km · ~${routeInfo.durationMin} min${routeInfo.isFallback ? " (Est.)" : ""}`
            }
          />
          <div className="home-top-left">
            <Btn variant="secondary" className="icon-btn map-control" onClick={() => setMenuOpen(true)} icon="menu" />
          </div>
          <div className="home-brand">HumSafar · Peshawar</div>
          <Btn variant="danger" className="home-sos" onClick={() => setSosModalOpen(true)}>
            <Icon name="shield" size={16} /> SOS
          </Btn>
        </div>
        <BottomSheet className="home-offer-sheet pb-24">
          {/* Quick-Commerce Mode Switcher: Passenger Ride vs Local Delivery / Parcel */}
          <div className="service-mode-switch" role="tablist" aria-label="Service Mode">
            <button
              type="button"
              role="tab"
              aria-selected={serviceMode === "ride"}
              className={`service-mode-btn ${serviceMode === "ride" ? "active" : ""}`}
              onClick={() => handleSelectServiceMode("ride")}
            >
              <Icon name="car" size={15} /> Passenger Ride
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={serviceMode === "parcel"}
              className={`service-mode-btn ${serviceMode === "parcel" ? "active" : ""}`}
              onClick={() => handleSelectServiceMode("parcel")}
            >
              <Icon name="box" size={15} /> Local Delivery / Parcel
            </button>
          </div>

          <Btn variant="ghost" className="home-route-card" onClick={() => setScreen("route")}>
            <span className="home-route-dots">
              <i />
              <i />
            </span>
            <span className="home-route-copy">
              <span>
                <b>
                  <em>Pickup:</em> {pickup}
                </b>
              </span>
              <span>
                <b>
                  <em>{serviceMode === "parcel" ? "Drop-off:" : "Destination:"}</em> {destination}
                </b>
              </span>
            </span>
            <span className="home-swap">
              <Icon name="swap" size={19} />
            </span>
          </Btn>

          <div className="hs-route-metrics-strip">
            <span>
              Live Route: {routeInfo.distanceKm.toFixed(1)} km · ~{routeInfo.durationMin} min
            </span>
            <small>{routeInfo.isFallback ? "Straight-line fallback" : "OSRM Road Route"}</small>
          </div>

          {serviceMode === "parcel" ? (
            <div className="parcel-details-box">
              <label>Quick-Commerce Parcel Details (Peshawar Same-Day)</label>
              <Input
                ariaLabel="Parcel description"
                placeholder="e.g., University documents, pharmacy order, food box..."
                value={parcelDetails}
                onChange={setParcelDetails}
              />
            </div>
          ) : isFemalePassenger ? (
            <div
              className={`women-card ${women ? "enabled" : ""}`}
              onClick={() => setWomen(!women)}
              role="switch"
              aria-checked={women}
              style={{ cursor: "pointer" }}
              title="Toggle Women Safe Mode"
            >
              <span className="women-icon">
                <Icon name="shield" />
              </span>
              <div>
                <b>Women Safe Mode (WSM)</b>
                <small>Match strictly with verified female drivers in Peshawar</small>
              </div>
              <Btn
                variant="ghost"
                className={`toggle ${women ? "on" : ""}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setWomen(!women);
                }}
                aria-label="Toggle Women Safe Mode"
              >
                <i />
              </Btn>
            </div>
          ) : (
            <div
              className="women-card"
              aria-disabled="true"
              style={{ opacity: 0.72, cursor: "not-allowed", background: "#f1f5f9", borderColor: "#cbd5e1" }}
              title="Available for female passengers only"
            >
              <span className="women-icon" style={{ background: "#94a3b8" }}>
                <Icon name="shield" />
              </span>
              <div>
                <b style={{ color: "#475569" }}>Women Safe Mode (Locked)</b>
                <small style={{ color: "#64748b" }}>Available for female passengers only</small>
              </div>
              <Chip tone="gray">FEMALE ONLY</Chip>
            </div>
          )}

          <div className="home-section-label">
            <b>Choose a service</b>
            <small>Dynamic Fare · {routeInfo.distanceKm.toFixed(1)} km</small>
          </div>
          <div className="vehicle-scroller offer-vehicles" aria-label="Choose a service">
            {vehicles.map((item) => {
              const est = calculateDynamicFare(routeInfo.distanceKm, item.key);
              return (
                <Btn
                  key={item.key}
                  variant="ghost"
                  className={`vehicle-tab ${selectedVehicle === item.key ? "selected" : ""}`}
                  onClick={() => handleSelectVehicle(item.key)}
                >
                  <span className={`vehicle-tab-icon vehicle-${item.key === "parcel" ? "courier" : item.key}`}>
                    <Icon name={item.icon} size={24} />
                  </span>
                  <b>{item.name}</b>
                  <small>{item.capacity}</small>
                  <strong>PKR {est.suggestedOffer}</strong>
                </Btn>
              );
            })}
          </div>

          <div className="home-fare-box">
            <small>{serviceMode === "parcel" ? "ENTER DELIVERY OFFER" : "ENTER YOUR OFFER"}</small>
            <div>
              <Btn
                variant="secondary"
                className="fare-step"
                onClick={() => setFare(String(Math.max(100, requestedFare - 10)))}
              >
                −
              </Btn>
              <b>PKR {fare || dynamicFare.suggestedOffer}</b>
              <Btn variant="secondary" className="fare-step" onClick={() => setFare(String(requestedFare + 10))}>
                +
              </Btn>
            </div>
            <Chip>
              Suggested: PKR {dynamicFare.minFare} - {dynamicFare.maxFare} ({routeInfo.distanceKm.toFixed(1)} km)
            </Chip>
          </div>

          {apiError && (
            <div className="chip chip-red" style={{ width: "100%", height: "auto", padding: "6px 10px", marginBottom: 8 }}>
              {apiError}
            </div>
          )}

          <Btn variant="ghost" className="home-payment" onClick={() => setScreen("wallet")}>
            <span>
              <Icon name="wallet" />
              <b>Cash</b>
            </span>
            <span>
              Change <Icon name="chevron" size={16} />
            </span>
          </Btn>
        </BottomSheet>
        <div className="passenger-docked-cta">
          <Btn
            className="send-offer"
            disabled={isSubmittingRide}
            onClick={handleRequestRide}
            id="passenger-request-ride-btn"
            data-testid="request-ride-btn"
          >
            {isSubmittingRide ? (
              "Broadcasting Request..."
            ) : (
              <>
                <Icon name={serviceMode === "parcel" ? "box" : "sparkle"} size={18} />
                <span>
                  {serviceMode === "parcel"
                    ? `Send Parcel · PKR ${fare || dynamicFare.suggestedOffer}`
                    : `Find Driver · Request HumSafar (PKR ${fare || dynamicFare.suggestedOffer})`}
                </span>
              </>
            )}
          </Btn>
        </div>
        {menuDrawer}
      </>,
      "home"
    );
  }

  if (screen === "route") {
    return shell(
      <>
        <div className="map-short route-map-select">
          <Map
            women={women}
            pickupPoint={pickupPoint}
            dropoffPoint={dropoffPoint}
            routeInfo={routeInfo}
            onMapClick={handleMapTapSelect}
            label={`${routeInfo.distanceKm.toFixed(1)} km · ~${routeInfo.durationMin} min`}
          />
          <PageHeader title="Search Pakistan Locations" back={() => setScreen("home")} />
          <div className="map-select-note">
            <Icon name="pin" size={16} /> Tap map or search anywhere in Pakistan ({editingLocation})
          </div>
        </div>
        <BottomSheet tall>
          <div className="route-entry editable">
            <span className="route-entry-icon">
              <i />
              <i />
            </span>
            <div>
              <label className={editingLocation === "pickup" ? "location-active" : ""}>
                <small>PICKUP · PAKISTAN SEARCH</small>
                <Input
                  ariaLabel="Pickup location"
                  placeholder="Search pickup anywhere in Pakistan..."
                  value={pickup}
                  onFocus={() => setEditingLocation("pickup")}
                  onChange={setPickup}
                />
              </label>
              <label className={editingLocation === "destination" ? "location-active" : ""}>
                <small>DESTINATION · PAKISTAN SEARCH</small>
                <Input
                  ariaLabel="Destination"
                  placeholder="Search destination anywhere in Pakistan..."
                  value={destination}
                  onFocus={() => setEditingLocation("destination")}
                  onChange={setDestination}
                />
              </label>
            </div>
            <Btn
              variant="ghost"
              className="icon-btn swap-btn"
              onClick={() => {
                const nextLabel = pickup;
                const nextPt = pickupPoint;
                setPickup(destination);
                setPickupPoint(dropoffPoint);
                setDestination(nextLabel);
                setDropoffPoint(nextPt);
              }}
              icon="swap"
            />
          </div>

          {(isSearchingLocations || searchResults.length > 0) && (
            <div className="hs-search-results-box">
              <div className="hs-search-results-header">
                <span>OPENSTREETMAP PAKISTAN SEARCH (countrycodes=pk)</span>
                <span>{isSearchingLocations ? "Searching..." : `${searchResults.length} found`}</span>
              </div>
              {searchResults.map((res, idx) => (
                <MenuRow
                  key={`${res.lat}-${res.lng}-${idx}`}
                  icon="search"
                  title={res.label}
                  detail={res.subtitle || `${res.lat.toFixed(4)}, ${res.lng.toFixed(4)}`}
                  onClick={() => applyGeoPoint(res, editingLocation)}
                />
              ))}
            </div>
          )}

          <div className="location-section-label">QUICK PESHAWAR PRESETS (1-TAP DEMO)</div>
          <div className="location-results">
            {PESHAWAR_PRESETS.map((place) => (
              <MenuRow
                key={place.label}
                icon="pin"
                title={place.label.split(",")[0]}
                detail={place.subtitle || "Peshawar, KP"}
                onClick={() => applyGeoPoint(place, editingLocation)}
              />
            ))}
          </div>

          <div className="trip-meta">
            <span>
              <Icon name="clock" size={16} /> ~{routeInfo.durationMin} min
            </span>
            <span>
              <Icon name="location" size={16} /> {routeInfo.distanceKm.toFixed(1)} km
            </span>
            <span>
              <Icon name={vehicle.icon} size={16} /> PKR {dynamicFare.rangeLabel}
            </span>
          </div>
          <Btn onClick={() => setScreen("fare")}>
            Confirm Route ({routeInfo.distanceKm.toFixed(1)} km) · {vehicle.name}
          </Btn>
        </BottomSheet>
      </>
    );
  }

  if (screen === "fare") {
    const isParcel = serviceMode === "parcel" || selectedVehicle === "parcel";
    return shell(
      <>
        <div className="map-short">
          <Map
            women={women}
            pickupPoint={pickupPoint}
            dropoffPoint={dropoffPoint}
            routeInfo={routeInfo}
            label={`${routeInfo.distanceKm.toFixed(1)} km · ~${routeInfo.durationMin} min`}
          />
          <PageHeader title="Set your fare" back={() => setScreen("route")} />
        </div>
        <BottomSheet tall>
          <div className="route-summary">
            <div className="route-dots">
              <i />
              <i />
            </div>
            <div>
              <span>
                <small>PICKUP</small>
                <b>{pickup}</b>
              </span>
              <span>
                <small>DROP-OFF</small>
                <b>{destination}</b>
              </span>
            </div>
          </div>
          <div className="trip-meta">
            <span>
              <Icon name="clock" size={16} /> ~{routeInfo.durationMin} min
            </span>
            <span>
              <Icon name="location" size={16} /> {routeInfo.distanceKm.toFixed(1)} km
            </span>
            <span>
              <Icon name={vehicle.icon} size={17} /> {vehicle.name}
            </span>
          </div>
          <div className="fare-card">
            <div>
              <Chip>
                <Icon name="sparkle" size={13} /> DYNAMIC FARE
              </Chip>
              <b>Suggested PKR {dynamicFare.rangeLabel}</b>
              <small>
                {vehicle.name} · {routeInfo.distanceKm.toFixed(1)} km · ~{routeInfo.durationMin} min
                {routeInfo.isFallback ? " (Est.)" : ""}
              </small>
            </div>
            <label className="fare-input">
              <small>YOUR FARE · PKR</small>
              <Input
                ariaLabel="Proposed fare in PKR"
                inputMode="numeric"
                placeholder={String(dynamicFare.suggestedOffer)}
                value={fare}
                onChange={(v) => setFare(v.replace(/\D/g, ""))}
              />
            </label>
          </div>
          {!isParcel && isFemalePassenger && (
            <div
              className={`women-card ${women ? "enabled" : ""}`}
              onClick={() => setWomen(!women)}
              role="switch"
              aria-checked={women}
              style={{ cursor: "pointer", margin: "10px 0" }}
            >
              <span className="women-icon">
                <Icon name="shield" />
              </span>
              <div>
                <b>Women Safe Mode (WSM)</b>
                <small>Strictly verified female drivers only</small>
              </div>
              <Btn
                variant="ghost"
                className={`toggle ${women ? "on" : ""}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setWomen(!women);
                }}
              >
                <i />
              </Btn>
            </div>
          )}
          {!isParcel && !isFemalePassenger && (
            <div
              className="women-card"
              aria-disabled="true"
              style={{ margin: "10px 0", opacity: 0.72, cursor: "not-allowed", background: "#f1f5f9", borderColor: "#cbd5e1" }}
            >
              <span className="women-icon" style={{ background: "#94a3b8" }}>
                <Icon name="shield" />
              </span>
              <div>
                <b style={{ color: "#475569" }}>Women Safe Mode (Locked)</b>
                <small style={{ color: "#64748b" }}>Available for female passengers only</small>
              </div>
              <Chip tone="gray">FEMALE ONLY</Chip>
            </div>
          )}
          <Btn disabled={isSubmittingRide} onClick={handleRequestRide}>
            {isSubmittingRide
              ? "Requesting..."
              : isParcel
              ? `Request Local Delivery · PKR ${fare || dynamicFare.suggestedOffer}`
              : `Request Ride · PKR ${fare || dynamicFare.suggestedOffer}`}
          </Btn>
        </BottomSheet>
      </>
    );
  }

  if (screen === "searching") {
    return shell(
      <>
        <div className="search-map">
          <Map
            women={women}
            pickupPoint={pickupPoint}
            dropoffPoint={dropoffPoint}
            routeInfo={routeInfo}
            label={`Searching · ${routeInfo.distanceKm.toFixed(1)} km`}
          />
          <div className="search-radius">
            <i />
            <i />
            <i />
          </div>
          <PageHeader title="Finding your HumSafar" back={() => setScreen("home")} />
        </div>
        <BottomSheet>
          {(isEmergencyActive || currentRide?.is_emergency) && (
            <EmergencyActiveBanner rideId={currentRide?.id} onOpenModal={() => setSosModalOpen(true)} />
          )}
          <div className="searching-passenger">
            <span className="search-spinner">
              <Icon name={vehicle.icon} size={30} />
            </span>
            <div>
              <b>Searching for nearby {vehicle.name} partners in Peshawar</b>
              <small>
                {currentRide
                  ? `Live Request #${currentRide.id} · PKR ${currentRide.initial_offer} offer sent`
                  : `Your PKR ${fare || vehicle.offer} offer has been sent`}
              </small>
            </div>
          </div>
          {uniqueLiveBids.length > 0 && (
            <div className="bids-arrived-alert">
              <b>{uniqueLiveBids.length} Driver Bid(s) Received!</b>
              <small>
                Latest: PKR {uniqueLiveBids[0].proposed_fare} from {uniqueLiveBids[0].driver?.name || "Verified Driver"}
              </small>
            </div>
          )}
          {currentRide?.women_safe_mode && (
            <div className="women-match-banner">
              <Icon name="shield" />
              <span>
                <b>Women Safe Mode Active</b>
                <small>Visible strictly to verified female drivers in Peshawar.</small>
              </span>
            </div>
          )}
          <Btn onClick={() => setScreen("offers")}>
            {uniqueLiveBids.length > 0 ? `View ${uniqueLiveBids.length} driver bid(s)` : "View driver bids"}
          </Btn>
          <Btn variant="danger" className="cancel-active-ride-btn" onClick={handleCancelRide} icon="close">
            Cancel Search
          </Btn>
        </BottomSheet>
      </>
    );
  }

  if (screen === "offers") {
    return shell(
      <>
        <div className="map-short offers-map">
          <Map
            pickupPoint={pickupPoint}
            dropoffPoint={dropoffPoint}
            routeInfo={routeInfo}
            label={uniqueLiveBids.length > 0 ? `${uniqueLiveBids.length} live bid(s)` : "Waiting for bids"}
          />
        </div>
        <BottomSheet tall>
          {(isEmergencyActive || currentRide?.is_emergency) && (
            <EmergencyActiveBanner rideId={currentRide?.id} onOpenModal={() => setSosModalOpen(true)} />
          )}
          {apiError && (
            <div className="hs-inline-error-toast" role="alert">
              <span>{apiError}</span>
              <button type="button" onClick={() => setApiError(null)} aria-label="Dismiss error">
                ✕
              </button>
            </div>
          )}
          <div className="sheet-heading">
            <div>
              <small>COMPARE DRIVER BIDS (PHONES MASKED)</small>
              <b>Choose your HumSafar</b>
            </div>
            <Chip>{uniqueLiveBids.length} live bid(s)</Chip>
          </div>
          <div className="offer-list">
            {uniqueLiveBids.length > 0 ? (
              uniqueLiveBids.map((bid) => {
                const isSelected = activeBid?.id === bid.id;
                const dName = bid.driver?.name || "Verified Driver";
                const dRating = bid.driver?.rating ? Number(bid.driver.rating).toFixed(2) : "4.90";
                const isCounter = currentRide ? bid.proposed_fare !== currentRide.initial_offer : false;
                return (
                  <DriverOffer
                    key={`driver-${bid.driver_id}`}
                    initials={getInitials(dName)}
                    name={dName}
                    rating={dRating}
                    vehicleIcon={vehicle.icon}
                    vehicleType={bid.driver?.vehicle_type || vehicle.name}
                    plate={bid.driver?.plate_number || "P-1234"}
                    maskedPhone={maskPhone(bid.driver?.phone_number)}
                    eta="3 min"
                    fare={String(bid.proposed_fare)}
                    counter={isCounter}
                    female={bid.driver?.gender === "female"}
                    recommended={Boolean(currentRide?.women_safe_mode && bid.driver?.gender === "female")}
                    selected={isSelected}
                    onClick={() => {
                      setSelectedBidId(bid.id);
                      setApiError(null);
                    }}
                  />
                );
              })
            ) : (
              <div className="no-bids-hint">
                <Icon name="clock" size={24} />
                <b>Waiting for live driver bids...</b>
                <p>
                  Sign in as a verified Peshawar driver in another window to bid on Request #{currentRide?.id || "—"}.
                </p>
              </div>
            )}
          </div>
          {activeBid && (
            <Btn
              disabled={isAcceptingBid}
              onClick={() => handleAcceptBid(activeBid.id)}
              data-testid="passenger-accept-bid-btn"
            >
              {isAcceptingBid
                ? "Accepting Bid..."
                : `Accept Bid · PKR ${activeBid.proposed_fare}`}
            </Btn>
          )}
          <Btn variant="danger" className="cancel-active-ride-btn" onClick={handleCancelRide} icon="close">
            Cancel Request
          </Btn>
        </BottomSheet>
      </>
    );
  }

  if (screen === "driverSelected" || screen === "arriving" || screen === "arrived") {
    const pin = currentRide?.pin_code || "7391";
    const assignedName = currentRide?.driver?.name || "Khan Driver";
    const assignedPlate = currentRide?.driver?.plate_number || "P-1234";
    const assignedVehicle = currentRide?.driver?.vehicle_type || vehicle.name;
    const assignedPhone = currentRide?.driver?.phone_number || "03007654321";

    return shell(
      <>
        <div className="ride-map selected-map">
          <Map
            active
            women={Boolean(currentRide?.women_safe_mode)}
            pickupPoint={pickupPoint}
            dropoffPoint={dropoffPoint}
            routeInfo={routeInfo}
            label={screen === "arrived" ? "Driver arrived" : `Driver en route · ~${routeInfo.durationMin} min`}
          />
          <div className="ride-top">
            <Btn variant="secondary" className="icon-btn" icon="arrow" onClick={() => setScreen("home")} />
            <Chip tone="green">BID ACCEPTED</Chip>
            <Btn variant="danger" className="sos-btn" onClick={() => setSosModalOpen(true)}>
              SOS
            </Btn>
          </div>
        </div>
        <BottomSheet>
          {(isEmergencyActive || currentRide?.is_emergency) && (
            <EmergencyActiveBanner rideId={currentRide?.id} onOpenModal={() => setSosModalOpen(true)} />
          )}
          <div className="selected-success">
            <span>
              <Icon name="check" size={24} />
            </span>
            <div>
              <small>DRIVER CONFIRMED · CONTACT UNLOCKED</small>
              <b>{assignedName} is your HumSafar</b>
            </div>
          </div>

          <div className="passenger-trip-pin-card">
            <div className="trip-pin-card-info">
              <div className="trip-pin-shield-badge">
                <Icon name="shield" size={18} />
              </div>
              <div>
                <div className="trip-pin-label">
                  Trip PIN: <strong>{pin}</strong>
                </div>
                <div className="trip-pin-hint">Share this PIN verbally with your driver when you board.</div>
              </div>
            </div>
            <div className="trip-pin-code-badge" aria-label={`Ride verification PIN ${pin}`}>
              <span>{pin[0] || "7"}</span>
              <span>{pin[1] || "3"}</span>
              <span>{pin[2] || "9"}</span>
              <span>{pin[3] || "1"}</span>
            </div>
          </div>

          <div className="driver-line">
            <span className="avatar photo">{getInitials(assignedName)}</span>
            <div>
              <b>
                {assignedName} <Icon name="shield" size={14} />
              </b>
              <span>
                <Icon name="star" size={14} /> {currentRide?.driver?.rating?.toFixed(2) || "4.90"} · Verified
              </span>
              <small>
                {assignedVehicle} · {assignedPlate}
              </small>
              <small style={{ color: "#0f8a5f", fontWeight: 700 }}>
                Phone (Unlocked): {assignedPhone}
              </small>
            </div>
            <Btn variant="secondary" className="circle-btn" icon="chat" onClick={() => setScreen("chat")} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, margin: "8px 0" }}>
            <a
              href={`tel:${assignedPhone}`}
              className="btn btn-primary hs-call-link"
              data-testid="call-driver-btn"
            >
              <Icon name="phone" size={16} /> Call Driver
            </a>
            <Btn variant="secondary" onClick={() => setScreen("pin")}>
              Full PIN View
            </Btn>
          </div>
          <div className="confirmation-grid">
            <span>
              <small>PLATE</small>
              <b>{assignedPlate}</b>
            </span>
            <span>
              <small>AGREED FARE</small>
              <b>PKR {currentRide?.final_fare || requestedFare}</b>
            </span>
            <span>
              <small>PAYMENT</small>
              <b>Cash</b>
            </span>
          </div>
          <Btn variant="danger" className="cancel-active-ride-btn" onClick={handleCancelRide} icon="close">
            Cancel Ride
          </Btn>
        </BottomSheet>
      </>
    );
  }

  if (screen === "pin") {
    const pin = currentRide?.pin_code || "7391";
    const assignedName = currentRide?.driver?.name || "your driver";
    return shell(
      <div className="pin-screen">
        {(isEmergencyActive || currentRide?.is_emergency) && (
          <EmergencyActiveBanner rideId={currentRide?.id} onOpenModal={() => setSosModalOpen(true)} />
        )}
        <PageHeader
          title="Start your ride"
          back={() => setScreen("driverSelected")}
          action={
            <Btn variant="danger" className="sos-btn" onClick={() => setSosModalOpen(true)}>
              SOS
            </Btn>
          }
        />
        <div className="pin-shield">
          <Icon name="shield" size={48} />
        </div>
        <Chip>SECURE RIDE VERIFICATION</Chip>
        <div className="display small">
          Trip PIN: <strong style={{ color: "var(--green)" }}>{pin}</strong>
        </div>
        <p>Share this PIN verbally with your driver ({assignedName}) when you board.</p>
        <div className="ride-pin">
          <span>{pin[0]}</span>
          <span>{pin[1]}</span>
          <span>{pin[2]}</span>
          <span>{pin[3]}</span>
        </div>
        <Btn onClick={() => setScreen("active")}>View Active Trip</Btn>
      </div>
    );
  }

  if (screen === "active") {
    const pin = currentRide?.pin_code || "7391";
    const dName = currentRide?.driver?.name || "Khan Driver";
    const dPlate = currentRide?.driver?.plate_number || "P-1234";
    const dVehicle = currentRide?.driver?.vehicle_type || vehicle.name;
    return shell(
      <>
        <div className="ride-map active-map">
          <Map
            active
            pickupPoint={pickupPoint}
            dropoffPoint={dropoffPoint}
            routeInfo={routeInfo}
            label={`${routeInfo.distanceKm.toFixed(1)} km · ~${routeInfo.durationMin} min`}
          />
          <div className="ride-top">
            <Chip>IN PROGRESS · PIN {pin}</Chip>
            <Btn variant="danger" className="sos-btn" onClick={() => setSosModalOpen(true)}>
              SOS
            </Btn>
          </div>
          <div className="route-warning">
            <Icon name="sparkle" />
            <span>
              <b>AI route monitoring active</b>
              <small>Tracking University Road & Hayatabad corridor in real time.</small>
            </span>
          </div>
        </div>
        <BottomSheet>
          {(isEmergencyActive || currentRide?.is_emergency) && (
            <EmergencyActiveBanner rideId={currentRide?.id} onOpenModal={() => setSosModalOpen(true)} />
          )}
          <div className="trip-progress">
            <div>
              <small>DESTINATION</small>
              <b>{currentRide?.dropoff_location || destination}</b>
              <span>Peshawar, KP · 34.0151° N, 71.5249° E</span>
            </div>
            <b>PKR {currentRide?.final_fare || requestedFare}</b>
          </div>
          <div className="progress-bar">
            <i />
          </div>
          <div className="driver-line compact">
            <span className="avatar photo">{getInitials(dName)}</span>
            <div>
              <b>
                {dName} · <Icon name="star" size={12} /> {currentRide?.driver?.rating?.toFixed(2) || "4.90"}
              </b>
              <small>
                {dVehicle} · {dPlate}
              </small>
            </div>
            <Btn variant="secondary" className="circle-btn" icon="chat" onClick={() => setScreen("chat")} />
            {currentRide?.driver?.phone_number && (
              <a
                href={`tel:${currentRide.driver.phone_number}`}
                className="hs-call-pill"
                title={`Call ${dName}`}
              >
                <Icon name="phone" size={14} /> Call Driver
              </a>
            )}
          </div>
          <Btn onClick={() => setScreen("tripRating")}>View Trip Summary</Btn>
          <Btn variant="danger" className="cancel-active-ride-btn" onClick={handleCancelRide} icon="close">
            Cancel Ride
          </Btn>
        </BottomSheet>
      </>
    );
  }

  if (screen === "chat") {
    const dName = currentRide?.driver?.name || "Khan Driver";
    const dPlate = currentRide?.driver?.plate_number || "P-1234";
    const sendMessage = () => {
      const msg = chatMessage.trim();
      if (!msg) return;
      setSentMessages((c) => [...c, msg]);
      setChatMessage("");
    };
    return shell(
      <div className="ride-chat-screen">
        <div className="ride-chat-header">
          <Btn variant="ghost" className="icon-btn" icon="arrow" onClick={() => setScreen("home")} />
          <span className="avatar photo">{getInitials(dName)}</span>
          <div>
            <b>{dName}</b>
            <small>{dPlate} · Peshawar</small>
          </div>
          <Btn variant="secondary" className="circle-btn chat-call" icon="phone" />
        </div>
        <div className="ride-chat-body">
          <div className="chat-day">
            <span>Today</span>
          </div>
          <div className="ride-message passenger">
            <p>Main Hayatabad Phase 3 main gate ke samne wait kar raha hoon.</p>
            <time>Now</time>
          </div>
          <div className="ride-message driver">
            <p>Ji sir, 2 minute mein University Road side se pohnch raha hoon.</p>
            <time>Now</time>
          </div>
          {sentMessages.map((m, idx) => (
            <div className="ride-message passenger" key={`${m}-${idx}`}>
              <p>{m}</p>
              <time>Now</time>
            </div>
          ))}
        </div>
        <div className="ride-chat-composer">
          <Btn variant="ghost" className="circle-btn attachment-btn" icon="attachment" />
          <Input ariaLabel="Message" placeholder="Type a message..." value={chatMessage} onChange={setChatMessage} />
          <Btn className="circle-btn chat-send" onClick={sendMessage}>
            ↑
          </Btn>
        </div>
      </div>
    );
  }

  if (screen === "tripRating") {
    const dName = currentRide?.driver?.name || "Khan Driver";
    const dPlate = currentRide?.driver?.plate_number || "P-1234";
    const finalAmount = currentRide?.final_fare || currentRide?.initial_offer || 450;
    return shell(
      <div className="trip-rating-page">
        <div className="trip-summary-header">
          <span className="summary-check">
            <Icon name="check" size={15} />
          </span>
          <b>Trip Summary</b>
        </div>
        <div className="trip-receipt-card">
          <div className="trip-receipt-route">
            <span className="receipt-route-dots">
              <i />
              <i />
            </span>
            <div>
              <span>
                <small>PICKUP</small>
                <b>{currentRide?.pickup_location || "Hayatabad Phase 3, Peshawar"}</b>
              </span>
              <span>
                <small>DESTINATION</small>
                <b>{currentRide?.dropoff_location || "University Road, Peshawar"}</b>
              </span>
            </div>
          </div>
          <div className="trip-total">
            <span>
              <small>TOTAL FARE</small>
              <b>PKR {finalAmount}</b>
            </span>
            <Chip>Paid via Cash</Chip>
          </div>
        </div>
        <div className="trip-driver-card">
          <span className="avatar photo">{getInitials(dName)}</span>
          <div>
            <b>{dName}</b>
            <small>
              {currentRide?.driver?.vehicle_type || "AC Sedan"} ({dPlate})
            </small>
          </div>
          <Icon name="check" size={17} />
        </div>
        <div className="trip-feedback">
          <div>
            <small>YOUR FEEDBACK</small>
            <b>How was your trip with {dName.split(" ")[0]}?</b>
          </div>
          <div className="trip-stars">
            {[1, 2, 3, 4, 5].map((star) => (
              <Btn
                key={star}
                variant="ghost"
                className={`trip-star ${star <= tripRating ? "filled" : ""}`}
                onClick={() => setTripRating(star)}
              >
                <Icon name="star" size={31} />
              </Btn>
            ))}
          </div>
          <div className="compliment-pills">
            {["Clean Car", "Safe Driving", "Polite Driver", "On Time"].map((c) => (
              <Btn
                key={c}
                variant="secondary"
                className={compliments.includes(c) ? "selected" : ""}
                onClick={() =>
                  setCompliments((cur) => (cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c]))
                }
              >
                {c}
              </Btn>
            ))}
          </div>
          <textarea
            className="textarea trip-note"
            aria-label="Optional feedback note"
            placeholder="Write a note (optional)..."
            value={feedbackNote}
            onChange={(e) => setFeedbackNote(e.target.value)}
          />
        </div>
        <Btn
          className="submit-feedback"
          onClick={() => {
            updateRideState(null);
            setScreen("home");
          }}
        >
          Submit Feedback
        </Btn>
      </div>
    );
  }

  if (screen === "sosEmergency") {
    return shell(
      <div className="sos-emergency">
        <div className="sos-pulse">
          <Icon name="sos" size={48} />
        </div>
        <Chip tone="red">SOS ALERT ACTIVE · PESHAWAR</Chip>
        <div className="display small">Help is on the way</div>
        <p>HumSafar Peshawar Safety Ops has received your live location and trip details.</p>
        <div className="emergency-status">
          <span>
            <Icon name="check" />
            <b>Safety team notified</b>
            <small>Peshawar Ops Desk · connected</small>
          </span>
          <span>
            <Icon name="check" />
            <b>Live trip shared</b>
            <small>Emergency contacts notified</small>
          </span>
          <span>
            <Icon name="location" />
            <b>Location updating</b>
            <small>University Road, Peshawar · 34.0151° N, 71.5249° E</small>
          </span>
        </div>
        <Btn variant="danger" icon="phone" onClick={() => (window.location.href = "tel:15")}>
          Call KP Police · 15
        </Btn>
        <Btn variant="secondary" icon="phone" onClick={() => (window.location.href = "tel:1122")}>
          Call Rescue · 1122
        </Btn>
        <Btn variant="ghost" onClick={() => setScreen("home")}>
          I am safe · close alert
        </Btn>
      </div>,
      undefined,
      true
    );
  }

  if (screen === "rides") {
    return shell(
      <div className="standard-page with-nav">
        <PageHeader title="Your Peshawar trips" />
        <div className="segmented">
          <b>All Trips</b>
          <span>Deliveries</span>
          <span>Completed</span>
        </div>
        {myRides.length > 0 ? (
          myRides.map((r) => (
            <RideHistory
              key={r.id}
              status={r.status}
              date={r.service_type === "parcel" ? "Local Delivery / Parcel" : "Passenger Ride"}
              route={`${r.pickup_location.split(",")[0]} → ${r.dropoff_location.split(",")[0]}`}
              driverText={r.driver ? `${r.driver.vehicle_type || "Vehicle"} · ${r.driver.name}` : "Pending match"}
              fare={`PKR ${r.final_fare || r.initial_offer}`}
            />
          ))
        ) : (
          <>
            <RideHistory
              status="Completed"
              date="Today"
              route="Hayatabad Phase 3 → University Road"
              driverText="Honda City (P-1234) · Khan Driver"
              fare="PKR 450"
            />
            <RideHistory
              status="Completed"
              date="Local Delivery / Parcel"
              route="Saddar → City University"
              driverText="Suzuki Alto (KPR-903) · Ayesha Driver"
              fare="PKR 350"
            />
          </>
        )}
      </div>,
      "rides"
    );
  }

  if (screen === "wallet") {
    return shell(
      <div className="standard-page with-nav">
        <PageHeader title="Wallet & payments" />
        <div className="wallet-card">
          <Logo light compact />
          <small>AVAILABLE BALANCE</small>
          <b>PKR 1,240</b>
          <span>HumSafar Peshawar Wallet</span>
          <Btn variant="secondary">+ Add money</Btn>
        </div>
        <div className="section-label">PAYMENT METHODS</div>
        <PaymentOption icon="wallet" title="Cash" subtitle="Pay driver on arrival" selected />
        <PaymentOption icon="wallet" title="JazzCash / Easypaisa" subtitle={maskPhone(currentUser.phone_number)} />
        <PaymentOption icon="card" title="Debit Card" subtitle="Visa ending 4821" />
      </div>,
      "wallet"
    );
  }

  if (screen === "notifications") {
    return shell(
      <div className="standard-page with-nav">
        <PageHeader title="Notifications" />
        <Notice icon="gift" title="25% off Peshawar rides" text="Use PESHAWAR25 on Hayatabad & University Road trips." time="2m" />
        <Notice icon="box" title="Local Delivery / Parcel live" text="Send documents and parcels anywhere in Peshawar." time="1h" />
        <Notice icon="shield" title="Women Safe Mode active" text="Verified female drivers available across Peshawar." time="3h" />
      </div>,
      "notifications"
    );
  }

  if (screen === "safety") {
    return shell(
      <div className="standard-page safety-page">
        <PageHeader title="Peshawar Safety Center" subtitle="Protection at every step" back={() => setScreen("home")} />
        <div className="safety-hero">
          <Icon name="shield" size={38} />
          <div>
            <b>You are protected</b>
            <small>24/7 Peshawar GPS & SOS monitoring active</small>
          </div>
        </div>
        <Btn variant="danger" className="emergency-btn" onClick={() => setScreen("sosEmergency")}>
          <Icon name="sos" size={26} />
          <span>
            <b>Emergency SOS</b>
            <small>Alert Peshawar Ops, KP Police 15 & Rescue 1122</small>
          </span>
        </Btn>
        <div className="menu-card">
          <MenuRow
            icon="shield"
            title="Women Safe Mode"
            detail={
              isFemalePassenger
                ? women
                  ? "Currently ON"
                  : "Currently OFF"
                : "Available for female passengers only"
            }
            onClick={() => {
              if (isFemalePassenger) setWomen(!women);
            }}
          />
          <MenuRow icon="phone" title="Emergency services" detail="KP Police 15 · Rescue 1122 Peshawar" />
          <MenuRow icon="location" title="Live GPS Center" detail="Peshawar · 34.0151° N, 71.5249° E" />
        </div>
      </div>
    );
  }

  if (screen === "support") {
    return shell(
      <div className="standard-page support-page">
        <PageHeader title="HumSafar Peshawar Help" subtitle="We are here around the clock" back={() => setScreen("profile")} />
        <div className="assistant-card">
          <span>
            <Icon name="sparkle" />
          </span>
          <div>
            <b>AI Support Assistant</b>
            <small>Hi {currentUser.name}, how can we help with your Peshawar ride or parcel delivery?</small>
          </div>
        </div>
        <div className="chat-bubble">I need help with a recent Hayatabad trip.</div>
        <div className="chat-bubble bot">Our Peshawar support team is ready to assist with rides, fares, or parcel deliveries.</div>
        <div className="chat-input">
          <Input placeholder="Type your message..." />
          <Btn className="circle-btn">→</Btn>
        </div>
      </div>
    );
  }

  if (screen === "schedule") {
    return shell(
      <div className="standard-page schedule-page">
        <PageHeader title="Schedule a ride" subtitle="Peshawar advance booking" back={() => setScreen("home")} />
        <div className="menu-card">
          <MenuRow icon="pin" title="Hayatabad Phase 3, Peshawar" detail="Pickup" />
          <MenuRow icon="location" title="Bacha Khan International Airport, Peshawar" detail="Destination" />
        </div>
        <Btn onClick={() => setScreen("rides")}>Schedule {vehicle.name}</Btn>
      </div>
    );
  }

  return shell(
    <div className="standard-page with-nav">
      <PageHeader title="Profile" />
      <div className="profile-card">
        <span className="avatar large">{getInitials(currentUser.name)}</span>
        <div>
          <b>{currentUser.name}</b>
          <small>{currentUser.phone_number}</small>
          {currentUser.email && <small>{currentUser.email}</small>}
          <Chip>{currentUser.rating.toFixed(2)} · Verified Passenger</Chip>
        </div>
      </div>
      <div className="menu-card">
        <MenuRow icon="pin" title="Operating City" detail="Peshawar, Khyber Pakhtunkhwa" />
        <MenuRow icon="shield" title="Safety Center" detail="KP Police 15, Rescue 1122, WSM" onClick={() => setScreen("safety")} />
        <MenuRow icon="chat" title="Help & Support" detail="24/7 Peshawar Support" onClick={() => setScreen("support")} />
      </div>
      <Btn variant="danger" onClick={onLogout} icon="logout" style={{ marginTop: 12 }}>
        Sign Out
      </Btn>
      <div className="version">HumSafar Peshawar · Passenger v2.0</div>
    </div>,
    "profile"
  );
}

function DriverOffer({
  initials,
  name,
  rating,
  vehicleIcon,
  vehicleType,
  plate,
  maskedPhone,
  eta,
  fare,
  counter,
  female,
  recommended,
  selected,
  onClick,
}: {
  initials: string;
  name: string;
  rating: string;
  vehicleIcon: IconName;
  vehicleType: string;
  plate: string;
  maskedPhone: string;
  eta: string;
  fare: string;
  counter?: boolean;
  female?: boolean;
  recommended?: boolean;
  selected?: boolean;
  onClick: () => void;
}) {
  return (
    <button className={`offer ${selected ? "offer-selected" : ""}`} onClick={onClick}>
      <span className="avatar photo">
        {initials}
        {female && <i />}
      </span>
      <span className="offer-main">
        <b>
          {name} <small>★ {rating}</small>
        </b>
        <span className="offer-vehicle">
          <Icon name={vehicleIcon} size={15} />
          {vehicleType}
        </span>
        <small>
          {plate} · {eta} · {maskedPhone}
        </small>
        <span className="offer-badges">
          {female && <Chip>Verified female</Chip>}
          {recommended && <Chip tone="purple">WSM Match</Chip>}
          {counter && <Chip tone="amber">Counter-offer</Chip>}
        </span>
      </span>
      <span className="offer-fare">
        <b>PKR {fare}</b>
        <small>{counter ? "counter" : "offer"}</small>
        {selected && (
          <i>
            <Icon name="check" size={12} />
          </i>
        )}
      </span>
    </button>
  );
}

function PaymentOption({
  icon,
  title,
  subtitle,
  selected,
}: {
  icon: IconName;
  title: string;
  subtitle: string;
  selected?: boolean;
}) {
  return (
    <div className="payment-option">
      <span className="menu-icon">
        <Icon name={icon} />
      </span>
      <div>
        <b>{title}</b>
        <small>{subtitle}</small>
      </div>
      <i className={selected ? "radio selected" : "radio"} />
    </div>
  );
}

function MenuRow({
  icon,
  title,
  detail,
  onClick,
}: {
  icon: IconName;
  title: string;
  detail: string;
  onClick?: () => void;
}) {
  return (
    <button className="menu-row" onClick={onClick}>
      <span className="menu-icon">
        <Icon name={icon} />
      </span>
      <span>
        <b>{title}</b>
        <small>{detail}</small>
      </span>
      <Icon name="chevron" size={17} />
    </button>
  );
}

function RideHistory({
  status,
  date,
  route,
  driverText = "Peshawar Trip",
  fare,
}: {
  status: string;
  date: string;
  route: string;
  driverText?: string;
  fare: string;
}) {
  return (
    <div className="ride-history">
      <div>
        <Chip tone={status.toUpperCase() === "CANCELLED" ? "red" : "green"}>{status}</Chip>
        <small>{date}</small>
      </div>
      <b>{route}</b>
      <div>
        <span>{driverText}</span>
        <b>{fare}</b>
      </div>
    </div>
  );
}

function Notice({ icon, title, text, time }: { icon: IconName; title: string; text: string; time: string }) {
  return (
    <div className="notice">
      <span className="menu-icon">
        <Icon name={icon} />
      </span>
      <div>
        <b>{title}</b>
        <small>{text}</small>
      </div>
      <time>{time}</time>
    </div>
  );
}

type DriverScreen =
  | "home" | "request" | "accepted" | "pin" | "active" | "complete"
  | "rides" | "earnings" | "walletTopUp" | "notifications" | "profile";

function DriverApp({
  driver,
  activeRide,
  onRideUpdate,
  onLogout,
}: {
  driver: User;
  activeRide?: Ride | null;
  onRideUpdate?: (ride: Ride | null) => void;
  onLogout: () => void;
}) {
  const isFemaleDriver = (driver.gender || "").toLowerCase() === "female";
  const isFemaleVerified = isFemaleDriver && Boolean(driver.is_verified);

  const isInitialActive = Boolean(
    activeRide &&
      (activeRide.status === "ACCEPTED" || activeRide.status === "ONGOING") &&
      activeRide.driver_id === driver.id
  );

  const [selectedRide, setSelectedRide] = useState<Ride | null>(isInitialActive ? activeRide || null : null);
  const [screen, setScreen] = useState<DriverScreen>(isInitialActive ? "pin" : "home");
  const [online, setOnline] = useState(true);
  const [requestCountdown, setRequestCountdown] = useState(25);
  const [driverPin, setDriverPin] = useState(["", "", "", ""]);
  const [passengerRating, setPassengerRating] = useState(5);
  const [topUpMethod, setTopUpMethod] = useState<"JazzCash" | "Easypaisa" | "Card">("JazzCash");
  const [topUpAmount, setTopUpAmount] = useState(500);
  const [availableRides, setAvailableRides] = useState<Ride[]>([]);
  const [completedHistory, setCompletedHistory] = useState<Ride[]>([]);
  const [pinError, setPinError] = useState<string | null>(null);
  const [isStartingRide, setIsStartingRide] = useState(false);
  const [isSubmittingBid, setIsSubmittingBid] = useState(false);
  const [submittedBidsByRide, setSubmittedBidsByRide] = useState<Record<number, number>>({});
  const [bidSuccessMsg, setBidSuccessMsg] = useState<string | null>(null);
  const [sosModalOpen, setSosModalOpen] = useState(false);
  const [isEmergencyActive, setIsEmergencyActive] = useState(false);

  const selectedRideRef = useRef<Ride | null>(selectedRide);
  selectedRideRef.current = selectedRide;

  const updateDriverRide = useCallback(
    (next: Ride | null) => {
      setSelectedRide(next);
      onRideUpdate?.(next);
    },
    [onRideUpdate]
  );

  // Strict client-side Female-to-Female & WSM enforcement matching backend guard
  const displayRides = availableRides.filter((ride) => {
    if (isFemaleDriver) {
      const pGender = (ride.passenger?.gender || "").toLowerCase();
      if (pGender && pGender !== "female") return false;
      if (ride.women_safe_mode && !isFemaleVerified) return false;
      return true;
    }
    return !ride.women_safe_mode;
  });

  // Real OSRM road route + Haversine fallback for the selected/active Driver ride
  const driverRidePickup = useMemo(
    () => (selectedRide ? resolveKnownPoint(selectedRide.pickup_location, 0) : null),
    [selectedRide?.pickup_location]
  );
  const driverRideDropoff = useMemo(
    () => (selectedRide ? resolveKnownPoint(selectedRide.dropoff_location, 2) : null),
    [selectedRide?.dropoff_location]
  );
  const [driverRouteInfo, setDriverRouteInfo] = useState<RouteResult | null>(null);

  useEffect(() => {
    if (!driverRidePickup || !driverRideDropoff) {
      setDriverRouteInfo(null);
      return;
    }
    const controller = new AbortController();
    setDriverRouteInfo(buildFallbackRoute(driverRidePickup, driverRideDropoff));
    fetchRoadRoute(driverRidePickup, driverRideDropoff, controller.signal).then((res) => {
      if (!controller.signal.aborted) setDriverRouteInfo(res);
    });
    return () => controller.abort();
  }, [driverRidePickup?.lat, driverRidePickup?.lng, driverRideDropoff?.lat, driverRideDropoff?.lng]);

  const driverOpenMarkers = useMemo<ExtraMapMarker[]>(
    () =>
      displayRides.map((r, idx) => {
        const pt = resolveKnownPoint(r.pickup_location, idx);
        return {
          id: `req-${r.id}`,
          lat: pt.lat,
          lng: pt.lng,
          title: `Ride #${r.id} · PKR ${r.initial_offer}`,
          subtitle: `${r.pickup_location.split(",")[0]} → ${r.dropoff_location.split(",")[0]}`,
          kind: "hub",
        };
      }),
    [displayRides]
  );

  useEffect(() => {
    setIsEmergencyActive(Boolean(selectedRide?.is_emergency));
  }, [selectedRide?.is_emergency]);

  useEffect(() => {
    const fetchInitial = async () => {
      try {
        const [active, history] = await Promise.all([
          api.getActiveRide(driver.id),
          api.getMyRides(),
        ]);
        setCompletedHistory(history);
        if (active && (active.status === "ACCEPTED" || active.status === "ONGOING")) {
          updateDriverRide(active);
          if (active.is_emergency) setIsEmergencyActive(true);
          setScreen("pin");
        }
      } catch {
        // ignore
      }
    };
    fetchInitial();
  }, [driver.id]);

  const { isConnected: isDriverGlobalWsLive } = useGlobalRidesWebSocket(online, (event: WebSocketEvent) => {
    const latest = selectedRideRef.current;

    if (event.event === "RIDE_REQUESTED") {
      const newRide = event.ride;
      if (isFemaleDriver) {
        const pGender = (newRide.passenger?.gender || "").toLowerCase();
        if (pGender !== "female") return;
        if (newRide.women_safe_mode && !isFemaleVerified) return;
      } else if (newRide.women_safe_mode) {
        return;
      }
      setAvailableRides((prev) => (prev.some((r) => r.id === newRide.id) ? prev : [newRide, ...prev]));
    }

    if (event.event === "BID_ACCEPTED") {
      if (event.driver_id === driver.id) {
        const acceptedRide: Ride = event.ride || {
          ...(latest as Ride),
          id: event.ride_id,
          status: "ACCEPTED",
          final_fare: event.fare || event.final_fare || latest?.final_fare,
          driver_id: driver.id,
        };
        updateDriverRide(acceptedRide);
        setDriverPin(["", "", "", ""]);
        setPinError(null);
        setBidSuccessMsg(null);
        setScreen("pin");
        // Refetch complete ride detail to guarantee unmasked passenger contact
        api
          .getRide(event.ride_id)
          .then((fresh) => updateDriverRide(fresh))
          .catch(() => {});
      }
      setAvailableRides((prev) => prev.filter((r) => r.id !== event.ride_id));
    }

    if (event.event === "RIDE_CANCELLED") {
      setAvailableRides((prev) => prev.filter((r) => r.id !== event.ride_id));
    }

    if (event.event === "RIDE_UPDATED") {
      if (event.status !== "REQUESTED" && event.status !== "BIDDING") {
        setAvailableRides((prev) => prev.filter((r) => r.id !== event.ride_id));
      }
      if (event.driver_id === driver.id && event.status === "ACCEPTED") {
        api
          .getRide(event.ride_id)
          .then((ride) => {
            updateDriverRide(ride);
            setDriverPin(["", "", "", ""]);
            setPinError(null);
            setBidSuccessMsg(null);
            setScreen("pin");
          })
          .catch(() => {});
      }
    }

    if (event.event === "EMERGENCY_TRIGGERED" && latest && latest.id === event.ride_id) {
      updateDriverRide({ ...latest, is_emergency: true });
      setIsEmergencyActive(true);
    }

    if (event.event === "EMERGENCY_RESOLVED" && latest && latest.id === event.ride_id) {
      updateDriverRide({ ...latest, is_emergency: false });
      setIsEmergencyActive(false);
    }
  });

  const { isConnected: isDriverRideWsLive } = useRideWebSocket(selectedRide?.id, (event: WebSocketEvent) => {
    const latest = selectedRideRef.current;
    if (event.event === "BID_ACCEPTED" && event.driver_id === driver.id) {
      const updated: Ride = event.ride || {
        ...(latest as Ride),
        id: event.ride_id,
        status: "ACCEPTED",
        final_fare: event.fare || event.final_fare || latest?.final_fare,
        driver_id: driver.id,
      };
      updateDriverRide(updated);
      setBidSuccessMsg(null);
      setScreen("pin");
    }

    if ((event.event === "PIN_VERIFIED" || event.event === "RIDE_STARTED") && latest) {
      updateDriverRide({ ...latest, status: "ONGOING" });
      setScreen("active");
    }

    if (event.event === "RIDE_COMPLETED" && latest) {
      updateDriverRide({ ...latest, status: "COMPLETED" });
      setScreen("complete");
    }

    if (event.event === "EMERGENCY_TRIGGERED" && latest) {
      updateDriverRide({ ...latest, is_emergency: true });
      setIsEmergencyActive(true);
    }

    if (event.event === "EMERGENCY_RESOLVED" && latest) {
      updateDriverRide({ ...latest, is_emergency: false });
      setIsEmergencyActive(false);
    }
  });

  useEffect(() => {
    if (!online) return;
    const fetchAvailable = async () => {
      try {
        const rides = await api.getAvailableRides(driver.id);
        const openRides = rides.filter((r) => {
          if (r.status !== "REQUESTED" && r.status !== "BIDDING") return false;
          if (isFemaleDriver) {
            const pGender = (r.passenger?.gender || "").toLowerCase();
            if (pGender && pGender !== "female") return false;
            if (r.women_safe_mode && !isFemaleVerified) return false;
            return true;
          }
          if (r.women_safe_mode) return false;
          return true;
        });
        setAvailableRides(openRides);
        // Hydrate any already-submitted bids by this driver so the Accept button stays disabled across reloads
        const existingSubmitted: Record<number, number> = {};
        for (const r of openRides) {
          const myBid = (r.bids || []).find((b) => b.driver_id === driver.id && b.status === "PENDING");
          if (myBid) existingSubmitted[r.id] = myBid.proposed_fare;
        }
        if (Object.keys(existingSubmitted).length > 0) {
          setSubmittedBidsByRide((prev) => ({ ...existingSubmitted, ...prev }));
        }
      } catch {
        // ignore
      }
    };
    fetchAvailable();
    if (!isDriverGlobalWsLive) {
      const interval = setInterval(fetchAvailable, 5000);
      return () => clearInterval(interval);
    }
  }, [online, driver.id, isFemaleVerified, isDriverGlobalWsLive]);

  // Reliable fallback check for bid acceptance when driver has submitted a bid (even if WS reconnects)
  const hasAnyPendingBid = Object.keys(submittedBidsByRide).length > 0;
  useEffect(() => {
    if (screen !== "request" && !(screen === "home" && hasAnyPendingBid)) return;
    const interval = setInterval(async () => {
      try {
        const active = await api.getActiveRide(driver.id);
        if (active && (active.status === "ACCEPTED" || active.status === "ONGOING")) {
          updateDriverRide(active);
          setDriverPin(["", "", "", ""]);
          setPinError(null);
          setBidSuccessMsg(null);
          setScreen(active.status === "ONGOING" ? "active" : "pin");
        }
      } catch {
        // ignore
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [screen, hasAnyPendingBid, driver.id, updateDriverRide]);

  useEffect(() => {
    if (screen !== "request" || requestCountdown <= 0) return;
    const timer = window.setTimeout(() => setRequestCountdown((v) => v - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [screen, requestCountdown]);

  const handleSendBid = async (fareAmount: number) => {
    if (!selectedRide?.id || isSubmittingBid) return;
    if (submittedBidsByRide[selectedRide.id] === fareAmount) return;
    if (selectedRide.women_safe_mode && !isFemaleVerified) {
      setBidSuccessMsg("Women Safe Mode: Only verified female drivers can bid on this trip.");
      return;
    }
    const isUpdate = submittedBidsByRide[selectedRide.id] !== undefined;
    setIsSubmittingBid(true);
    try {
      await api.submitBid(selectedRide.id, {
        driver_id: driver.id,
        proposed_fare: fareAmount,
      });
      setSubmittedBidsByRide((prev) => ({ ...prev, [selectedRide.id]: fareAmount }));
      setBidSuccessMsg(
        isUpdate
          ? `Offer updated to PKR ${fareAmount}! Waiting for passenger to accept.`
          : `Bid of PKR ${fareAmount} submitted! Waiting for passenger to accept.`
      );
    } catch (err: any) {
      setBidSuccessMsg(`Bid failed: ${err.message}`);
    } finally {
      setIsSubmittingBid(false);
    }
  };

  const handleTriggerSos = async () => {
    if (selectedRide?.id) {
      const updated = await api.triggerSOS(selectedRide.id);
      updateDriverRide(updated);
      setIsEmergencyActive(true);
    } else {
      setIsEmergencyActive(true);
    }
  };

  const handleVerifyPinAndStart = async (pinOverride?: string) => {
    if (!selectedRide) return;
    if (selectedRide.status === "ONGOING") {
      setScreen("active");
      return;
    }
    const fullPin = typeof pinOverride === "string" && pinOverride.length === 4 ? pinOverride : driverPin.join("");
    if (fullPin.length !== 4) {
      setPinError("Please enter all 4 digits of passenger PIN.");
      return;
    }
    setIsStartingRide(true);
    setPinError(null);
    try {
      const updated = await api.startRide(selectedRide.id, { pin_code: fullPin });
      updateDriverRide(updated);
      setScreen("active");
    } catch (err: any) {
      setPinError(err.message || "Invalid PIN. Verification failed.");
    } finally {
      setIsStartingRide(false);
    }
  };

  const handleCompleteTrip = async () => {
    if (selectedRide?.id) {
      try {
        const updated = await api.completeRide(selectedRide.id);
        updateDriverRide(updated);
      } catch (err) {
        console.error("Complete ride error:", err);
      }
    }
    setScreen("complete");
  };

  const shell = (content: React.ReactNode, nav?: string) => (
    <div className="mobile-screen driver-app">
      <StatusBar />
      {content}
      {nav && <MobileNav active={nav} onSelect={(v) => setScreen(v as DriverScreen)} driver />}
      <EmergencySosModal
        rideId={selectedRide?.id}
        isOpen={sosModalOpen}
        isEmergencyActive={Boolean(isEmergencyActive || selectedRide?.is_emergency)}
        onClose={() => setSosModalOpen(false)}
        onTriggerSos={handleTriggerSos}
      />
    </div>
  );

  // Requirement 1: Dynamic WSM Header Banner based on active driver's gender & verification
  const renderDriverWsmBanner = () => {
    if (isFemaleVerified) {
      return (
        <div
          className="chip chip-purple"
          data-testid="driver-wsm-banner"
          style={{
            width: "100%",
            height: "auto",
            justifyContent: "center",
            padding: "8px 10px",
            background: "#fdf2f8",
            color: "#be185d",
            border: "1px solid #fbcfe8",
            fontWeight: 800,
            fontSize: "11px",
            whiteSpace: "normal",
            textAlign: "center",
          }}
        >
          <Icon name="shield" size={14} />
          <span>Verified Female Driver • Female Passengers Only</span>
        </div>
      );
    }
    if (isFemaleDriver && !driver.is_verified) {
      return (
        <div
          className="chip chip-amber"
          data-testid="driver-wsm-banner"
          style={{
            width: "100%",
            height: "auto",
            justifyContent: "center",
            padding: "8px 10px",
            fontWeight: 700,
            fontSize: "11px",
            whiteSpace: "normal",
            textAlign: "center",
          }}
        >
          <Icon name="shield" size={14} />
          <span>Female Driver (Pending KYC) • Complete Verification for WSM Rides</span>
        </div>
      );
    }
    return (
      <div
        className="chip"
        data-testid="driver-wsm-banner"
        style={{
          width: "100%",
          height: "auto",
          justifyContent: "center",
          padding: "8px 10px",
          background: "#f1f5f9",
          color: "#475569",
          border: "1px solid #cbd5e1",
          fontWeight: 700,
          fontSize: "11px",
          whiteSpace: "normal",
          textAlign: "center",
        }}
      >
        <Icon name="car" size={14} />
        <span>Male Driver • Women Safe Mode Rides Filtered</span>
      </div>
    );
  };

  if (screen === "home") {
    return shell(
      <>
        <div className="driver-map">
          <Map driver extraMarkers={driverOpenMarkers} />
          <div className="driver-top">
            <Btn variant="secondary" className="profile-pill" onClick={() => setScreen("profile")}>
              <span className="avatar">{getInitials(driver.name)}</span>
              <span>
                <small>
                  {driver.name} · {driver.plate_number || "P-1234"}
                </small>
                <b>PKR 3,840</b>
              </span>
            </Btn>
            <Btn variant="secondary" className="icon-btn" icon="bell" onClick={() => setScreen("notifications")} />
          </div>
          <div className={`online-toggle ${online ? "online" : ""}`}>
            <span>
              <i />
              {online ? "You are online · Peshawar" : "You are offline"}
            </span>
            <button onClick={() => setOnline(!online)}>
              <i />
            </button>
          </div>
        </div>
        <BottomSheet>
          <div className="driver-stats">
            <span>
              <b>{completedHistory.length || 6}</b>
              <small>Trips</small>
            </span>
            <span>
              <b>{driver.plate_number || "P-1234"}</b>
              <small>KP Plate</small>
            </span>
            <span>
              <b>{driver.rating.toFixed(2)}</b>
              <small>Rating</small>
            </span>
          </div>

          <div style={{ margin: "8px 0 10px" }}>{renderDriverWsmBanner()}</div>

          {!driver.is_verified && (
            <div className="chip chip-amber" style={{ width: "100%", height: "auto", padding: "8px 10px", marginBottom: 8, whiteSpace: "normal" }}>
              Your driver KYC is pending Admin approval. Bidding unlocks once verified.
            </div>
          )}

          {online ? (
            <>
              <div className="available-rides-section">
                <div className="available-rides-heading">
                  <span>PESHAWAR RIDE REQUESTS ({displayRides.length})</span>
                  <Chip tone="green">LIVE</Chip>
                </div>
                {displayRides.length > 0 ? (
                  displayRides.map((ride) => (
                    <div
                      key={ride.id}
                      className={`available-ride-item ${selectedRide?.id === ride.id ? "selected" : ""}`}
                      onClick={() => {
                        setSelectedRide(ride);
                        setBidSuccessMsg(null);
                        setRequestCountdown(25);
                        setScreen("request");
                      }}
                    >
                      <div className="available-ride-top">
                        <span className="available-ride-route">
                          <Icon name={ride.service_type === "parcel" ? "box" : "pin"} size={14} />
                          {ride.pickup_location.split(",")[0]} → {ride.dropoff_location.split(",")[0]}
                        </span>
                        <span className="available-ride-fare">PKR {ride.initial_offer}</span>
                      </div>
                      <div
                        className="available-ride-passenger"
                        style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}
                      >
                        <span>
                          Passenger: {ride.passenger?.name || "Passenger"} ({maskPhone(ride.passenger?.phone_number)})
                        </span>
                        {ride.women_safe_mode && (
                          <span className="wsm-trip-tag" data-testid={`wsm-badge-${ride.id}`}>
                            <Icon name="shield" size={11} /> WSM
                          </span>
                        )}
                        {ride.service_type === "parcel" && (
                          <span className="parcel-trip-tag">
                            <Icon name="box" size={11} /> Parcel
                          </span>
                        )}
                      </div>
                      <Btn
                        variant="primary"
                        className="btn-sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedRide(ride);
                          setBidSuccessMsg(null);
                          setRequestCountdown(25);
                          setScreen("request");
                        }}
                      >
                        View & Bid (PKR {ride.initial_offer})
                      </Btn>
                    </div>
                  ))
                ) : (
                  <div className="searching">
                    <span className="pulse">
                      <Icon name="car" />
                    </span>
                    <div>
                      <b>Scanning Hayatabad & University Road</b>
                      <small>
                        {!isFemaleVerified
                          ? "Women Safe Mode rides are strictly filtered out for male drivers."
                          : "Waiting for passenger or WSM ride requests in Peshawar."}
                      </small>
                    </div>
                  </div>
                )}
              </div>
              <div className="demand-card">
                <div>
                  <small>PESHAWAR WEEKLY QUEST</small>
                  <b>Complete 10 rides to earn PKR 800 bonus</b>
                </div>
                <span>6 / 10</span>
              </div>
            </>
          ) : (
            <div className="offline-empty">
              <Icon name="car" size={36} />
              <b>Ready when you are</b>
              <small>Go online to receive Peshawar ride & parcel requests.</small>
            </div>
          )}
        </BottomSheet>
      </>,
      "home"
    );
  }

  if (screen === "request") {
    const targetRide = selectedRide || displayRides[0];
    if (!targetRide || (targetRide.women_safe_mode && !isFemaleVerified)) {
      return shell(
        <div className="standard-page">
          <PageHeader title="Request unavailable" back={() => setScreen("home")} />
          <p>This request is no longer open or is restricted to verified female drivers.</p>
          <Btn onClick={() => setScreen("home")}>Back to Dashboard</Btn>
        </div>
      );
    }

    const initialOffer = targetRide.initial_offer || 420;
    const passengerName = targetRide.passenger?.name || "Passenger";
    const maskedPassengerPhone = maskPhone(targetRide.passenger?.phone_number);
    const isParcel = targetRide.service_type === "parcel";

    return shell(
      <>
        <div className="driver-request-map">
          <Map
            driver
            pickupPoint={driverRidePickup}
            dropoffPoint={driverRideDropoff}
            routeInfo={driverRouteInfo}
            label={
              driverRouteInfo
                ? `${driverRouteInfo.distanceKm.toFixed(1)} km · ~${driverRouteInfo.durationMin} min`
                : undefined
            }
          />
        </div>
        <BottomSheet className="driver-request-sheet">
          <div className="request-alert">
            <span className="pulse">
              <Icon name={isParcel ? "box" : "car"} />
            </span>
            <div>
              <small>{isParcel ? "INCOMING LOCAL PARCEL DELIVERY" : "INCOMING PESHAWAR REQUEST"}</small>
              <b>Respond before timer expires</b>
            </div>
            <span className="request-countdown">
              <b>{requestCountdown}</b>
              <small>SEC</small>
            </span>
          </div>

          {bidSuccessMsg && (
            <div className="bids-arrived-alert">
              <b>{bidSuccessMsg}</b>
              <small>Passenger contact unlocks automatically once your bid is accepted.</small>
            </div>
          )}

          <div className="passenger-card">
            <span className="avatar">{getInitials(passengerName)}</span>
            <div>
              <b>
                {passengerName} <Icon name="star" size={13} /> {targetRide.passenger?.rating?.toFixed(2) || "5.0"}
              </b>
              <span className="privacy-masked-note">
                <Icon name="shield" size={10} /> {maskedPassengerPhone} (Masked pre-acceptance)
              </span>
            </div>
            <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
              {targetRide.women_safe_mode && (
                <span className="wsm-trip-tag">
                  <Icon name="shield" size={11} /> WSM
                </span>
              )}
              {isParcel && (
                <span className="parcel-trip-tag">
                  <Icon name="box" size={11} /> Parcel
                </span>
              )}
            </div>
          </div>

          <div className="request-route request-route-clean">
            <span>
              <i />
              <div>
                <small>PICKUP</small>
                <b>{targetRide.pickup_location}</b>
              </div>
            </span>
            <span>
              <i />
              <div>
                <small>DROP-OFF</small>
                <b>{targetRide.dropoff_location}</b>
              </div>
            </span>
          </div>

          {isParcel && targetRide.parcel_details && (
            <div className="parcel-details-box" style={{ marginBottom: 8 }}>
              <label>Parcel Note</label>
              <b style={{ fontSize: 12 }}>{targetRide.parcel_details}</b>
            </div>
          )}

          <div className="request-fare request-fare-clean">
            <div>
              <small>PASSENGER OFFER</small>
              <b>
                PKR {initialOffer} <em>(Cash · {PLATFORM_COMMISSION_PERCENT}% platform fee)</em>
              </b>
            </div>
          </div>

          {(() => {
            const submittedFare = submittedBidsByRide[targetRide.id];
            const hasSubmitted = submittedFare !== undefined;
            const counter40 = initialOffer + 40;
            const counter70 = initialOffer + 70;
            return (
              <>
                <div className="counter-offers">
                  <small>{hasSubmitted ? "UPDATE YOUR OFFER (CHANGES AMOUNT ONLY)" : "QUICK COUNTER-OFFER"}</small>
                  <div>
                    <Btn
                      variant="secondary"
                      disabled={isSubmittingBid || submittedFare === counter40}
                      onClick={() => handleSendBid(counter40)}
                    >
                      {submittedFare === counter40
                        ? `✓ Sent (${counter40})`
                        : hasSubmitted
                        ? `Update Offer (${counter40})`
                        : `+PKR 40 (${counter40})`}
                    </Btn>
                    <Btn
                      variant="secondary"
                      disabled={isSubmittingBid || submittedFare === counter70}
                      onClick={() => handleSendBid(counter70)}
                    >
                      {submittedFare === counter70
                        ? `✓ Sent (${counter70})`
                        : hasSubmitted
                        ? `Update Offer (${counter70})`
                        : `+PKR 70 (${counter70})`}
                    </Btn>
                  </div>
                </div>
                <div className="request-actions">
                  <Btn variant="danger" onClick={() => setScreen("home")}>
                    {hasSubmitted ? "Back" : "Decline"}
                  </Btn>
                  <Btn
                    disabled={isSubmittingBid || submittedFare === initialOffer}
                    onClick={() => handleSendBid(initialOffer)}
                  >
                    {isSubmittingBid
                      ? "Submitting..."
                      : submittedFare === initialOffer
                      ? `✓ Offer Sent (PKR ${initialOffer})`
                      : hasSubmitted
                      ? `Update Offer · PKR ${initialOffer}`
                      : `Accept PKR ${initialOffer}`}
                  </Btn>
                </div>
              </>
            );
          })()}
        </BottomSheet>
      </>
    );
  }

  if (screen === "accepted" || screen === "pin") {
    const targetRide = selectedRide;
    const isOngoing = targetRide?.status === "ONGOING";
    const passengerName = targetRide?.passenger?.name || "Passenger";
    const passengerPhone = targetRide?.passenger?.phone_number || "Unlocked";
    const pickupLoc = targetRide?.pickup_location || "Hayatabad Phase 3, Peshawar";

    return shell(
      <>
        <div className="driver-pin-map">
          <Map
            driver
            active
            pickupPoint={driverRidePickup}
            dropoffPoint={driverRideDropoff}
            routeInfo={driverRouteInfo}
            label={
              driverRouteInfo
                ? `${driverRouteInfo.distanceKm.toFixed(1)} km · ~${driverRouteInfo.durationMin} min`
                : undefined
            }
          />
          <div className="pickup-arrived-bar">
            <Btn variant="secondary" className="icon-btn" icon="arrow" onClick={() => setScreen("home")} />
            <div>
              <b>
                {isOngoing ? "Trip in Progress" : "Pickup"} · {pickupLoc.split(",")[0]}
              </b>
            </div>
            <Btn
              variant="danger"
              className="sos-btn"
              style={{ height: 28, padding: "0 10px", fontSize: 11 }}
              onClick={() => setSosModalOpen(true)}
            >
              SOS
            </Btn>
            <a
              href={`tel:${passengerPhone}`}
              className="btn btn-secondary circle-btn hs-call-link"
              title={`Call ${passengerName} (${passengerPhone})`}
            >
              <Icon name="phone" size={16} />
            </a>
          </div>
        </div>
        <BottomSheet className="driver-pin-sheet">
          {(isEmergencyActive || targetRide?.is_emergency) && (
            <EmergencyActiveBanner rideId={targetRide?.id} isDriver onOpenModal={() => setSosModalOpen(true)} />
          )}
          <div className="pin-sheet-icon">
            <Icon name="shield" size={24} />
          </div>
          <div className="pin-sheet-heading">
            <small>
              BID ACCEPTED · RIDE #{targetRide?.id || "LIVE"}
            </small>
            <b>{isOngoing ? "Trip in Progress · PIN Verified" : "Enter 4-Digit Trip PIN to Start"}</b>
            <small style={{ color: "#0f8a5f", fontWeight: 700, marginTop: 2 }}>
              Passenger: {passengerName} · Contact (Unlocked): {passengerPhone}
            </small>
          </div>
          {pinError && (
            <div className="hs-inline-error-toast" role="alert">
              <span>{pinError}</span>
              <button type="button" onClick={() => setPinError(null)} aria-label="Dismiss PIN error">
                ✕
              </button>
            </div>
          )}
          {isOngoing ? (
            <div className="info-card" style={{ margin: "12px 0" }}>
              <Icon name="check" size={20} />
              <span>
                <b>Trip in Progress</b>
                <small>Passenger PIN verified. Drive safely through Peshawar.</small>
              </span>
            </div>
          ) : (
            <>
              <DriverPinInput
                value={driverPin}
                onChange={(pin) => {
                  setPinError(null);
                  setDriverPin(pin);
                }}
                onComplete={(pin) => handleVerifyPinAndStart(pin)}
                error={Boolean(pinError)}
              />
              <div className="pin-help">
                <Icon name="shield" size={18} />
                <span>Ask {passengerName} verbally for their 4-digit Trip PIN before starting.</span>
              </div>
            </>
          )}
          <div className="driver-pin-action-row">
            <Btn
              disabled={isStartingRide}
              onClick={() => handleVerifyPinAndStart()}
              data-testid="driver-start-trip-btn"
            >
              {isStartingRide ? "Verifying PIN..." : isOngoing ? "Active Trip" : "Start Trip"}
            </Btn>
            <a
              href={`tel:${passengerPhone}`}
              className="btn btn-secondary hs-call-link"
              data-testid="call-passenger-btn"
              title={`Call ${passengerName} (${passengerPhone})`}
            >
              <Icon name="phone" size={15} /> Call Passenger
            </a>
          </div>
        </BottomSheet>
      </>
    );
  }

  if (screen === "active") {
    return shell(
      <>
        <div className="ride-map active-map">
          <Map
            driver
            active
            pickupPoint={driverRidePickup}
            dropoffPoint={driverRideDropoff}
            routeInfo={driverRouteInfo}
            label={
              driverRouteInfo
                ? `${driverRouteInfo.distanceKm.toFixed(1)} km · ~${driverRouteInfo.durationMin} min`
                : "In Progress · Peshawar"
            }
          />
          <div className="nav-instruction">
            <span>↗</span>
            <div>
              <small>IN 300 METRES</small>
              <b>Continue onto University Road, Peshawar</b>
            </div>
          </div>
          <div className="ride-top lower">
            <Chip>RIDE IN PROGRESS</Chip>
            <Btn variant="danger" className="sos-btn" onClick={() => setSosModalOpen(true)}>
              SOS
            </Btn>
          </div>
        </div>
        <BottomSheet>
          {(isEmergencyActive || selectedRide?.is_emergency) && (
            <EmergencyActiveBanner rideId={selectedRide?.id} isDriver onOpenModal={() => setSosModalOpen(true)} />
          )}
          <div className="trip-progress">
            <div>
              <small>DESTINATION</small>
              <b>{selectedRide?.dropoff_location || "University Road, Peshawar"}</b>
              <span>Agreed Fare</span>
            </div>
            <b>PKR {selectedRide?.final_fare || selectedRide?.initial_offer || 450}</b>
          </div>
          <div className="driver-line compact">
            <span className="avatar">{getInitials(selectedRide?.passenger?.name)}</span>
            <div>
              <b>{selectedRide?.passenger?.name || "Passenger"}</b>
              <small>Contact: {selectedRide?.passenger?.phone_number || "Verified"}</small>
            </div>
            {selectedRide?.passenger?.phone_number && (
              <a
                href={`tel:${selectedRide.passenger.phone_number}`}
                className="hs-call-pill"
                title={`Call ${selectedRide.passenger.name}`}
              >
                <Icon name="phone" size={14} /> Call Passenger
              </a>
            )}
          </div>
          <Btn className="slide-complete-trip" onClick={handleCompleteTrip}>
            <span>››</span> Complete Trip & Collect Cash <span>››</span>
          </Btn>
        </BottomSheet>
      </>
    );
  }

  if (screen === "complete") {
    const grossFare = selectedRide?.final_fare || selectedRide?.initial_offer || 450;
    const commissionFee = Math.round(grossFare * PLATFORM_COMMISSION_RATE);
    const driverNet = grossFare - commissionFee;
    return shell(
      <div className="driver-settlement-screen">
        <div className="settlement-modal">
          <div className="settlement-check">
            <Icon name="check" size={30} />
          </div>
          <div className="settlement-heading">
            <small>TRIP COMPLETE · PESHAWAR</small>
            <b>Trip Completed Successfully</b>
          </div>
          <div className="cash-collection">
            <small>COLLECT CASH FROM {(selectedRide?.passenger?.name || "PASSENGER").toUpperCase()}</small>
            <b>PKR {grossFare}</b>
            <span>
              <Icon name="wallet" size={15} /> Cash payment
            </span>
          </div>
          <div className="settlement-breakdown">
            <div>
              <span>Agreed Fare</span>
              <b>PKR {grossFare}</b>
            </div>
            <div className="fee">
              <span>
                Platform Commission ({PLATFORM_COMMISSION_PERCENT}%)
                <small>Consistent with Admin Commission Ledger</small>
              </span>
              <b>− PKR {commissionFee}</b>
            </div>
            <div>
              <span>Your Net Earnings</span>
              <b style={{ color: "var(--green)" }}>PKR {driverNet}</b>
            </div>
          </div>
          <div className="passenger-rating">
            <b>Rate {selectedRide?.passenger?.name || "Passenger"}</b>
            <small>How was your passenger?</small>
            <div>
              {[1, 2, 3, 4, 5].map((star) => (
                <Btn
                  key={star}
                  variant="ghost"
                  className={`settlement-star ${star <= passengerRating ? "filled" : ""}`}
                  onClick={() => setPassengerRating(star)}
                >
                  <Icon name="star" size={29} />
                </Btn>
              ))}
            </div>
          </div>
          <Btn
            className="cash-collected"
            onClick={() => {
              updateDriverRide(null);
              setOnline(true);
              setScreen("home");
            }}
          >
            Cash Collected & Go Online
          </Btn>
        </div>
      </div>
    );
  }

  if (screen === "rides") {
    return shell(
      <div className="standard-page with-nav">
        <PageHeader title="My Peshawar Trips" />
        <div className="segmented">
          <b>Today</b>
          <span>History</span>
          <span>Deliveries</span>
        </div>
        {completedHistory.length > 0 ? (
          completedHistory.map((r) => (
            <RideHistory
              key={r.id}
              status={r.status}
              date={r.service_type === "parcel" ? "Local Delivery / Parcel" : "Passenger Ride"}
              route={`${r.pickup_location.split(",")[0]} → ${r.dropoff_location.split(",")[0]}`}
              driverText={`Net after ${PLATFORM_COMMISSION_PERCENT}% fee`}
              fare={`PKR ${r.final_fare || r.initial_offer}`}
            />
          ))
        ) : (
          <>
            <RideHistory
              status="Completed"
              date="Today"
              route="Hayatabad Phase 3 → University Road"
              driverText={`${driver.vehicle_type || "Vehicle"} · ${driver.plate_number || "P-1234"}`}
              fare="PKR 450"
            />
            <RideHistory
              status="Completed"
              date="Yesterday"
              route="Board Bazar → Saddar"
              driverText={`${driver.vehicle_type || "Vehicle"} · ${driver.plate_number || "P-1234"}`}
              fare="PKR 320"
            />
          </>
        )}
      </div>,
      "rides"
    );
  }

  if (screen === "earnings") {
    return shell(
      <div className="standard-page with-nav">
        <PageHeader title="Earnings" action={<Btn variant="ghost">This week</Btn>} />
        <div className="earnings-card">
          <small>AVAILABLE TO WITHDRAW</small>
          <b>PKR 12,840</b>
          <Btn variant="secondary">Withdraw earnings</Btn>
        </div>
        <div className="driver-stats light">
          <span>
            <b>PKR 18.4k</b>
            <small>This week</small>
          </span>
          <span>
            <b>34</b>
            <small>Trips</small>
          </span>
          <span>
            <b>{PLATFORM_COMMISSION_PERCENT}%</b>
            <small>Platform Cut</small>
          </span>
        </div>
        <div className="menu-card">
          <MenuRow
            icon="wallet"
            title="Driver wallet & commission top-up"
            detail={`Flat ${PLATFORM_COMMISSION_PERCENT}% commission · Recharge now`}
            onClick={() => setScreen("walletTopUp")}
          />
          <MenuRow icon="card" title="Withdrawal method" detail="JazzCash Peshawar" />
        </div>
      </div>,
      "earnings"
    );
  }

  if (screen === "walletTopUp") {
    return shell(
      <div className="driver-wallet-page">
        <PageHeader title="HumSafar Driver Wallet" back={() => setScreen("earnings")} />
        <div className="negative-balance-card">
          <div className="wallet-balance-top">
            <span>
              <small>COMMISSION BALANCE</small>
              <b>PKR -340</b>
            </span>
            <Chip tone="red">TOP-UP DUE</Chip>
          </div>
          <div className="commission-alert">
            <Icon name="chart" size={18} />
            <span>
              <b>Platform Commission ({PLATFORM_COMMISSION_PERCENT}%)</b>
              <small>Flat {PLATFORM_COMMISSION_PERCENT}% commission per completed trip.</small>
            </span>
          </div>
        </div>
        <div className="gateway-list">
          {(["JazzCash", "Easypaisa", "Card"] as const).map((gw) => (
            <Btn
              key={gw}
              variant="secondary"
              className={topUpMethod === gw ? "selected" : ""}
              onClick={() => setTopUpMethod(gw)}
            >
              <span>
                <b>{gw}</b>
              </span>
              <i className={topUpMethod === gw ? "radio selected" : "radio"} />
            </Btn>
          ))}
        </div>
        <div className="topup-amounts">
          {[500, 1000, 2000].map((amount) => (
            <Btn
              key={amount}
              variant="secondary"
              className={topUpAmount === amount ? "selected" : ""}
              onClick={() => setTopUpAmount(amount)}
            >
              PKR {amount.toLocaleString()}
            </Btn>
          ))}
        </div>
        <Btn className="recharge-wallet">Recharge Wallet via {topUpMethod}</Btn>
        <Btn variant="ghost" className="commission-link">
          Platform Commission Rate: {PLATFORM_COMMISSION_PERCENT}% per trip
        </Btn>
      </div>
    );
  }

  if (screen === "notifications") {
    return shell(
      <div className="standard-page with-nav">
        <PageHeader title="Notifications" />
        <Notice icon="gift" title="Peshawar peak quest" text="High demand along University Road & Hayatabad Phase 3." time="Now" />
        <Notice icon="shield" title="WSM Policy" text={isFemaleVerified ? "Women Safe Mode rides enabled on your account." : "Women Safe Mode rides are exclusively matched with verified female drivers."} time="1h" />
        <Notice icon="doc" title="Commission transparency" text={`Flat ${PLATFORM_COMMISSION_PERCENT}% platform commission applies to all trips.`} time="1d" />
      </div>,
      "notifications"
    );
  }

  return shell(
    <div className="standard-page with-nav">
      <PageHeader title="Driver Profile" />
      <div className="profile-card">
        <span className="avatar large">{getInitials(driver.name)}</span>
        <div>
          <b>{driver.name}</b>
          <small>
            {driver.vehicle_type || "Mini Car"} · {driver.plate_number || "P-1234"}
          </small>
          <Chip tone={driver.is_verified ? "green" : "amber"}>
            {driver.rating.toFixed(2)} · {driver.is_verified ? "KYC Verified" : "Pending KYC"}
          </Chip>
        </div>
      </div>
      <div style={{ marginBottom: 6 }}>{renderDriverWsmBanner()}</div>
      <div className="menu-card">
        <MenuRow icon="car" title="Vehicle & KP Plate" detail={`${driver.vehicle_type || "Mini Car"} · ${driver.plate_number || "P-1234"}`} />
        <MenuRow icon="pin" title="Operating City" detail="Peshawar, Khyber Pakhtunkhwa" />
        <MenuRow icon="chart" title="Commission Tier" detail={`Flat ${PLATFORM_COMMISSION_PERCENT}% platform fee`} />
      </div>
      <Btn variant="danger" onClick={onLogout} icon="logout" style={{ marginTop: 12 }}>
        Sign Out
      </Btn>
    </div>,
    "profile"
  );
}

type AdminSection =
  | "Drivers & KYC" | "Overview" | "Live rides" | "Passengers" | "Vehicles"
  | "Rides" | "Finance" | "Safety & SOS" | "Support" | "Promos" | "Analytics" | "Security";

const adminNav: [AdminSection, IconName][] = [
  ["Drivers & KYC", "shield"],
  ["Overview", "home"],
  ["Live rides", "location"],
  ["Passengers", "users"],
  ["Vehicles", "car"],
  ["Rides", "rides"],
  ["Finance", "wallet"],
  ["Safety & SOS", "sos"],
  ["Support", "chat"],
  ["Promos", "gift"],
  ["Analytics", "chart"],
  ["Security", "settings"],
];

function AdminApp({ currentUser, onLogout }: { currentUser: User; onLogout: () => void }) {
  const [section, setSection] = useState<AdminSection>("Drivers & KYC");
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [drivers, setDrivers] = useState<DriverKYC[]>([]);
  const [passengers, setPassengers] = useState<AdminPassenger[]>([]);
  const [emergencies, setEmergencies] = useState<EmergencyRide[]>([]);
  const [adminRides, setAdminRides] = useState<Ride[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "verified" | "suspended">("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);
  const [resolvingSosId, setResolvingSosId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: "green" | "red" | "info" } | null>(null);
  const [sosModalOpen, setSosModalOpen] = useState<boolean>(false);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);

  const loadAdminData = useCallback(async () => {
    try {
      const [s, d, e, r, p] = await Promise.all([
        api.getAdminStats(),
        api.getAdminDrivers(),
        api.getAdminEmergencies(),
        api.getAdminRides(),
        api.getAdminPassengers(),
      ]);
      setStats(s);
      setDrivers(d);
      setEmergencies(e);
      setAdminRides(r);
      setPassengers(p);
    } catch (err) {
      console.error("Failed to fetch admin data:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdminData();
    const interval = setInterval(loadAdminData, 6000);
    return () => clearInterval(interval);
  }, [loadAdminData]);

  // Real-time WebSocket sync for Admin KPIs, KYC updates, and SOS alerts
  useGlobalRidesWebSocket(true, (event: WebSocketEvent) => {
    if (
      [
        "EMERGENCY_TRIGGERED",
        "EMERGENCY_RESOLVED",
        "DRIVER_KYC_UPDATED",
        "RIDE_REQUESTED",
        "RIDE_UPDATED",
        "RIDE_COMPLETED",
      ].includes(event.event)
    ) {
      loadAdminData();
    }
  });

  const handleVerifyDriver = async (driverId: number, isVerified: boolean) => {
    setActionLoadingId(driverId);
    try {
      const updated = await api.verifyDriverKYC(driverId, isVerified);
      setDrivers((prev) =>
        prev.map((d) =>
          d.id === driverId ? { ...d, is_verified: updated.is_verified, is_active: updated.is_active } : d
        )
      );
      await loadAdminData();
      const targetDriver = drivers.find((d) => d.id === driverId);
      setToast({
        message: isVerified
          ? `✓ ${targetDriver?.name || `Driver #${driverId}`} verified and approved for Peshawar dispatch!`
          : `${targetDriver?.name || `Driver #${driverId}`} KYC revoked (moved to Pending KYC).`,
        tone: isVerified ? "green" : "red",
      });
      setTimeout(() => setToast(null), 4000);
    } catch (err) {
      console.error("Verify KYC failed:", err);
      setToast({ message: "Failed to update driver KYC status", tone: "red" });
      setTimeout(() => setToast(null), 4000);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleSuspendDriver = async (driverId: number) => {
    setActionLoadingId(driverId);
    try {
      await api.suspendDriver(driverId);
      await loadAdminData();
      const targetDriver = drivers.find((d) => d.id === driverId);
      setToast({
        message: `✕ ${targetDriver?.name || `Driver #${driverId}`} has been suspended.`,
        tone: "red",
      });
      setTimeout(() => setToast(null), 4000);
    } catch (err) {
      console.error("Suspend driver failed:", err);
      setToast({ message: "Failed to suspend driver", tone: "red" });
      setTimeout(() => setToast(null), 4000);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleResolveSos = async (rideId: number) => {
    setResolvingSosId(rideId);
    try {
      await api.resolveAdminSOS(rideId);
      await loadAdminData();
      setToast({
        message: `✓ Emergency SOS on Ride #HS-${rideId} marked investigated & resolved.`,
        tone: "green",
      });
      setTimeout(() => setToast(null), 4000);
    } catch (err) {
      console.error("Resolve SOS failed:", err);
      setToast({ message: "Failed to resolve SOS incident", tone: "red" });
      setTimeout(() => setToast(null), 4000);
    } finally {
      setResolvingSosId(null);
    }
  };

  // Consistent driver counts matching backend /admin/stats 1:1
  const pendingCount = drivers.filter((d) => !d.is_verified && d.is_active).length;
  const verifiedCount = drivers.filter((d) => d.is_verified && d.is_active).length;
  const suspendedCount = drivers.filter((d) => !d.is_active).length;

  // Single source of truth for SOS alerts across KPI card, red banner, orange banner, and modal
  const activeSosCount = emergencies.length;
  const primarySos = emergencies[0] || null;
  const commissionPct = Math.round((stats?.commission_rate ?? PLATFORM_COMMISSION_RATE) * 100);

  const filteredDrivers = drivers.filter((driver) => {
    if (statusFilter === "pending" && (driver.is_verified || !driver.is_active)) return false;
    if (statusFilter === "verified" && (!driver.is_verified || !driver.is_active)) return false;
    if (statusFilter === "suspended" && driver.is_active) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        driver.name.toLowerCase().includes(q) ||
        driver.phone_number.toLowerCase().includes(q) ||
        (driver.vehicle_type || "").toLowerCase().includes(q) ||
        (driver.plate_number || "").toLowerCase().includes(q) ||
        driver.gender.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="admin-web-shell">
      {sidebarOpen && (
        <div
          className="admin-sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`admin-sidebar ${sidebarOpen ? "open" : ""}`} aria-label="Admin navigation">
        <div className="admin-brand-header">
          <div className="admin-brand-logo">HS</div>
          <div className="admin-brand-info">
            <b>HUMSAFAR</b>
            <small>Peshawar Operations</small>
          </div>
          <button
            type="button"
            className="admin-sidebar-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation menu"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <nav className="admin-nav-group">
          {adminNav.map(([sec, icon]) => {
            const isActive = section === sec;
            const badge =
              sec === "Drivers & KYC" && pendingCount > 0
                ? { count: pendingCount, tone: "amber" }
                : sec === "Safety & SOS" && activeSosCount > 0
                ? { count: activeSosCount, tone: "red" }
                : null;

            return (
              <button
                key={sec}
                type="button"
                className={`admin-nav-item ${isActive ? "active" : ""}`}
                onClick={() => {
                  setSection(sec);
                  setSidebarOpen(false);
                }}
              >
                <Icon name={icon} size={15} />
                <span>{sec}</span>
                {badge && <span className={`admin-nav-badge ${badge.tone}`}>{badge.count}</span>}
              </button>
            );
          })}
        </nav>

        <div className="admin-sidebar-footer">
          <div className="admin-sys-status">
            <span className="dot" />
            <span>Peshawar API Live</span>
          </div>
          <div style={{ fontSize: 10, color: "#8da49c", marginBottom: 6 }}>
            Admin: {currentUser.name}
          </div>
          <button
            type="button"
            className="prod-signout-btn"
            style={{ width: "100%", justifyContent: "center" }}
            onClick={onLogout}
          >
            <Icon name="logout" size={13} /> Sign Out
          </button>
        </div>
      </aside>

      <main className="admin-main-viewport">
        {/* Mobile (<768px) Hamburger Header Bar */}
        <div className="admin-mobile-topbar">
          <button
            type="button"
            className="admin-menu-toggle"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open admin menu"
            aria-expanded={sidebarOpen}
          >
            <Icon name="menu" size={20} />
          </button>
          <div className="admin-mobile-topbar-title">
            <b>{section}</b>
            <small>HumSafar Admin · Peshawar</small>
          </div>
          <div className="admin-mobile-topbar-badges">
            {activeSosCount > 0 && (
              <button
                type="button"
                className="admin-nav-badge red"
                style={{ border: 0, cursor: "pointer" }}
                onClick={() => setSosModalOpen(true)}
              >
                {activeSosCount} SOS
              </button>
            )}
            {pendingCount > 0 && (
              <button
                type="button"
                className="admin-nav-badge amber"
                style={{ border: 0, cursor: "pointer" }}
                onClick={() => setSection("Drivers & KYC")}
              >
                {pendingCount} KYC
              </button>
            )}
          </div>
        </div>

        {/* Top Metric Bar — 100% synced with live DB */}
        <div className="admin-metric-bar">
          <div className="admin-metric-card">
            <div className="metric-header">
              <span className="metric-icon-wrap green">
                <Icon name="rides" size={20} />
              </span>
              <span className="metric-badge">Peshawar DB</span>
            </div>
            <div className="metric-body">
              <span className="metric-label">TOTAL PLATFORM RIDES</span>
              <b className="metric-value">{stats ? stats.total_rides.toLocaleString() : "..."}</b>
              <span className="metric-subtext">
                <strong className="text-emerald">{stats?.active_rides ?? 0} active</strong> ·{" "}
                {stats?.requested_rides ?? 0} open · {stats?.completed_rides ?? 0} completed
              </span>
            </div>
          </div>

          <div className="admin-metric-card">
            <div className="metric-header">
              <span className="metric-icon-wrap blue">
                <Icon name="car" size={20} />
              </span>
              <span className="metric-badge">{pendingCount} Pending KYC</span>
            </div>
            <div className="metric-body">
              <span className="metric-label">VERIFIED PESHAWAR FLEET</span>
              <b className="metric-value">{verifiedCount}</b>
              <span className="metric-subtext">
                <strong className="text-amber">{pendingCount} Pending KYC</strong> · {suspendedCount} Suspended
              </span>
            </div>
          </div>

          <div className="admin-metric-card">
            <div className="metric-header">
              <span className="metric-icon-wrap amber">
                <Icon name="wallet" size={20} />
              </span>
              <span className="metric-badge">{commissionPct}% Platform Cut</span>
            </div>
            <div className="metric-body">
              <span className="metric-label">COMMISSION LEDGER ({commissionPct}%)</span>
              <b className="metric-value">
                PKR {stats ? Math.round(stats.platform_commission).toLocaleString() : "..."}
              </b>
              <span className="metric-subtext">
                Gross: PKR {stats ? Math.round(stats.total_revenue).toLocaleString() : "0"} ·{" "}
                {stats?.completed_rides ?? 0} completed
              </span>
            </div>
          </div>

          <div
            className={`admin-metric-card ${activeSosCount > 0 ? "emergency-active" : ""}`}
            onClick={() => setSosModalOpen(true)}
            style={{ cursor: "pointer" }}
            title="Click to open Peshawar Emergency SOS Console"
          >
            <div className="metric-header">
              <span className={`metric-icon-wrap ${activeSosCount > 0 ? "red alert-pulse" : "green"}`}>
                <Icon name="sos" size={20} />
              </span>
              <span className={`metric-badge ${activeSosCount > 0 ? "badge-red" : "badge-green"}`}>
                {activeSosCount > 0 ? "P1 CRITICAL" : "NORMAL"}
              </span>
            </div>
            <div className="metric-body">
              <span className="metric-label">ACTIVE EMERGENCIES / SOS</span>
              <b className="metric-value" style={{ color: activeSosCount > 0 ? "#dc2626" : "#0f8a66" }}>
                {activeSosCount} Active
              </b>
              <span className="metric-subtext">
                {activeSosCount > 0 ? (
                  <span className="text-red font-bold">⚠️ Urgent Incident Active · Open Console →</span>
                ) : (
                  <span className="text-emerald">✓ All Clear · No active SOS triggers</span>
                )}
              </span>
            </div>
          </div>
        </div>

        {/* Synced Red Emergency Alert Banner */}
        {activeSosCount > 0 && primarySos && (
          <div className="admin-sos-alert-banner">
            <div className="sos-banner-left">
              <span className="sos-banner-icon">
                <Icon name="sos" size={24} />
              </span>
              <div>
                <div className="sos-banner-title">
                  <span className="pulse-red-dot" /> CRITICAL SAFETY ALERT: {activeSosCount} Active SOS Reported
                </div>
                <div className="sos-banner-desc">
                  Ride #HS-{primarySos.id} ({primarySos.pickup_location} → {primarySos.dropoff_location}) triggered a
                  distress beacon. KP Police 15 & Rescue 1122 dispatch ready.
                </div>
              </div>
            </div>
            <button type="button" className="sos-banner-action-btn" onClick={() => setSosModalOpen(true)}>
              <Icon name="shield" size={16} /> Open Emergency Console
            </button>
          </div>
        )}

        {section === "Drivers & KYC" ? (
          <div className="admin-kyc-panel">
            <div className="admin-kyc-header">
              <div>
                <div className="admin-panel-title-row">
                  <h2>Peshawar Driver KYC Verification & Compliance</h2>
                  <span className="kyc-count-chip">{filteredDrivers.length} Drivers</span>
                </div>
                <p className="admin-panel-subtitle">
                  Phone numbers are privacy-masked in the fleet table and unmasked only inside authorized SOS views.
                </p>
              </div>
              <div className="admin-kyc-header-actions">
                <button
                  type="button"
                  className="admin-btn-secondary"
                  onClick={() => {
                    setRefreshing(true);
                    loadAdminData().finally(() => setRefreshing(false));
                  }}
                >
                  <span className={`refresh-icon ${refreshing ? "spin" : ""}`}>↻</span> Refresh Data
                </button>
              </div>
            </div>

            <div className="admin-kyc-controls">
              <div className="admin-filter-tabs">
                <button
                  type="button"
                  className={`filter-tab ${statusFilter === "all" ? "active" : ""}`}
                  onClick={() => setStatusFilter("all")}
                >
                  All Drivers <span className="tab-pill">{drivers.length}</span>
                </button>
                <button
                  type="button"
                  className={`filter-tab ${statusFilter === "pending" ? "active" : ""}`}
                  onClick={() => setStatusFilter("pending")}
                >
                  Pending KYC <span className="tab-pill pending">{pendingCount}</span>
                </button>
                <button
                  type="button"
                  className={`filter-tab ${statusFilter === "verified" ? "active" : ""}`}
                  onClick={() => setStatusFilter("verified")}
                >
                  Verified <span className="tab-pill verified">{verifiedCount}</span>
                </button>
                <button
                  type="button"
                  className={`filter-tab ${statusFilter === "suspended" ? "active" : ""}`}
                  onClick={() => setStatusFilter("suspended")}
                >
                  Suspended <span className="tab-pill suspended">{suspendedCount}</span>
                </button>
              </div>

              <div className="admin-search-box">
                <Icon name="search" size={16} />
                <input
                  type="text"
                  placeholder="Search Peshawar driver, vehicle, or KP plate..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="admin-search-input"
                />
                {searchQuery && (
                  <button type="button" className="clear-search-btn" onClick={() => setSearchQuery("")}>
                    <Icon name="close" size={13} />
                  </button>
                )}
              </div>
            </div>

            <div className="admin-table-container">
              <table className="admin-custom-table">
                <thead>
                  <tr>
                    <th>DRIVER NAME</th>
                    <th>PHONE (MASKED)</th>
                    <th>VEHICLE & KP PLATE</th>
                    <th>GENDER</th>
                    <th>VERIFICATION STATUS</th>
                    <th style={{ textAlign: "right" }}>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="table-empty-cell">
                        Loading Peshawar drivers from database...
                      </td>
                    </tr>
                  ) : filteredDrivers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="table-empty-cell">
                        No drivers match the current filter.
                      </td>
                    </tr>
                  ) : (
                    filteredDrivers.map((driver) => {
                      const isPending = !driver.is_verified && driver.is_active;
                      const isVerified = driver.is_verified && driver.is_active;
                      const isSuspended = !driver.is_active;
                      const isBusy = actionLoadingId === driver.id;

                      return (
                        <tr key={driver.id} className={`driver-row ${isPending ? "row-pending" : ""}`}>
                          <td>
                            <div className="driver-identity-cell">
                              <span
                                className={`driver-table-avatar ${
                                  driver.gender === "female" ? "avatar-female" : "avatar-male"
                                }`}
                              >
                                {getInitials(driver.name)}
                              </span>
                              <div className="driver-name-col">
                                <b className="driver-fullname">{driver.name}</b>
                                <span className="driver-id-tag">ID: #DRV-{driver.id.toString().padStart(3, "0")}</span>
                              </div>
                            </div>
                          </td>

                          <td>
                            <span className="driver-phone-badge" title="Masked for driver privacy">
                              <Icon name="phone" size={12} /> {maskPhone(driver.phone_number)}
                            </span>
                          </td>

                          <td>
                            <div className="driver-vehicle-cell">
                              <span className="vehicle-icon-pill">
                                <Icon
                                  name={
                                    driver.vehicle_type?.toLowerCase().includes("bike")
                                      ? "bike"
                                      : "car"
                                  }
                                  size={14}
                                />
                              </span>
                              <span className="vehicle-name-label">
                                {driver.vehicle_type || "Mini Car"} · <b>{driver.plate_number || "P-1234"}</b>
                              </span>
                            </div>
                          </td>

                          <td>
                            <div className="driver-gender-cell">
                              <span className={`gender-badge ${driver.gender}`}>
                                {driver.gender === "female" ? "Female" : "Male"}
                              </span>
                              {driver.gender === "female" && (
                                <span className="wsm-qualified-tag">WSM Qualified</span>
                              )}
                            </div>
                          </td>

                          <td>
                            {isVerified ? (
                              <span className="kyc-status-pill verified">
                                <Icon name="check" size={13} /> Verified
                              </span>
                            ) : isPending ? (
                              <span className="kyc-status-pill pending">
                                <span className="kyc-pulse-dot" /> Pending KYC
                              </span>
                            ) : (
                              <span className="kyc-status-pill suspended">
                                <Icon name="close" size={12} /> Suspended
                              </span>
                            )}
                          </td>

                          <td>
                            <div className="driver-action-buttons">
                              {isPending && (
                                <>
                                  <button
                                    type="button"
                                    className="btn-kyc-action approve"
                                    onClick={() => handleVerifyDriver(driver.id, true)}
                                    disabled={isBusy}
                                  >
                                    <Icon name="check" size={13} />
                                    {isBusy ? "Saving..." : "Approve / Verify"}
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-kyc-action suspend"
                                    onClick={() => handleSuspendDriver(driver.id)}
                                    disabled={isBusy}
                                  >
                                    <Icon name="close" size={12} /> Suspend
                                  </button>
                                </>
                              )}

                              {isVerified && (
                                <>
                                  <button
                                    type="button"
                                    className="btn-kyc-action suspend"
                                    onClick={() => handleSuspendDriver(driver.id)}
                                    disabled={isBusy}
                                  >
                                    <Icon name="close" size={12} /> {isBusy ? "Saving..." : "Suspend"}
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-kyc-action revoke"
                                    onClick={() => handleVerifyDriver(driver.id, false)}
                                    disabled={isBusy}
                                  >
                                    Revoke KYC
                                  </button>
                                </>
                              )}

                              {isSuspended && (
                                <button
                                  type="button"
                                  className="btn-kyc-action approve"
                                  onClick={() => handleVerifyDriver(driver.id, true)}
                                  disabled={isBusy}
                                >
                                  <Icon name="check" size={13} /> {isBusy ? "Saving..." : "Re-activate & Verify"}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : section === "Overview" ? (
          <AdminOverview
            setSection={setSection}
            stats={stats}
            rides={adminRides}
            activeSosCount={activeSosCount}
            pendingCount={pendingCount}
            verifiedCount={verifiedCount}
            adminName={currentUser.name}
          />
        ) : section === "Live rides" ? (
          <LiveRides rides={adminRides} activeSosCount={activeSosCount} onOpenSos={() => setSosModalOpen(true)} />
        ) : section === "Safety & SOS" ? (
          <SafetyAdmin
            emergencies={emergencies}
            resolvingSosId={resolvingSosId}
            onResolveSos={handleResolveSos}
            onOpenConsole={() => setSosModalOpen(true)}
          />
        ) : section === "Finance" ? (
          <FinanceAdmin stats={stats} rides={adminRides} commissionPct={commissionPct} />
        ) : (
          <GenericAdmin section={section} drivers={drivers} passengers={passengers} rides={adminRides} />
        )}
      </main>

      {toast && (
        <div className={`admin-floating-toast toast-${toast.tone}`}>
          <span>{toast.message}</span>
          <button type="button" onClick={() => setToast(null)}>
            ✕
          </button>
        </div>
      )}

      {/* Authorized Admin Emergency SOS Console (Unmasked Contacts ONLY Here) */}
      {sosModalOpen && (
        <div className="admin-sos-modal-overlay" onClick={() => setSosModalOpen(false)}>
          <div className="admin-sos-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="sos-modal-header">
              <div className="sos-modal-icon">
                <Icon name="sos" size={28} />
              </div>
              <div>
                <h3>PESHAWAR EMERGENCY SOS RESPONSE CONSOLE</h3>
                <p>
                  {activeSosCount > 0
                    ? `${activeSosCount} Active Distress Beacon(s) · Authorized Admin Contact Reveal`
                    : "All Clear · 0 Active Emergency Incidents in Peshawar"}
                </p>
              </div>
              <button type="button" className="sos-modal-close" onClick={() => setSosModalOpen(false)}>
                ✕
              </button>
            </div>

            <div className="sos-modal-body">
              {emergencies.length === 0 ? (
                <div className="info-card" style={{ margin: 0 }}>
                  <Icon name="check" size={22} />
                  <span>
                    <b>No active SOS emergencies</b>
                    <small>All Peshawar rides are currently operating normally.</small>
                  </span>
                </div>
              ) : (
                emergencies.map((emg) => (
                  <div key={emg.id} style={{ marginBottom: 14 }}>
                    <div className="sos-info-grid">
                      <div className="sos-info-block">
                        <span className="info-label">PASSENGER IN DISTRESS (UNMASKED)</span>
                        <b className="info-val">{emg.passenger_name}</b>
                        <span className="info-sub">
                          {emg.passenger_phone} · Ride #HS-{emg.id}
                        </span>
                      </div>
                      <div className="sos-info-block">
                        <span className="info-label">ASSIGNED DRIVER (UNMASKED)</span>
                        <b className="info-val">{emg.driver_name || "Unassigned"}</b>
                        <span className="info-sub">
                          {emg.driver_vehicle || "Vehicle"} · {emg.driver_plate || "KP"} ·{" "}
                          {emg.driver_phone || "N/A"}
                        </span>
                      </div>
                      <div className="sos-info-block">
                        <span className="info-label">PESHAWAR ROUTE & LOCATION</span>
                        <b className="info-val">
                          {emg.pickup_location} → {emg.dropoff_location}
                        </b>
                        <span className="info-sub">GPS Fix: {emg.gps_coordinates}</span>
                      </div>
                      <div className="sos-info-block">
                        <span className="info-label">BEACON STATUS</span>
                        <b className="info-val text-red">ACTIVE DISTRESS BROADCAST ({emg.status})</b>
                        <span className="info-sub">Peshawar P1 Safety Alert</span>
                      </div>
                    </div>

                    <div className="sos-emergency-dial-row" style={{ marginTop: 12 }}>
                      <a href="tel:15" className="btn-emergency-dial police">
                        <Icon name="phone" size={16} /> Dial 15 (KP Police Emergency)
                      </a>
                      <a href="tel:1122" className="btn-emergency-dial rescue">
                        <Icon name="phone" size={16} /> Dial 1122 (Peshawar Rescue)
                      </a>
                    </div>

                    <div style={{ marginTop: 10, display: "flex", justifyContent: "flex-end" }}>
                      <button
                        type="button"
                        className="btn-mark-resolved"
                        disabled={resolvingSosId === emg.id}
                        onClick={() => handleResolveSos(emg.id)}
                      >
                        <Icon name="check" size={14} />{" "}
                        {resolvingSosId === emg.id ? "Resolving..." : `Resolve SOS #HS-${emg.id}`}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="sos-modal-footer">
              <button type="button" className="btn-modal-cancel" onClick={() => setSosModalOpen(false)}>
                Close Console
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function AdminOverview({
  setSection,
  stats,
  rides,
  activeSosCount,
  pendingCount,
  verifiedCount,
  adminName,
}: {
  setSection: (x: AdminSection) => void;
  stats: AdminStats | null;
  rides: Ride[];
  activeSosCount: number;
  pendingCount: number;
  verifiedCount: number;
  adminName: string;
}) {
  const overviewMarkers = useMemo<ExtraMapMarker[]>(
    () =>
      rides.map((r, idx) => {
        const pt = resolveKnownPoint(r.pickup_location, idx);
        return {
          id: `ov-${r.id}`,
          lat: pt.lat,
          lng: pt.lng,
          title: `#HS-${r.id} (${r.status})${r.is_emergency ? " · SOS ACTIVE" : ""}`,
          subtitle: `${r.pickup_location.split(",")[0]} → ${r.dropoff_location.split(",")[0]}`,
          kind: r.is_emergency ? "sos" : "hub",
        };
      }),
    [rides]
  );

  return (
    <div className="admin-content">
      <div className="welcome">
        <div>
          <b>Welcome, {adminName}</b>
          <span>Live HumSafar Peshawar operations overview (34.0151° N, 71.5249° E).</span>
        </div>
        <Btn icon="shield" onClick={() => setSection("Drivers & KYC")}>
          Open Driver KYC
        </Btn>
      </div>
      <div className="metric-grid">
        <Metric title="Total Rides" value={String(stats?.total_rides ?? 0)} change="Live DB" icon="rides" />
        <Metric title="Verified Drivers" value={String(verifiedCount)} change={`${pendingCount} pending`} icon="car" />
        <Metric title="Active Rides" value={String(stats?.active_rides ?? 0)} change="Peshawar" icon="location" />
        <Metric
          title="Commission (10%)"
          value={`PKR ${Math.round(stats?.platform_commission ?? 0).toLocaleString()}`}
          change={`Gross PKR ${Math.round(stats?.total_revenue ?? 0)}`}
          icon="chart"
        />
      </div>
      <div className="admin-grid">
        <div className="panel map-panel">
          <PanelTitle
            title="Live Peshawar Ride Operations"
            subtitle={`${stats?.active_rides ?? 0} active trip(s) across Peshawar corridors`}
            action={
              <Btn variant="ghost" onClick={() => setSection("Live rides")}>
                Open live map →
              </Btn>
            }
          />
          <div className="admin-map">
            <Map extraMarkers={overviewMarkers} />
          </div>
        </div>
        <div className="panel alerts-panel">
          <PanelTitle title="Attention required" subtitle="Synced with live database" />
          <AlertRow
            tone={activeSosCount > 0 ? "red" : "gray"}
            title={`${activeSosCount} active SOS alert${activeSosCount === 1 ? "" : "s"}`}
            text={activeSosCount > 0 ? "Immediate Peshawar Ops response required" : "All Peshawar trips normal"}
            time={activeSosCount > 0 ? "Now" : "Clear"}
          />
          <AlertRow
            tone={pendingCount > 0 ? "amber" : "gray"}
            title={`${pendingCount} KYC review${pendingCount === 1 ? "" : "s"} pending`}
            text="Awaiting driver document approval"
            time="Review"
          />
          <AlertRow
            tone="purple"
            title="Women Safe Mode Guard"
            text="Verified female dispatch active in Peshawar"
            time="Active"
          />
        </div>
      </div>
    </div>
  );
}

function Metric({ title, value, change, icon }: { title: string; value: string; change: string; icon: IconName }) {
  return (
    <div className="metric">
      <span className="metric-icon">
        <Icon name={icon} />
      </span>
      <small>{title}</small>
      <b>{value}</b>
      <Chip>{change}</Chip>
    </div>
  );
}

function PanelTitle({ title, subtitle, action }: { title: string; subtitle: string; action?: React.ReactNode }) {
  return (
    <div className="panel-title">
      <div>
        <b>{title}</b>
        <small>{subtitle}</small>
      </div>
      {action}
    </div>
  );
}

function AlertRow({
  tone,
  title,
  text,
  time,
}: {
  tone: "red" | "amber" | "purple" | "gray";
  title: string;
  text: string;
  time: string;
}) {
  return (
    <div className={`alert-row alert-${tone}`}>
      <i />
      <div>
        <b>{title}</b>
        <small>{text}</small>
      </div>
      <span>{time}</span>
    </div>
  );
}

function LiveRides({
  rides,
  activeSosCount,
  onOpenSos,
}: {
  rides: Ride[];
  activeSosCount: number;
  onOpenSos: () => void;
}) {
  const liveMarkers = useMemo<ExtraMapMarker[]>(
    () =>
      rides.map((r, idx) => {
        const pt = resolveKnownPoint(r.pickup_location, idx);
        return {
          id: `live-${r.id}`,
          lat: pt.lat,
          lng: pt.lng,
          title: `#HS-${r.id} · ${r.status}${r.is_emergency ? " (SOS)" : ""}`,
          subtitle: `${r.pickup_location.split(",")[0]} → ${r.dropoff_location.split(",")[0]}`,
          kind: r.is_emergency ? "sos" : "hub",
        };
      }),
    [rides]
  );

  return (
    <div className="admin-content">
      <div className="filter-row">
        <div className="admin-search">
          <Icon name="search" />
          <Input placeholder="Search Peshawar ride, landmark, or KP plate" />
        </div>
        <Btn variant="secondary">Peshawar, KP</Btn>
        <Btn variant={activeSosCount > 0 ? "danger" : "secondary"} onClick={onOpenSos}>
          <Icon name="sos" /> {activeSosCount} SOS active
        </Btn>
      </div>
      <div className="live-layout">
        <div className="panel big-live-map">
          <Map extraMarkers={liveMarkers} />
          <div className="map-counter">
            <b>{rides.length}</b>
            <small>Peshawar rides in DB</small>
          </div>
        </div>
        <div className="panel ride-feed">
          <PanelTitle title="Live Peshawar Activity" subtitle="Synced directly from SQLite database" />
          {rides.map((r) => (
            <div className="feed-row" key={r.id}>
              <i />
              <div>
                <b>
                  #HS-{r.id} · {r.pickup_location.split(",")[0]} → {r.dropoff_location.split(",")[0]}
                </b>
                <small>
                  {r.service_type === "parcel" ? "Local Delivery / Parcel" : "Passenger Ride"}
                  {r.women_safe_mode ? " · WSM" : ""} · PKR {r.final_fare || r.initial_offer}
                </small>
              </div>
              <Chip tone={r.is_emergency ? "red" : r.status === "COMPLETED" ? "green" : "amber"}>
                {r.is_emergency ? "SOS" : r.status}
              </Chip>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function SafetyAdmin({
  emergencies,
  resolvingSosId,
  onResolveSos,
  onOpenConsole,
}: {
  emergencies: EmergencyRide[];
  resolvingSosId: number | null;
  onResolveSos: (rideId: number) => void;
  onOpenConsole: () => void;
}) {
  const count = emergencies.length;
  return (
    <div className="admin-content">
      {/* Synced Orange/Red Banner — matches KPI card & red banner 100% */}
      <div className="sos-admin-banner">
        <span>
          <Icon name="sos" size={32} />
        </span>
        <div>
          <b>
            {count} active emergency alert{count === 1 ? "" : "s"}
          </b>
          <small>
            {count > 0
              ? "Peshawar Safety Operations SLA: under 60 seconds · KP Police 15 & Rescue 1122 linked"
              : "All Clear — 0 active emergency alerts in Peshawar right now"}
          </small>
        </div>
        <Btn variant={count > 0 ? "danger" : "secondary"} onClick={onOpenConsole}>
          Open emergency console
        </Btn>
      </div>

      <div className="admin-grid">
        <div className="panel">
          <PanelTitle title="Active Peshawar SOS Alerts" subtitle="Authorized Admin view with unmasked contacts" />
          {emergencies.length === 0 ? (
            <div style={{ padding: 20, color: "var(--muted)", fontSize: 13 }}>
              ✓ No active SOS incidents. Trigger an SOS from a Passenger or Driver trip to test live alerts.
            </div>
          ) : (
            emergencies.map((emg) => (
              <div key={emg.id} className="sos-case">
                <div>
                  <Chip tone="red">SOS · ACTIVE · RIDE #HS-{emg.id}</Chip>
                  <b>
                    {emg.passenger_name} ({emg.passenger_phone})
                  </b>
                  <span>
                    {emg.pickup_location} → {emg.dropoff_location} · GPS: {emg.gps_coordinates}
                  </span>
                  <span>
                    Driver: {emg.driver_name || "Unassigned"} ({emg.driver_phone || "N/A"}) ·{" "}
                    {emg.driver_plate || "KP"}
                  </span>
                </div>
                <div className="case-actions">
                  <Btn variant="secondary" icon="phone" onClick={() => (window.location.href = `tel:${emg.passenger_phone}`)}>
                    Call passenger
                  </Btn>
                  <Btn
                    disabled={resolvingSosId === emg.id}
                    onClick={() => onResolveSos(emg.id)}
                  >
                    {resolvingSosId === emg.id ? "Resolving..." : "Resolve SOS"}
                  </Btn>
                </div>
              </div>
            ))
          )}
          <AlertRow tone="gray" title="Peshawar Corridor Monitoring" text="Warsak Road & Kabootar Chowk geo-fences normal" time="Live" />
        </div>
        <div className="panel">
          <PanelTitle title="Peshawar Safety Overview" subtitle="Live telemetry" />
          <div className="response-stat">
            <b>38s</b>
            <small>Target first response (KP Police 15 / Rescue 1122)</small>
          </div>
          <div style={{ padding: "0 17px 17px", fontSize: 12, color: "var(--muted)" }}>
            GPS Hub Center: <b>34.0151° N, 71.5249° E</b> (Hayatabad / University Road, Peshawar)
          </div>
        </div>
      </div>
    </div>
  );
}

function FinanceAdmin({
  stats,
  rides,
  commissionPct,
}: {
  stats: AdminStats | null;
  rides: Ride[];
  commissionPct: number;
}) {
  const gross = Math.round(stats?.total_revenue ?? 0);
  const commission = Math.round(stats?.platform_commission ?? 0);
  const driverPayouts = Math.max(0, gross - commission);

  return (
    <div className="admin-content">
      <div className="metric-grid">
        <Metric title="Gross Completed Value" value={`PKR ${gross.toLocaleString()}`} change="Peshawar" icon="chart" />
        <Metric
          title={`Platform Commission (${commissionPct}%)`}
          value={`PKR ${commission.toLocaleString()}`}
          change={`${commissionPct}% flat`}
          icon="wallet"
        />
        <Metric title="Driver Net Earnings" value={`PKR ${driverPayouts.toLocaleString()}`} change={`${100 - commissionPct}% share`} icon="card" />
        <Metric title="Completed Trips" value={String(stats?.completed_rides ?? 0)} change="Settled" icon="check" />
      </div>
      <div className="admin-grid">
        <div className="panel">
          <PanelTitle
            title="Peshawar Commission Ledger (Last 7 Days)"
            subtitle="Settled trips synced directly with SQLite database"
          />
          <AdminTable
            headers={["Ride ID", "Date", "Route", "Fare", `Commission (${commissionPct}%)`]}
            rows={rides
              .filter((r) => r.status === "COMPLETED")
              .map((r) => {
                const fareVal = Math.round(r.final_fare || r.initial_offer);
                const commVal = Math.round(fareVal * PLATFORM_COMMISSION_RATE);
                const dateStr = r.created_at
                  ? new Date(r.created_at).toLocaleDateString("en-PK", { month: "short", day: "numeric" })
                  : "Recent";
                return [
                  `#HS-${r.id}`,
                  dateStr,
                  `${r.pickup_location.split(",")[0]} → ${r.dropoff_location.split(",")[0]}`,
                  `PKR ${fareVal}`,
                  `PKR ${commVal}`,
                ];
              })}
          />
        </div>
        <div className="panel">
          <PanelTitle title="Fare & Commission Policy" subtitle="Unified across Driver & Admin" />
          <div className="setting-row">
            <span>
              <b>Platform Commission</b>
              <small>Consistent on Driver summary & Admin ledger</small>
            </span>
            <b>{commissionPct}%</b>
          </div>
          <div className="setting-row">
            <span>
              <b>Minimum Base Fare</b>
              <small>Peshawar Metropolitan / KP</small>
            </span>
            <b>PKR 180</b>
          </div>
          <div className="setting-row">
            <span>
              <b>Parcel Delivery Base</b>
              <small>Local Delivery / Quick-Commerce</small>
            </span>
            <b>PKR 240</b>
          </div>
        </div>
      </div>
    </div>
  );
}

function GenericAdmin({
  section,
  drivers,
  passengers,
  rides,
}: {
  section: AdminSection;
  drivers: DriverKYC[];
  passengers: AdminPassenger[];
  rides: Ride[];
}) {
  const copy: Record<string, [string, string, string[]]> = {
    Passengers: [
      "Peshawar Passenger Directory",
      `${passengers.length} registered passenger accounts (phone numbers privacy-masked)`,
      passengers.map(
        (p) =>
          `${p.name} · ${maskPhone(p.phone_number)} · ${p.gender === "female" ? "Female" : "Male"} · ${
            p.total_rides
          } ride${p.total_rides === 1 ? "" : "s"} (${p.completed_rides} completed)`
      ),
    ],
    Vehicles: [
      "Peshawar Registered Fleet",
      `${drivers.length} KP-registered vehicles`,
      drivers.map(
        (d) =>
          `${d.vehicle_type || "Vehicle"} · ${d.plate_number || "P-1234"} · ${d.name} · ${
            !d.is_active ? "Suspended" : d.is_verified ? "Verified" : "Pending KYC"
          }`
      ),
    ],
    Rides: [
      "Peshawar Ride & Parcel Audit",
      `${rides.length} trips in database`,
      rides.map(
        (r) =>
          `#HS-${r.id} · ${r.pickup_location.split(",")[0]} → ${r.dropoff_location.split(",")[0]} · ${r.status} · PKR ${
            r.final_fare || r.initial_offer
          }`
      ),
    ],
    Support: [
      "Peshawar Support & Disputes",
      "Active helpdesk queue",
      [
        "#TK-301 · University Road fare review · Open",
        "#TK-302 · Karkhano Market parcel drop confirmation · Resolved",
      ],
    ],
    Promos: [
      "Peshawar Promos & Campaigns",
      "Active acquisition codes",
      [
        "PESHAWAR25 · 25% off rides · Active",
        "PARCEL50 · PKR 50 off Local Delivery · Active",
        "WSMFREE · Zero fee for Women Safe Mode · Active",
      ],
    ],
    Analytics: [
      "Peshawar Analytics & Reports",
      "Corridor & fleet intelligence",
      [
        "Top Corridor: Hayatabad Phase 3 ↔ University Road",
        "Quick-Commerce: Saddar ↔ City University parcels",
        "Women Safe Mode: 100% verified female matching",
      ],
    ],
    Security: [
      "Security, RBAC & Audit Logs",
      "JWT authentication & privacy masking enforced",
      [
        "JWT HS256 Auth enabled for Passenger, Driver & Admin",
        "RBAC enforced on all /admin/* endpoints",
        "Pre-acceptance phone masking active across Driver & Admin tables",
      ],
    ],
  };

  const c = copy[section] || ["Management", "Peshawar Operations", ["No records"]];
  return (
    <div className="admin-content">
      <div className="welcome">
        <div>
          <b>{c[0]}</b>
          <span>{c[1]}</span>
        </div>
      </div>
      <div className="panel generic-list">
        {c[2].map((item, idx) => (
          <div className="generic-row" key={`${section}-${idx}`}>
            <span className="avatar">{getInitials(item)}</span>
            <b>{item}</b>
            <Chip tone={item.includes("Suspended") ? "red" : item.includes("Pending") ? "amber" : "green"}>
              {item.includes("Suspended") ? "Suspended" : item.includes("Pending") ? "Pending" : "Active"}
            </Chip>
          </div>
        ))}
      </div>
    </div>
  );
}

function AdminTable({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return (
    <div className="admin-table panel">
      <div className="tr th">
        {headers.map((h) => (
          <span key={h}>{h}</span>
        ))}
      </div>
      {rows.map((row, i) => (
        <div className="tr" key={`row-${i}`}>
          {row.map((cell, j) => (
            <span key={`cell-${i}-${j}`}>{cell}</span>
          ))}
        </div>
      ))}
    </div>
  );
}

const DEMO_ACCOUNTS = [
  { label: "Passenger (Abdullah · Male)", role: "Male Passenger", identifier: "03001234567", password: "pass123" },
  { label: "Passenger (Sana · Female)", role: "Female Passenger (WSM)", identifier: "03002233445", password: "pass123" },
  { label: "Driver (Kamran Afridi · Male)", role: "Verified Male · PES-4821", identifier: "03018924156", password: "driver123" },
  { label: "Driver (Sana Gul · Female)", role: "Female Passengers Only · KHY-9104", identifier: "03339148275", password: "driver123" },
  { label: "Admin (Hamza Ops)", role: "Admin RBAC", identifier: "admin@humsafar.pk", password: "admin123" },
];

function AuthPortal({ onAuthSuccess }: { onAuthSuccess: (user: User) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [regRole, setRegRole] = useState<"passenger" | "driver">("passenger");
  const [regGender, setRegGender] = useState<"male" | "female">("male");
  const [vehicleType, setVehicleType] = useState("Mini Car (Suzuki Alto)");
  const [plateNumber, setPlateNumber] = useState("KPR-501");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showDemoHelp, setShowDemoHelp] = useState(false);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await api.login(identifier.trim(), password);
      setAuthToken(res.access_token);
      onAuthSuccess(res.user);
    } catch (err: any) {
      setErrorMsg(err.message || "Authentication failed. Please check your credentials.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await api.register({
        name: name.trim(),
        phone_number: phone.trim(),
        email: email.trim() || undefined,
        password,
        role: regRole,
        gender: regGender,
        vehicle_type: regRole === "driver" ? vehicleType : undefined,
        plate_number: regRole === "driver" ? plateNumber : undefined,
      });
      setAuthToken(res.access_token);
      onAuthSuccess(res.user);
    } catch (err: any) {
      setErrorMsg(err.message || "Registration failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-portal-shell">
      <div className="auth-portal-card">
        <div className="auth-portal-hero">
          <Logo />
          <Chip>PESHAWAR · KP</Chip>
        </div>
        <p className="auth-portal-subtitle">
          Secure JWT Sign-In for HumSafar Ride-Hailing, Women Safe Mode & Local Delivery in Peshawar.
        </p>

        <div className="auth-mode-tabs">
          <button
            type="button"
            className={`auth-mode-tab ${mode === "login" ? "active" : ""}`}
            onClick={() => {
              setMode("login");
              setErrorMsg(null);
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            className={`auth-mode-tab ${mode === "register" ? "active" : ""}`}
            onClick={() => {
              setMode("register");
              setErrorMsg(null);
            }}
          >
            Create Account
          </button>
        </div>

        {errorMsg && <div className="auth-error-banner">{errorMsg}</div>}

        {mode === "login" ? (
          <form className="auth-form" onSubmit={handleLoginSubmit}>
            <div>
              <label>Phone Number or Email</label>
              <Input
                ariaLabel="Phone number or email"
                placeholder="e.g. 03001234567 or admin@humsafar.pk"
                value={identifier}
                onChange={setIdentifier}
                required
              />
            </div>
            <div>
              <label>Password</label>
              <Input
                ariaLabel="Password"
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={setPassword}
                required
              />
            </div>
            <Btn type="submit" disabled={submitting} icon="shield">
              {submitting ? "Authenticating..." : "Sign In Securely"}
            </Btn>
          </form>
        ) : (
          <form className="auth-form" onSubmit={handleRegisterSubmit}>
            <div>
              <label>Full Name</label>
              <Input ariaLabel="Full name" placeholder="e.g. Sanaullah Khan" value={name} onChange={setName} required />
            </div>
            <div className="auth-field-row">
              <div>
                <label>Phone Number</label>
                <Input ariaLabel="Phone number" placeholder="03001234567" value={phone} onChange={setPhone} required />
              </div>
              <div>
                <label>Email (Optional)</label>
                <Input ariaLabel="Email" type="email" placeholder="name@humsafar.pk" value={email} onChange={setEmail} />
              </div>
            </div>
            <div className="auth-field-row">
              <div>
                <label>Account Role</label>
                <select
                  className="input"
                  value={regRole}
                  onChange={(e) => setRegRole(e.target.value as "passenger" | "driver")}
                >
                  <option value="passenger">Passenger</option>
                  <option value="driver">Driver Partner</option>
                </select>
              </div>
              <div>
                <label>Gender</label>
                <select
                  className="input"
                  value={regGender}
                  onChange={(e) => setRegGender(e.target.value as "male" | "female")}
                >
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                </select>
              </div>
            </div>
            {regRole === "driver" && (
              <div className="auth-field-row">
                <div>
                  <label>Vehicle Type</label>
                  <Input placeholder="Mini Car (Suzuki Alto)" value={vehicleType} onChange={setVehicleType} />
                </div>
                <div>
                  <label>KP Plate Number</label>
                  <Input placeholder="KPR-903" value={plateNumber} onChange={setPlateNumber} />
                </div>
              </div>
            )}
            <div>
              <label>Password</label>
              <Input
                ariaLabel="Password"
                type="password"
                placeholder="Minimum 6 characters"
                value={password}
                onChange={setPassword}
                required
              />
            </div>
            <Btn type="submit" disabled={submitting} icon="check">
              {submitting ? "Creating Account..." : "Register & Sign In"}
            </Btn>
          </form>
        )}

        <div className="auth-security-foot">
          <Icon name="shield" size={16} />
          <span>Protected by HS256 JWT & Role-Based Access Control (RBAC).</span>
        </div>

        {/* Collapsible Evaluator Helper — prefills form for real JWT sign-in (no free role switching) */}
        {mode === "login" && (
          <div className="auth-demo-drawer">
            <button
              type="button"
              className="auth-demo-toggle"
              onClick={() => setShowDemoHelp((v) => !v)}
            >
              <span>FYP Evaluation Test Credentials</span>
              <span>{showDemoHelp ? "Hide ▲" : "Show ▼"}</span>
            </button>
            {showDemoHelp && (
              <div className="auth-demo-grid">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.identifier}
                    type="button"
                    className="auth-demo-btn"
                    onClick={() => {
                      setIdentifier(acc.identifier);
                      setPassword(acc.password);
                      setErrorMsg(null);
                    }}
                  >
                    <b>{acc.label}</b>
                    <small>{acc.role}</small>
                    <small>{acc.identifier}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState<boolean>(false);
  const [activeRide, setActiveRide] = useState<Ride | null>(null);
  const [backendOnline, setBackendOnline] = useState<boolean>(true);

  const handleLogout = useCallback(() => {
    clearAuthToken();
    setCurrentUser(null);
    setActiveRide(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setCurrentUser(null);
      setActiveRide(null);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  // Validate existing JWT session on mount
  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setAuthChecked(true);
      return;
    }
    api
      .getMe()
      .then((user) => {
        setCurrentUser(user);
      })
      .catch(() => {
        clearAuthToken();
        setCurrentUser(null);
      })
      .finally(() => {
        setAuthChecked(true);
      });
  }, []);

  // Monitor backend health
  useEffect(() => {
    const check = async () => {
      try {
        const res = await api.checkHealth();
        setBackendOnline(res?.status === "healthy" || Boolean(res));
      } catch {
        setBackendOnline(false);
      }
    };
    check();
    const timer = setInterval(check, 8000);
    return () => clearInterval(timer);
  }, []);

  if (!authChecked) {
    return (
      <div className="auth-portal-shell">
        <div className="auth-portal-card" style={{ alignItems: "center", textAlign: "center" }}>
          <Logo />
          <p className="auth-portal-subtitle">Verifying secure session...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <AuthPortal onAuthSuccess={(user) => setCurrentUser(user)} />;
  }

  return (
    <>
      {/* Production Session Bar (No Dev Phase Bar, No Free Role Switching) */}
      <header className="prod-session-bar">
        <div className="prod-brand">
          <Icon name="location" size={16} />
          <span>HumSafar</span>
          <span className="city-tag">Peshawar · KP</span>
        </div>

        <div className="prod-user-actions">
          <div className={`backend-status-pill ${backendOnline ? "online" : "offline"}`}>
            <span style={{ fontSize: 9 }}>●</span>
            <span>{backendOnline ? "Live" : "Offline"}</span>
          </div>

          <button
            type="button"
            className="pwa-install-btn"
            title="Install HumSafar PWA"
            onClick={async () => {
              const installed = await promptPwaInstall();
              if (!installed) {
                alert("HumSafar PWA: Use browser menu -> 'Install App' or 'Add to Home screen'.");
              }
            }}
          >
            <Icon name="box" size={12} /> Install
          </button>

          <div className="prod-user-pill">
            <span className="prod-user-name">{currentUser.name}</span>
            <span className={`prod-role-tag badge-${currentUser.role}`}>{currentUser.role}</span>
          </div>

          <button type="button" className="prod-signout-btn" onClick={handleLogout}>
            <Icon name="logout" size={13} /> Sign Out
          </button>
        </div>
      </header>

      <div className={`app-shell role-${currentUser.role}`}>
        {currentUser.role === "passenger" ? (
          <PassengerApp
            key={`passenger-${currentUser.id}`}
            currentUser={currentUser}
            activeRide={activeRide}
            onRideUpdate={setActiveRide}
            onLogout={handleLogout}
          />
        ) : currentUser.role === "driver" ? (
          <DriverApp
            key={`driver-${currentUser.id}`}
            driver={currentUser}
            activeRide={activeRide}
            onRideUpdate={setActiveRide}
            onLogout={handleLogout}
          />
        ) : (
          <AdminApp key={`admin-${currentUser.id}`} currentUser={currentUser} onLogout={handleLogout} />
        )}
      </div>
    </>
  );
}
