const TOKEN_KEY = 'pakakale_token';
const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}/api${path}`, {
    ...options,
    headers,
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const api = {
  // Auth
  login: (payload) => request('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  adminLogin: (payload) =>
    request('/auth/admin/login', { method: 'POST', body: JSON.stringify(payload) }),
  adminChangePassword: (payload) =>
    request('/auth/admin/change-password', { method: 'POST', body: JSON.stringify(payload) }),
  register: (payload) => request('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  me: () => request('/auth/me'),

  // Public payment settings (UPI / Bank details set by Admin)
  getPaymentSettings: () => request('/settings/payment'),

  // Drinks
  getDrinks: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '' && v !== 'All') qs.set(k, v);
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/drinks${suffix}`);
  },
  getCategories: () => request('/drinks/categories'),
  getDrink: (id) => request(`/drinks/${id}`),

  // Orders
  createOrder: (payload) => request('/orders', { method: 'POST', body: JSON.stringify(payload) }),
  payOrder: (id, payload) => request(`/orders/${id}/pay`, { method: 'POST', body: JSON.stringify(payload) }),
  getMyOrders: () => request('/orders/my'),
  getOrder: (id) => request(`/orders/${id}`),
  trackOrder: (orderNumber) => request(`/orders/track/${encodeURIComponent(orderNumber)}`),

  // Admin
  adminGetStats: () => request('/admin/stats'),
  adminGetOrders: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '' && v !== 'all') qs.set(k, v);
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/admin/orders${suffix}`);
  },
  adminUpdateOrderStatus: (id, payload) =>
    request(`/admin/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify(payload) }),
  adminVerifyPayment: (id, payload) =>
    request(`/admin/orders/${id}/verify-payment`, { method: 'POST', body: JSON.stringify(payload) }),
  adminGenerateOtp: (id, channel = 'auto') =>
    request(`/admin/orders/${id}/generate-otp`, {
      method: 'POST',
      body: JSON.stringify({ channel }),
    }),
  adminVerifyDeliveryOtp: (id, payload) =>
    request(`/admin/orders/${id}/verify-delivery-otp`, { method: 'POST', body: JSON.stringify(payload) }),
  adminGetPaymentSettings: () => request('/admin/settings/payment'),
  adminUpdatePaymentSettings: (payload) =>
    request('/admin/settings/payment', { method: 'PUT', body: JSON.stringify(payload) }),
  adminGetOtpSettings: () => request('/admin/settings/otp'),
  adminUpdateOtpSettings: (payload) =>
    request('/admin/settings/otp', { method: 'PUT', body: JSON.stringify(payload) }),
  adminTestOtpSettings: (payload) =>
    request('/admin/settings/otp/test', { method: 'POST', body: JSON.stringify(payload) }),
  adminGetDrinks: () => request('/admin/drinks'),
  adminUpdateDrink: (id, payload) =>
    request(`/admin/drinks/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
};
