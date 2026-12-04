import { CONFIG } from './config.js';

export async function apiCall(action, payload = {}, showLoading = false) {
  const token = localStorage.getItem(CONFIG.STORAGE_TOKEN_KEY) || '';

  if (showLoading) {
    Swal.fire({
      title: 'Memproses...',
      allowOutsideClick: false,
      didOpen: () => Swal.showLoading()
    });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(CONFIG.API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify({ action, token, payload }),
      signal: controller.signal
    });

    clearTimeout(timeoutId);
    const result = await response.json();

    if (showLoading) Swal.close();

    if (result.code === 401 && action !== 'login') {
      localStorage.removeItem(CONFIG.STORAGE_TOKEN_KEY);
      localStorage.removeItem(CONFIG.STORAGE_USER_KEY);
      await Swal.fire('Sesi Berakhir', result.message, 'warning');
      window.location.reload();
      return null;
    }

    return result;
  } catch (error) {
    clearTimeout(timeoutId);
    if (showLoading) Swal.close();
    const msg = error.name === 'AbortError'
      ? 'Waktu koneksi habis (timeout). Silakan muat ulang halaman.'
      : 'Tidak dapat terhubung ke server GAS. Periksa URL API atau koneksi internet.';
    if (action !== 'get_session') {
      Swal.fire('Koneksi Gagal', msg, 'error');
    }
    return { success: false, message: msg };
  }
}
