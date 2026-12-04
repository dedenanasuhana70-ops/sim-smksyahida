import { AuthState } from './auth.js';

export function formatRupiah(angka) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0
  }).format(Number(angka || 0));
}

export function formatTanggalID(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
}

export function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function printDocumentA4(title, bodyHtml, leftSignLabel = 'Mengetahui,\nKepala Sekolah', rightSignLabel = 'Petugas / Bendahara') {
  const p = AuthState.profilSekolah || {};
  const logoHtml = p.logo_url ? `<img src="${escapeHTML(p.logo_url)}" alt="Logo">` : '';
  const today = formatTanggalID(new Date().toISOString());

  const printArea = document.getElementById('print-area');
  printArea.innerHTML = `
    <div class="kop-surat">
      ${logoHtml}
      <div class="kop-text">
        <h4 style="font-size:12pt;font-weight:bold;">${escapeHTML(p.nama_yayasan || 'YAYASAN SYAHIDA')}</h4>
        <h3 style="font-size:15pt;font-weight:bold;">${escapeHTML(p.nama_sekolah || 'SMK SYAHIDA')}</h3>
        <p style="font-size:9.5pt;">NPSN: ${escapeHTML(p.npsn || '-')} | ${escapeHTML(p.alamat || '')}</p>
        <p style="font-size:9pt;">Telp: ${escapeHTML(p.telp || '-')} | Email: ${escapeHTML(p.email || '-')}</p>
      </div>
    </div>
    <h4 style="text-align:center;text-transform:uppercase;margin:10px 0 14px 0;font-weight:bold;">${escapeHTML(title)}</h4>
    <div>${bodyHtml}</div>
    <div class="ttd-blok">
      <div class="ttd-col">
        <div>${escapeHTML(leftSignLabel).replace(/\n/g, '<br>')}</div>
        <div class="ttd-space"></div>
        <div style="font-weight:bold;text-decoration:underline;">${escapeHTML(p.nama_kepsek || 'Kepala Sekolah')}</div>
        <div>NIP. ${escapeHTML(p.nip_kepsek || '-')}</div>
      </div>
      <div class="ttd-col">
        <div>Singaparna, ${today}<br>${escapeHTML(rightSignLabel)}</div>
        <div class="ttd-space"></div>
        <div style="font-weight:bold;text-decoration:underline;">${escapeHTML(AuthState.user?.nama_lengkap || '')}</div>
        <div>NIP/NUPTK. ${escapeHTML(AuthState.user?.nip_nuptk || '-')}</div>
      </div>
    </div>
  `;
  window.print();
}
