import Constants from "expo-constants";
import { File } from "expo-file-system";
import { Platform } from "react-native";
import type { 
  AuthTokens, 
  Employee, 
  LoginResponse, 
  Order, 
  OrderStatus, 
  Product, 
  UserRole,
  Category,
  Client,
  Visit,
  KPIData,
  EmployeeLocation,
  EmployeeStatus,
  Notification
} from "@/types";

const DEFAULT_API_PORT = process.env.EXPO_PUBLIC_API_PORT ?? "4000";

type ExpoConfigWithHost = { hostUri?: string; debuggerHost?: string };
type ExpoManifestDebug = { debuggerHost?: string };
type ExpoManifest2 = { extra?: { expoClient?: { hostUri?: string } } };

function rewriteLocalhostForAndroid(url: string): string {
  if (Platform.OS !== "android") {
    return url;
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }

  const isLocalHost = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  if (!isLocalHost) {
    return url;
  }

  const inferredHost = resolveHostFromExpo();
  if (inferredHost) {
    parsed.hostname = inferredHost;
    return parsed.toString().replace(/\/$/, "");
  }

  parsed.hostname = "10.0.2.2";
  return parsed.toString().replace(/\/$/, "");
}

function resolveHostFromExpo(): string | null {
  const expoConfig = Constants.expoConfig as ExpoConfigWithHost | undefined;
  const manifest = Constants.manifest as ExpoManifestDebug | null;
  const manifest2 = Constants.manifest2 as ExpoManifest2 | null;

  const expoHost = expoConfig?.hostUri ?? expoConfig?.debuggerHost ?? manifest?.debuggerHost ?? manifest2?.extra?.expoClient?.hostUri ?? null;

  if (!expoHost) {
    return null;
  }

  const host = expoHost.split(":")[0];
  if (!host) {
    return null;
  }

  if ((host === "localhost" || host === "127.0.0.1") && Platform.OS === "android") {
    return "10.0.2.2";
  }

  return host;
}

function isSafeDevApiHost(hostname: string): boolean {
  if (!hostname) {
    return false;
  }

  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "10.0.2.2" ||
    /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)
  );
}

function resolveApiBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL;
  if (envUrl) {
    try {
      const parsed = new URL(envUrl);
      if (isSafeDevApiHost(parsed.hostname)) {
        return rewriteLocalhostForAndroid(envUrl);
      }
    } catch {
      // Ignore malformed env values and fall back to a local dev host.
    }
  }

  const inferredHost = resolveHostFromExpo();
  if (inferredHost) {
    return `http://${inferredHost}:${DEFAULT_API_PORT}`;
  }

  if (Platform.OS === "android") {
    return `http://10.0.2.2:${DEFAULT_API_PORT}`;
  }

  return `http://127.0.0.1:${DEFAULT_API_PORT}`;
}

export const API_BASE_URL = resolveApiBaseUrl();

type RequestOptions = RequestInit & { token?: string };

type ApiError = Error & { status?: number; code?: string };

const normalizeOrderStatus = (status: string): OrderStatus => {
  if (status === "pending" || status === "processing" || status === "complete" || status === "cancelled") {
    return status as OrderStatus;
  }
  return "pending";
};

const serializeOrderStatus = (status: OrderStatus): string => {
  if (status === "complete") {
    return "complete";
  }
  return status;
};

const normalizeOrder = (order: Order): Order => ({
  ...order,
  status: normalizeOrderStatus(order.status),
});

const normalizeProductImage = (image?: string | null): string | undefined => {
  if (!image) {
    return undefined;
  }

  const trimmed = image.trim();
  if (!trimmed) {
    return undefined;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    if (Platform.OS === "web") {
      return trimmed;
    }

    try {
      const parsed = new URL(trimmed);
      if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
        const apiBase = new URL(API_BASE_URL);
        parsed.protocol = apiBase.protocol;
        parsed.hostname = apiBase.hostname;
        parsed.port = apiBase.port;
        return parsed.toString().replace(/\/$/, "");
      }
    } catch {
      return trimmed;
    }

    return trimmed;
  }

  if (trimmed.startsWith("data:")) {
    return trimmed;
  }

  const hasUriScheme = /^[a-z][a-z\d+\-.]*:/i.test(trimmed);

  if (Platform.OS === "web" && hasUriScheme) {
    return undefined;
  }

  if (hasUriScheme) {
    return trimmed;
  }

  if (trimmed.startsWith("/")) {
    return `${API_BASE_URL}${trimmed}`;
  }

  return `${API_BASE_URL}/${trimmed.replace(/^\/+/, "")}`;
};

