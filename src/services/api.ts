/**
 * HumSafar API Service Layer (Peshawar Ride-Hailing & Quick-Commerce)
 * Connects React Vite frontend to FastAPI backend via import.meta.env.VITE_API_URL
 * Uses JWT Bearer authentication and Role-Based Access Control (RBAC).
 */

const rawApiUrl = (import.meta.env.VITE_API_URL ?? "").trim();
export const API_BASE_URL = rawApiUrl.replace(/\/+$/, "");
export const PLATFORM_COMMISSION_RATE = 0.10; // 10% consistent across Driver & Admin views
export const PLATFORM_COMMISSION_PERCENT = 10;

const TOKEN_STORAGE_KEY = "humsafar_jwt_token";

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    // ignore storage errors
  }
}

export function clearAuthToken(): void {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

/**
 * Privacy helper: masks phone numbers (e.g., 03009876543 -> 0300-****543)
 * for driver lists and pre-acceptance views.
 */
export function maskPhone(phone?: string | null): string {
  if (!phone) return "0300-****000";
  if (phone.includes("****")) return phone;
  const cleaned = phone.trim().replace(/[\s-]/g, "");
  if (cleaned.startsWith("+92") && cleaned.length >= 10) {
    return `${cleaned.slice(0, 6)}-****${cleaned.slice(-3)}`;
  }
  if (cleaned.length >= 7) {
    return `${cleaned.slice(0, 4)}-****${cleaned.slice(-3)}`;
  }
  return "****";
}

export type UserRole = "passenger" | "driver" | "admin";

export interface User {
  id: number;
  name: string;
  phone_number: string;
  email?: string | null;
  role: UserRole;
  gender?: string;
  vehicle_type?: string | null;
  plate_number?: string | null;
  is_verified?: boolean;
  rating: number;
  is_active: boolean;
  created_at: string;
}

export interface AuthTokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface RegisterPayload {
  name: string;
  phone_number: string;
  email?: string;
  password: string;
  role: "passenger" | "driver";
  gender?: "male" | "female";
  vehicle_type?: string;
  plate_number?: string;
}

export interface AdminStats {
  total_rides: number;
  active_drivers: number;
  verified_drivers: number;
  pending_kyc_drivers: number;
  suspended_drivers: number;
  completed_rides: number;
  active_rides: number;
  ongoing_rides: number;
  requested_rides: number;
  total_revenue: number;
  platform_commission: number;
  commission_rate: number;
  active_emergencies: number;
}

export interface DriverKYC {
  id: number;
  name: string;
  phone_number: string;
  email?: string | null;
  role: "driver" | "passenger" | "admin";
  gender: string;
  vehicle_type?: string | null;
  plate_number?: string | null;
  is_verified: boolean;
  is_active: boolean;
  rating: number;
  created_at: string;
}

export interface AdminPassenger extends User {
  total_rides: number;
  completed_rides: number;
}

export interface EmergencyRide {
  id: number;
  status: string;
  pickup_location: string;
  dropoff_location: string;
  service_type: string;
  women_safe_mode: boolean;
  is_emergency: boolean;
  gps_coordinates: string;
  passenger_name: string;
  passenger_phone: string; // Unmasked ONLY in authorized Admin SOS view
  driver_name?: string | null;
  driver_phone?: string | null; // Unmasked ONLY in authorized Admin SOS view
  driver_vehicle?: string | null;
  driver_plate?: string | null;
  fare: number;
  created_at: string;
}

export type RideStatus =
  | "REQUESTED"
  | "BIDDING"
  | "ACCEPTED"
  | "ONGOING"
  | "COMPLETED"
  | "CANCELLED";

export type BidStatus = "PENDING" | "ACCEPTED" | "REJECTED";

export interface Bid {
  id: number;
  ride_id: number;
  driver_id: number;
  proposed_fare: number;
  status: BidStatus;
  created_at: string;
  driver?: User | null;
}

export interface Ride {
  id: number;
  passenger_id: number;
  driver_id?: number | null;
  pickup_location: string;
  dropoff_location: string;
  initial_offer: number;
  final_fare?: number | null;
  status: RideStatus;
  pin_code: string;
  women_safe_mode?: boolean;
  is_emergency?: boolean;
  service_type?: "ride" | "parcel" | string;
  parcel_details?: string | null;
  created_at: string;
  passenger?: User | null;
  driver?: User | null;
  bids?: Bid[];
}

export interface RideCreatePayload {
  passenger_id?: number;
  pickup_location: string;
  dropoff_location: string;
  initial_offer: number;
  pin_code?: string;
  women_safe_mode?: boolean;
  service_type?: "ride" | "parcel";
  parcel_details?: string | null;
}

export interface BidCreatePayload {
  driver_id: number;
  proposed_fare: number;
  ride_id?: number;
}

export interface RideStartPayload {
  pin_code: string;
}

let unauthorizedHandler: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null) {
  unauthorizedHandler = fn;
}

/**
 * Generic request helper with JWT Bearer injection and structured error handling
 */
