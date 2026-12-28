export type UserRole = "CUSTOMER" | "STAFF" | "ADMIN";

export type AppointmentStatus =
  | "PENDING"
  | "CONFIRMED"
  | "DECLINED"
  | "COMPLETED"
  | "CANCELLED";

export type Service = {
  id: string;
  name: string;
  duration_minutes: number;
  price: string;
  description: string;
  is_active: boolean;
  image_url?: string;
  category?: string;
  tags?: string[];
};

export type Staff = {
  id: string;
  user: {
    id: string;
    name: string;
    phone_number: string;
    email?: string | null;
    role: UserRole;
  };
  bio: string | null;
  photo_url?: string | null;
  chair_number?: number;
  color?: string;
  working_hours?: {
    enabled?: boolean;
    open_time?: string;
    close_time?: string;
    closed_days?: number[];
  };
  is_available_today?: boolean;
  checked_in_today?: boolean;
  checked_out_today?: boolean;
  specialties: string[];
  invite_code?: string | null;
};

export type AvailabilitySlot = {
  start_time: string;
  end_time: string;
};

export type TimelineSlotStatus = "available" | "booked" | "completed" | "break" | "past";

export type TimelineSlot = {
  start_time: string;
  end_time: string;
  status: TimelineSlotStatus;
  appointment?: Appointment;
};

export type StaffTimeline = {
  staff: Staff;
  date: string;
  slots: TimelineSlot[];
};

export type ShopSettings = {
  shop_name: string;
  open_time: string; // e.g. "09:00"
  close_time: string; // e.g. "19:00"
  closed_days: number[]; // 0=Sun, 1=Mon, ..., 6=Sat
  lunch_break: {
    enabled: boolean;
    start_time: string; // "13:00"
    end_time: string; // "13:30"
  };
  slot_duration_minutes: number;
  buffer_minutes?: number;
  pending_expiry_minutes?: number;
  require_google_for_booking?: boolean;
  is_shop_open?: boolean;
  shop_opened_at?: string | null;
  effective_close_at?: string | null;
  planned_close_at?: string | null;
  server_time?: string | null;
};

export const defaultShopSettings: ShopSettings = {
  shop_name: "Blade & Chair",
  open_time: "09:00",
  close_time: "19:00",
  closed_days: [0], // Closed on Sundays by default
  lunch_break: {
    enabled: true,
    start_time: "13:00",
    end_time: "13:30",
  },
  slot_duration_minutes: 30,
  buffer_minutes: 0,
  pending_expiry_minutes: 10,
  require_google_for_booking: true,
  is_shop_open: false,
  shop_opened_at: null,
  effective_close_at: null,
  planned_close_at: null,
  server_time: null,
};

export type Appointment = {
  id: string;
  customer: {
    id: string;
    name: string;
    phone_number: string;
    role: UserRole;
  };
  staff_id: string;
  service: Service;
  services?: Service[];
  total_price?: string;
  total_duration_minutes?: number;
  start_time: string;
  end_time: string;
  status: AppointmentStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
  customer_token?: string | null;
};

export type BookingPayload = {
  name: string;
  phone: string;
  service_id?: string;
  service_ids?: string[];
  staff_id: string;
  start_time: string;
  notes?: string;
};

export type ManualBusyPayload = {
  staff_id: string;
  duration_minutes: number;
  customer_name?: string;
  notes?: string;
};

export type AuthUser = {
  id: string;
  name: string;
  phone_number: string;
  email?: string | null;
  role: UserRole;
  staff_id?: string;
  bio?: string;
};

export type PINStatusResponse = {
  exists: boolean;
  has_pin: boolean;
  requires_invite?: boolean;
  name?: string | null;
  role?: UserRole | null;
};

export type StaffInviteResponse = {
  staff_id: string;
  invite_code: string;
  expires_at: string;
};

export type ServerStaffTimelinesResponse = {
  date: string;
  server_time: string;
  timelines: {
    staff_id: string;
    slots: {
      start_time: string;
      end_time: string;
      status: TimelineSlotStatus;
      appointment_id?: string | null;
    }[];
  }[];
};

export type TokenResponse = {
  access_token: string;
  token_type: string;
  user: AuthUser;
};

export const MAX_BOOKING_DAYS = 0; // Today only

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";
const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS === "true";

export const mockServices: Service[] = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    name: "Korean Layered Flow",
    duration_minutes: 40,
    price: "180.00",
    description: "Soft scissor-textured layered flow with natural drape, curtain fringe, and weightless volume.",
    is_active: true,
    image_url: "/hairstyles/Korean_layered_flow.jpg",
    category: "Modern & Layered",
    tags: ["Trending", "Scissor Cut", "Curtain Flow"],
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    name: "High Skin Fade",
    duration_minutes: 30,
    price: "150.00",
    description: "Crisp foil-shaver razor skin fade on sides with sharp symmetry and precision edge lineup.",
    is_active: true,
    image_url: "/hairstyles/high_skin_fade.png",
    category: "Fades & Tapers",
    tags: ["Popular", "Skin Fade", "Sharp Lineup"],
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    name: "Low Fade with Fringes",
    duration_minutes: 35,
    price: "150.00",
    description: "Subtle low drop fade paired with textured messy forward fringe and temple blending.",
    is_active: true,
    image_url: "/hairstyles/LowFade_fringes.jpg",
    category: "Fades & Tapers",
    tags: ["Low Fade", "Messy Fringe", "Casual"],
  },
  {
    id: "00000000-0000-4000-8000-000000000004",
    name: "Classic Low Taper",
    duration_minutes: 30,
    price: "120.00",
    description: "Tailored neckline and sideburns taper preserving natural volume and shape on top.",
    is_active: true,
    image_url: "/hairstyles/Low_taper.jpg",
    category: "Fades & Tapers",
    tags: ["Classic", "Taper", "Clean Neckline"],
  },
  {
    id: "00000000-0000-4000-8000-000000000005",
    name: "Modern Spiky Texture",
    duration_minutes: 30,
    price: "130.00",
    description: "Defined piecey texture styled upward with matte clay and graduated mid-fade contrast.",
    is_active: true,
    image_url: "/hairstyles/spiky.png",
    category: "Textured & Crops",
    tags: ["Textured", "Matte Look", "Spiky"],
  },
  {
    id: "00000000-0000-4000-8000-000000000006",
    name: "Executive Pompadour",
    duration_minutes: 45,
    price: "180.00",
    description: "Sweeping high-volume classic pompadour with immaculate razor side parting and polish.",
    is_active: true,
    image_url: "/hairstyles/pompadour.png",
    category: "Quiffs & Pompadours",
    tags: ["Executive", "Pompadour", "High Volume"],
  },
  {
    id: "00000000-0000-4000-8000-000000000007",
    name: "Messy Textured Quiff",
    duration_minutes: 35,
    price: "150.00",
    description: "Effortless fingers-through brushed quiff with textured crown and tapered temple transition.",
    is_active: true,
    image_url: "/hairstyles/messy_quiff.png",
    category: "Quiffs & Pompadours",
    tags: ["Quiff", "Effortless", "Textured"],
  },
  {
    id: "00000000-0000-4000-8000-000000000008",
    name: "Textured French Crop",
    duration_minutes: 30,
    price: "140.00",
    description: "Blunt horizontal micro-fringe with heavy point-cutting and high skin fade contrast.",
    is_active: true,
    image_url: "/hairstyles/textured_crop.jpg",
    category: "Textured & Crops",
    tags: ["French Crop", "Low Maintenance", "Fringe"],
  },
  {
    id: "00000000-0000-4000-8000-000000000009",
    name: "Modern Curly Mullet",
    duration_minutes: 45,
    price: "190.00",
    description: "Temple taper fade with defined cascading curls and dramatic length through the nape.",
    is_active: true,
    image_url: "/hairstyles/curly_mullet.jpg",
    category: "Modern & Layered",
    tags: ["Mullet", "Curly", "Statement"],
  },
  {
    id: "00000000-0000-4000-8000-000000000010",
    name: "Trendy Wolf Cut",
    duration_minutes: 50,
    price: "200.00",
    description: "Voluminous shaggy layers with shattered fringe and face-contouring textured silhouette.",
    is_active: true,
    image_url: "/hairstyles/wolf.jpg",
    category: "Modern & Layered",
    tags: ["Wolf Cut", "Shaggy", "Stylized"],
  },
  {
    id: "00000000-0000-4000-8000-000000000011",
    name: "Precision Buzz & Lineup",
    duration_minutes: 20,
    price: "100.00",
    description: "Clean uniform clipper buzz cut finished with surgical straight-razor edge and beard blend.",
    is_active: true,
    image_url: "/hairstyles/buzz.png",
    category: "Fades & Tapers",
    tags: ["Buzz Cut", "Quick", "Razor Edge"],
  },
  {
    id: "00000000-0000-4000-8000-000000000012",
    name: "Shaggy Layered Waves",
    duration_minutes: 40,
    price: "170.00",
    description: "Casual relaxed scissor layers designed for wavy texture, effortless flow and feathering.",
    is_active: true,
    image_url: "/hairstyles/shaggy.png",
    category: "Modern & Layered",
    tags: ["Waves", "Casual", "Mid-Length"],
  },
  {
    id: "00000000-0000-4000-8000-000000000013",
    name: "Low Fade High Top",
    duration_minutes: 35,
    price: "160.00",
    description: "Sculpted high volume on top paired with a clean graduated low fade along sides.",
    is_active: true,
    image_url: "/hairstyles/lowFade_highTop.jpg",
    category: "Fades & Tapers",
    tags: ["High Top", "Low Fade", "Defined"],
  },
  {
    id: "00000000-0000-4000-8000-000000000014",
    name: "Classic Mullet Flow",
    duration_minutes: 40,
    price: "170.00",
    description: "Classic straight-hair mullet with feathered sideburns and full length back flow.",
    is_active: true,
    image_url: "/hairstyles/mullet.jpg",
    category: "Modern & Layered",
    tags: ["Mullet", "Vintage", "Flow"],
  },
  {
    id: "00000000-0000-4000-8000-000000000015",
    name: "Volume Brush-Up Quiff",
    duration_minutes: 35,
    price: "160.00",
    description: "Dense vertical lift with blow-dried front volume and tapered side profile.",
    is_active: true,
    image_url: "/hairstyles/quiff.png",
    category: "Quiffs & Pompadours",
    tags: ["Quiff", "Volume", "Brush Up"],
  },
  {
    id: "00000000-0000-4000-8000-000000000016",
    name: "Taper Fade with Messy Top",
    duration_minutes: 35,
    price: "140.00",
    description: "Messy point-cut crown styling seamlessly blending into a tight temple and nape taper.",
    is_active: true,
    image_url: "/hairstyles/taperFade_messy.jpg",
    category: "Textured & Crops",
    tags: ["Taper Fade", "Messy Top", "Textured"],
  },
  // Beard Grooming & Styling Section (₹100–₹150)
  {
    id: "00000000-0000-4000-8000-000000000101",
    name: "Short Stubble",
    duration_minutes: 15,
    price: "100.00",
    description: "Clean, even short stubble trim with crisp neckline and cheek line detailing.",
    is_active: true,
    image_url: "/beards/short_stubble.png",
    category: "Beard",
    tags: ["Stubble", "Clean", "Quick"],
  },
  {
    id: "00000000-0000-4000-8000-000000000102",
    name: "Goatee / Circle Beard",
    duration_minutes: 20,
    price: "120.00",
    description: "Classic sculpted goatee and connected mustache with sharp razor edging.",
    is_active: true,
    image_url: "/beards/goatee.jpg",
    category: "Beard",
    tags: ["Goatee", "Sculpted", "Sharp"],
  },
  {
    id: "00000000-0000-4000-8000-000000000103",
    name: "Corporate Beard",
    duration_minutes: 20,
    price: "130.00",
    description: "Neat, tapered short boxed beard shaped cleanly along the jawline and cheeks.",
    is_active: true,
    image_url: "/beards/corporate_beard.jpg",
    category: "Beard",
    tags: ["Boxed", "Corporate", "Lineup"],
  },
  {
    id: "00000000-0000-4000-8000-000000000104",
    name: "Balbo Beard",
    duration_minutes: 25,
    price: "140.00",
    description: "Disconnected trimmed mustache paired with a contoured chin beard and smooth cheeks.",
    is_active: true,
    image_url: "/beards/balbo_beard.png",
    category: "Beard",
    tags: ["Balbo", "Styled", "Contour"],
  },
  {
    id: "00000000-0000-4000-8000-000000000105",
    name: "Full Tapered Beard",
    duration_minutes: 25,
    price: "150.00",
    description: "Dense full beard sculpted into a sharp V-taper with blended sideburns and razor finish.",
    is_active: true,
    image_url: "/beards/full_tapered_beard.jpg",
    category: "Beard",
    tags: ["Full Beard", "Tapered", "Volume"],
  },
];