const normalizeProduct = (product: Product): Product => ({
  ...product,
  image: normalizeProductImage(product.image),
});

const isRemoteImageUri = (uri: string) => /^https?:\/\//i.test(uri);

const isLocalImageUri = (uri: string) => !isRemoteImageUri(uri);

async function appendImageToFormData(
  formData: FormData,
  fieldName: string,
  image: { uri: string; name?: string; type?: string }
): Promise<void> {
  const uri = image.uri;

  // Web fetches local URIs into Blobs; Expo native fetch needs a FileSystem File,
  // since it cannot serialize React Native's uri-only FormData part.
  if (Platform.OS === "web") {
    if (isLocalImageUri(uri)) {
      try {
        const response = await fetch(uri);
        if (response.ok) {
          const blob = await response.blob();
          formData.append(fieldName, blob, image.name ?? "product.jpg");
          return;
        }
      } catch {
        throw new Error("Unable to read the selected image");
      }
    }

    // Remote http(s) URLs on web can be appended as strings (server expects URL).
    formData.append(fieldName, uri);
    return;
  }

  // Expo's fetch implementation requires file bytes, not React Native's uri-only FormData part.
  formData.append(fieldName, new File(uri));
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const url = `${API_BASE_URL}${path}`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (options.headers instanceof Headers) {
    options.headers.forEach((value, key) => {
      headers[key] = value;
    });
  } else if (Array.isArray(options.headers)) {
    for (const [key, value] of options.headers) {
      headers[key] = value;
    }
  } else if (options.headers) {
    Object.assign(headers, options.headers);
  }

  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  const response = await fetch(url, { ...options, headers });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    const message = error?.error ?? `Request failed (${response.status})`;
    const apiError = new Error(message) as ApiError;
    apiError.status = response.status;
    if (response.status === 401) {
      apiError.code = "AUTH_EXPIRED";
    }
    throw apiError;
  }
  const payload = (await response.json().catch(() => ({}))) as { data?: T };
  return (payload?.data as T) ?? ((payload as unknown) as T);
}

export async function login(role: UserRole, credentials: { email: string; password: string }): Promise<LoginResponse> {
  const endpoint = role === "admin" ? "/api/auth/login" : "/api/employees/login";
  const data = await request<{
    tokens?: AuthTokens;
    token?: string;
    user?: { id: string; name?: string; email?: string };
    employee?: Employee;
  }>(endpoint, {
    method: "POST",
    body: JSON.stringify(credentials),
  });

  const tokens: AuthTokens | null = data.tokens ?? (data.token ? { accessToken: data.token } : null);
  if (!tokens?.accessToken) {
    throw new Error("Login failed: server did not return an access token");
  }

  const profile: Employee | null =
    data.employee ??
    (data.user
      ? {
          id: data.user.id,
          employeeId: "ADMIN",
          fullName: data.user.name ?? data.user.email ?? "Admin",
          email: data.user.email ?? credentials.email,
        }
      : null);
  return {
    role,
    tokens,
    profile,
  };
}

export async function fetchProducts(token?: string): Promise<Product[]> {
  const products = await request<Product[]>("/api/products", { token });
  return products.map(normalizeProduct);
}

export async function fetchProduct(token: string, productId: string): Promise<Product> {
  const product = await request<Product>(`/api/products/${productId}`, { token });
  return normalizeProduct(product);
}

export async function fetchOrders(token: string): Promise<Order[]> {
  const orders = await request<Order[]>("/api/orders", { token });
  return orders.map(normalizeOrder);
}

export async function fetchEmployeeOrders(token: string): Promise<Order[]> {
  const orders = await request<Order[]>("/api/employee/orders", { token });
  return orders.map(normalizeOrder);
}

