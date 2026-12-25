import axios from 'axios';

const configuredUrl = import.meta.env.VITE_API_URL?.trim();
const productionUrl = 'https://srinivasa-agency.onrender.com/api';
const isLocalhostUrl = (url) =>
  /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(?:\/|$)/i.test(url || '');

const baseURL = import.meta.env.PROD
  ? (configuredUrl && !isLocalhostUrl(configuredUrl) ? configuredUrl : productionUrl)
  : (configuredUrl || 'http://localhost:5000/api');

const api = axios.create({
  baseURL: baseURL.replace(/\/+$/, '')
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('ledger_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  response => response,
  error => {
    if (error.response?.status === 401) {
      localStorage.removeItem('ledger_token');
      localStorage.removeItem('ledger_user');
      if (window.location.pathname !== '/login') window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default api;