export function isBeardService(service: Service): boolean {
  return (service.category ?? "").trim().toLowerCase() === "beard";
}

export function getServiceImageUrl(service?: Service | null): string | null {
  if (!service) return null;
  if (service.image_url) return service.image_url;
  const match = mockServices.find(
    (ms) => ms.id === service.id || ms.name.toLowerCase() === service.name.toLowerCase(),
  );
  return match?.image_url ?? null;
}

export function getAppointmentServices(appt: Appointment): Service[] {
  if (appt.services && appt.services.length > 0) {
    return appt.services;
  }
  return appt.service ? [appt.service] : [];
}

export function getAppointmentTitle(appt: Appointment): string {
  const list = getAppointmentServices(appt);
  if (list.length === 0) return "Service";
  return list.map((s) => s.name).join(" + ");
}

export function getAppointmentPrice(appt: Appointment): number {
  if (appt.total_price !== undefined && appt.total_price !== null) {
    const parsed = Number(appt.total_price);
    if (!Number.isNaN(parsed)) return parsed;
  }
  const list = getAppointmentServices(appt);
  return list.reduce((sum, s) => sum + Number(s.price || 0), 0);
}

export function getAppointmentDuration(appt: Appointment): number {
  if (appt.total_duration_minutes && appt.total_duration_minutes > 0) {
    return appt.total_duration_minutes;
  }
  const list = getAppointmentServices(appt);
  const sum = list.reduce((acc, s) => acc + (s.duration_minutes || 0), 0);
  return sum > 0 ? sum : 30;
}

// Special placeholder service for walk-in customers (barber sets busy manually)
export const WALK_IN_SERVICE: Service = {
  id: "00000000-0000-4000-8000-00000000FFFF",
  name: "Walk-in Service",
  duration_minutes: 30,
  price: "0.00",
  description: "Walk-in customer being served at the shop. Duration and price determined in-person.",
  is_active: true,
  category: "Walk-in",
  tags: ["Walk-in", "In-Person"],
};

// Special placeholder service for customers who skip hairstyle selection
export const CONSULTATION_SERVICE: Service = {
  id: "00000000-0000-4000-8000-00000000FFFE",
  name: "Consultation — Discuss with Barber",
  duration_minutes: 30,
  price: "0.00",
  description: "Open consultation slot. The customer will discuss their desired hairstyle and service with the barber at the shop.",
  is_active: true,
  category: "Consultation",
  tags: ["Consultation", "Open", "Discuss"],
};

export const mockStaff: Staff[] = [
  {
    id: "10000000-0000-4000-8000-000000000001",
    user: {
      id: "20000000-0000-4000-8000-000000000001",
      name: "Aarav",
      phone_number: "+919800001001",
      role: "STAFF",
    },
    bio: "Sharp fades, calm chair, detail-obsessed finish.",
    specialties: [mockServices[0].id, mockServices[1].id],
  },
  {
    id: "10000000-0000-4000-8000-000000000002",
    user: {
      id: "20000000-0000-4000-8000-000000000002",
      name: "Rehan",
      phone_number: "+919800001002",
      role: "STAFF",
    },
    bio: "Textured cuts, beards, and easy conversation.",
    specialties: [mockServices[1].id, mockServices[2].id],
  },
  {
    id: "10000000-0000-4000-8000-000000000003",
    user: {
      id: "20000000-0000-4000-8000-000000000003",
      name: "Kabir",
      phone_number: "+919800001003",
      role: "STAFF",
    },
    bio: "Classic barbering with fast, clean execution.",
    specialties: [mockServices[0].id, mockServices[3].id],
  },
];


export const demoAccounts: AuthUser[] = [
  {
    id: "00000000-0000-0000-0000-000000000000",
    name: "Vikram",
    phone_number: "+919800000000",
    role: "ADMIN",
    bio: "Shop Owner & Master Barber",
  },
  {
    id: mockStaff[0].user.id,
    name: mockStaff[0].user.name,
    phone_number: mockStaff[0].user.phone_number,
    role: "STAFF",
    staff_id: mockStaff[0].id,
    bio: mockStaff[0].bio ?? "",
  },
  {
    id: mockStaff[1].user.id,
    name: mockStaff[1].user.name,
    phone_number: mockStaff[1].user.phone_number,
    role: "STAFF",
    staff_id: mockStaff[1].id,
    bio: mockStaff[1].bio ?? "",
  },
  {
    id: mockStaff[2].user.id,
    name: mockStaff[2].user.name,
    phone_number: mockStaff[2].user.phone_number,
    role: "STAFF",
    staff_id: mockStaff[2].id,
    bio: mockStaff[2].bio ?? "",
  },
  {
    id: "40000000-0000-4000-8000-000000000001",
    name: "Rohan",
    phone_number: "+919876543210",
    role: "CUSTOMER",
  },
  {
    id: "40000000-0000-4000-8000-000000000002",
    name: "Arjun",
    phone_number: "+919811112222",
    role: "CUSTOMER",
  },
];

/* ─── Real IST Time Helpers ─── */

export function getISTDateString(date: Date = new Date()): string {
  // Return YYYY-MM-DD in Asia/Kolkata timezone
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
  return parts; // format is YYYY-MM-DD
}

export function getISTNow(): Date {
  // Returns current Date object
  return new Date();
}