export async function fetchEmployeeProfile(token: string): Promise<Employee> {
  return request<Employee>("/api/employees/me", { token });
}

export async function changeEmployeePassword(token: string, currentPassword: string, password: string): Promise<void> {
  await request<{ success: true }>("/api/employees/me/password", {
    method: "PATCH",
    token,
    body: JSON.stringify({ currentPassword, password }),
  });
}

export async function shareEmployeeLocation(
  employeeId: string,
  token: string,
  payload: { lat: number; lng: number; accuracy?: number; speed?: number; heading?: number; batteryLevel?: number; deviceId?: string }
): Promise<void> {
  await request(`/api/employees/${employeeId}/location`, {
    method: "POST",
    token,
    body: JSON.stringify({ ...payload, source: "mobile" }),
  });
}

export async function updateEmployeeOrderStatus(
  token: string,
  orderId: string,
  status: OrderStatus,
  payload?: { value?: number }
): Promise<Order> {
  const order = await request<Order>(`/api/employee/orders/${orderId}/status`, {
    method: "PATCH",
    token,
    body: JSON.stringify({
      status: serializeOrderStatus(status),
      ...(typeof payload?.value === "number" ? { value: payload.value } : {}),
    }),
  });
  return normalizeOrder(order);
}

export async function fetchAdminEmployees(
  token: string,
  filters: {
    search?: string;
    role?: string;
    status?: string;
    department?: string;
    locationConsent?: boolean;
  } = {}
): Promise<{ items: Employee[]; total: number }> {
  const queryParams = new URLSearchParams();

  if (filters.search?.trim()) queryParams.set("search", filters.search.trim());
  if (filters.role && filters.role !== "all") queryParams.set("role", filters.role);
  if (filters.status && filters.status !== "all") queryParams.set("status", filters.status);
  if (filters.department?.trim()) queryParams.set("department", filters.department.trim());
  if (typeof filters.locationConsent === "boolean") {
    queryParams.set("locationConsent", String(filters.locationConsent));
  }

  const url = `${API_BASE_URL}/api/employees${queryParams.toString() ? `?${queryParams}` : ""}`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    const message = error?.error ?? `Failed to fetch employees (${response.status})`;
    const apiError = new Error(message) as ApiError;
    apiError.status = response.status;
    if (response.status === 401) {
      apiError.code = "AUTH_EXPIRED";
    }
    throw apiError;
  }

  const json = await response.json();
  return json.data || { items: [], total: 0 };
}

export async function createEmployee(
  token: string,
  payload: {
    fullName: string;
    email: string;
    phone?: string;
    role?: "operations" | "sales" | "merchandising" | "admin";
    status?: "active" | "onboarding" | "suspended" | "inactive";
    department?: string;
    password?: string;
    locationConsent?: boolean;
  }
): Promise<Employee> {
  return request<Employee>("/api/employees", { method: "POST", token, body: JSON.stringify(payload) });
}

export async function updateEmployeeAdmin(
  token: string,
  employeeId: string,
  payload: {
    fullName?: string;
    email?: string;
    phone?: string;
    role?: "operations" | "sales" | "merchandising" | "admin";
    status?: "active" | "onboarding" | "suspended" | "inactive";
    department?: string;
    password?: string;
    locationConsent?: boolean;
  }
): Promise<Employee> {
  return request<Employee>(`/api/employees/${employeeId}`, { method: "PATCH", token, body: JSON.stringify(payload) });
}

export async function deactivateEmployee(token: string, employeeId: string): Promise<void> {
  await request(`/api/employees/${employeeId}`, { method: "DELETE", token });
}

export async function resetEmployeePassword(token: string, employeeId: string, password: string): Promise<void> {
  await request(`/api/employees/${employeeId}/reset-password`, { method: "POST", token, body: JSON.stringify({ password }) });
}

