export type UserRole = "admin" | "employee";

export type Product = {
  id: string;
  name: string;
  slug?: string;
  hangerType?: string;
  code?: string;
  category?: string;
  summary?: string;
  material?: string;
  image?: string;
  sizes?: string[];
  highlights?: string[];
  status?: "draft" | "published" | "low-stock";
  stock?: number;
  price?: number;
  updatedAt?: string;
};

export type OrderStatus = "pending" | "processing" | "complete" | "cancelled";

export type OrderChannel = "website" | "whatsapp" | "phone" | "email";

export type OrderItem = {
  product: string | Product;
  quantity: number;
};

export type Order = {
  id: string;
  orderNumber?: string;
  customerName?: string;
  value?: number;
  status: OrderStatus;
  channel?: OrderChannel;
  items?: OrderItem[];
  notes?: string;
  createdAt: string;
  updatedAt?: string;
};

export type Employee = {
  id: string;
  employeeId: string;
  fullName: string;
  email: string;
  phone?: string;
  avatarUrl?: string;
  locationConsent?: boolean;
  role?: "operations" | "sales" | "merchandising" | "admin";
  status?: "active" | "onboarding" | "suspended" | "inactive";
  department?: string;
  mustResetPassword?: boolean;
  lastKnownLocation?: {
    lat: number;
    lng: number;
    placeName?: string;
    capturedAt: string;
  };
};

export type EmployeeStatus = "active" | "onboarding" | "suspended" | "inactive";

export type AuthTokens = {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: string;
};

export type LoginResponse = {
  role: UserRole;
  tokens: AuthTokens;
  profile: Employee | null;
};

export type Category = {
  id: number;
  name: string;
  slug: string;
  description?: string;
  image?: string;
  productCount?: number;
  createdAt?: string;
  updatedAt?: string;
};

export type Client = {
  id: number;
  name: string;
  organization?: string | null;
  phone: string;
  email?: string | null;
  address: string;
  city?: string;
  state?: string;
  zipCode?: string;
  assignedEmployeeId?: number;
  visitCount?: number;
  lastVisitDate?: string | null;
  nextVisitDate?: string | null;
  lastVisitStatus?: "completed" | "incomplete" | "pending" | null;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type Visit = {
  id: number;
  clientId: number;
  employeeId: number;
  visitDate: string;
  visitTimeSlot?: string;
  status: "pending" | "completed" | "incomplete" | "cancelled";
  notes?: string;
  completedAt?: string;
  createdAt?: string;
  updatedAt?: string;
  client?: Client;
  employee?: Employee;
};

export type KPIData = {
  revenue: number;
  revenueChange: number;
  orders: number;
  ordersChange: number;
  products: number;
  productsChange: number;
  customers: number;
  customersChange: number;
};

export type NotificationAudience = "admin" | "employee";

export type Notification = {
  id: string;
  audience: NotificationAudience;
  employeeId?: string;
  orderId?: string;
  orderNumber?: string;
  clientName?: string;
  status?: OrderStatus;
  title: string;
  body: string;
  location?: {
    lat?: number;
    lng?: number;
    placeName?: string;
    capturedAt?: string;
  };
  metadata?: Record<string, unknown>;
  readAt?: string;
  createdAt: string;
};

export type EmployeeLocation = {
  id: number;
  employeeId: number;
  lat: number;
  lng: number;
  accuracy?: number;
  speed?: number;
  heading?: number;
  batteryLevel?: number;
  deviceId?: string;
  placeName?: string;
  source?: string;
  capturedAt: string;
  createdAt?: string;
};
