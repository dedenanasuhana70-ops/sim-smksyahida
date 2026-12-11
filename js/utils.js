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

export function formatPhoneWA(rawPhone) {
  let digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    digits = '62' + digits.slice(1);
  } else if (digits.startsWith('8')) {
    digits = '62' + digits;
  }
  return digits.length >= 9 ? digits : '';
}

export function openWhatsAppLink(rawPhone, messageText) {
  const waPhone = formatPhoneWA(rawPhone);
  if (!waPhone) return false;
  const url = `https://wa.me/${waPhone}?text=${encodeURIComponent(messageText)}`;
  window.open(url, '_blank', 'noopener');
  return true;
}

export function printDocumentA4(title, bodyHtml, leftSignLabel = 'Mengetahui,\nKepala Sekolah', rightSignLabel = 'Petugas / Bendahara') {
  const p = AuthState.profilSekolah || {};
  const logoHtml = p.logo_url ? `<img src="${escapeHTML(p.logo_url)}" alt="Logo">` : '';
  const today = formatTanggalID(new Date().toISOString());

  const printArea = document.getElementById('print-area');
  printArea.className = 'print-a4';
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

export function printKwitansiEnvelope(trx) {
  const p = AuthState.profilSekolah || {};
  const logoHtml = p.logo_url ? `<img src="${escapeHTML(p.logo_url)}" alt="Logo">` : '';
  const hasTagihan = Boolean(trx.id_tagihan) || Number(trx.nominal_tagihan || 0) > 0;
  const bendaharaNama = p.nama_bendahara || trx.dicatat_oleh || AuthState.user?.nama_lengkap || 'Bendahara Sekolah';
  const bendaharaNip = p.nip_bendahara || '-';

  const rincianTagihanHtml = hasTagihan ? `
    <div style="font-weight:bold;font-size:8.5pt;color:#064e3b;border-bottom:1px solid #a7f3d0;padding-bottom:2px;margin-bottom:3px;">
      RINCIAN TAGIHAN SISWA
    </div>
    <table class="env-tbl">
      <tr>
        <td>Total Tagihan</td>
        <td style="text-align:right;font-weight:600;">${formatRupiah(trx.nominal_tagihan)}</td>
      </tr>
      <tr>
        <td>Bayar Saat Ini</td>
        <td style="text-align:right;font-weight:bold;color:#047857;">${formatRupiah(trx.nominal)}</td>
      </tr>
      <tr>
        <td>Total Terbayar</td>
        <td style="text-align:right;">${formatRupiah(trx.terbayar_tagihan)}</td>
      </tr>
      <tr style="border-top:1px dashed #9ca3af;">
        <td style="font-weight:bold;">Sisa Tagihan</td>
        <td style="text-align:right;font-weight:bold;color:${Number(trx.sisa_tagihan) > 0 ? '#dc2626' : '#047857'};">
          ${formatRupiah(trx.sisa_tagihan)}
        </td>
      </tr>
      <tr>
        <td>Status</td>
        <td style="text-align:right;font-weight:bold;">${escapeHTML(trx.status_tagihan || (Number(trx.sisa_tagihan) <= 0 ? 'LUNAS' : 'CICILAN'))}</td>
      </tr>
    </table>
  ` : `
    <div style="font-weight:bold;font-size:8.5pt;color:#064e3b;border-bottom:1px solid #a7f3d0;padding-bottom:2px;margin-bottom:3px;">
      RINGKASAN TRANSAKSI
    </div>
    <table class="env-tbl">
      <tr>
        <td>Kategori Dana</td>
        <td style="text-align:right;font-weight:600;">${escapeHTML(trx.sumber || 'UMUM')}</td>
      </tr>
      <tr>
        <td>Metode Bayar</td>
        <td style="text-align:right;font-weight:600;">${escapeHTML(trx.metode || 'Tunai')}</td>
      </tr>
      <tr>
        <td>Jumlah Diterima</td>
        <td style="text-align:right;font-weight:bold;color:#047857;">${formatRupiah(trx.nominal)}</td>
      </tr>
      <tr>
        <td>Status</td>
        <td style="text-align:right;font-weight:bold;">SAH / DITERIMA</td>
      </tr>
    </table>
  `;

  const printArea = document.getElementById('print-area');
  printArea.className = 'print-envelope';
  printArea.innerHTML = `
    <div class="env-box">
      <div>
        <div class="env-kop">
          ${logoHtml}
          <div class="env-kop-text">
            <div style="font-size:8.5pt;font-weight:bold;letter-spacing:0.3px;">${escapeHTML(p.nama_yayasan || 'YAYASAN SYAHIDA TASIKMALAYA')}</div>
            <div style="font-size:11.5pt;font-weight:800;color:#064e3b;">${escapeHTML(p.nama_sekolah || 'SMK SYAHIDA')}</div>
            <div style="font-size:7.5pt;color:#374151;">NPSN: ${escapeHTML(p.npsn || '-')} | ${escapeHTML(p.alamat || '')} | Telp: ${escapeHTML(p.telp || '-')}</div>
          </div>
        </div>

        <div class="env-title-bar">
          <span style="font-weight:800;font-size:9.5pt;color:#064e3b;letter-spacing:0.5px;">BUKTI PEMBAYARAN / KWITANSI RESMI</span>
          <span style="font-family:monospace;font-weight:bold;font-size:8.5pt;">No: ${escapeHTML(trx.no_kwitansi)}</span>
        </div>

        <div class="env-grid">
          <div class="env-col-left">
            <table class="env-tbl">
              <tr>
                <td style="width:34%;font-weight:600;">Tanggal Bayar</td>
                <td>: ${formatTanggalID(trx.tanggal)}</td>
              </tr>
              <tr>
                <td style="font-weight:600;">Diterima Dari</td>
                <td>: <strong>${escapeHTML(trx.nama_pembayar)}</strong></td>
              </tr>
              <tr>
                <td style="font-weight:600;">Untuk Pembayaran</td>
                <td>: ${escapeHTML(trx.nama_pos)}</td>
              </tr>
              <tr>
                <td style="font-weight:600;">Metode / Ket.</td>
                <td>: ${escapeHTML(trx.metode)}${trx.keterangan && trx.keterangan !== '-' ? ' (' + escapeHTML(trx.keterangan) + ')' : ''}</td>
              </tr>
            </table>
          </div>
          <div class="env-col-right">
            ${rincianTagihanHtml}
          </div>
        </div>

        <div class="env-nominal-bar">
          <span>JUMLAH DIBAYAR:</span>
          <span style="font-size:11pt;color:#064e3b;">${formatRupiah(trx.nominal)}</span>
        </div>
      </div>

      <div class="env-ttd">
        <div class="env-ttd-col">
          <div>Penyetor / Pembayar,</div>
          <div class="env-ttd-space"></div>
          <div style="font-weight:bold;">( ........................................ )</div>
        </div>
        <div class="env-ttd-col">
          <div>Singaparna, ${formatTanggalID(trx.tanggal)}<br>Bendahara Sekolah,</div>
          <div class="env-ttd-space"></div>
          <div style="font-weight:bold;text-decoration:underline;">${escapeHTML(bendaharaNama)}</div>
          <div style="font-size:7.5pt;">NIP/NUPTK. ${escapeHTML(bendaharaNip)}</div>
        </div>
      </div>
    </div>
  `;

  window.print();
}