export async function createProduct(
  token: string,
  payload: {
    name: string;
    slug?: string;
    hangerType: string;
    code: string;
    sizes?: string[];
    material: string;
    category: string;
    summary: string;
    highlights?: string[];
    status?: "draft" | "published" | "low-stock";
    stock?: number;
    price?: number;
    image: { uri: string; name?: string; type?: string };
  }
): Promise<Product> {
  const formData = new FormData();
  formData.append("name", payload.name);
  if (payload.slug) formData.append("slug", payload.slug);
  formData.append("hangerType", payload.hangerType);
  formData.append("code", payload.code);
  formData.append("material", payload.material);
  formData.append("category", payload.category);
  formData.append("summary", payload.summary);
  formData.append("status", payload.status ?? "published");
  formData.append("stock", String(payload.stock ?? 0));
  if (payload.price !== undefined) formData.append("price", String(payload.price));
  if (payload.sizes?.length) formData.append("sizes", payload.sizes.join(", "));
  if (payload.highlights?.length) formData.append("highlights", payload.highlights.join(", "));
  await appendImageToFormData(formData, "image", payload.image);

  const response = await fetch(`${API_BASE_URL}/api/products`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    const details = json?.details?.fieldErrors;
    const detailText = details && typeof details === "object"
      ? Object.entries(details)
          .flatMap(([field, messages]) =>
            Array.isArray(messages) ? messages.map((m) => `${field}: ${String(m)}`) : []
          )
          .join("; ")
      : "";
    const message = detailText ? `${json?.error ?? "Validation failed"}: ${detailText}` : (json?.error ?? `Request failed (${response.status})`);
    throw new Error(message);
  }
  return normalizeProduct((json?.data ?? json) as Product);
}