export function getAvailableDateOptions(): { date: string; label: string; dayName: string; isToday: boolean; isClosed?: boolean }[] {
  const options = [];
  const now = new Date();
  const settings = loadSettings();

  for (let i = 0; i <= MAX_BOOKING_DAYS; i++) {
    const target = new Date(now);
    target.setDate(now.getDate() + i);
    const dateStr = getISTDateString(target);

    // Get IST day of week (0=Sun, 1=Mon, ..., 6=Sat)
    const istDayOfWeek = new Date(`${dateStr}T12:00:00+05:30`).getDay();
    const isClosed = settings.closed_days?.includes(istDayOfWeek);

    const dayName = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      weekday: "short",
    }).format(target);

    const monthDay = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      month: "short",
      day: "numeric",
    }).format(target);

    let label = `${dayName}, ${monthDay}`;
    if (i === 0) label = `Today (${dayName}, ${monthDay})`;
    else if (i === 1) label = `Tomorrow (${dayName}, ${monthDay})`;
    if (isClosed) label += " [Closed]";

    options.push({
      date: dateStr,
      label,
      dayName,
      isToday: i === 0,
      isClosed,
    });
  }
  return options;
}

function todayAt(hour: number, minute = 0) {
  const todayStr = getISTDateString();
  const h = String(hour).padStart(2, "0");
  const m = String(minute).padStart(2, "0");
  return new Date(`${todayStr}T${h}:${m}:00+05:30`).toISOString();
}

export const initialMockAppointments: Appointment[] = [
  {
    id: "30000000-0000-4000-8000-000000000001",
    customer: {
      id: "40000000-0000-4000-8000-000000000001",
      name: "Rohan",
      phone_number: "+919876543210",
      role: "CUSTOMER",
    },
    staff_id: mockStaff[0].id,
    service: mockServices[1],
    start_time: todayAt(9, 0),
    end_time: todayAt(9, 45),
    status: "COMPLETED",
    notes: "Signature fade & beard trim.",
    created_at: todayAt(8, 0),
    updated_at: todayAt(9, 46),
  },
  {
    id: "30000000-0000-4000-8000-000000000002",
    customer: {
      id: "40000000-0000-4000-8000-000000000002",
      name: "Arjun",
      phone_number: "+919811112222",
      role: "CUSTOMER",
    },
    staff_id: mockStaff[0].id,
    service: mockServices[0],
    start_time: todayAt(10, 0),
    end_time: todayAt(10, 30),
    status: "CONFIRMED",
    notes: null,
    created_at: todayAt(8, 10),
    updated_at: todayAt(8, 12),
  },
  {
    id: "30000000-0000-4000-8000-000000000003",
    customer: {
      id: "40000000-0000-4000-8000-000000000003",
      name: "Ishaan",
      phone_number: "+919833334444",
      role: "CUSTOMER",
    },
    staff_id: mockStaff[1].id,
    service: mockServices[2],
    start_time: todayAt(14, 0),
    end_time: todayAt(14, 40),
    status: "PENDING",
    notes: "Scissor layered trim.",
    created_at: todayAt(9, 20),
    updated_at: todayAt(9, 20),
  },
];

/* ─── Cross-Tab Realtime Bus & Tab-Isolated Storage ─── */

const STORE_KEY = "barber_mock_appointments_v2";
const AUTH_KEY = "barber_auth_user_v2";
const SETTINGS_KEY = "barber_shop_settings_v1";
const SERVICES_KEY = "barber_custom_services_v1";
const STAFF_KEY = "barber_custom_staff_v1";

export function loadSettings(): ShopSettings {
  if (typeof window === "undefined") return { ...defaultShopSettings };
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      return { ...defaultShopSettings, ...JSON.parse(raw) };
    }
  } catch {
    /* fallback */
  }
  return { ...defaultShopSettings };
}

export function saveSettings(settings: ShopSettings) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  broadcastRealtimeEvent({ type: "SETTINGS_UPDATED", settings });
}

export function loadCustomServices(): Service[] {
  if (typeof window === "undefined") return [...mockServices];
  try {
    const raw = window.localStorage.getItem(SERVICES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as Service[];
      }
    }
  } catch {
    /* fallback */
  }
  return [...mockServices];
}

export function saveCustomServices(services: Service[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SERVICES_KEY, JSON.stringify(services));
  broadcastRealtimeEvent({ type: "SERVICES_UPDATED", services });
}

export function loadCustomStaff(): Staff[] {
  if (typeof window === "undefined") return [...mockStaff];
  try {
    const raw = window.localStorage.getItem(STAFF_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as Staff[];
      }
    }
  } catch {
    /* fallback */
  }
  return [...mockStaff];
}

export function saveCustomStaff(staff: Staff[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STAFF_KEY, JSON.stringify(staff));
  broadcastRealtimeEvent({ type: "STAFF_UPDATED", staff });
}

export type RealtimeEvent =
  | { type: "BOOKING_CREATED"; appointment: Appointment }
  | { type: "APPOINTMENT_UPDATED"; appointment: Appointment }
  | { type: "SETTINGS_UPDATED"; settings: ShopSettings }
  | { type: "SERVICES_UPDATED"; services: Service[] }
  | { type: "STAFF_UPDATED"; staff: Staff[] }
  | { type: "DATA_SYNC" };

let syncChannel: BroadcastChannel | null = null;
if (typeof window !== "undefined" && "BroadcastChannel" in window) {
  try {
    syncChannel = new BroadcastChannel("barber_realtime_sync");
    syncChannel.onmessage = (event) => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("barber_realtime_event", { detail: event.data }));
        window.dispatchEvent(new CustomEvent("barber_data_updated"));
      }
    };
  } catch {
    /* fallback if unsupported */
  }
}

// Fallback to storage event for older tabs/browsers
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === STORE_KEY) {
      window.dispatchEvent(new CustomEvent("barber_data_updated"));
    }
  });
}

export function broadcastRealtimeEvent(event: RealtimeEvent) {
  if (typeof window === "undefined") return;
  // Local tab dispatch
  window.dispatchEvent(new CustomEvent("barber_realtime_event", { detail: event }));
  window.dispatchEvent(new CustomEvent("barber_data_updated"));

  // Cross-tab broadcast
  if (syncChannel) {
    try {
      syncChannel.postMessage(event);
    } catch {
      /* ignore */
    }
  }
}

export function playNotificationChime() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof window.AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // Dynamics compressor keeps output loud and punchy without clipping phone/laptop speakers.
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-12, now);
    compressor.knee.setValueAtTime(10, now);
    compressor.ratio.setValueAtTime(6, now);
    compressor.attack.setValueAtTime(0.005, now);
    compressor.release.setValueAtTime(0.15, now);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.9, now);
    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    // 3 repeating ascending shop-bell rings spanning ~2.7 seconds so it won't be missed.
    const pattern: Array<{ freq: number; offset: number; duration: number }> = [
      // Ring 1
      { freq: 659.25, offset: 0.0, duration: 0.28 },   // E5
      { freq: 880.0, offset: 0.14, duration: 0.34 },   // A5
      { freq: 1108.73, offset: 0.28, duration: 0.45 }, // C#6
      // Ring 2
      { freq: 659.25, offset: 0.9, duration: 0.28 },   // E5
      { freq: 880.0, offset: 1.04, duration: 0.34 },   // A5
      { freq: 1108.73, offset: 1.18, duration: 0.45 }, // C#6
      // Ring 3
      { freq: 659.25, offset: 1.8, duration: 0.28 },   // E5
      { freq: 880.0, offset: 1.94, duration: 0.36 },   // A5
      { freq: 1108.73, offset: 2.08, duration: 0.65 }, // C#6
    ];

    for (const note of pattern) {
      const start = now + note.offset;
      const end = start + note.duration;

      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const noteGain = ctx.createGain();

      // Triangle + overtone projects far better on small phone speakers than a pure sine.
      osc.type = "triangle";
      osc.frequency.setValueAtTime(note.freq, start);
      harmonic.type = "sine";
      harmonic.frequency.setValueAtTime(note.freq * 2, start);

      const harmonicGain = ctx.createGain();
      harmonicGain.gain.setValueAtTime(0.35, start);

      noteGain.gain.setValueAtTime(0.001, start);
      noteGain.gain.linearRampToValueAtTime(0.75, start + 0.015);
      noteGain.gain.exponentialRampToValueAtTime(0.001, end);

      osc.connect(noteGain);
      harmonic.connect(harmonicGain);
      harmonicGain.connect(noteGain);
      noteGain.connect(compressor);

      osc.start(start);
      harmonic.start(start);
      osc.stop(end + 0.02);
      harmonic.stop(end + 0.02);
    }

    // Release AudioContext after playback completes.
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 3200);
  } catch {
    /* ignore browser autoplay restrictions */
  }
}

const NOTIF_PROMPTED_KEY = "barber_notif_prompted_v1";
const NOTIF_PREF_KEY = "barber_notif_pref_v1";

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission | "unsupported"> {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "granted" || Notification.permission === "denied") {
    window.localStorage.setItem(NOTIF_PREF_KEY, Notification.permission);
    return Notification.permission;
  }
  const result = await Notification.requestPermission();
  window.localStorage.setItem(NOTIF_PROMPTED_KEY, "true");
  window.localStorage.setItem(NOTIF_PREF_KEY, result);
  return result;
}