async function request<T>(
  endpoint: string,
  options: RequestInit = {},
  skipAuthRedirect = false
): Promise<T> {
  const normalizedEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const url = `${API_BASE_URL}${normalizedEndpoint}`;
  const token = getAuthToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...((options.headers as Record<string, string>) || {}),
  };

  try {
    const response = await fetch(url, {
      ...options,
      headers,
    });

    if (response.status === 401 && !skipAuthRedirect) {
      clearAuthToken();
      unauthorizedHandler?.();
    }

    if (!response.ok) {
      let errorMessage = `HTTP ${response.status} (${response.statusText})`;
      try {
        const errorData = await response.json();
        if (errorData.detail) {
          errorMessage =
            typeof errorData.detail === "string"
              ? errorData.detail
              : JSON.stringify(errorData.detail);
        }
      } catch {
        // fall back to default status message
      }
      throw new Error(errorMessage);
    }

    return (await response.json()) as T;
  } catch (error: any) {
    console.error(`[API Error] ${options.method || "GET"} ${endpoint}:`, error.message);
    throw error;
  }
}

export const api = {
  /** Health check */
  checkHealth: () =>
    request<{ status: string; service: string; city?: string }>("/health", {}, true),

  /** JWT Authentication */
  login: (identifier: string, password: string) =>
    request<AuthTokenResponse>(
      "/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ identifier, password }),
      },
      true
    ),

  register: (payload: RegisterPayload) =>
    request<AuthTokenResponse>(
      "/auth/register",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      true
    ),

  getMe: () => request<User>("/auth/me", {}, true),

  /** Admin-only user list */
  getUsers: () => request<User[]>("/auth/users"),

  /** Create a new Peshawar ride or Local Delivery / Parcel request */
  createRide: (payload: RideCreatePayload) =>
    request<Ride>("/rides/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  /** Get available rides for authenticated driver (strictly WSM-filtered on server) */
  getAvailableRides: (driverId?: number) => {
    const params = new URLSearchParams();
    if (driverId) params.append("driver_id", String(driverId));
    const qs = params.toString();
    return request<Ride[]>(`/rides/available${qs ? `?${qs}` : ""}`);
  },

  /** Get ride history for authenticated user */
  getMyRides: () => request<Ride[]>("/rides/"),

  /** Trigger emergency SOS for an active ride */
  triggerSOS: (rideId: number) =>
    request<Ride>(`/rides/${rideId}/sos`, {
      method: "POST",
    }),

  /** Get current active ride for authenticated user */
  getActiveRide: (driverId?: number, passengerId?: number) => {
    const params = new URLSearchParams();
    if (driverId) params.append("driver_id", String(driverId));
    if (passengerId) params.append("passenger_id", String(passengerId));
    const qs = params.toString();
    return request<Ride | null>(`/rides/active${qs ? `?${qs}` : ""}`);
  },

  /** Get details of a specific ride */
  getRide: (rideId: number) => request<Ride>(`/rides/${rideId}`),

  /** Driver submits a counter-offer / bid for a ride */
  submitBid: (rideId: number, payload: BidCreatePayload) =>
    request<Bid>(`/rides/${rideId}/bids`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  /** Passenger views all driver bids received for a ride (phones masked pre-acceptance) */
  getRideBids: (rideId: number) => request<Bid[]>(`/rides/${rideId}/bids`),

  /** Passenger accepts a specific driver bid (reveals matched phone numbers) */
  acceptBid: (bidId: number) =>
    request<Ride>(`/bids/${bidId}/accept`, {
      method: "POST",
    }),

  /** Driver verifies passenger PIN to start the ride */
  startRide: (rideId: number, payload: RideStartPayload) =>
    request<Ride>(`/rides/${rideId}/start`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  /** Complete a ride */
  completeRide: (rideId: number) =>
    request<Ride>(`/rides/${rideId}/complete`, {
      method: "POST",
    }),

  /** Cancel a ride */
  cancelRide: (rideId: number) =>
    request<Ride>(`/rides/${rideId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: "CANCELLED" }),
    }),

  /** Admin Operations (RBAC Admin-Only) */
  getAdminStats: () => request<AdminStats>("/admin/stats"),

  getAdminDrivers: (statusFilter?: string) => {
    const qs = statusFilter ? `?status_filter=${statusFilter}` : "";
    return request<DriverKYC[]>(`/admin/drivers${qs}`);
  },

  getAdminRides: () => request<Ride[]>("/admin/rides"),

  getAdminPassengers: () => request<AdminPassenger[]>("/admin/passengers"),

  getAdminEmergencies: () => request<EmergencyRide[]>("/admin/emergencies"),

  resolveAdminSOS: (rideId: number) =>
    request<{ status: string; ride_id: number; is_emergency: boolean }>(
      `/admin/rides/${rideId}/resolve-sos`,
      { method: "POST" }
    ),

  verifyDriverKYC: (driverId: number, isVerified: boolean = true) =>
    request<DriverKYC>(`/admin/drivers/${driverId}/verify`, {
      method: "PATCH",
      body: JSON.stringify({ is_verified: isVerified }),
    }),

  suspendDriver: (driverId: number) =>
    request<DriverKYC>(`/admin/drivers/${driverId}/suspend`, {
      method: "PATCH",
    }),
};

export default api;