export async function updateProduct(
  token: string,
  productId: string,
  payload: {
    name?: string;
    slug?: string;
    hangerType?: string;
    code?: string;
    sizes?: string[];
    material?: string;
    category?: string;
    summary?: string;
    highlights?: string[];
    status?: "draft" | "published" | "low-stock";
    stock?: number;
    price?: number;
    image?: { uri: string; name?: string; type?: string } | null;
  }
): Promise<Product> {
  const formData = new FormData();
  if (payload.name !== undefined) formData.append("name", payload.name);
  if (payload.slug !== undefined) formData.append("slug", payload.slug);
  if (payload.hangerType !== undefined) formData.append("hangerType", payload.hangerType);
  if (payload.code !== undefined) formData.append("code", payload.code);
  if (payload.material !== undefined) formData.append("material", payload.material);
  if (payload.category !== undefined) formData.append("category", payload.category);
  if (payload.summary !== undefined) formData.append("summary", payload.summary);
  if (payload.status !== undefined) formData.append("status", payload.status);
  if (payload.stock !== undefined) formData.append("stock", String(payload.stock));
  if (payload.price !== undefined) formData.append("price", String(payload.price));
  if (payload.sizes) formData.append("sizes", payload.sizes.join(", "));
  if (payload.highlights) formData.append("highlights", payload.highlights.join(", "));
  if (payload.image?.uri) {
    await appendImageToFormData(formData, "image", payload.image);
  }

  const response = await fetch(`${API_BASE_URL}/api/products/${productId}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    const details = json?.details?.fieldErrors;
    const detailText = details && typeof details === "object"
      ? Object.entries(details)
          .flatMap(([field, messages]) =>
            Array.isArray(messages) ? messages.map((m) => `${field}: ${String(m)}`) : []
          )
          .join("; ")
      : "";
    const message = detailText ? `${json?.error ?? "Validation failed"}: ${detailText}` : (json?.error ?? `Request failed (${response.status})`);
    throw new Error(message);
  }
  return normalizeProduct((json?.data ?? json) as Product);
}

export async function deleteProduct(token: string, productId: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/products/${productId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (response.status === 204) return;
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(json?.error ?? `Request failed (${response.status})`);
}

export async function updateOrderStatus(token: string, orderId: string, status: OrderStatus): Promise<Order> {
  const order = await request<Order>(`/api/orders/${orderId}`, {
    method: "PATCH",
    token,
    body: JSON.stringify({ status: serializeOrderStatus(status) }),
  });
  return normalizeOrder(order);
}

function mapAdminUserToProfile(user: { id: string; name?: string; email?: string; phone?: string; avatarUrl?: string }): Employee {
  return {
    id: user.id,
    employeeId: "ADMIN",
    fullName: user.name ?? user.email ?? "Admin",
    email: user.email ?? "",
    phone: user.phone,
    avatarUrl: user.avatarUrl,
  };
}

export async function fetchAdminProfile(token: string): Promise<Employee> {
  const user = await request<{ id: string; name?: string; email?: string; phone?: string; avatarUrl?: string }>("/api/auth/me", { token });
  return mapAdminUserToProfile(user);
}

export async function updateEmployeeProfile(
  token: string,
  payload: { fullName?: string; phone?: string; locationConsent?: boolean; avatarUrl?: string }
): Promise<Employee> {
  return request<Employee>("/api/employees/me", {
    method: "PATCH",
    token,
    body: JSON.stringify(payload),
  });
}

export async function updateAdminProfile(
  token: string,
  payload: {
    name?: string;
    phone?: string;
    avatar?: { uri: string; name?: string; type?: string } | null;
  }
): Promise<Employee> {
  const formData = new FormData();
  if (typeof payload.name === "string") {
    formData.append("name", payload.name);
  }
  if (typeof payload.phone === "string") {
    formData.append("phone", payload.phone);
  }
  if (payload.avatar?.uri) {
    await appendImageToFormData(formData, "avatar", payload.avatar);
  }

  const response = await fetch(`${API_BASE_URL}/api/auth/me`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  const payloadJson = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payloadJson?.error ?? `Request failed (${response.status})`);
  }

  const user = (payloadJson?.data ?? null) as { id: string; name?: string; email?: string; phone?: string; avatarUrl?: string } | null;
  if (!user?.id) {
    throw new Error("Profile update failed: invalid server response");
  }

  return mapAdminUserToProfile(user);
}

// ================== Categories ==================

export async function fetchCategories(token?: string): Promise<Category[]> {
  return request<Category[]>("/api/categories", { token });
}

export async function createCategory(
  token: string,
  payload: {
    name: string;
    slug?: string;
    description?: string;
    image?: { uri: string; name?: string; type?: string };
  }
): Promise<Category> {
  // If image is provided, use FormData
  if (payload.image?.uri) {
    const formData = new FormData();
    formData.append("name", payload.name);
    if (payload.slug) formData.append("slug", payload.slug);
    if (payload.description) formData.append("description", payload.description);
    
    await appendImageToFormData(formData, "image", payload.image);

    const response = await fetch(`${API_BASE_URL}/api/categories`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(json?.error ?? `Request failed (${response.status})`);
    return (json?.data ?? json) as Category;
  }

  // Otherwise, use JSON payload
  const body: any = { name: payload.name };
  if (payload.slug) body.slug = payload.slug;
  if (payload.description) body.description = payload.description;

  const response = await fetch(`${API_BASE_URL}/api/categories`, {
    method: "POST",
    headers: { 
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(json?.error ?? `Request failed (${response.status})`);
  return (json?.data ?? json) as Category;
}

export async function updateCategory(
  token: string,
  categoryId: number,
  payload: {
    name?: string;
    description?: string;
    image?: { uri: string; name?: string; type?: string } | null;
  }
): Promise<Category> {
  const formData = new FormData();
  if (payload.name !== undefined) formData.append("name", payload.name);
  if (payload.description !== undefined) formData.append("description", payload.description);
  
  if (payload.image?.uri) {
    await appendImageToFormData(formData, "image", payload.image);
  }

  const response = await fetch(`${API_BASE_URL}/api/categories/${categoryId}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(json?.error ?? `Request failed (${response.status})`);
  return (json?.data ?? json) as Category;
}

export async function deleteCategory(token: string, categoryId: number): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/categories/${categoryId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (response.status === 204) return;
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(json?.error ?? `Request failed (${response.status})`);
}

// ================== Clients ==================

export async function fetchClients(token: string): Promise<Client[]> {
  const response = await fetch(`${API_BASE_URL}/api/clients/my-clients`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(json?.error ?? `Request failed (${response.status})`);
  return (json?.data ?? json) as Client[];
}

export async function fetchAllClients(token: string): Promise<Client[]> {
  return request<Client[]>("/api/clients", { token });
}

export async function fetchClientById(token: string, clientId: number): Promise<Client> {
  return request<Client>(`/api/clients/${clientId}`, { token });
}

export async function createClient(
  token: string,
  payload: {
    name: string;
    organization?: string;
    phone: string;
    email?: string;
    address: string;
    city?: string;
    state?: string;
    zipCode?: string;
    assignedEmployeeId?: number;
    nextVisitDate?: string;
    nextVisitTimeSlot?: string;
    notes?: string;
  }
): Promise<Client> {
  const employeeId = payload.assignedEmployeeId;
  return request<Client>("/api/clients/admin", {
    method: "POST",
    token,
    body: JSON.stringify({
      name: payload.name,
      organization: payload.organization,
      phone: payload.phone,
      email: payload.email,
      address: payload.address,
      comments: payload.notes,
      employeeId,
      nextVisitDate: payload.nextVisitDate,
      nextVisitTimeSlot: payload.nextVisitTimeSlot,
    }),
  });
}

export async function updateClient(
  token: string,
  clientId: number,
  payload: {
    name?: string;
    organization?: string;
    phone?: string;
    email?: string;
    address?: string;
    city?: string;
    state?: string;
    zipCode?: string;
    assignedEmployeeId?: number;
    nextVisitDate?: string;
    nextVisitTimeSlot?: string;
    notes?: string;
  }
): Promise<Client> {
  return request<Client>(`/api/clients/${clientId}`, {
    method: "PATCH",
    token,
    body: JSON.stringify(payload),
  });
}

export async function deleteClient(token: string, clientId: number): Promise<void> {
  const url = `${API_BASE_URL}/api/clients/${clientId}`;
  console.debug("API: DELETE", url);
  const response = await fetch(url, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });

  if (response.status === 204) return;

  const json = await response.json().catch(() => ({}));
  const message = json?.error ?? `Request failed (${response.status})`;
  throw new Error(message);
}

// ================== Visits ==================

export async function fetchClientVisits(token: string, clientId: number): Promise<Visit[]> {
  return request<Visit[]>(`/api/clients/${clientId}/visits`, { token });
}

export async function createVisit(
  token: string,
  clientId: number,
  payload: {
    visitDate: string;
    visitTimeSlot?: string;
    status?: "pending" | "completed" | "incomplete" | "cancelled";
    notes?: string;
  }
): Promise<Visit> {
  return request<Visit>(`/api/clients/${clientId}/visits`, {
    method: "POST",
    token,
    body: JSON.stringify(payload),
  });
}

export async function updateVisit(
  token: string,
  visitId: number,
  payload: {
    visitDate?: string;
    visitTimeSlot?: string;
    status?: "pending" | "completed" | "incomplete" | "cancelled";
    notes?: string;
  }
): Promise<Visit> {
  return request<Visit>(`/api/visits/${visitId}`, {
    method: "PATCH",
    token,
    body: JSON.stringify(payload),
  });
}

export async function deleteVisit(token: string, visitId: number): Promise<void> {
  await request(`/api/visits/${visitId}`, { method: "DELETE", token });
}

// ================== KPIs ==================

export async function fetchKPIs(token: string): Promise<KPIData> {
  return request<KPIData>("/api/kpis", { token });
}

export type NotificationResponse = { items: Notification[]; unreadCount: number };

export async function fetchAdminNotifications(token: string, limit = 25): Promise<NotificationResponse> {
  const query = new URLSearchParams({ limit: String(limit) });
  return request<NotificationResponse>(`/api/notifications?${query.toString()}`, { token });
}

export async function markAdminNotificationsRead(token: string): Promise<{ success: boolean; readAt: string }> {
  return request<{ success: boolean; readAt: string }>("/api/notifications/read-all", {
    method: "PATCH",
    token,
  });
}

export async function fetchEmployeeNotifications(token: string, limit = 25): Promise<NotificationResponse> {
  const query = new URLSearchParams({ limit: String(limit) });
  return request<NotificationResponse>(`/api/employee/notifications?${query.toString()}`, { token });
}

export async function markEmployeeNotificationsRead(token: string): Promise<{ success: boolean; readAt: string }> {
  return request<{ success: boolean; readAt: string }>("/api/employee/notifications/read-all", {
    method: "PATCH",
    token,
  });
}

// ================== Employee Locations ==================

export async function fetchEmployeeLocations(
  token: string,
  employeeId: string,
  limit = 50
): Promise<EmployeeLocation[]> {
  return request<EmployeeLocation[]>(`/api/employees/${employeeId}/location?limit=${limit}`, { token });
}

export async function reverseGeocode(lat: number, lng: number): Promise<string | null> {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&addressdetails=1`,
      {
        headers: {
          "User-Agent": "ShaajMobileApp/1.0",
        },
      }
    );

    if (!response.ok) {
      return null;
    }

    const data = await response.json();
    const address = data.address;

    if (!address) {
      return null;
    }

    // Priority: shop → business → building → street → suburb → village → town → city
    return (
      address.shop ||
      address.business ||
      address.building ||
      address.road ||
      address.suburb ||
      address.village ||
      address.town ||
      address.city ||
      null
    );
  } catch (error) {
    console.error("Reverse geocoding failed:", error);
    return null;
  }
}

export async function shareEmployeeLocationWithPlace(
  employeeId: string,
  token: string,
  payload: { 
    lat: number; 
    lng: number; 
    accuracy?: number; 
    speed?: number; 
    heading?: number; 
    batteryLevel?: number; 
    deviceId?: string;
    placeName?: string;
  }
): Promise<void> {
  await request(`/api/employees/${employeeId}/location`, {
    method: "POST",
    token,
    body: JSON.stringify({ ...payload, source: "mobile" }),
  });
}

export async function updateEmployeeStatus(
  employeeId: string,
  status: EmployeeStatus,
  token: string
): Promise<Employee> {
  const response = await fetch(`${API_BASE_URL}/api/employees/${employeeId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ status }),
  });

  if (!response.ok) {
    throw new Error(`Failed to update employee status: ${response.statusText}`);
  }

  return response.json();
}