export async function ensureNotificationPermissionOnce(): Promise<void> {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission === "granted" || Notification.permission === "denied") {
    window.localStorage.setItem(NOTIF_PREF_KEY, Notification.permission);
    window.localStorage.setItem(NOTIF_PROMPTED_KEY, "true");
    return;
  }
  if (window.localStorage.getItem(NOTIF_PROMPTED_KEY) === "true") return;
  try {
    const result = await Notification.requestPermission();
    window.localStorage.setItem(NOTIF_PROMPTED_KEY, "true");
    window.localStorage.setItem(NOTIF_PREF_KEY, result);
  } catch {
    /* ignore if browser requires user gesture; will retry on first click */
  }
}

export function sendBrowserNotification(title: string, body: string, tag?: string, url = "/dashboard") {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  const options = {
    body,
    icon: "/icon.svg",
    badge: "/icon.svg",
    tag,
    data: { url },
  };

  if ("serviceWorker" in navigator) {
    void navigator.serviceWorker.ready
      .then((reg) => reg.showNotification(title, options))
      .catch(() => {
        try {
          new Notification(title, options);
        } catch {
          /* ignore if blocked by browser context */
        }
      });
    return;
  }

  try {
    new Notification(title, options);
  } catch {
    /* ignore if blocked by browser context */
  }
}

const REMINDED_APPTS_KEY = "barber_reminded_appts_v1";

export function hasBeenReminded(key: string): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.sessionStorage.getItem(REMINDED_APPTS_KEY);
    const list = raw ? (JSON.parse(raw) as string[]) : [];
    return list.includes(key);
  } catch {
    return false;
  }
}

export function markAsReminded(key: string) {
  if (typeof window === "undefined") return;
  try {
    const raw = window.sessionStorage.getItem(REMINDED_APPTS_KEY);
    const list = raw ? (JSON.parse(raw) as string[]) : [];
    if (!list.includes(key)) {
      list.push(key);
      window.sessionStorage.setItem(REMINDED_APPTS_KEY, JSON.stringify(list));
    }
  } catch {
    /* ignore */
  }
}

export function loadStore(): Appointment[] {
  if (typeof window === "undefined") return [...initialMockAppointments];
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as Appointment[];
      }
    }
  } catch {
    /* fallback to initial */
  }
  const seed = [...initialMockAppointments];
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(seed));
  }
  return seed;
}

export function saveStore(appointments: Appointment[], eventDetail?: RealtimeEvent) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORE_KEY, JSON.stringify(appointments));
  if (eventDetail) {
    broadcastRealtimeEvent(eventDetail);
  } else {
    broadcastRealtimeEvent({ type: "DATA_SYNC" });
  }
}

export function getAuthUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  try {
    // Strictly tab-isolated session storage: user must authenticate in this tab
    const sessionRaw = window.sessionStorage.getItem(AUTH_KEY);
    if (sessionRaw) {
      return JSON.parse(sessionRaw) as AuthUser;
    }
  } catch {
    /* fallback */
  }
  return null;
}

export function setAuthenticatedSession(user: AuthUser, accessToken?: string) {
  if (typeof window === "undefined") return;
  // Strictly tab-isolated session storage: keeps this tab locked to this entity
  window.sessionStorage.setItem(AUTH_KEY, JSON.stringify(user));
  if (user.role === "ADMIN" || user.role === "STAFF") {
    if (accessToken) {
      window.sessionStorage.setItem("barber_admin_token", accessToken);
    } else if (USE_MOCKS) {
      window.sessionStorage.setItem("barber_admin_token", `mock_jwt_token_${user.id}`);
    } else {
      window.sessionStorage.removeItem("barber_admin_token");
    }
    window.sessionStorage.removeItem("barber_customer_token");
  } else {
    window.sessionStorage.removeItem("barber_admin_token");
    if (accessToken) {
      window.sessionStorage.setItem("barber_customer_token", accessToken);
    } else {
      window.sessionStorage.removeItem("barber_customer_token");
    }
  }
  window.dispatchEvent(new CustomEvent("barber_auth_updated", { detail: user }));
}

export function setAuthUser(user: AuthUser) {
  setAuthenticatedSession(user);
}

