const BASE_URL = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:5000" : "https://food-waste-wx4u.onrender.com");
const REQUEST_TIMEOUT_MS = 10_000;

const getToken = () => localStorage.getItem("token");

async function readResponse(response) {
  const raw = await response.text();
  let payload = {};
  try {
    payload = raw ? JSON.parse(raw) : {};
  } catch {
    throw new Error("Server mengirim respons yang tidak valid.");
  }
  if (!response.ok) {
    throw new Error(payload.message || payload.error || `Request gagal (${response.status})`);
  }
  return Object.prototype.hasOwnProperty.call(payload, "data") ? payload.data : payload;
}

async function requestWithTimeout(url, options = {}, onUnauthorized = null) {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    if (response.status === 401 && onUnauthorized) {
      onUnauthorized();
      throw new Error("Sesi login berakhir. Silakan login kembali.");
    }
    return await readResponse(response);
  } catch (err) {
    if (err?.name === "AbortError") {
      const timeoutError = new Error(
        "Server tidak merespons dalam 10 detik. Data belum dapat dimuat. Periksa backend dan coba lagi."
      );
      timeoutError.code = "API_REQUEST_TIMEOUT";
      throw timeoutError;
    }
    if (err instanceof TypeError) {
      throw new Error(
        `Tidak dapat terhubung ke API (${BASE_URL}). Pastikan backend berjalan dan alamat API dapat diakses.`
      );
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

async function publicRequest(path, options = {}) {
  return requestWithTimeout(`${BASE_URL}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
  });
}

async function customerRequest(path, options = {}) {
  const token = getToken();
  if (!token) throw new Error("Sesi login tidak ditemukan. Silakan login kembali.");
  const isFormData = options.body instanceof FormData;
  return requestWithTimeout(
    `${BASE_URL}${path}`,
    {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(isFormData ? {} : { "Content-Type": "application/json" }),
        ...options.headers,
      },
    },
    () => {
      localStorage.removeItem("token");
      localStorage.removeItem("role");
    }
  );
}

export const customerAPI = {
  getPackages: (params = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
    });
    const suffix = query.toString();
    return publicRequest(`/surplus-food${suffix ? `?${suffix}` : ""}`);
  },

  getPackageDetail: (id, coordinates = {}) => {
    const query = new URLSearchParams();
    if (coordinates.lat !== undefined && coordinates.lon !== undefined) {
      query.set("lat", String(coordinates.lat));
      query.set("lon", String(coordinates.lon));
    }
    const suffix = query.toString();
    return publicRequest(`/surplus-food/${encodeURIComponent(id)}${suffix ? `?${suffix}` : ""}`);
  },

  getProfile: () => customerRequest("/customer/me"),
  updateProfile: (fields) => {
    const body = new FormData();
    Object.entries(fields).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") body.append(key, value);
    });
    return customerRequest("/customer/me", { method: "PUT", body });
  },

  getImpact: () => customerRequest("/customer/impact"),
  getOrderHistory: (status = "all") => {
    const query = new URLSearchParams({ status });
    return customerRequest(`/customer/order/history?${query.toString()}`);
  },
  createOrder: (businessLocationId, items) =>
    customerRequest("/customer/order/", {
      method: "POST",
      body: JSON.stringify({ business_location_id: businessLocationId, items }),
    }),
  getOrderDetail: (orderId) =>
    customerRequest(`/customer/order/${encodeURIComponent(orderId)}`),
  createPayment: (orderId) =>
    customerRequest(`/customer/order/${encodeURIComponent(orderId)}/payment`, { method: "POST" }),
  cancelOrder: (orderId) =>
    customerRequest(`/customer/order/${encodeURIComponent(orderId)}/cancel`, { method: "POST" }),
  getPayment: (orderId) =>
    customerRequest(`/customer/order/${encodeURIComponent(orderId)}/payment`),
  createReview: (orderId, itemId, payload) =>
    customerRequest(`/customer/order/${encodeURIComponent(orderId)}/items/${encodeURIComponent(itemId)}/review`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
