const BASE_URL = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:5000" : "https://food-waste-wx4u.onrender.com");
const AUTH_REQUEST_TIMEOUT_MS = 10_000;

export const normalizeRole = (role) => {
  const value = String(role || "").trim().toLowerCase();

  // "consumer" was used by an earlier frontend build. Normalize it at the
  // client boundary so existing browser sessions continue to work.
  if (value === "consumer") return "customer";
  if (value === "customer" || value === "merchant") return value;
  return null;
};

export const getToken = () => localStorage.getItem("token");

export const getRole = () => {
  const storedRole = localStorage.getItem("role");
  const normalizedRole = normalizeRole(storedRole);

  if (normalizedRole && normalizedRole !== storedRole) {
    localStorage.setItem("role", normalizedRole);
  }

  return normalizedRole;
};

export const saveAuth = (token, role) => {
  const normalizedRole = normalizeRole(role);
  if (!token || !normalizedRole) {
    throw new Error("Server mengembalikan sesi atau role yang tidak valid.");
  }

  localStorage.setItem("token", token);
  localStorage.setItem("role", normalizedRole);
};

export const clearAuth = () => {
  localStorage.removeItem("token");
  localStorage.removeItem("role");
};

export const imageURL = (path) => {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  return BASE_URL + "/" + path.replace(/^\//, "");
};

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), AUTH_REQUEST_TIMEOUT_MS);

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err?.name === "AbortError") {
      const timeoutError = new Error("Server tidak merespons dalam 10 detik. Muat ulang data atau coba lagi.");
      timeoutError.code = "API_REQUEST_TIMEOUT";
      throw timeoutError;
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

async function request(path, options = {}) {
  const token = getToken();
  if (!token) { clearAuth(); window.location.href = "/login"; return; }

  const headers = {
    "Content-Type": "application/json",
    Authorization: "Bearer " + token,
    ...options.headers,
  };
  const method = String(options.method || "GET").toUpperCase();
  const requestUrl = BASE_URL + path;
  const res = method === "GET"
    ? await fetchWithTimeout(requestUrl, { ...options, headers })
    : await fetch(requestUrl, { ...options, headers });
  if (res.status === 401) { clearAuth(); window.location.href = "/login"; return; }

  const raw = await res.text();
  let data;
  try {
    data = raw ? JSON.parse(raw) : {};
  } catch (err) {
    console.error("Endpoint [" + path + "] tidak mengembalikan JSON valid:", raw);
    data = { message: raw, data: [] };
  }

  if (!res.ok) throw new Error(data.message || data.error || "Error " + res.status);
  return data;
}

async function requestForm(path, formData, method = "POST") {
  const token = getToken();
  if (!token) { clearAuth(); window.location.href = "/login"; return; }

  const res = await fetch(BASE_URL + path, {
    method,
    headers: { Authorization: "Bearer " + token },
    body: formData,
  });
  if (res.status === 401) { clearAuth(); window.location.href = "/login"; return; }

  const data = await res.json();
  if (!res.ok) throw new Error(data.message || data.error || "Error " + res.status);
  return data;
}

async function publicRequest(path, options = {}) {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), AUTH_REQUEST_TIMEOUT_MS);
  const headers = { "Content-Type": "application/json", ...options.headers };

  try {
    const res = await fetch(BASE_URL + path, {
      ...options,
      headers,
      signal: controller.signal,
    });
    const raw = await res.text();
    let data = {};

    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      throw new Error("Server mengirim respons yang tidak valid.");
    }

    if (!res.ok) throw new Error(data.message || data.error || "Error " + res.status);
    return data;
  } catch (err) {
    if (err?.name === "AbortError") {
      const timeoutError = new Error(
        "Server tidak merespons dalam 10 detik. Periksa apakah backend berjalan dan alamat API sudah benar, lalu coba lagi."
      );
      timeoutError.code = "AUTH_REQUEST_TIMEOUT";
      throw timeoutError;
    }

    if (err instanceof TypeError) {
      const connectionError = new Error(
        `Tidak dapat terhubung ke API (${BASE_URL}). Pastikan backend berjalan dan alamat API dapat diakses.`
      );
      connectionError.code = "AUTH_NETWORK_ERROR";
      throw connectionError;
    }

    throw err;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export const authAPI = {
  login: (email, password) =>
    publicRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  register: (payload) =>
    publicRequest("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};

export const merchantAPI = {
  getDashboard: () => request("/merchant/"),

  getProfile: () => request("/merchant/me"),

  updateProfile: (fields, imageFile = null) => {
    const fd = new FormData();
    Object.entries(fields).forEach(([k, v]) => {
      if (v !== undefined && v !== null) fd.append(k, v);
    });
    if (imageFile) fd.append("profile_image", imageFile);
    return requestForm("/merchant/me", fd, "PUT");
  },

  createSurplusFood: (fields, imageFile = null) => {
    const fd = new FormData();
    Object.entries(fields).forEach(([k, v]) => {
      if (v !== undefined && v !== null) fd.append(k, String(v));
    });
    if (imageFile) fd.append("image_url", imageFile);
    return requestForm("/merchant/surplus-food", fd, "POST");
  },
  updateSurplusFood: (id, payload) =>
    request("/merchant/surplus-food/" + id, { method: "PUT", body: JSON.stringify(payload) }),
  getSurplusFoodDetail: (id) => request("/merchant/surplus-food/" + id),
  deleteSurplusFood: (id) => request("/merchant/surplus-food/" + id, { method: "DELETE" }),
  getNotifications: () => request("/merchant/notif"),
  getExploreData: () => request("/explore"),
};
