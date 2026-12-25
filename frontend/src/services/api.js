import axios from 'axios';

const api = axios.create({
  baseURL: (import.meta.env.VITE_API_URL || (
    import.meta.env.PROD
      ? 'https://srinivasa-agency.onrender.com/api'
      : 'http://localhost:5000/api'
  )).replace(/\/+$/, '')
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
