import { CONFIG } from './config.js';
import { apiCall } from './api.js';

export const AuthState = {
  user: null,
  permissions: {},
  profilSekolah: {}
};

export function hasPermission(menuKey, action = 'view') {
  if (!AuthState.user) return false;
  if (AuthState.user.role === 'SUPER_ADMIN') return true;
  if (AuthState.user.role === 'ADMIN' && (menuKey === 'keuangan' || menuKey === 'rbac')) return false;
  return Boolean(AuthState.permissions?.[menuKey]?.[action]);
}

export async function loginUser(username, password) {
  const res = await apiCall('login', { username, password }, true);
  if (res && res.success) {
    localStorage.setItem(CONFIG.STORAGE_TOKEN_KEY, res.data.token);
    localStorage.setItem(CONFIG.STORAGE_USER_KEY, JSON.stringify(res.data.user));
    AuthState.user = res.data.user;
    AuthState.permissions = res.data.permissions;
    AuthState.profilSekolah = res.data.profil_sekolah;
  }
  return res;
}

export async function restoreSession() {
  const token = localStorage.getItem(CONFIG.STORAGE_TOKEN_KEY);
  if (!token) return false;

  const res = await apiCall('get_session', {}, false);
  if (res && res.success) {
    AuthState.user = res.data.user;
    AuthState.permissions = res.data.permissions;
    AuthState.profilSekolah = res.data.profil_sekolah;
    return true;
  }
  return false;
}

export function logoutUser() {
  localStorage.removeItem(CONFIG.STORAGE_TOKEN_KEY);
  localStorage.removeItem(CONFIG.STORAGE_USER_KEY);
  AuthState.user = null;
  AuthState.permissions = {};
  window.location.reload();
}
