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

  try {
    const response = await fetch(CONFIG.API_URL, {
      method: 'POST',
      headers: {
        // Menggunakan text/plain agar bebas dari CORS preflight OPTIONS di GAS
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify({ action, token, payload })
    });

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
    if (showLoading) Swal.close();
    Swal.fire('Koneksi Gagal', 'Tidak dapat terhubung ke server GAS. Periksa URL API atau koneksi internet.', 'error');
    return { success: false, message: error.message };
  }
}