export function logoutUser() {
  if (typeof window === "undefined") return;
  const token =
    window.sessionStorage.getItem("barber_admin_token") ??
    window.sessionStorage.getItem("barber_customer_token");
  if (token && !token.startsWith("mock_jwt_token_")) {
    void fetch(`${API_URL}/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {
      /* ignore network failure during local sign-out */
    });
  }
  window.sessionStorage.removeItem(AUTH_KEY);
  window.sessionStorage.removeItem("barber_admin_token");
  window.sessionStorage.removeItem("barber_customer_token");
  window.dispatchEvent(new CustomEvent("barber_auth_updated", { detail: null }));
}

/* ─── Persistent Customer Booking & Phone Memory (survives refresh) ─── */

const LAST_BOOKING_ID_KEY = "barber_last_booking_id_v1";
const CUSTOMER_BOOKING_IDS_KEY = "barber_customer_booking_ids_v1";
const CUSTOMER_PHONE_KEY = "barber_customer_phone_v1";
const CUSTOMER_MODE_KEY = "barber_customer_mode_v1";

export function getDeviceBookingIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CUSTOMER_BOOKING_IDS_KEY);
    const parsed = raw ? (JSON.parse(raw) as string[]) : [];
    const lastId = window.localStorage.getItem(LAST_BOOKING_ID_KEY);
    if (lastId && !parsed.includes(lastId)) {
      parsed.unshift(lastId);
    }
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function isCustomerMode(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.localStorage.getItem(CUSTOMER_MODE_KEY) === "true" ||
    window.localStorage.getItem(LAST_BOOKING_ID_KEY) !== null ||
    window.localStorage.getItem(CUSTOMER_PHONE_KEY) !== null
  );
}

export function enableCustomerMode() {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(CUSTOMER_MODE_KEY, "true");
  window.dispatchEvent(new CustomEvent("barber_customer_mode_updated"));
}

const CUSTOMER_TOKENS_KEY = "barber_customer_tokens_v1";

export function saveCustomerBookingToken(appointmentId: string, token: string) {
  if (typeof window === "undefined" || !token) return;
  try {
    const raw = window.localStorage.getItem(CUSTOMER_TOKENS_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[appointmentId] = token;
    window.localStorage.setItem(CUSTOMER_TOKENS_KEY, JSON.stringify(map));
  } catch {
    /* ignore storage error */
  }
}

export function getCustomerBookingToken(appointmentId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CUSTOMER_TOKENS_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    return map[appointmentId] ?? null;
  } catch {
    return null;
  }
}

export function saveCustomerSession(appointmentId: string, phoneNumber: string, customerToken?: string | null) {
  if (typeof window === "undefined") return;
  if (customerToken) {
    saveCustomerBookingToken(appointmentId, customerToken);
  }
  window.localStorage.setItem(LAST_BOOKING_ID_KEY, appointmentId);
  window.localStorage.setItem(CUSTOMER_PHONE_KEY, phoneNumber);
  window.localStorage.setItem(CUSTOMER_MODE_KEY, "true");
  const ids = getDeviceBookingIds();
  if (!ids.includes(appointmentId)) {
    ids.unshift(appointmentId);
    window.localStorage.setItem(CUSTOMER_BOOKING_IDS_KEY, JSON.stringify(ids.slice(0, 50)));
  }
  window.dispatchEvent(new CustomEvent("barber_customer_mode_updated"));
}

export function clearLastBookingId() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(LAST_BOOKING_ID_KEY);
}

export function setLastCustomerPhone(phoneNumber: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(CUSTOMER_PHONE_KEY, phoneNumber);
}

export function getLastCustomerPhone(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(CUSTOMER_PHONE_KEY);
}

export function getRestoredActiveBooking(): Appointment | null {
  if (typeof window === "undefined") return null;
  const lastId = window.localStorage.getItem(LAST_BOOKING_ID_KEY);
  if (!lastId) return null;
  const store = loadStore();
  const found = store.find((a) => a.id === lastId);
  if (!found) return null;
  if (found.status === "CANCELLED") return null;
  return found;
}

/* ─── Mock Staff PIN Store (used when backend is offline / mock mode) ─── */

const PIN_STORE_KEY = "barber_staff_pins_v1";

function loadMockPins(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(PIN_STORE_KEY);
    if (raw) return JSON.parse(raw) as Record<string, string>;
  } catch {
    /* fallback */
  }
  return {};
}

function saveMockPins(pins: Record<string, string>) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(PIN_STORE_KEY, JSON.stringify(pins));
}

export function normalizeIndianMobileNumber(value: string): string {
  const compact = value.replace(/[\s()-]/g, "");
  let national = compact;
  if (compact.startsWith("+91")) {
    national = compact.slice(3);
  } else if (compact.startsWith("91") && compact.length === 12) {
    national = compact.slice(2);
  }
  if (!/^[6-9]\d{9}$/.test(national)) {
    throw new Error("Enter a valid Indian mobile number");
  }
  return `+91${national}`;
}

function findMockStaffOrAdmin(phoneNumber: string): AuthUser | null {
  const normalized = normalizeIndianMobileNumber(phoneNumber);
  const demoMatch = demoAccounts.find(
    (u) =>
      (u.role === "ADMIN" || u.role === "STAFF") &&
      u.phone_number === normalized,
  );
  if (demoMatch) return demoMatch;

  const customStaff = loadCustomStaff().find(
    (s) => s.user.phone_number === normalized,
  );
  if (customStaff) {
    return {
      id: customStaff.user.id,
      name: customStaff.user.name,
      phone_number: customStaff.user.phone_number,
      role: "STAFF",
      staff_id: customStaff.id,
      bio: customStaff.bio ?? undefined,
    };
  }
  return null;
}

/* ─── Core API & Fallback Logic ─── */

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
  if (!response.ok) {
    const text = await response.text();
    let message = text;
    try {
      const parsed = JSON.parse(text) as { detail?: string };
      if (parsed?.detail) message = parsed.detail;
    } catch {
      /* keep raw text */
    }
    throw new HttpError(response.status, message);
  }
  return response.json() as Promise<T>;
}

function authHeaders(): HeadersInit {
  if (typeof window === "undefined") return {};
  const token =
    window.sessionStorage.getItem("barber_admin_token") ??
    window.localStorage.getItem("barber_admin_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function customerAuthHeaders(): HeadersInit {
  if (typeof window === "undefined") return {};
  const token =
    window.sessionStorage.getItem("barber_customer_token") ??
    window.sessionStorage.getItem("barber_admin_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function withAuthFallback<T>(request: () => Promise<T>, fallback: () => T): Promise<T> {
  if (!USE_MOCKS) {
    return request();
  }
  try {
    return await request();
  } catch (err) {
    // Only fall back to mock when backend is unreachable, not on real 4xx validation/auth errors
    if (err instanceof HttpError) {
      throw err;
    }
    return fallback();
  }
}

async function withFallback<T>(request: () => Promise<T>, fallback: () => T): Promise<T> {
  if (!USE_MOCKS) {
    return request();
  }
  try {
    return await request();
  } catch {
    return fallback();
  }
}

function parseTimeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function calculateAvailableSlots(
  staffId: string,
  serviceId: string,
  date: string,
  durationMinutesOverride?: number,
): AvailabilitySlot[] {
  const currentServices = loadCustomServices();
  const selectedService =
    currentServices.find((service) => service.id === serviceId)
    ?? (serviceId === CONSULTATION_SERVICE.id ? CONSULTATION_SERVICE : null)
    ?? (serviceId === WALK_IN_SERVICE.id ? WALK_IN_SERVICE : null)
    ?? currentServices[0];
  const duration = durationMinutesOverride && durationMinutesOverride > 0
    ? durationMinutesOverride
    : (selectedService?.duration_minutes || 30);

  const settings = loadSettings();
  // Check if shop is closed on this date
  const targetDateObj = new Date(`${date}T12:00:00+05:30`);
  const dayOfWeek = targetDateObj.getDay();
  if (settings.closed_days?.includes(dayOfWeek)) {
    return []; // Shop closed
  }

  const store = loadStore();
  const now = new Date();
  const todayStr = getISTDateString(now);

  // Shop hours from settings
  const shopStartMin = parseTimeToMinutes(settings.open_time || "09:00");
  const shopEndMin = parseTimeToMinutes(settings.close_time || "19:00");
  const slotInterval = settings.slot_duration_minutes || 30;

  // Active blocking appointments for this staff on this date (queue mode: PENDING does not block)
  const blockingAppointments = store.filter((a) => {
    if (a.staff_id !== staffId) return false;
    if (a.status !== "CONFIRMED" && a.status !== "COMPLETED") return false;
    const aDate = getISTDateString(new Date(a.start_time));
    return aDate === date;
  });

  // Calculate current IST minutes for today
  const utcNow = now.getTime();
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istDate = new Date(utcNow + istOffsetMs);
  const currentISTTotalMinutes = istDate.getUTCHours() * 60 + istDate.getUTCMinutes();

  const slots: AvailabilitySlot[] = [];
  const lunchStart = settings.lunch_break?.enabled ? parseTimeToMinutes(settings.lunch_break.start_time) : -1;
  const lunchEnd = settings.lunch_break?.enabled ? parseTimeToMinutes(settings.lunch_break.end_time) : -1;

  const isSlotFree = (slotStart: number, slotEnd: number) => {
    if (slotStart < shopStartMin || slotEnd > shopEndMin) return false;
    if (settings.lunch_break?.enabled && slotStart < lunchEnd && slotEnd > lunchStart) return false;
    if (date === todayStr && slotStart <= currentISTTotalMinutes) return false;
    for (const appt of blockingAppointments) {
      const aStart = new Date(appt.start_time);
      const aEnd = new Date(appt.end_time);
      const apptISTStart = new Date(aStart.getTime() + istOffsetMs);
      const apptISTEnd = new Date(aEnd.getTime() + istOffsetMs);
      const aStartMin = apptISTStart.getUTCHours() * 60 + apptISTStart.getUTCMinutes();
      const aEndMin = apptISTEnd.getUTCHours() * 60 + apptISTEnd.getUTCMinutes();
      if (slotStart < aEndMin && slotEnd > aStartMin) return false;
    }
    return true;
  };

  const pushSlot = (slotStart: number, slotEnd: number) => {
    const startH = Math.floor(slotStart / 60).toString().padStart(2, "0");
    const startM = (slotStart % 60).toString().padStart(2, "0");
    const endH = Math.floor(slotEnd / 60).toString().padStart(2, "0");
    const endM = (slotEnd % 60).toString().padStart(2, "0");
    slots.push({
      start_time: `${date}T${startH}:${startM}:00+05:30`,
      end_time: `${date}T${endH}:${endM}:00+05:30`,
    });
  };

  if (date === todayStr) {
    // Step dynamically from current IST time (rounded up to next 5-min mark)
    // so every subsequent slot stays spaced by `slotInterval` (default 30 min).
    const rem = currentISTTotalMinutes % 5;
    let currentMin = currentISTTotalMinutes + (rem !== 0 ? 5 - rem : 5);
    while (currentMin + duration <= shopEndMin) {
      const slotEnd = currentMin + duration;
      if (isSlotFree(currentMin, slotEnd)) {
        pushSlot(currentMin, slotEnd);
      }
      currentMin += slotInterval;
    }
  } else {
    let currentMin = shopStartMin;
    while (currentMin + duration <= shopEndMin) {
      const slotEnd = currentMin + duration;
      if (isSlotFree(currentMin, slotEnd)) {
        pushSlot(currentMin, slotEnd);
      }
      currentMin += slotInterval;
    }
  }

  return slots;
}

export function calculateDailySchedule(
  date: string,
  staffIdFilter?: string,
  currentUser?: AuthUser | null,
): { date: string; appointments: Appointment[] } {
  const store = loadStore();
  const activeUser = currentUser !== undefined ? currentUser : getAuthUser();

  const dayAppointments = store.filter((a) => {
    const aDate = getISTDateString(new Date(a.start_time));
    if (aDate !== date) return false;

    // Strict Role-based Data Isolation:
    if (activeUser?.role === "STAFF") {
      // Staff barber can strictly ONLY see his own appointments
      return a.staff_id === activeUser.staff_id;
    }

    if (activeUser?.role === "CUSTOMER") {
      // Customer can strictly ONLY see their own bookings
      return a.customer.phone_number === activeUser.phone_number;
    }

    // Shop Owner (ADMIN): Can track all staffs or filter by specific staff
    if (staffIdFilter && staffIdFilter !== "ALL" && a.staff_id !== staffIdFilter) {
      return false;
    }
    return true;
  });

  return { date, appointments: dayAppointments };
}

export function calculateStaffTimelineFromAppointments(
  staff: Staff,
  date: string,
  appointments: Appointment[],
  durationMinutes = 30,
  customSettings?: ShopSettings,
): StaffTimeline {
  const settings = customSettings ?? loadSettings();
  const blockingAppointments = appointments.filter(
    (a) => a.staff_id === staff.id && a.status !== "DECLINED" && a.status !== "CANCELLED",
  );

  const buildAppointmentOnlySlots = (appts: Appointment[]): TimelineSlot[] =>
    appts
      .slice()
      .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime())
      .map((appt) => ({
        start_time: appt.start_time,
        end_time: appt.end_time,
        status: appt.status === "COMPLETED" ? "completed" : "booked",
        appointment: appt,
      }));

  // When the shop is closed (including closed early), don't generate new open slots,
  // but keep existing non-cancelled bookings visible so barbers and the owner can monitor them.
  if (!settings.is_shop_open || !settings.shop_opened_at || !settings.effective_close_at) {
    return { staff, date, slots: buildAppointmentOnlySlots(blockingAppointments) };
  }

  const nowMs = Date.now();
  const stepMinutes = durationMinutes || settings.slot_duration_minutes || 30;
  const stepMs = stepMinutes * 60 * 1000;

  const windowStartMs = settings.planned_close_at
    ? new Date(settings.shop_opened_at).getTime()
    : Math.max(new Date(settings.shop_opened_at).getTime(), nowMs - stepMs);
  const windowEndMs = settings.planned_close_at
    ? new Date(settings.planned_close_at).getTime()
    : nowMs + 12 * 60 * 60 * 1000;
  if (Number.isNaN(windowStartMs) || Number.isNaN(windowEndMs) || windowStartMs >= windowEndMs) {
    return { staff, date, slots: buildAppointmentOnlySlots(blockingAppointments) };
  }

  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const lunchStart = settings.lunch_break?.enabled ? parseTimeToMinutes(settings.lunch_break.start_time) : -1;
  const lunchEnd = settings.lunch_break?.enabled ? parseTimeToMinutes(settings.lunch_break.end_time) : -1;

  // Always show actual bookings at their exact dynamic start/end times
  // (e.g. 7:50 PM - 8:20 PM instead of snapping them onto a fixed 7:30 / 8:00 grid).
  const slots: TimelineSlot[] = buildAppointmentOnlySlots(blockingAppointments);

  const busyAll = blockingAppointments
    .filter((appt) => appt.status === "CONFIRMED" || appt.status === "COMPLETED")
    .map((appt) => ({
      start: new Date(appt.start_time).getTime(),
      end: new Date(appt.end_time).getTime(),
    }))
    .filter((b) => b.end > windowStartMs && b.start < windowEndMs)
    .sort((a, b) => a.start - b.start);

  const pushFreeGaps = (rangeStart: number, rangeEnd: number, slotStatus: "past" | "available") => {
    if (rangeStart >= rangeEnd) return;
    const gaps: { start: number; end: number }[] = [];
    let gapCursor = rangeStart;
    for (const busy of busyAll) {
      if (busy.end <= rangeStart || busy.start >= rangeEnd) continue;
      if (busy.start > gapCursor) {
        gaps.push({ start: gapCursor, end: Math.min(busy.start, rangeEnd) });
      }
      if (busy.end > gapCursor) {
        gapCursor = busy.end;
      }
    }
    if (gapCursor < rangeEnd) {
      gaps.push({ start: gapCursor, end: rangeEnd });
    }
    for (const gap of gaps) {
      let cursorMs = gap.start;
      while (cursorMs + stepMs <= gap.end) {
        const slotStartMs = cursorMs;
        const slotEndMs = cursorMs + stepMs;
        const slotStartIST = new Date(slotStartMs + istOffsetMs);
        const slotEndIST = new Date(slotEndMs + istOffsetMs);
        const slotStartMin = slotStartIST.getUTCHours() * 60 + slotStartIST.getUTCMinutes();
        const slotEndMin = slotEndIST.getUTCHours() * 60 + slotEndIST.getUTCMinutes();
        const isLunch = settings.lunch_break?.enabled && slotStartMin < lunchEnd && slotEndMin > lunchStart;

        slots.push({
          start_time: new Date(slotStartMs).toISOString(),
          end_time: new Date(slotEndMs).toISOString(),
          status: isLunch ? "break" : slotStatus,
        });
        cursorMs += stepMs;
      }
    }
  };

  // Past unbooked gaps inside the open window (red "past" slots)
  pushFreeGaps(windowStartMs, Math.min(nowMs, windowEndMs), "past");

  // Future bookable open gaps
  const nowIST = new Date(nowMs + istOffsetMs);
  const remMin = nowIST.getUTCMinutes() % 5;
  const addMin = remMin !== 0 ? 5 - remMin : 5;
  const startFromMs = Math.max(nowMs - (nowMs % 60_000) + addMin * 60_000, windowStartMs);
  pushFreeGaps(startFromMs, windowEndMs, "available");

  slots.sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());

  return { staff, date, slots };
}

export function calculateStaffTimeline(
  staffId: string,
  date: string,
  durationMinutes = 30,
): StaffTimeline {
  const currentStaffList = loadCustomStaff();
  const staff = currentStaffList.find((s) => s.id === staffId) ?? currentStaffList[0] ?? mockStaff[0];
  const store = loadStore();
  return calculateStaffTimelineFromAppointments(staff, date, store, durationMinutes);
}

export const api = {
  googleLogin: (credential: string): Promise<TokenResponse> =>
    fetchJson<TokenResponse>("/auth/google", {
      method: "POST",
      body: JSON.stringify({ credential }),
    }),

  checkPinStatus: (phoneNumber: string): Promise<PINStatusResponse> => {
    const normalizedPhone = normalizeIndianMobileNumber(phoneNumber);
    return withAuthFallback(
      () =>
        fetchJson<PINStatusResponse>(
          `/auth/pin/status?phone_number=${encodeURIComponent(normalizedPhone)}`,
        ),
      () => {
        const user = findMockStaffOrAdmin(normalizedPhone);
        if (!user) {
          return { exists: false, has_pin: false };
        }
        const pins = loadMockPins();
        return {
          exists: true,
          has_pin: Boolean(pins[user.phone_number]),
          name: user.name,
          role: user.role,
        };
      },
    );
  },

  setupPin: (phoneNumber: string, pin: string, inviteCode?: string): Promise<TokenResponse> => {
    const normalizedPhone = normalizeIndianMobileNumber(phoneNumber);
    return withAuthFallback(
      () =>
        fetchJson<TokenResponse>("/auth/pin/setup", {
          method: "POST",
          body: JSON.stringify({
            phone_number: normalizedPhone,
            pin,
            ...(inviteCode?.trim() ? { invite_code: inviteCode.trim() } : {}),
          }),
        }),
      () => {
        const user = findMockStaffOrAdmin(normalizedPhone);
        if (!user) {
          throw new Error("No staff or owner account found for this phone number.");
        }
        const pins = loadMockPins();
        if (pins[user.phone_number]) {
          throw new Error("PIN is already set up. Please sign in with your PIN.");
        }
        pins[user.phone_number] = pin;
        saveMockPins(pins);
        return {
          access_token: `mock_jwt_token_${user.id}`,
          token_type: "bearer",
          user,
        };
      },
    );
  },

  pinLogin: (phoneNumber: string, pin: string): Promise<TokenResponse> => {
    const normalizedPhone = normalizeIndianMobileNumber(phoneNumber);
    return withAuthFallback(
      () =>
        fetchJson<TokenResponse>("/auth/pin/login", {
          method: "POST",
          body: JSON.stringify({ phone_number: normalizedPhone, pin }),
        }),
      () => {
        const user = findMockStaffOrAdmin(normalizedPhone);
        if (!user) {
          throw new Error("Invalid phone number or PIN.");
        }
        const pins = loadMockPins();
        const savedPin = pins[user.phone_number];
        if (!savedPin) {
          throw new Error("No PIN set up yet for this account. Please set up your PIN first.");
        }
        if (savedPin !== pin) {
          throw new Error("Invalid phone number or PIN.");
        }
        return {
          access_token: `mock_jwt_token_${user.id}`,
          token_type: "bearer",
          user,
        };
      },
    );
  },

  settings: (): Promise<ShopSettings> =>
    withFallback(
      async () => {
        const remote = await fetchJson<ShopSettings>("/settings");
        saveSettings(remote);
        return remote;
      },
      () => loadSettings(),
    ),

  updateSettings: (settings: ShopSettings): Promise<ShopSettings> =>
    withAuthFallback(
      async () => {
        const updated = await fetchJson<ShopSettings>("/admin/settings", {
          method: "PUT",
          headers: authHeaders(),
          body: JSON.stringify(settings),
        });
        saveSettings(updated);
        return updated;
      },
      () => {
        saveSettings(settings);
        return settings;
      },
    ),

  openShop: (plannedCloseTime?: string | null): Promise<ShopSettings> =>
    withAuthFallback(
      async () => {
        const updated = await fetchJson<ShopSettings>("/admin/shop/open", {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify(
            plannedCloseTime ? { planned_close_time: plannedCloseTime } : {},
          ),
        });
        saveSettings(updated);
        return updated;
      },
      () => {
        const current = loadSettings();
        const now = new Date();
        const effectiveClose = new Date(now.getTime() + 12 * 60 * 60 * 1000).toISOString();
        const updated: ShopSettings = {
          ...current,
          is_shop_open: true,
          shop_opened_at: now.toISOString(),
          effective_close_at: effectiveClose,
          planned_close_at: null,
        };
        saveSettings(updated);
        return updated;
      },
    ),

  closeShop: (): Promise<ShopSettings> =>
    withAuthFallback(
      async () => {
        const updated = await fetchJson<ShopSettings>("/admin/shop/close", {
          method: "POST",
          headers: authHeaders(),
        });
        saveSettings(updated);
        return updated;
      },
      () => {
        const current = loadSettings();
        const updated: ShopSettings = {
          ...current,
          is_shop_open: false,
          effective_close_at: new Date().toISOString(),
        };
        saveSettings(updated);
        return updated;
      },
    ),

  setShopCloseTime: (plannedCloseTime: string | null): Promise<ShopSettings> =>
    withAuthFallback(
      async () => {
        const updated = await fetchJson<ShopSettings>("/admin/shop/close-time", {
          method: "PATCH",
          headers: authHeaders(),
          body: JSON.stringify({ planned_close_time: plannedCloseTime }),
        });
        saveSettings(updated);
        return updated;
      },
      () => {
        const current = loadSettings();
        saveSettings(current);
        return current;
      },
    ),

  services: async (): Promise<Service[]> => {
    try {
      if (!USE_MOCKS) {
        const backendServices = await fetchJson<Service[]>("/services");
        if (Array.isArray(backendServices) && backendServices.length > 0) {
          return backendServices.map((bs) => {
            const match = mockServices.find(
              (ms) => ms.id === bs.id || ms.name.toLowerCase() === bs.name.toLowerCase(),
            );
            return {
              ...bs,
              image_url: bs.image_url ?? match?.image_url,
              category: bs.category ?? match?.category,
              tags: bs.tags ?? match?.tags,
            };
          });
        }
      }
      return loadCustomServices();
    } catch {
      return loadCustomServices();
    }
  },

  createService: (service: Omit<Service, "id">): Promise<Service> =>
    withAuthFallback(
      () =>
        fetchJson<Service>("/admin/services", {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({
            name: service.name.trim(),
            duration_minutes: Number(service.duration_minutes),
            price: Number(service.price || 0).toFixed(2),
            description: service.description || "",
            image_url: service.image_url || null,
            category: service.category || null,
            is_active: service.is_active ?? true,
          }),
        }),
      () => {
        const services = loadCustomServices();
        const newService: Service = {
          ...service,
          id: crypto.randomUUID(),
        };
        services.push(newService);
        saveCustomServices(services);
        return newService;
      },
    ),

  updateService: (id: string, updates: Partial<Service>): Promise<Service> =>
    withAuthFallback(
      () =>
        fetchJson<Service>(`/admin/services/${id}`, {
          method: "PATCH",
          headers: authHeaders(),
          body: JSON.stringify({
            ...(updates.name !== undefined ? { name: updates.name.trim() } : {}),
            ...(updates.duration_minutes !== undefined
              ? { duration_minutes: Number(updates.duration_minutes) }
              : {}),
            ...(updates.price !== undefined
              ? { price: Number(updates.price || 0).toFixed(2) }
              : {}),
            ...(updates.description !== undefined ? { description: updates.description } : {}),
            ...(updates.image_url !== undefined ? { image_url: updates.image_url || null } : {}),
            ...(updates.category !== undefined ? { category: updates.category || null } : {}),
            ...(updates.is_active !== undefined ? { is_active: updates.is_active } : {}),
          }),
        }),
      () => {
        const services = loadCustomServices();
        const index = services.findIndex((s) => s.id === id);
        if (index === -1) throw new Error("Service not found");
        services[index] = { ...services[index], ...updates };
        saveCustomServices(services);
        return services[index];
      },
    ),

  deleteService: (id: string): Promise<void> =>
    withAuthFallback(
      async () => {
        const response = await fetch(`${API_URL}/admin/services/${id}`, {
          method: "DELETE",
          headers: { ...authHeaders() },
        });
        if (!response.ok) {
          throw new HttpError(response.status, await response.text());
        }
      },
      () => {
        const services = loadCustomServices();
        const filtered = services.filter((s) => s.id !== id);
        saveCustomServices(filtered);
      },
    ),

  staff: async (): Promise<Staff[]> => {
    try {
      if (!USE_MOCKS) {
        const backendStaff = await fetchJson<Staff[]>("/staff");
        if (Array.isArray(backendStaff) && backendStaff.length > 0) {
          return backendStaff;
        }
      }
      return loadCustomStaff();
    } catch {
      return loadCustomStaff();
    }
  },

  createStaff: (staffData: {
    name: string;
    phone_number: string;
    email?: string;
    bio?: string;
    photo_url?: string | null;
    specialties?: string[];
  }): Promise<Staff> => {
    const normalizedPhone = normalizeIndianMobileNumber(staffData.phone_number);
    return withAuthFallback(
      () =>
        fetchJson<Staff>("/admin/staff", {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({
            name: staffData.name.trim(),
            phone_number: normalizedPhone,
            email: staffData.email?.trim() || null,
            bio: staffData.bio?.trim() || null,
            photo_url: staffData.photo_url || null,
          }),
        }),
      () => {
        const staffList = loadCustomStaff();
        const newStaff: Staff = {
          id: crypto.randomUUID(),
          user: {
            id: crypto.randomUUID(),
            name: staffData.name.trim(),
            phone_number: normalizedPhone,
            role: "STAFF",
          },
          bio: staffData.bio?.trim() || null,
          photo_url: staffData.photo_url || null,
          specialties: staffData.specialties ?? [],
        };
        staffList.push(newStaff);
        saveCustomStaff(staffList);
        return newStaff;
      },
    );
  },

  updateStaff: (
    id: string,
    updates: { name?: string; phone_number?: string; email?: string | null; bio?: string; specialties?: string[] },
  ): Promise<Staff> =>
    withAuthFallback(
      () =>
        fetchJson<Staff>(`/admin/staff/${id}`, {
          method: "PATCH",
          headers: authHeaders(),
          body: JSON.stringify({
            ...(updates.name !== undefined ? { name: updates.name.trim() } : {}),
            ...(updates.phone_number !== undefined
              ? { phone_number: normalizeIndianMobileNumber(updates.phone_number) }
              : {}),
            ...(updates.email !== undefined
              ? { email: updates.email ? updates.email.trim().toLowerCase() : null }
              : {}),
            ...(updates.bio !== undefined ? { bio: updates.bio.trim() || null } : {}),
          }),
        }),
      () => {
        const staffList = loadCustomStaff();
        const index = staffList.findIndex((s) => s.id === id);
        if (index === -1) throw new Error("Staff not found");
        const existing = staffList[index];
        staffList[index] = {
          ...existing,
          user: {
            ...existing.user,
            name: updates.name ?? existing.user.name,
            phone_number: updates.phone_number ?? existing.user.phone_number,
            email: updates.email !== undefined ? updates.email : existing.user.email,
          },
          bio: updates.bio !== undefined ? updates.bio : existing.bio,
          specialties: updates.specialties ?? existing.specialties,
        };
        saveCustomStaff(staffList);
        return staffList[index];
      },
    ),

  resetStaffPin: (id: string): Promise<StaffInviteResponse> =>
    withAuthFallback(
      () =>
        fetchJson<StaffInviteResponse>(`/admin/staff/${id}/reset-pin`, {
          method: "POST",
          headers: authHeaders(),
        }),
      () => ({
        staff_id: id,
        invite_code: String(Math.floor(100000 + Math.random() * 900000)),
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      }),
    ),

  deleteStaff: (id: string, force = false): Promise<void> =>
    withAuthFallback(
      async () => {
        const suffix = force ? "?force=true" : "";
        const response = await fetch(`${API_URL}/admin/staff/${id}${suffix}`, {
          method: "DELETE",
          headers: {
            ...authHeaders(),
          },
        });
        if (!response.ok) {
          throw new HttpError(response.status, await response.text());
        }
      },
      () => {
        const staffList = loadCustomStaff();
        const filtered = staffList.filter((s) => s.id !== id);
        saveCustomStaff(filtered);
      },
    ),

  checkInStaff: (staffId?: string): Promise<Staff> =>
    withAuthFallback(
      () => {
        const query = staffId ? `?staff_id=${encodeURIComponent(staffId)}` : "";
        return fetchJson<Staff>(`/admin/staff/check-in${query}`, {
          method: "POST",
          headers: authHeaders(),
        });
      },
      () => {
        const staffList = loadCustomStaff();
        const idx = staffId ? staffList.findIndex((s) => s.id === staffId) : 0;
        if (idx === -1) throw new Error("Barber not found");
        staffList[idx] = {
          ...staffList[idx],
          checked_in_today: true,
          checked_out_today: false,
          is_available_today: true,
        };
        saveCustomStaff(staffList);
        return staffList[idx];
      },
    ),

  checkOutStaff: (staffId?: string): Promise<Staff> =>
    withAuthFallback(
      () => {
        const query = staffId ? `?staff_id=${encodeURIComponent(staffId)}` : "";
        return fetchJson<Staff>(`/admin/staff/check-out${query}`, {
          method: "POST",
          headers: authHeaders(),
        });
      },
      () => {
        const staffList = loadCustomStaff();
        const idx = staffId ? staffList.findIndex((s) => s.id === staffId) : 0;
        if (idx === -1) throw new Error("Barber not found");
        staffList[idx] = {
          ...staffList[idx],
          checked_out_today: true,
          is_available_today: false,
        };
        saveCustomStaff(staffList);
        return staffList[idx];
      },
    ),

  availability: (
    staffId: string,
    serviceId: string,
    date: string,
    durationMinutes?: number,
    serviceIds?: string[],
  ): Promise<AvailabilitySlot[]> => {
    const query = new URLSearchParams({ staff_id: staffId, date });
    if (serviceIds && serviceIds.length > 0) {
      const validIds = serviceIds.filter((id) => id && id !== CONSULTATION_SERVICE.id);
      if (validIds.length > 0) {
        query.set("service_ids", validIds.join(","));
      }
    } else if (serviceId && serviceId !== CONSULTATION_SERVICE.id) {
      query.set("service_id", serviceId);
    }
    if ((!serviceIds || serviceIds.length === 0) && durationMinutes && durationMinutes > 0) {
      query.set("duration_minutes", String(durationMinutes));
    }
    return withFallback(
      () => fetchJson<AvailabilitySlot[]>(`/availability?${query.toString()}`),
      () => calculateAvailableSlots(staffId, serviceId, date, durationMinutes),
    );
  },

  serverStaffTimelines: (date: string): Promise<ServerStaffTimelinesResponse> =>
    fetchJson<ServerStaffTimelinesResponse>(
      `/admin/dashboard/staff-timelines?date=${encodeURIComponent(date)}`,
      { headers: authHeaders() },
    ),

  staffTimeline: (staffId: string, date: string, durationMinutes = 30): StaffTimeline => {
    return calculateStaffTimeline(staffId, date, durationMinutes);
  },

  allStaffTimelines: (date: string, durationMinutes = 30): StaffTimeline[] => {
    return mockStaff.map((staff) => calculateStaffTimeline(staff.id, date, durationMinutes));
  },

  dailySchedule: (date: string, staffIdFilter?: string): Promise<{ date: string; appointments: Appointment[] }> => {
    const query = new URLSearchParams({ date });
    if (staffIdFilter && staffIdFilter !== "ALL") {
      query.set("staff_id", staffIdFilter);
    }
    return withFallback(
      () =>
        fetchJson<{ date: string; appointments: Appointment[] }>(
          `/admin/dashboard/daily-schedule?${query.toString()}`,
          { headers: authHeaders() },
        ),
      () => calculateDailySchedule(date, staffIdFilter),
    );
  },

  book: (payload: BookingPayload) =>
    withFallback(
      () =>
        fetchJson<Appointment>("/appointments/book", {
          method: "POST",
          headers: customerAuthHeaders(),
          body: JSON.stringify(payload),
        }),
      () => {
        const normalizedPhone = normalizeIndianMobileNumber(payload.phone);
        const allServices = loadCustomServices();
        const requestedIds = payload.service_ids && payload.service_ids.length > 0
          ? payload.service_ids
          : (payload.service_id ? [payload.service_id] : []);
        const selectedServices = requestedIds
          .map((id) =>
            allServices.find((s) => s.id === id) ??
            mockServices.find((s) => s.id === id) ??
            (id === CONSULTATION_SERVICE.id ? CONSULTATION_SERVICE : undefined),
          )
          .filter((s): s is Service => Boolean(s));
        const finalServices = selectedServices.length > 0 ? selectedServices : [CONSULTATION_SERVICE];
        const service = finalServices[0];
        const totalDuration = finalServices.reduce((sum, s) => sum + s.duration_minutes, 0);
        const totalPrice = finalServices.reduce((sum, s) => sum + Number(s.price), 0).toFixed(2);
        const startDate = new Date(payload.start_time);
        const endDate = new Date(startDate.getTime() + totalDuration * 60000);

        const store = loadStore();

        // Enforce one active booking (PENDING or CONFIRMED) per customer phone number
        const activeCustomerBooking = store.find(
          (a) =>
            a.customer.phone_number === normalizedPhone &&
            (a.status === "PENDING" || a.status === "CONFIRMED"),
        );
        if (activeCustomerBooking) {
          throw new Error(
            "This phone number already has an active booking. Complete or cancel it before booking again.",
          );
        }

        // Queue mode: only CONFIRMED or COMPLETED appointments block overlaps
        const conflict = store.find((a) => {
          if (a.staff_id !== payload.staff_id) return false;
          if (a.status !== "CONFIRMED" && a.status !== "COMPLETED") return false;
          const aStart = new Date(a.start_time).getTime();
          const aEnd = new Date(a.end_time).getTime();
          return startDate.getTime() < aEnd && endDate.getTime() > aStart;
        });

        if (conflict) {
          throw new Error("This slot is already booked or completed. Please choose another time.");
        }

        // Check if in past (5-minute grace window)
        if (startDate.getTime() < Date.now() - 5 * 60000) {
          throw new Error("Cannot book an appointment in the past.");
        }

        const newAppointment: Appointment = {
          id: crypto.randomUUID(),
          customer: {
            id: crypto.randomUUID(),
            name: payload.name,
            phone_number: normalizedPhone,
            role: "CUSTOMER",
          },
          staff_id: payload.staff_id,
          service,
          services: finalServices,
          total_price: totalPrice,
          total_duration_minutes: totalDuration,
          start_time: payload.start_time,
          end_time: endDate.toISOString(),
          status: "PENDING",
          notes: payload.notes ?? null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };

        store.push(newAppointment);
        saveStore(store, { type: "BOOKING_CREATED", appointment: newAppointment });

        return newAppointment;
      },
    ),

  myAppointments: (): Promise<Appointment[]> =>
    fetchJson<Appointment[]>("/customer/my-appointments", {
      headers: customerAuthHeaders(),
    }),

  customerAppointments: (phoneNumber: string): Promise<Appointment[]> => {
    const deviceIds = getDeviceBookingIds();
    if (deviceIds.length === 0) return Promise.resolve([]);
    return withFallback(
      () =>
        fetchJson<Appointment>("/appointments/device-lookup", {
          method: "POST",
          body: JSON.stringify({
            appointment_ids: deviceIds,
            phone_number: normalizeIndianMobileNumber(phoneNumber),
          }),
        }) as unknown as Promise<Appointment[]>,
      () => {
        const store = loadStore();
        return store.filter(
          (a) =>
            deviceIds.includes(a.id) &&
            a.customer.phone_number.replace(/\D/g, "") ===
              phoneNumber.replace(/\D/g, ""),
        );
      },
    );
  },

  cancelCustomerAppointment: (id: string, phoneNumber?: string): Promise<Appointment> =>
    withFallback(
      () => {
        const customerToken = getCustomerBookingToken(id);
        const headers = customerAuthHeaders();
        const hasAuth = Object.keys(headers).length > 0;
        return fetchJson<Appointment>(`/appointments/${id}/cancel`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            ...(!hasAuth && phoneNumber
              ? { phone_number: normalizeIndianMobileNumber(phoneNumber) }
              : phoneNumber && !phoneNumber.startsWith("google-")
                ? { phone_number: normalizeIndianMobileNumber(phoneNumber) }
                : {}),
            ...(customerToken ? { customer_token: customerToken } : {}),
          }),
        });
      },
      () => {
        const store = loadStore();
        const index = store.findIndex((a) => a.id === id);
        if (index === -1) {
          throw new Error("Appointment not found");
        }
        store[index] = {
          ...store[index],
          status: "CANCELLED",
          updated_at: new Date().toISOString(),
        };
        saveStore(store, { type: "APPOINTMENT_UPDATED", appointment: store[index] });
        return store[index];
      },
    ),


  updateAppointmentStatus: (id: string, status: AppointmentStatus) =>
    withFallback(
      () =>
        fetchJson<Appointment>(`/admin/appointments/${id}/status`, {
          method: "PATCH",
          headers: authHeaders(),
          body: JSON.stringify({ status }),
        }),
      () => {
        const store = loadStore();
        const index = store.findIndex((a) => a.id === id);
        if (index === -1) {
          throw new Error("Appointment not found");
        }
        const now = new Date();
        const existing = store[index];
        let nextEndTime = existing.end_time;
        if (status === "COMPLETED") {
          const startMs = new Date(existing.start_time).getTime();
          const endMs = new Date(existing.end_time).getTime();
          if (now.getTime() < endMs) {
            nextEndTime = new Date(Math.max(now.getTime(), startMs + 60_000)).toISOString();
          }
        }
        store[index] = {
          ...existing,
          status,
          end_time: nextEndTime,
          updated_at: now.toISOString(),
        };
        saveStore(store, { type: "APPOINTMENT_UPDATED", appointment: store[index] });
        return store[index];
      },
    ),

  setManualBusy: (payload: ManualBusyPayload): Promise<Appointment> =>
    withFallback(
      () =>
        fetchJson<Appointment>("/admin/appointments/manual-busy", {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify(payload),
        }),
      () => {
        const store = loadStore();
        const now = new Date();
        const endDate = new Date(now.getTime() + payload.duration_minutes * 60000);

        // Check for conflicts
        const conflict = store.find((a) => {
          if (a.staff_id !== payload.staff_id) return false;
          if (a.status === "DECLINED" || a.status === "CANCELLED") return false;
          const aStart = new Date(a.start_time).getTime();
          const aEnd = new Date(a.end_time).getTime();
          return now.getTime() < aEnd && endDate.getTime() > aStart;
        });

        if (conflict) {
          throw new Error("There is already a booking during this time. Cannot set busy.");
        }

        const walkInService: Service = {
          ...WALK_IN_SERVICE,
          duration_minutes: payload.duration_minutes,
        };

        const newAppointment: Appointment = {
          id: crypto.randomUUID(),
          customer: {
            id: crypto.randomUUID(),
            name: payload.customer_name?.trim() || "Walk-in Customer",
            phone_number: "N/A",
            role: "CUSTOMER",
          },
          staff_id: payload.staff_id,
          service: walkInService,
          start_time: now.toISOString(),
          end_time: endDate.toISOString(),
          status: "CONFIRMED",
          notes: payload.notes?.trim() || `Walk-in: ${payload.duration_minutes} min session`,
          created_at: now.toISOString(),
          updated_at: now.toISOString(),
        };

        store.push(newAppointment);
        saveStore(store, { type: "BOOKING_CREATED", appointment: newAppointment });
        return newAppointment;
      },
    ),
};

export function formatMoney(value: string) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(value));
}

export function formatTime(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(value));
}

export function formatTimeHHMM(value: string) {
  const [hoursStr, minutesStr] = value.split(":");
  const hours = Number(hoursStr);
  const minutes = Number(minutesStr);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return value;
  const period = hours >= 12 ? "PM" : "AM";
  const hour12 = hours % 12 || 12;
  return `${hour12}:${String(minutes).padStart(2, "0")} ${period}`;
}

export function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(value));
}

export function dateKey(value: Date) {
  return getISTDateString(value);
}
