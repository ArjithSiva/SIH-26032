import axios from 'axios';

const DEFAULT_API_BASE_URL = import.meta.env.PROD ? '/api' : 'http://localhost:5000/api';
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL;

const api = axios.create({ baseURL: API_BASE_URL });

api.interceptors.request.use((config) => {
  // Respect an explicit Authorization header passed per-request (e.g. the
  // short-lived IVR session token) without overwriting it with localStorage.
  if (!config.headers?.Authorization) {
    const token = localStorage.getItem('authToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

export default api;
export { API_BASE_URL };