export async function forceEmployeePasswordReset(
  employeeId: string,
  password: string,
  token: string
): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/employees/${employeeId}/force-reset`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ password }),
  });

  if (!response.ok) {
    throw new Error(`Failed to reset password: ${response.statusText}`);
  }
}

export async function notifyEmployee(
  employeeId: string,
  token: string,
  notification: { title: string; body: string }
): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/employees/${employeeId}/notify`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(notification),
  });

  if (!response.ok) {
    throw new Error(`Failed to send notification: ${response.statusText}`);
  }
}

// ================== Orders (Admin) ==================

export async function fetchAdminClients(token: string): Promise<any[]> {
  const response = await fetch(`${API_BASE_URL}/api/clients`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error(`Failed to fetch clients: ${response.statusText}`);
  const json = await response.json();
  return json.data || [];
}

export async function createOrder(
  token: string,
  payload: {
    orderNumber: string;
    customerName: string;
    value: number;
    status: OrderStatus;
    channel: string;
    items: Array<{ product: string; quantity: number }>;
    notes?: string;
  }
): Promise<Order> {
  const order = await request<Order>("/api/orders", {
    method: "POST",
    token,
    body: JSON.stringify({
      ...payload,
      status: serializeOrderStatus(payload.status),
    }),
  });
  return normalizeOrder(order);
}

export async function assignOrder(
  token: string,
  orderId: string,
  payload: { employeeId: string; deliveryDate: string; quantity: number }
): Promise<Order> {
  const order = await request<Order>(`/api/orders/${orderId}/assign`, {
    method: "POST",
    token,
    body: JSON.stringify({
      ...payload,
      employeeId: String(payload.employeeId),
    }),
  });
  return normalizeOrder(order);
}

export async function updateOrderNote(
  token: string,
  orderId: string,
  notes: string
): Promise<Order> {
  const order = await request<Order>(`/api/orders/${orderId}`, {
    method: "PATCH",
    token,
    body: JSON.stringify({ notes }),
  });
  return normalizeOrder(order);
}

export async function deleteOrder(token: string, orderId: string): Promise<void> {
  await request(`/api/orders/${orderId}`, {
    method: "DELETE",
    token,
  });
}

