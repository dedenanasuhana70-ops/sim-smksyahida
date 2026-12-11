import { apiCall } from '../api.js';
import { AuthState, hasPermission } from '../auth.js';
import {
  escapeHTML,
  formatRupiah,
  formatTanggalID,
  formatPhoneWA,
  openWhatsAppLink,
  printDocumentA4,
  printKwitansiEnvelope
} from '../utils.js';

let sikState = {
  today_date: '',
  tahun_ajaran_aktif: '2026/2027',
  profil_sekolah: {},
  pos_list: [],
  tagihan_list: [],
  pemasukan_list: [],
  pengeluaran_list: [],
  arus_kas: [],
  rekap_per_pos: [],
  ringkasan: {},
  siswa_list: [],
  kelas_list: [],
  akses: {}
};

let activeTab = 'pemasukan';
let selectedMonth = '';
let selectedPosBKU = '';

function formatBulanLabel(ym) {
  if (!ym) return 'Semua Periode';
  const [y, m] = ym.split('-');
  const bulanNama = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];
  const idx = parseInt(m, 10) - 1;
  return `${bulanNama[idx] || m} ${y}`;
}

function buildPesanWAPembayaran(trx) {
  const sekolah = AuthState.profilSekolah?.nama_sekolah || 'SMK Syahida';
  const namaOrtu = trx.nama_ortu && trx.nama_ortu !== '-' ? trx.nama_ortu : 'Bapak/Ibu Orang Tua/Wali';
  const namaSiswa = trx.nama_siswa
    ? `${trx.nama_siswa}${trx.kelas ? ' (' + trx.kelas + ')' : ''}`
    : trx.nama_pembayar;

  const lines = [
    `Assalamu'alaikum Wr. Wb.`,
    `Yth. *${namaOrtu}*,`,
    ``,
    `Kami menginformasikan bahwa pembayaran administrasi pendidikan putra/putri Bapak/Ibu di *${sekolah}* telah kami terima dengan rincian sebagai berikut:`,
    ``,
    `• *No. Kwitansi:* ${trx.no_kwitansi}`,
    `• *Tanggal Bayar:* ${formatTanggalID(trx.tanggal)}`,
    `• *Nama Siswa:* ${namaSiswa}`,
    `• *Jenis Pembayaran:* ${trx.nama_pos}`,
    `• *Metode Bayar:* ${trx.metode}`,
    `• *Nominal Dibayar:* *${formatRupiah(trx.nominal)}*`
  ];

  if (Number(trx.nominal_tagihan || 0) > 0) {
    lines.push(
      ``,
      `*Rincian Status Tagihan:*`,
      `• Total Tagihan: ${formatRupiah(trx.nominal_tagihan)}`,
      `• Total Sudah Terbayar: ${formatRupiah(trx.terbayar_tagihan)}`,
      `• Sisa Tagihan: *${formatRupiah(trx.sisa_tagihan)}*`,
      `• Status: *${trx.status_tagihan || (Number(trx.sisa_tagihan) <= 0 ? 'LUNAS' : 'CICILAN')}*`
    );
  }

  lines.push(
    ``,
    `Terima kasih atas perhatian dan kerja sama Bapak/Ibu.`,
    `Wassalamu'alaikum Wr. Wb.`,
    `_Bendahara ${sekolah}_`
  );

  return lines.join('\n');
}

function buildPesanWATagihan(tgh) {
  const sekolah = AuthState.profilSekolah?.nama_sekolah || 'SMK Syahida';
  const namaOrtu = tgh.nama_ortu && tgh.nama_ortu !== '-' ? tgh.nama_ortu : 'Bapak/Ibu Orang Tua/Wali';

  if (Number(tgh.terbayar || 0) > 0) {
    return [
      `Assalamu'alaikum Wr. Wb.`,
      `Yth. *${namaOrtu}*,`,
      ``,
      `Berikut kami sampaikan informasi status pembayaran & tagihan putra/putri Bapak/Ibu di *${sekolah}*:`,
      ``,
      `• *Nama Siswa:* ${tgh.nama_siswa} (${tgh.kelas})`,
      `• *NIS:* ${tgh.nis}`,
      `• *Jenis Tagihan:* ${tgh.nama_pos} (${tgh.periode})`,
      `• *Total Tagihan:* ${formatRupiah(tgh.nominal_tagihan)}`,
      `• *Sudah Dibayar:* *${formatRupiah(tgh.terbayar)}*`,
      `• *Sisa Tagihan:* *${formatRupiah(tgh.sisa_tagihan)}*`,
      `• *Status:* *${tgh.status}*`,
      ``,
      `Terima kasih atas perhatian dan kerja sama Bapak/Ibu.`,
      `Wassalamu'alaikum Wr. Wb.`,
      `_Bendahara ${sekolah}_`
    ].join('\n');
  }

  return [
    `Assalamu'alaikum Wr. Wb.`,
    `Yth. *${namaOrtu}*,`,
    ``,
    `Menginformasikan rincian tagihan administrasi sekolah putra/putri Bapak/Ibu di *${sekolah}*:`,
    ``,
    `• *Nama Siswa:* ${tgh.nama_siswa} (${tgh.kelas})`,
    `• *NIS:* ${tgh.nis}`,
    `• *Jenis Tagihan:* ${tgh.nama_pos} (${tgh.periode})`,
    `• *Nominal Tagihan:* *${formatRupiah(tgh.nominal_tagihan)}*`,
    `• *Status:* ${tgh.status}`,
    ``,
    `Pembayaran dapat dilakukan melalui Bendahara ${sekolah}. Terima kasih.`,
    `Wassalamu'alaikum Wr. Wb.`,
    `_Bendahara ${sekolah}_`
  ].join('\n');
}

async function kirimWAPesanOrtu(rawPhone, namaOrtu, messageText) {
  const validPhone = formatPhoneWA(rawPhone);
  if (validPhone) {
    openWhatsAppLink(validPhone, messageText);
    return;
  }

  const { value: inputHp, isConfirmed } = await Swal.fire({
    title: 'Nomor WhatsApp Orang Tua',
    input: 'tel',
    inputLabel: `Nomor HP untuk ${namaOrtu || 'Orang Tua/Wali'} belum tersimpan di Master Siswa. Masukkan nomor WA tujuan:`,
    inputPlaceholder: 'Contoh: 081234567890',
    showCancelButton: true,
    confirmButtonText: '<i class="bi bi-whatsapp me-1"></i>Kirim via WhatsApp',
    confirmButtonColor: '#16a34a',
    inputValidator: val => {
      if (!formatPhoneWA(val)) return 'Masukkan nomor WhatsApp yang valid (minimal 9 digit angka).';
      return null;
    }
  });

  if (isConfirmed && inputHp) {
    openWhatsAppLink(inputHp, messageText);
  }
}

function compressReceiptImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = e => {
      const img = new Image();
      img.onerror = () => reject(new Error('File bukan gambar valid (PNG/JPG).'));
      img.onload = () => {
        const maxDim = 400;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) { h = Math.round((h * maxDim) / w); w = maxDim; }
          else { w = Math.round((w * maxDim) / h); h = maxDim; }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.65));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

export async function renderKeuanganSIK(container) {
  if (!hasPermission('keuangan', 'view')) {
    container.innerHTML = `<div class="alert alert-danger">Akses ditolak. Menu Keuangan (SIK) hanya dapat diakses oleh Bendahara, Kepala Sekolah, dan Super Admin.</div>`;
    return;
  }

  container.innerHTML = `<div class="text-center py-5"><div class="spinner-border text-success"></div><div class="mt-2 small text-muted">Memuat Sistem Informasi Keuangan (SIK)...</div></div>`;
  const res = await apiCall('get_keuangan_data', { bulan: selectedMonth });
  if (!res || !res.success) {
    container.innerHTML = `<div class="alert alert-danger">${escapeHTML(res?.message || 'Gagal memuat data keuangan.')}</div>`;
    return;
  }

  sikState = res.data;
  if (res.data.profil_sekolah) {
    AuthState.profilSekolah = res.data.profil_sekolah;
  }

  const r = sikState.ringkasan;
  const pendingCount = sikState.pengeluaran_list.filter(x => x.status_approval === 'Menunggu Persetujuan').length;

  container.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
      <div>
        <h4 class="fw-bold text-success mb-0"><i class="bi bi-cash-stack me-2"></i>Sistem Informasi Keuangan (SIK)</h4>
        <small class="text-muted">Penerimaan Dana, Tagihan Siswa, Pengeluaran & Persetujuan Kepala Sekolah, serta Arus Kas</small>
      </div>
      <div class="d-flex align-items-center gap-2">
        <label class="small fw-bold text-muted mb-0">Periode:</label>
        <input type="month" id="filterBulanSIK" class="form-control form-control-sm w-auto" value="${selectedMonth}" title="Pilih bulan atau kosongkan untuk semua periode">
        ${selectedMonth ? `<button class="btn btn-outline-secondary btn-sm" id="btnResetBulanSIK">Semua</button>` : ''}
      </div>
    </div>

    <div class="row g-2 mb-3">
      <div class="col-6 col-xl-3">
        <div class="card card-emerald p-3 h-100 border-start border-4 border-success">
          <div class="small text-muted">Total Pemasukan</div>
          <div class="fs-5 fw-bold text-success">${formatRupiah(r.total_pemasukan)}</div>
        </div>
      </div>
      <div class="col-6 col-xl-3">
        <div class="card card-emerald p-3 h-100 border-start border-4 border-danger">
          <div class="small text-muted">Pengeluaran (Disetujui)</div>
          <div class="fs-5 fw-bold text-danger">${formatRupiah(r.total_pengeluaran_disetujui)}</div>
          ${r.total_pengeluaran_pending > 0 ? `<div class="text-warning fw-semibold" style="font-size:11px;">Pending: ${formatRupiah(r.total_pengeluaran_pending)} (belum dihitung)</div>` : ''}
        </div>
      </div>
      <div class="col-6 col-xl-3">
        <div class="card card-emerald p-3 h-100 border-start border-4 border-warning">
          <div class="small text-muted">Saldo Kas Aktif</div>
          <div class="fs-5 fw-bold text-dark">${formatRupiah(r.saldo_kas)}</div>
        </div>
      </div>
      <div class="col-6 col-xl-3">
        <div class="card card-emerald p-3 h-100 border-start border-4 border-primary">
          <div class="small text-muted">Piutang Tagihan Siswa</div>
          <div class="fs-5 fw-bold text-primary">${formatRupiah(r.total_piutang_siswa)}</div>
        </div>
      </div>
    </div>

    <ul class="nav nav-pills mb-3 gap-1" id="sikTabs">
      <li class="nav-item">
        <button class="nav-link ${activeTab === 'pemasukan' ? 'active bg-success' : 'text-success bg-white border'}" data-tab="pemasukan">
          <i class="bi bi-arrow-down-left-circle me-1"></i>Pemasukan (${sikState.pemasukan_list.length})
        </button>
      </li>
      <li class="nav-item">
        <button class="nav-link ${activeTab === 'pengeluaran' ? 'active bg-success' : 'text-success bg-white border'}" data-tab="pengeluaran">
          <i class="bi bi-arrow-up-right-circle me-1"></i>Pengeluaran
          ${pendingCount > 0 ? `<span class="badge bg-warning text-dark ms-1">${pendingCount}</span>` : ''}
        </button>
      </li>
      <li class="nav-item">
        <button class="nav-link ${activeTab === 'tagihan' ? 'active bg-success' : 'text-success bg-white border'}" data-tab="tagihan">
          <i class="bi bi-receipt-cutoff me-1"></i>Tagihan Siswa (${sikState.tagihan_list.length})
        </button>
      </li>
      <li class="nav-item">
        <button class="nav-link ${activeTab === 'aruskas' ? 'active bg-success' : 'text-success bg-white border'}" data-tab="aruskas">
          <i class="bi bi-journal-ruled me-1"></i>Buku Kas (Arus Kas)
        </button>
      </li>
      <li class="nav-item">
        <button class="nav-link ${activeTab === 'pos' ? 'active bg-success' : 'text-success bg-white border'}" data-tab="pos">
          <i class="bi bi-sliders me-1"></i>Pos Keuangan (${sikState.pos_list.length})
        </button>
      </li>
    </ul>

    <div id="sikTabBody"></div>
  `;

  document.getElementById('filterBulanSIK').addEventListener('change', e => {
    selectedMonth = e.target.value;
    renderKeuanganSIK(container);
  });
  document.getElementById('btnResetBulanSIK')?.addEventListener('click', () => {
    selectedMonth = '';
    renderKeuanganSIK(container);
  });

  container.querySelectorAll('#sikTabs button').forEach(btn => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab;
      renderKeuanganSIK(container);
    });
  });

  const bodyEl = document.getElementById('sikTabBody');
  if (activeTab === 'pemasukan') renderTabPemasukan(bodyEl, container);
  else if (activeTab === 'pengeluaran') renderTabPengeluaran(bodyEl, container);
  else if (activeTab === 'tagihan') renderTabTagihan(bodyEl, container);
  else if (activeTab === 'aruskas') renderTabArusKas(bodyEl, container);
  else if (activeTab === 'pos') renderTabPosKeuangan(bodyEl, container);
}

// ==================== TAB 1: PEMASUKAN & PEMBAYARAN SISWA ====================

function renderTabPemasukan(el, parentContainer) {
  const { pemasukan_list, akses } = sikState;

  el.innerHTML = `
    <div class="card card-emerald">
      <div class="card-body">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <input type="text" id="searchPemasukan" class="form-control form-control-sm w-auto" style="min-width:240px;" placeholder="Cari no. kwitansi, pembayar, pos...">
          <div class="d-flex flex-wrap gap-2">
            ${akses.can_create ? `<button class="btn btn-emerald btn-sm" id="btnAddPemasukan"><i class="bi bi-plus-circle me-1"></i>Input Pemasukan / Bayar Tagihan</button>` : ''}
            <button class="btn btn-outline-success btn-sm" id="btnExportPemasukan"><i class="bi bi-file-earmark-excel me-1"></i>Export Excel</button>
            <button class="btn btn-outline-dark btn-sm" id="btnPrintPemasukan"><i class="bi bi-printer me-1"></i>Cetak Laporan A4</button>
          </div>
        </div>

        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead class="table-light">
              <tr>
                <th>No. Kwitansi & Tgl</th>
                <th>Sumber & Pembayar</th>
                <th>Pos & Status Tagihan</th>
                <th>Metode</th>
                <th class="text-end">Nominal</th>
                <th class="text-end">Aksi</th>
              </tr>
            </thead>
            <tbody id="tbodyPemasukan"></tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const getFiltered = () => {
    const q = (document.getElementById('searchPemasukan')?.value || '').toLowerCase();
    return pemasukan_list.filter(p =>
      String(p.no_kwitansi).toLowerCase().includes(q) ||
      String(p.nama_pembayar).toLowerCase().includes(q) ||
      String(p.nama_pos).toLowerCase().includes(q)
    );
  };

  const renderTable = () => {
    const list = getFiltered();
    const tbody = document.getElementById('tbodyPemasukan');
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted py-4">Belum ada transaksi pemasukan.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map(p => {
      const hasTgh = Number(p.nominal_tagihan || 0) > 0;
      const statusBadge = hasTgh
        ? `<span class="badge ${p.status_tagihan === 'Lunas' ? 'bg-success' : 'bg-warning text-dark'} ms-1">${escapeHTML(p.status_tagihan)} (Sisa: ${formatRupiah(p.sisa_tagihan)})</span>`
        : '';

      return `
        <tr>
          <td class="text-nowrap">
            <code class="fw-bold">${escapeHTML(p.no_kwitansi)}</code>
            <div class="small text-muted">${escapeHTML(p.tanggal)}</div>
          </td>
          <td>
            <span class="badge badge-role me-1">${escapeHTML(p.sumber)}</span>
            <span class="fw-semibold">${escapeHTML(p.nama_pembayar)}</span>
            <div class="small text-muted">${escapeHTML(p.keterangan)}</div>
          </td>
          <td>
            <div>${escapeHTML(p.nama_pos)}</div>
            ${statusBadge}
          </td>
          <td><span class="badge bg-light text-dark border">${escapeHTML(p.metode)}</span></td>
          <td class="text-end fw-bold text-success text-nowrap">${formatRupiah(p.nominal)}</td>
          <td class="text-end text-nowrap">
            <button class="btn btn-sm btn-outline-primary me-1 btn-kwitansi" data-id="${p.id_transaksi}" title="Cetak Kwitansi Amplop (21x11 cm)"><i class="bi bi-printer-fill"></i></button>
            ${p.sumber === 'SISWA' ? `<button class="btn btn-sm btn-success me-1 btn-wa-ortu" data-id="${p.id_transaksi}" title="Kirim Berita Telah Bayar ke Orang Tua via WA"><i class="bi bi-whatsapp"></i></button>` : ''}
            ${akses.can_delete ? `<button class="btn btn-sm btn-outline-danger btn-del-msk" data-id="${p.id_transaksi}" data-kwt="${escapeHTML(p.no_kwitansi)}" title="Batalkan Transaksi"><i class="bi bi-trash"></i></button>` : ''}
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('.btn-kwitansi').forEach(btn => {
      btn.addEventListener('click', () => {
        const trx = pemasukan_list.find(x => x.id_transaksi === btn.dataset.id);
        if (trx) printKwitansiEnvelope(trx);
      });
    });

    tbody.querySelectorAll('.btn-wa-ortu').forEach(btn => {
      btn.addEventListener('click', () => {
        const trx = pemasukan_list.find(x => x.id_transaksi === btn.dataset.id);
        if (trx) {
          kirimWAPesanOrtu(trx.no_hp_ortu, trx.nama_ortu, buildPesanWAPembayaran(trx));
        }
      });
    });

    tbody.querySelectorAll('.btn-del-msk').forEach(btn => {
      btn.addEventListener('click', async () => {
        const conf = await Swal.fire({
          title: 'Batalkan Transaksi Pemasukan?',
          text: `Kwitansi ${btn.dataset.kwt} akan dihapus dan sisa tagihan siswa (jika ada) akan dikembalikan.`,
          icon: 'warning',
          showCancelButton: true,
          confirmButtonColor: '#dc2626',
          confirmButtonText: 'Ya, Batalkan'
        });
        if (conf.isConfirmed) {
          const r = await apiCall('delete_pemasukan', { id_transaksi: btn.dataset.id }, true);
          if (r?.success) {
            Swal.fire('Dibatalkan', r.message, 'success');
            renderKeuanganSIK(parentContainer);
          } else {
            Swal.fire('Gagal', r?.message || 'Error', 'error');
          }
        }
      });
    });
  };

  renderTable();
  document.getElementById('searchPemasukan').addEventListener('input', renderTable);
  document.getElementById('btnAddPemasukan')?.addEventListener('click', () => {
    openPemasukanModal(null, parentContainer);
  });

  document.getElementById('btnExportPemasukan').addEventListener('click', () => {
    const data = getFiltered().map((p, i) => ({
      No: i + 1,
      No_Kwitansi: p.no_kwitansi,
      Tanggal: p.tanggal,
      Sumber: p.sumber,
      Pembayar: p.nama_pembayar,
      Pos_Keuangan: p.nama_pos,
      Metode: p.metode,
      Nominal_Bayar: p.nominal,
      Sisa_Tagihan: p.sisa_tagihan,
      Status_Tagihan: p.status_tagihan || '-',
      Keterangan: p.keterangan,
      Petugas: p.dicatat_oleh
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Pemasukan');
    XLSX.writeFile(wb, 'Laporan_Pemasukan_SIK_Syahida.xlsx');
  });

  document.getElementById('btnPrintPemasukan').addEventListener('click', () => {
    const list = getFiltered();
    const total = list.reduce((s, x) => s + x.nominal, 0);
    const rowsHtml = list.map((p, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td>${escapeHTML(p.tanggal)}<br><small>${escapeHTML(p.no_kwitansi)}</small></td>
        <td>${escapeHTML(p.nama_pembayar)}</td>
        <td>${escapeHTML(p.nama_pos)}</td>
        <td style="text-align:right;">${formatRupiah(p.nominal)}</td>
      </tr>
    `).join('');
    const table = `
      <p style="margin-bottom:8px;"><strong>Periode:</strong> ${escapeHTML(formatBulanLabel(selectedMonth))}</p>
      <table class="print-table">
        <thead>
          <tr><th>No</th><th>Tanggal / Kwitansi</th><th>Nama Pembayar</th><th>Pos Keuangan</th><th>Nominal</th></tr>
        </thead>
        <tbody>
          ${rowsHtml}
          <tr><td colspan="4" style="text-align:right;font-weight:bold;">TOTAL PEMASUKAN</td><td style="text-align:right;font-weight:bold;">${formatRupiah(total)}</td></tr>
        </tbody>
      </table>
    `;
    printDocumentA4('LAPORAN PENERIMAAN DANA (PEMASUKAN)', table, 'Mengetahui,\nKepala Sekolah', 'Bendahara Sekolah');
  });
}

function openPemasukanModal(preselectedTagihan, parentContainer) {
  const { tagihan_list, pos_list, today_date } = sikState;
  const unpaidTagihan = tagihan_list.filter(t => t.status !== 'Lunas');
  const activePosList = pos_list.filter(p => p.status_aktif === 'AKTIF');

  Swal.fire({
    title: 'Catat Pemasukan / Pembayaran',
    width: 620,
    html: `
      <div class="text-start">
        <div class="row g-2 mb-2">
          <div class="col-6">
            <label class="form-label small fw-bold">Tanggal Transaksi *</label>
            <input type="date" id="msk_tgl" class="form-control" value="${today_date}">
          </div>
          <div class="col-6">
            <label class="form-label small fw-bold">Sumber Dana *</label>
            <select id="msk_sumber" class="form-select">
              <option value="SISWA" ${preselectedTagihan || unpaidTagihan.length > 0 ? 'selected' : ''}>Pembayaran Tagihan Siswa</option>
              <option value="BOS">Dana BOS</option>
              <option value="YAYASAN">Subsidi Yayasan</option>
              <option value="UMUM" ${!preselectedTagihan && unpaidTagihan.length === 0 ? 'selected' : ''}>Penerimaan Umum / Lainnya</option>
            </select>
          </div>
        </div>

        <div id="boxTagihanSiswa" class="mb-2">
          <label class="form-label small fw-bold">Pilih Tagihan Siswa (Belum Lunas) *</label>
          <select id="msk_tagihan" class="form-select">
            <option value="">-- Pilih Siswa & Tagihan --</option>
            ${unpaidTagihan.map(t => `
              <option value="${t.id_tagihan}" data-sisa="${t.sisa_tagihan}" data-siswa="${t.id_siswa}" ${preselectedTagihan?.id_tagihan === t.id_tagihan ? 'selected' : ''}>
                ${escapeHTML(t.kelas)} - ${escapeHTML(t.nama_siswa)} | ${escapeHTML(t.nama_pos)} (${escapeHTML(t.periode)}) - Sisa: ${formatRupiah(t.sisa_tagihan)}
              </option>
            `).join('')}
          </select>
        </div>

        <div id="boxNonSiswa" class="d-none">
          <div class="mb-2">
            <label class="form-label small fw-bold">Nama Pembayar / Instansi Sumber *</label>
            <input id="msk_pembayar" class="form-control" placeholder="Contoh: Bendahara BOS Pusat / Yayasan Syahida">
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">Pos Keuangan *</label>
            <select id="msk_pos" class="form-select">
              <option value="">-- Pilih Pos Keuangan --</option>
              ${activePosList.map(p => `<option value="${p.id_pos}" data-nom="${p.nominal_default}">${escapeHTML(p.kode_pos)} - ${escapeHTML(p.nama_pos)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="row g-2 mb-2">
          <div class="col-7">
            <label class="form-label small fw-bold">Nominal Diterima (Rp) *</label>
            <input type="number" id="msk_nominal" class="form-control" min="1" value="${preselectedTagihan ? preselectedTagihan.sisa_tagihan : ''}">
          </div>
          <div class="col-5">
            <label class="form-label small fw-bold">Metode Bayar</label>
            <select id="msk_metode" class="form-select">
              <option value="Tunai">Tunai</option>
              <option value="Transfer">Transfer Bank</option>
              <option value="QRIS">QRIS</option>
            </select>
          </div>
        </div>

        <div>
          <label class="form-label small fw-bold">Keterangan</label>
          <input id="msk_ket" class="form-control" placeholder="Catatan tambahan (opsional)">
        </div>
      </div>
    `,
    showCancelButton: true,
    confirmButtonText: 'Simpan Transaksi',
    confirmButtonColor: '#047857',
    didOpen: () => {
      const sumberEl = document.getElementById('msk_sumber');
      const boxSiswa = document.getElementById('boxTagihanSiswa');
      const boxNon = document.getElementById('boxNonSiswa');
      const tghEl = document.getElementById('msk_tagihan');
      const posEl = document.getElementById('msk_pos');
      const nomEl = document.getElementById('msk_nominal');

      const toggleMode = () => {
        if (sumberEl.value === 'SISWA') {
          boxSiswa.classList.remove('d-none');
          boxNon.classList.add('d-none');
        } else {
          boxSiswa.classList.add('d-none');
          boxNon.classList.remove('d-none');
        }
      };

      toggleMode();
      sumberEl.addEventListener('change', toggleMode);

      tghEl.addEventListener('change', () => {
        const opt = tghEl.options[tghEl.selectedIndex];
        if (opt?.dataset?.sisa) nomEl.value = opt.dataset.sisa;
      });

      posEl.addEventListener('change', () => {
        const opt = posEl.options[posEl.selectedIndex];
        if (opt?.dataset?.nom && Number(opt.dataset.nom) > 0) nomEl.value = opt.dataset.nom;
      });
    },
    preConfirm: () => {
      const sumber = document.getElementById('msk_sumber').value;
      const tghEl = document.getElementById('msk_tagihan');
      const optTgh = tghEl.options[tghEl.selectedIndex];

      return {
        tanggal: document.getElementById('msk_tgl').value,
        sumber: sumber,
        id_tagihan: sumber === 'SISWA' ? tghEl.value : '',
        id_siswa: sumber === 'SISWA' ? (optTgh?.dataset?.siswa || '') : '',
        nama_pembayar: sumber === 'SISWA' ? '' : document.getElementById('msk_pembayar').value.trim(),
        id_pos: sumber === 'SISWA' ? '' : document.getElementById('msk_pos').value,
        nominal: Number(document.getElementById('msk_nominal').value || 0),
        metode: document.getElementById('msk_metode').value,
        keterangan: document.getElementById('msk_ket').value.trim() || '-'
      };
    }
  }).then(async res => {
    if (res.isConfirmed) {
      const save = await apiCall('save_pemasukan', res.value, true);
      if (save?.success) {
        const savedTrx = save.data?.transaksi;
        if (savedTrx) {
          const isSiswa = savedTrx.sumber === 'SISWA';
          await Swal.fire({
            icon: 'success',
            title: 'Pembayaran Tersimpan!',
            html: `
              <p class="small mb-3">${escapeHTML(save.message)}</p>
              <div class="d-grid gap-2">
                <button type="button" id="btnQuickPrintKwt" class="btn btn-emerald">
                  <i class="bi bi-printer-fill me-1"></i>Cetak Kwitansi Amplop (21 × 11 cm)
                </button>
                ${isSiswa ? `
                  <button type="button" id="btnQuickSendWA" class="btn btn-success">
                    <i class="bi bi-whatsapp me-1"></i>Kirim Berita Telah Bayar ke Orang Tua via WA
                  </button>
                ` : ''}
              </div>
            `,
            showConfirmButton: true,
            confirmButtonText: 'Selesai',
            confirmButtonColor: '#6b7280',
            didOpen: () => {
              document.getElementById('btnQuickPrintKwt')?.addEventListener('click', () => {
                printKwitansiEnvelope(savedTrx);
              });
              document.getElementById('btnQuickSendWA')?.addEventListener('click', () => {
                kirimWAPesanOrtu(savedTrx.no_hp_ortu, savedTrx.nama_ortu, buildPesanWAPembayaran(savedTrx));
              });
            }
          });
        } else {
          await Swal.fire('Berhasil', save.message, 'success');
        }
        renderKeuanganSIK(parentContainer);
      } else {
        Swal.fire('Gagal', save?.message || 'Error', 'error');
      }
    }
  });
}

// ==================== TAB 2: PENGELUARAN & APPROVAL KEPALA SEKOLAH ====================

function renderTabPengeluaran(el, parentContainer) {
  const { pengeluaran_list, pos_list, today_date, akses } = sikState;

  el.innerHTML = `
    <div class="alert alert-warning py-2 small mb-3">
      <i class="bi bi-info-circle-fill me-1"></i>
      <strong>Ketentuan Akuntansi:</strong> Pengeluaran berstatus <strong>Menunggu Persetujuan</strong> atau <strong>Ditolak</strong> tidak dihitung dalam Total Pengeluaran maupun pengurang Saldo Kas sebelum disetujui Kepala Sekolah.
    </div>

    <div class="card card-emerald">
      <div class="card-body">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <select id="filterStatusKlr" class="form-select form-select-sm w-auto">
            <option value="">Semua Status Persetujuan</option>
            <option value="Menunggu Persetujuan">Menunggu Persetujuan</option>
            <option value="Disetujui">Disetujui</option>
            <option value="Ditolak">Ditolak</option>
          </select>
          <div class="d-flex flex-wrap gap-2">
            ${akses.can_create ? `<button class="btn btn-emerald btn-sm" id="btnAddPengeluaran"><i class="bi bi-plus-circle me-1"></i>Ajukan Pengeluaran</button>` : ''}
            <button class="btn btn-outline-dark btn-sm" id="btnPrintPengeluaran"><i class="bi bi-printer me-1"></i>Cetak Pengeluaran Disetujui</button>
          </div>
        </div>

        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead class="table-light">
              <tr>
                <th>No. Bukti & Tgl</th>
                <th>Pos & Uraian Pengeluaran</th>
                <th class="text-end">Nominal</th>
                <th>Bukti</th>
                <th>Status Persetujuan Kepsek</th>
                <th class="text-end">Aksi</th>
              </tr>
            </thead>
            <tbody id="tbodyPengeluaran"></tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const getFiltered = () => {
    const st = document.getElementById('filterStatusKlr')?.value || '';
    return pengeluaran_list.filter(k => !st || k.status_approval === st);
  };

  const renderTable = () => {
    const list = getFiltered();
    const tbody = document.getElementById('tbodyPengeluaran');
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted py-4">Belum ada data pengeluaran.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map(k => {
      const badgeSt = k.status_approval === 'Disetujui'
        ? 'bg-success'
        : (k.status_approval === 'Ditolak' ? 'bg-danger' : 'bg-warning text-dark');
      return `
        <tr>
          <td class="text-nowrap">
            <code>${escapeHTML(k.no_bukti)}</code>
            <div class="small text-muted">${escapeHTML(k.tanggal)}</div>
          </td>
          <td class="small">
            <span class="badge badge-role mb-1">${escapeHTML(k.nama_pos)}</span>
            <div class="fw-semibold">${escapeHTML(k.uraian)}</div>
            <div class="text-muted">Diajukan: ${escapeHTML(k.dicatat_oleh)} (${escapeHTML(k.metode)})</div>
          </td>
          <td class="text-end fw-bold text-danger text-nowrap">${formatRupiah(k.nominal)}</td>
          <td>
            ${k.bukti_url
              ? `<button class="btn btn-sm btn-outline-success py-0 px-2 btn-view-nota" data-img="${escapeHTML(k.bukti_url)}" data-no="${escapeHTML(k.no_bukti)}"><i class="bi bi-image"></i></button>`
              : '-'}
          </td>
          <td class="small">
            <span class="badge ${badgeSt}">${escapeHTML(k.status_approval)}</span>
            ${k.diproses_oleh !== '-' ? `<div class="text-muted mt-1" style="font-size:11px;">Oleh: ${escapeHTML(k.diproses_oleh)}<br>Catatan: ${escapeHTML(k.catatan_kepsek)}</div>` : ''}
          </td>
          <td class="text-end text-nowrap">
            ${akses.can_approve && k.status_approval === 'Menunggu Persetujuan' ? `
              <button class="btn btn-sm btn-success me-1 btn-approve-klr" data-id="${k.id_pengeluaran}" data-act="Disetujui" title="Setujui Pengeluaran"><i class="bi bi-check-lg"></i></button>
              <button class="btn btn-sm btn-danger me-1 btn-approve-klr" data-id="${k.id_pengeluaran}" data-act="Ditolak" title="Tolak Pengeluaran"><i class="bi bi-x-lg"></i></button>
            ` : ''}
            ${akses.can_delete && k.status_approval !== 'Disetujui' ? `
              <button class="btn btn-sm btn-outline-danger btn-del-klr" data-id="${k.id_pengeluaran}"><i class="bi bi-trash"></i></button>
            ` : ''}
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('.btn-view-nota').forEach(btn => {
      btn.addEventListener('click', () => {
        Swal.fire({ title: 'Bukti Nota: ' + btn.dataset.no, imageUrl: btn.dataset.img, confirmButtonColor: '#047857' });
      });
    });

    tbody.querySelectorAll('.btn-approve-klr').forEach(btn => {
      btn.addEventListener('click', async () => {
        const act = btn.dataset.act;
        const { value: catatan, isConfirmed } = await Swal.fire({
          title: `${act === 'Disetujui' ? 'Setujui' : 'Tolak'} Pengeluaran Ini?`,
          input: 'text',
          inputLabel: 'Catatan Kepala Sekolah (Opsional)',
          inputPlaceholder: act === 'Disetujui' ? 'Disetujui sesuai anggaran' : 'Alasan penolakan...',
          showCancelButton: true,
          confirmButtonColor: act === 'Disetujui' ? '#047857' : '#dc2626',
          confirmButtonText: `Ya, ${act}`
        });
        if (isConfirmed) {
          const r = await apiCall('approve_pengeluaran', {
            id_pengeluaran: btn.dataset.id,
            status_approval: act,
            catatan_kepsek: catatan || '-'
          }, true);
          if (r?.success) {
            Swal.fire('Selesai', r.message, 'success');
            renderKeuanganSIK(parentContainer);
          } else {
            Swal.fire('Gagal', r?.message || 'Error', 'error');
          }
        }
      });
    });

    tbody.querySelectorAll('.btn-del-klr').forEach(btn => {
      btn.addEventListener('click', async () => {
        const conf = await Swal.fire({
          title: 'Hapus Pengajuan Pengeluaran?',
          icon: 'warning',
          showCancelButton: true,
          confirmButtonColor: '#dc2626',
          confirmButtonText: 'Hapus'
        });
        if (conf.isConfirmed) {
          const r = await apiCall('delete_pengeluaran', { id_pengeluaran: btn.dataset.id }, true);
          if (r?.success) {
            Swal.fire('Terhapus', r.message, 'success');
            renderKeuanganSIK(parentContainer);
          }
        }
      });
    });
  };

  renderTable();
  document.getElementById('filterStatusKlr').addEventListener('change', renderTable);

  document.getElementById('btnAddPengeluaran')?.addEventListener('click', () => {
    const activePosList = pos_list.filter(p => p.status_aktif === 'AKTIF');
    let notaBase64 = '';

    Swal.fire({
      title: 'Ajukan Pengeluaran Dana',
      width: 600,
      html: `
        <div class="text-start">
          <div class="row g-2 mb-2">
            <div class="col-5">
              <label class="form-label small fw-bold">Tanggal *</label>
              <input type="date" id="klr_tgl" class="form-control" value="${today_date}">
            </div>
            <div class="col-7">
              <label class="form-label small fw-bold">Pos Keuangan *</label>
              <select id="klr_pos" class="form-select">
                <option value="">-- Pilih Pos Keuangan --</option>
                ${activePosList.map(p => `<option value="${p.id_pos}">${escapeHTML(p.kode_pos)} - ${escapeHTML(p.nama_pos)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">Uraian Kebutuhan / Pembelian *</label>
            <textarea id="klr_uraian" class="form-control" rows="2" placeholder="Contoh: Pembelian kertas HVS A4 5 rim dan tinta printer"></textarea>
          </div>
          <div class="row g-2 mb-2">
            <div class="col-7">
              <label class="form-label small fw-bold">Nominal (Rp) *</label>
              <input type="number" id="klr_nominal" class="form-control" min="1">
            </div>
            <div class="col-5">
              <label class="form-label small fw-bold">Metode Bayar</label>
              <select id="klr_metode" class="form-select">
                <option value="Tunai">Tunai</option>
                <option value="Transfer">Transfer Bank</option>
              </select>
            </div>
          </div>
          <div>
            <label class="form-label small fw-bold">Foto Nota / Kwitansi Pembelian (Opsional)</label>
            <input type="file" id="klr_file" class="form-control form-control-sm" accept="image/*">
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Kirim Pengajuan',
      confirmButtonColor: '#047857',
      didOpen: () => {
        document.getElementById('klr_file').addEventListener('change', async e => {
          const f = e.target.files?.[0];
          if (f) notaBase64 = await compressReceiptImage(f);
        });
      },
      preConfirm: () => ({
        tanggal: document.getElementById('klr_tgl').value,
        id_pos: document.getElementById('klr_pos').value,
        uraian: document.getElementById('klr_uraian').value.trim(),
        nominal: Number(document.getElementById('klr_nominal').value || 0),
        metode: document.getElementById('klr_metode').value,
        bukti_url: notaBase64
      })
    }).then(async res => {
      if (res.isConfirmed) {
        const save = await apiCall('save_pengeluaran', res.value, true);
        if (save?.success) {
          Swal.fire('Terkirim', save.message, 'success');
          renderKeuanganSIK(parentContainer);
        } else {
          Swal.fire('Gagal', save?.message || 'Error', 'error');
        }
      }
    });
  });

  document.getElementById('btnPrintPengeluaran').addEventListener('click', () => {
    const approvedList = pengeluaran_list.filter(k => k.status_approval === 'Disetujui');
    const total = approvedList.reduce((s, x) => s + x.nominal, 0);
    const rowsHtml = approvedList.map((k, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td>${escapeHTML(k.tanggal)}<br><small>${escapeHTML(k.no_bukti)}</small></td>
        <td>${escapeHTML(k.nama_pos)}</td>
        <td>${escapeHTML(k.uraian)}</td>
        <td>${escapeHTML(k.diproses_oleh)}</td>
        <td style="text-align:right;">${formatRupiah(k.nominal)}</td>
      </tr>
    `).join('');
    const table = `
      <p style="margin-bottom:8px;"><strong>Periode:</strong> ${escapeHTML(formatBulanLabel(selectedMonth))}</p>
      <table class="print-table">
        <thead>
          <tr><th>No</th><th>Tanggal / Bukti</th><th>Pos Keuangan</th><th>Uraian Pengeluaran</th><th>Disetujui Oleh</th><th>Nominal</th></tr>
        </thead>
        <tbody>
          ${rowsHtml}
          <tr><td colspan="5" style="text-align:right;font-weight:bold;">TOTAL PENGELUARAN DISETUJUI</td><td style="text-align:right;font-weight:bold;">${formatRupiah(total)}</td></tr>
        </tbody>
      </table>
    `;
    printDocumentA4('LAPORAN REALISASI PENGELUARAN DANA (DISETUJUI)', table, 'Mengetahui,\nKepala Sekolah', 'Bendahara Sekolah');
  });
}

// ==================== TAB 3: TAGIHAN SISWA (MASSAL, EDIT KERINGANAN & WA ORTU) ====================

function renderTabTagihan(el, parentContainer) {
  const { tagihan_list, kelas_list, pos_list, siswa_list, tahun_ajaran_aktif, akses } = sikState;

  el.innerHTML = `
    <div class="card card-emerald">
      <div class="card-body">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div class="d-flex flex-wrap gap-2">
            <select id="filterKelasTgh" class="form-select form-select-sm w-auto">
              <option value="">Semua Kelas</option>
              ${kelas_list.map(k => `<option value="${escapeHTML(k)}">${escapeHTML(k)}</option>`).join('')}
            </select>
            <select id="filterStatusTgh" class="form-select form-select-sm w-auto">
              <option value="">Semua Status</option>
              <option value="Belum Lunas">Belum Lunas</option>
              <option value="Cicilan">Cicilan</option>
              <option value="Lunas">Lunas</option>
            </select>
            <input type="text" id="searchTgh" class="form-control form-control-sm w-auto" placeholder="Cari nama siswa / NIS...">
          </div>
          <div class="d-flex flex-wrap gap-2">
            ${akses.can_create ? `<button class="btn btn-emerald btn-sm" id="btnGenTagihan"><i class="bi bi-layers-fill me-1"></i>Buat Tagihan Massal</button>` : ''}
            <button class="btn btn-outline-dark btn-sm" id="btnPrintTagihan"><i class="bi bi-printer me-1"></i>Cetak Rekap Tagihan</button>
          </div>
        </div>

        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead class="table-light">
              <tr>
                <th>Siswa & Kelas</th>
                <th>Jenis Tagihan & Periode</th>
                <th class="text-end">Tagihan</th>
                <th class="text-end">Terbayar</th>
                <th class="text-end">Sisa</th>
                <th>Status</th>
                <th class="text-end">Aksi</th>
              </tr>
            </thead>
            <tbody id="tbodyTagihan"></tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const getFiltered = () => {
    const kls = document.getElementById('filterKelasTgh')?.value || '';
    const st = document.getElementById('filterStatusTgh')?.value || '';
    const q = (document.getElementById('searchTgh')?.value || '').toLowerCase();
    return tagihan_list.filter(t => {
      if (kls && t.kelas !== kls) return false;
      if (st && t.status !== st) return false;
      return String(t.nama_siswa).toLowerCase().includes(q) || String(t.nis).toLowerCase().includes(q);
    });
  };

  const renderTable = () => {
    const list = getFiltered();
    const tbody = document.getElementById('tbodyTagihan');
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted py-4">Belum ada data tagihan siswa.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map(t => {
      const badgeSt = t.status === 'Lunas' ? 'bg-success' : (t.status === 'Cicilan' ? 'bg-warning text-dark' : 'bg-danger');
      return `
        <tr>
          <td>
            <div class="fw-semibold">${escapeHTML(t.nama_siswa)}</div>
            <small class="text-muted">${escapeHTML(t.kelas)} | NIS: ${escapeHTML(t.nis)}</small>
          </td>
          <td>
            <div class="fw-semibold">${escapeHTML(t.nama_pos)}</div>
            <small class="text-muted">${escapeHTML(t.periode)} (${escapeHTML(t.tahun_ajaran)})</small>
          </td>
          <td class="text-end text-nowrap">${formatRupiah(t.nominal_tagihan)}</td>
          <td class="text-end text-success text-nowrap">${formatRupiah(t.terbayar)}</td>
          <td class="text-end fw-bold text-danger text-nowrap">${formatRupiah(t.sisa_tagihan)}</td>
          <td><span class="badge ${badgeSt}">${escapeHTML(t.status)}</span></td>
          <td class="text-end text-nowrap">
            ${akses.can_create && t.status !== 'Lunas' ? `<button class="btn btn-sm btn-emerald me-1 btn-bayar-tgh" data-id="${t.id_tagihan}" title="Bayar Tagihan"><i class="bi bi-cash"></i> Bayar</button>` : ''}
            <button class="btn btn-sm btn-success me-1 btn-wa-tgh" data-id="${t.id_tagihan}" title="${t.terbayar > 0 ? 'Kirim Berita Telah Bayar / Status ke Ortu via WA' : 'Kirim Info Tagihan ke Ortu via WA'}"><i class="bi bi-whatsapp"></i></button>
            ${akses.can_edit ? `<button class="btn btn-sm btn-outline-success me-1 btn-edit-tgh" data-id="${t.id_tagihan}" title="Edit Nominal / Keringanan Siswa"><i class="bi bi-pencil"></i></button>` : ''}
            ${akses.can_delete && t.terbayar === 0 ? `<button class="btn btn-sm btn-outline-danger btn-del-tgh" data-id="${t.id_tagihan}" title="Hapus Tagihan"><i class="bi bi-trash"></i></button>` : ''}
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('.btn-bayar-tgh').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = tagihan_list.find(x => x.id_tagihan === btn.dataset.id);
        if (item) openPemasukanModal(item, parentContainer);
      });
    });

    tbody.querySelectorAll('.btn-wa-tgh').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = tagihan_list.find(x => x.id_tagihan === btn.dataset.id);
        if (item) {
          kirimWAPesanOrtu(item.no_hp_ortu, item.nama_ortu, buildPesanWATagihan(item));
        }
      });
    });

    tbody.querySelectorAll('.btn-edit-tgh').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = tagihan_list.find(x => x.id_tagihan === btn.dataset.id);
        if (item) openEditTagihanModal(item, parentContainer);
      });
    });

    tbody.querySelectorAll('.btn-del-tgh').forEach(btn => {
      btn.addEventListener('click', async () => {
        const conf = await Swal.fire({
          title: 'Hapus Tagihan Siswa?',
          icon: 'warning',
          showCancelButton: true,
          confirmButtonColor: '#dc2626',
          confirmButtonText: 'Hapus'
        });
        if (conf.isConfirmed) {
          const r = await apiCall('delete_tagihan', { id_tagihan: btn.dataset.id }, true);
          if (r?.success) {
            Swal.fire('Terhapus', r.message, 'success');
            renderKeuanganSIK(parentContainer);
          }
        }
      });
    });
  };

  renderTable();
  document.getElementById('filterKelasTgh').addEventListener('change', renderTable);
  document.getElementById('filterStatusTgh').addEventListener('change', renderTable);
  document.getElementById('searchTgh').addEventListener('input', renderTable);

  document.getElementById('btnGenTagihan')?.addEventListener('click', () => {
    const activePosList = pos_list.filter(p => p.status_aktif === 'AKTIF');

    Swal.fire({
      title: 'Generate Tagihan Siswa',
      width: 600,
      html: `
        <div class="text-start">
          <div class="row g-2 mb-2">
            <div class="col-6">
              <label class="form-label small fw-bold">Sasaran Tagihan *</label>
              <select id="gen_mode" class="form-select">
                <option value="KELAS">Per Kelas</option>
                <option value="SEMUA">Semua Siswa Aktif</option>
                <option value="INDIVIDU">Siswa Tertentu (Individu)</option>
              </select>
            </div>
            <div class="col-6" id="boxGenKelas">
              <label class="form-label small fw-bold">Pilih Kelas *</label>
              <select id="gen_kelas" class="form-select">
                ${kelas_list.map(k => `<option value="${escapeHTML(k)}">${escapeHTML(k)}</option>`).join('')}
              </select>
            </div>
            <div class="col-6 d-none" id="boxGenSiswa">
              <label class="form-label small fw-bold">Pilih Siswa *</label>
              <select id="gen_siswa" class="form-select">
                ${siswa_list.map(s => `<option value="${s.id_siswa}">${escapeHTML(s.kelas)} - ${escapeHTML(s.nama_lengkap)}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="mb-2">
            <label class="form-label small fw-bold">Pos Keuangan *</label>
            <select id="gen_pos" class="form-select">
              <option value="">-- Pilih Pos Keuangan --</option>
              ${activePosList.map(p => `<option value="${p.id_pos}" data-nom="${p.nominal_default}">${escapeHTML(p.kode_pos)} - ${escapeHTML(p.nama_pos)}</option>`).join('')}
            </select>
          </div>

          <div class="row g-2">
            <div class="col-4">
              <label class="form-label small fw-bold">Tahun Ajaran</label>
              <input id="gen_ta" class="form-control" value="${escapeHTML(tahun_ajaran_aktif)}">
            </div>
            <div class="col-4">
              <label class="form-label small fw-bold">Periode / Bulan *</label>
              <input id="gen_periode" class="form-control" placeholder="Juli 2026">
            </div>
            <div class="col-4">
              <label class="form-label small fw-bold">Nominal (Rp) *</label>
              <input type="number" id="gen_nom" class="form-control" min="1">
            </div>
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Generate Tagihan',
      confirmButtonColor: '#047857',
      didOpen: () => {
        const modeEl = document.getElementById('gen_mode');
        const boxK = document.getElementById('boxGenKelas');
        const boxS = document.getElementById('boxGenSiswa');
        const posEl = document.getElementById('gen_pos');
        const nomEl = document.getElementById('gen_nom');

        modeEl.addEventListener('change', () => {
          boxK.classList.toggle('d-none', modeEl.value !== 'KELAS');
          boxS.classList.toggle('d-none', modeEl.value !== 'INDIVIDU');
        });
        posEl.addEventListener('change', () => {
          const opt = posEl.options[posEl.selectedIndex];
          if (opt?.dataset?.nom) nomEl.value = opt.dataset.nom;
        });
      },
      preConfirm: () => ({
        target_mode: document.getElementById('gen_mode').value,
        kelas: document.getElementById('gen_kelas').value,
        id_siswa: document.getElementById('gen_siswa').value,
        id_pos: document.getElementById('gen_pos').value,
        tahun_ajaran: document.getElementById('gen_ta').value.trim(),
        periode: document.getElementById('gen_periode').value.trim(),
        nominal_tagihan: Number(document.getElementById('gen_nom').value || 0)
      })
    }).then(async res => {
      if (res.isConfirmed) {
        const save = await apiCall('generate_tagihan_batch', res.value, true);
        if (save?.success) {
          Swal.fire('Berhasil', save.message, 'success');
          renderKeuanganSIK(parentContainer);
        } else {
          Swal.fire('Gagal', save?.message || 'Error', 'error');
        }
      }
    });
  });

  document.getElementById('btnPrintTagihan').addEventListener('click', () => {
    const list = getFiltered();
    const totalSisa = list.reduce((s, x) => s + x.sisa_tagihan, 0);
    const rowsHtml = list.map((t, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td>${escapeHTML(t.nama_siswa)} (${escapeHTML(t.kelas)})</td>
        <td>${escapeHTML(t.nama_pos)} - ${escapeHTML(t.periode)}</td>
        <td style="text-align:right;">${formatRupiah(t.nominal_tagihan)}</td>
        <td style="text-align:right;">${formatRupiah(t.terbayar)}</td>
        <td style="text-align:right;">${formatRupiah(t.sisa_tagihan)}</td>
        <td style="text-align:center;">${escapeHTML(t.status)}</td>
      </tr>
    `).join('');
    const table = `
      <table class="print-table">
        <thead>
          <tr><th>No</th><th>Siswa & Kelas</th><th>Tagihan</th><th>Nominal</th><th>Terbayar</th><th>Sisa</th><th>Status</th></tr>
        </thead>
        <tbody>
          ${rowsHtml}
          <tr><td colspan="5" style="text-align:right;font-weight:bold;">TOTAL SISA TAGIHAN</td><td colspan="2" style="text-align:right;font-weight:bold;">${formatRupiah(totalSisa)}</td></tr>
        </tbody>
      </table>
    `;
    printDocumentA4('REKAPITULASI ADMINISTRASI KEUANGAN & TAGIHAN SISWA', table, 'Mengetahui,\nKepala Sekolah', 'Bendahara Sekolah');
  });
}

function openEditTagihanModal(item, parentContainer) {
  const nominalAwal = Number(item.nominal_tagihan || 0);
  const terbayar = Number(item.terbayar || 0);

  Swal.fire({
    title: 'Edit Tagihan / Keringanan Siswa',
    width: 560,
    html: `
      <div class="text-start">
        <div class="p-2 rounded bg-light border small mb-3">
          <div><strong>Siswa:</strong> ${escapeHTML(item.nama_siswa)} (${escapeHTML(item.kelas)}) — NIS: ${escapeHTML(item.nis)}</div>
          <div><strong>Pos Tagihan:</strong> ${escapeHTML(item.nama_pos)}</div>
          <div><strong>Nominal Semula:</strong> ${formatRupiah(nominalAwal)} | <strong>Sudah Terbayar:</strong> <span class="text-success fw-bold">${formatRupiah(terbayar)}</span></div>
        </div>

        <div class="row g-2 mb-2">
          <div class="col-6">
            <label class="form-label small fw-bold">Tahun Ajaran</label>
            <input id="edt_tgh_ta" class="form-control" value="${escapeHTML(item.tahun_ajaran)}">
          </div>
          <div class="col-6">
            <label class="form-label small fw-bold">Periode / Bulan *</label>
            <input id="edt_tgh_periode" class="form-control" value="${escapeHTML(item.periode)}">
          </div>
        </div>

        <div class="row g-2 mb-3">
          <div class="col-6">
            <label class="form-label small fw-bold text-primary">Potongan / Keringanan (Rp)</label>
            <input type="number" id="edt_tgh_diskon" class="form-control" min="0" max="${nominalAwal}" value="0" placeholder="0">
            <small class="text-muted" style="font-size:11px;">Isi potongan untuk menghitung otomatis</small>
          </div>
          <div class="col-6">
            <label class="form-label small fw-bold">Nominal Tagihan Akhir (Rp) *</label>
            <input type="number" id="edt_tgh_nom" class="form-control fw-bold" min="${terbayar}" value="${nominalAwal}">
            <small class="text-muted" style="font-size:11px;">Isi 0 jika bebas biaya (100%)</small>
          </div>
        </div>

        <div id="edtTghPreview" class="alert alert-success py-2 small mb-0"></div>
      </div>
    `,
    showCancelButton: true,
    confirmButtonText: 'Simpan Perubahan',
    confirmButtonColor: '#047857',
    didOpen: () => {
      const diskonEl = document.getElementById('edt_tgh_diskon');
      const nomEl = document.getElementById('edt_tgh_nom');
      const prevEl = document.getElementById('edtTghPreview');

      const updatePreview = () => {
        const nomAkhir = Math.max(0, Number(nomEl.value || 0));
        const sisaBaru = Math.max(0, nomAkhir - terbayar);
        const statusBaru = sisaBaru <= 0 ? 'Lunas' : (terbayar > 0 ? 'Cicilan' : 'Belum Lunas');
        prevEl.innerHTML = `Sisa Tagihan Baru: <strong>${formatRupiah(sisaBaru)}</strong> — Status: <strong>${statusBaru}</strong>`;
      };

      updatePreview();

      diskonEl.addEventListener('input', () => {
        const pot = Math.max(0, Number(diskonEl.value || 0));
        nomEl.value = Math.max(terbayar, nominalAwal - pot);
        updatePreview();
      });

      nomEl.addEventListener('input', () => {
        const nomAkhir = Math.max(0, Number(nomEl.value || 0));
        diskonEl.value = Math.max(0, nominalAwal - nomAkhir);
        updatePreview();
      });
    },
    preConfirm: () => {
      const nomAkhir = Number(document.getElementById('edt_tgh_nom').value);
      if (isNaN(nomAkhir) || nomAkhir < 0) {
        Swal.showValidationMessage('Nominal tagihan tidak valid.');
        return false;
      }
      if (nomAkhir < terbayar) {
        Swal.showValidationMessage(`Nominal tagihan tidak boleh kurang dari jumlah yang sudah terbayar (${formatRupiah(terbayar)}).`);
        return false;
      }
      return {
        id_tagihan: item.id_tagihan,
        tahun_ajaran: document.getElementById('edt_tgh_ta').value.trim(),
        periode: document.getElementById('edt_tgh_periode').value.trim(),
        nominal_tagihan: nomAkhir
      };
    }
  }).then(async res => {
    if (res.isConfirmed && res.value) {
      const save = await apiCall('update_tagihan', res.value, true);
      if (save?.success) {
        Swal.fire('Berhasil', save.message, 'success');
        renderKeuanganSIK(parentContainer);
      } else {
        Swal.fire('Gagal', save?.message || 'Error', 'error');
      }
    }
  });
}

// ==================== TAB 4: BUKU KAS UMUM (ARUS KAS) PER POS & PER BULAN ====================

function renderTabArusKas(el, parentContainer) {
  const { arus_kas, rekap_per_pos, pos_list } = sikState;

  const sumPosDebit = rekap_per_pos.reduce((s, x) => s + x.debit, 0);
  const sumPosKredit = rekap_per_pos.reduce((s, x) => s + x.kredit, 0);
  const sumPosSelisih = sumPosDebit - sumPosKredit;

  el.innerHTML = `
    <div class="card card-emerald mb-3">
      <div class="card-body">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div class="d-flex flex-wrap align-items-center gap-2">
            <div>
              <label class="form-label small fw-bold mb-0 d-block text-muted">Pilih Bulan:</label>
              <div class="d-flex gap-1">
                <input type="month" id="filterBulanBKU" class="form-control form-control-sm w-auto" value="${selectedMonth}">
                ${selectedMonth ? `<button class="btn btn-outline-secondary btn-sm" id="btnAllBulanBKU">Semua</button>` : ''}
              </div>
            </div>
            <div>
              <label class="form-label small fw-bold mb-0 d-block text-muted">Pilih Pos Keuangan:</label>
              <select id="filterPosBKU" class="form-select form-select-sm w-auto" style="min-width:230px;">
                <option value="">-- Semua Pos Keuangan --</option>
                ${pos_list.map(p => `<option value="${p.id_pos}" ${selectedPosBKU === p.id_pos ? 'selected' : ''}>[${escapeHTML(p.kode_pos)}] ${escapeHTML(p.nama_pos)}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="d-flex flex-wrap gap-2 align-self-end">
            <button class="btn btn-outline-success btn-sm" id="btnExportBKU"><i class="bi bi-file-earmark-excel me-1"></i>Export Excel</button>
            <button class="btn btn-outline-dark btn-sm" id="btnPrintBKU"><i class="bi bi-printer me-1"></i>Cetak Buku Kas A4</button>
          </div>
        </div>

        <h6 class="fw-bold text-success border-bottom pb-2 mb-2">
          <i class="bi bi-pie-chart-fill me-1"></i>Ringkasan Arus Kas per Pos Keuangan (${escapeHTML(formatBulanLabel(selectedMonth))})
        </h6>
        <div class="table-responsive mb-4">
          <table class="table table-sm table-bordered table-hover align-middle mb-0">
            <thead class="table-light">
              <tr>
                <th>Kode</th>
                <th>Nama Pos Keuangan</th>
                <th class="text-center">Jml Trx</th>
                <th class="text-end text-success">Debit (Masuk)</th>
                <th class="text-end text-danger">Kredit (Keluar)</th>
                <th class="text-end">Saldo / Selisih</th>
              </tr>
            </thead>
            <tbody>
              ${rekap_per_pos.length === 0 ? `<tr><td colspan="6" class="text-center text-muted py-3">Belum ada Pos Keuangan terdaftar.</td></tr>` : rekap_per_pos.map(rp => `
                <tr class="row-pos-summary ${selectedPosBKU === rp.id_pos ? 'table-warning' : ''}" data-pos="${rp.id_pos}" style="cursor:pointer;" title="Klik untuk memfilter rincian transaksi pos ini">
                  <td><code>${escapeHTML(rp.kode_pos)}</code></td>
                  <td class="fw-semibold">${escapeHTML(rp.nama_pos)}</td>
                  <td class="text-center">${rp.jumlah_trx}</td>
                  <td class="text-end text-success">${rp.debit > 0 ? formatRupiah(rp.debit) : '-'}</td>
                  <td class="text-end text-danger">${rp.kredit > 0 ? formatRupiah(rp.kredit) : '-'}</td>
                  <td class="text-end fw-bold ${rp.selisih >= 0 ? 'text-dark' : 'text-danger'}">${formatRupiah(rp.selisih)}</td>
                </tr>
              `).join('')}
            </tbody>
            ${rekap_per_pos.length > 0 ? `
              <tfoot class="table-light fw-bold">
                <tr>
                  <td colspan="3" class="text-end">TOTAL SELURUH POS</td>
                  <td class="text-end text-success">${formatRupiah(sumPosDebit)}</td>
                  <td class="text-end text-danger">${formatRupiah(sumPosKredit)}</td>
                  <td class="text-end">${formatRupiah(sumPosSelisih)}</td>
                </tr>
              </tfoot>
            ` : ''}
          </table>
          <small class="text-muted">*Klik salah satu baris Pos di atas untuk melihat rincian mutasi khususnya.</small>
        </div>

        <div class="d-flex justify-content-between align-items-center border-bottom pb-2 mb-2">
          <h6 class="fw-bold text-success mb-0" id="judulRincianBKU">Rincian Mutasi Buku Kas</h6>
          ${selectedPosBKU ? `<button class="btn btn-link btn-sm p-0 text-decoration-none" id="btnResetPosBKU">Tampilkan Semua Pos</button>` : ''}
        </div>

        <div class="table-responsive">
          <table class="table table-bordered table-hover align-middle mb-0">
            <thead class="table-light">
              <tr>
                <th>Tanggal</th>
                <th>No. Bukti</th>
                <th>Pos & Uraian Transaksi</th>
                <th class="text-end text-success">Debit (Masuk)</th>
                <th class="text-end text-danger">Kredit (Keluar)</th>
                <th class="text-end">Saldo</th>
              </tr>
            </thead>
            <tbody id="tbodyRincianBKU"></tbody>
            <tfoot class="table-success fw-bold" id="tfootRincianBKU"></tfoot>
          </table>
        </div>
      </div>
    </div>
  `;

  const getFilteredMutasi = () => {
    const filtered = arus_kas.filter(m => !selectedPosBKU || m.id_pos === selectedPosBKU);
    let runningSaldo = 0;
    return filtered.map(m => {
      runningSaldo += m.debit - m.kredit;
      return {
        ...m,
        saldo_filtered: runningSaldo
      };
    });
  };

  const getSelectedPosLabel = () => {
    if (!selectedPosBKU) return 'Semua Pos Keuangan';
    const found = pos_list.find(p => p.id_pos === selectedPosBKU);
    return found ? `[${found.kode_pos}] ${found.nama_pos}` : 'Pos Terpilih';
  };

  const renderRincianTable = () => {
    const list = getFilteredMutasi();
    const totalDebit = list.reduce((s, x) => s + x.debit, 0);
    const totalKredit = list.reduce((s, x) => s + x.kredit, 0);
    const saldoAkhir = totalDebit - totalKredit;

    document.getElementById('judulRincianBKU').textContent =
      `Rincian Mutasi: ${getSelectedPosLabel()} — ${formatBulanLabel(selectedMonth)}`;

    const tbody = document.getElementById('tbodyRincianBKU');
    const tfoot = document.getElementById('tfootRincianBKU');

    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted py-4">Tidak ada transaksi sah pada bulan dan pos keuangan ini.</td></tr>`;
      tfoot.innerHTML = '';
      return;
    }

    tbody.innerHTML = list.map(m => `
      <tr>
        <td class="text-nowrap">${escapeHTML(m.tanggal)}</td>
        <td><code>${escapeHTML(m.no_ref)}</code></td>
        <td class="small">
          <span class="badge bg-light text-dark border me-1">${escapeHTML(m.kode_pos)}</span>
          <strong>${escapeHTML(m.pos)}</strong><br>
          ${escapeHTML(m.uraian)}
        </td>
        <td class="text-end text-success text-nowrap">${m.debit > 0 ? formatRupiah(m.debit) : '-'}</td>
        <td class="text-end text-danger text-nowrap">${m.kredit > 0 ? formatRupiah(m.kredit) : '-'}</td>
        <td class="text-end fw-bold text-nowrap">${formatRupiah(m.saldo_filtered)}</td>
      </tr>
    `).join('');

    tfoot.innerHTML = `
      <tr>
        <td colspan="3" class="text-end">TOTAL MUTASI & SALDO (${escapeHTML(getSelectedPosLabel())})</td>
        <td class="text-end text-success">${formatRupiah(totalDebit)}</td>
        <td class="text-end text-danger">${formatRupiah(totalKredit)}</td>
        <td class="text-end">${formatRupiah(saldoAkhir)}</td>
      </tr>
    `;
  };

  renderRincianTable();

  document.getElementById('filterBulanBKU').addEventListener('change', e => {
    selectedMonth = e.target.value;
    renderKeuanganSIK(parentContainer);
  });

  document.getElementById('btnAllBulanBKU')?.addEventListener('click', () => {
    selectedMonth = '';
    renderKeuanganSIK(parentContainer);
  });

  document.getElementById('filterPosBKU').addEventListener('change', e => {
    selectedPosBKU = e.target.value;
    renderTabArusKas(el, parentContainer);
  });

  document.getElementById('btnResetPosBKU')?.addEventListener('click', () => {
    selectedPosBKU = '';
    renderTabArusKas(el, parentContainer);
  });

  el.querySelectorAll('.row-pos-summary').forEach(row => {
    row.addEventListener('click', () => {
      const clickedPos = row.dataset.pos;
      selectedPosBKU = selectedPosBKU === clickedPos ? '' : clickedPos;
      renderTabArusKas(el, parentContainer);
    });
  });

  document.getElementById('btnExportBKU').addEventListener('click', () => {
    const list = getFilteredMutasi();
    const wb = XLSX.utils.book_new();

    const wsRekap = XLSX.utils.json_to_sheet(rekap_per_pos.map((rp, i) => ({
      No: i + 1,
      Kode_Pos: rp.kode_pos,
      Nama_Pos: rp.nama_pos,
      Jumlah_Transaksi: rp.jumlah_trx,
      Debit_Masuk: rp.debit,
      Kredit_Keluar: rp.kredit,
      Saldo_Selisih: rp.selisih
    })));
    XLSX.utils.book_append_sheet(wb, wsRekap, 'Ringkasan_Per_Pos');

    const wsDetail = XLSX.utils.json_to_sheet(list.map((m, i) => ({
      No: i + 1,
      Tanggal: m.tanggal,
      No_Bukti: m.no_ref,
      Kode_Pos: m.kode_pos,
      Pos_Keuangan: m.pos,
      Uraian: m.uraian,
      Debit_Masuk: m.debit,
      Kredit_Keluar: m.kredit,
      Saldo: m.saldo_filtered
    })));
    XLSX.utils.book_append_sheet(wb, wsDetail, 'Rincian_Buku_Kas');

    const fileSuffix = `${selectedMonth || 'Semua_Periode'}_${selectedPosBKU ? getSelectedPosLabel().replace(/[^a-zA-Z0-9]/g, '_') : 'Semua_Pos'}`;
    XLSX.writeFile(wb, `Buku_Kas_SMK_Syahida_${fileSuffix}.xlsx`);
  });

  document.getElementById('btnPrintBKU').addEventListener('click', () => {
    const list = getFilteredMutasi();
    const totalDebit = list.reduce((s, x) => s + x.debit, 0);
    const totalKredit = list.reduce((s, x) => s + x.kredit, 0);
    const saldoAkhir = totalDebit - totalKredit;

    const rekapSection = !selectedPosBKU ? `
      <h5 style="margin:8px 0 6px 0;font-size:11pt;">A. Ringkasan Arus Kas per Pos Keuangan</h5>
      <table class="print-table" style="margin-bottom:16px;">
        <thead>
          <tr><th>No</th><th>Kode</th><th>Nama Pos Keuangan</th><th>Debit (Masuk)</th><th>Kredit (Keluar)</th><th>Saldo / Selisih</th></tr>
        </thead>
        <tbody>
          ${rekap_per_pos.map((rp, i) => `
            <tr>
              <td style="text-align:center;">${i + 1}</td>
              <td style="text-align:center;">${escapeHTML(rp.kode_pos)}</td>
              <td>${escapeHTML(rp.nama_pos)}</td>
              <td style="text-align:right;">${rp.debit > 0 ? formatRupiah(rp.debit) : '-'}</td>
              <td style="text-align:right;">${rp.kredit > 0 ? formatRupiah(rp.kredit) : '-'}</td>
              <td style="text-align:right;">${formatRupiah(rp.selisih)}</td>
            </tr>
          `).join('')}
          <tr>
            <td colspan="3" style="text-align:right;font-weight:bold;">TOTAL SELURUH POS</td>
            <td style="text-align:right;font-weight:bold;">${formatRupiah(sumPosDebit)}</td>
            <td style="text-align:right;font-weight:bold;">${formatRupiah(sumPosKredit)}</td>
            <td style="text-align:right;font-weight:bold;">${formatRupiah(sumPosSelisih)}</td>
          </tr>
        </tbody>
      </table>
      <h5 style="margin:8px 0 6px 0;font-size:11pt;">B. Rincian Transaksi Buku Kas Umum</h5>
    ` : '';

    const rowsHtml = list.map((m, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td>${escapeHTML(m.tanggal)}</td>
        <td>${escapeHTML(m.no_ref)}</td>
        <td><strong>[${escapeHTML(m.kode_pos)}] ${escapeHTML(m.pos)}</strong> - ${escapeHTML(m.uraian)}</td>
        <td style="text-align:right;">${m.debit > 0 ? formatRupiah(m.debit) : '-'}</td>
        <td style="text-align:right;">${m.kredit > 0 ? formatRupiah(m.kredit) : '-'}</td>
        <td style="text-align:right;">${formatRupiah(m.saldo_filtered)}</td>
      </tr>
    `).join('');

    const table = `
      <p style="margin-bottom:8px;">
        <strong>Periode Bulan:</strong> ${escapeHTML(formatBulanLabel(selectedMonth))} |
        <strong>Pos Keuangan:</strong> ${escapeHTML(getSelectedPosLabel())}
      </p>
      ${rekapSection}
      <table class="print-table">
        <thead>
          <tr><th>No</th><th>Tanggal</th><th>No. Bukti</th><th>Pos & Uraian</th><th>Debit</th><th>Kredit</th><th>Saldo</th></tr>
        </thead>
        <tbody>
          ${rowsHtml}
          <tr>
            <td colspan="4" style="text-align:right;font-weight:bold;">TOTAL & SALDO AKHIR</td>
            <td style="text-align:right;font-weight:bold;">${formatRupiah(totalDebit)}</td>
            <td style="text-align:right;font-weight:bold;">${formatRupiah(totalKredit)}</td>
            <td style="text-align:right;font-weight:bold;">${formatRupiah(saldoAkhir)}</td>
          </tr>
        </tbody>
      </table>
    `;
    printDocumentA4('BUKU KAS UMUM (LAPORAN ARUS KAS)', table, 'Mengetahui,\nKepala Sekolah', 'Bendahara Sekolah');
  });
}

// ==================== TAB 5: POS KEUANGAN ====================

function renderTabPosKeuangan(el, parentContainer) {
  const { pos_list, akses } = sikState;

  el.innerHTML = `
    <div class="card card-emerald">
      <div class="card-body">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <span class="small text-muted">Master Kode & Pos Keuangan Sekolah (dapat digunakan untuk pemasukan maupun pengeluaran)</span>
          ${akses.can_create ? `<button class="btn btn-emerald btn-sm" id="btnAddPos"><i class="bi bi-plus-lg me-1"></i>Tambah Pos Keuangan</button>` : ''}
        </div>
        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead class="table-light">
              <tr>
                <th>Kode Pos</th>
                <th>Nama Pos Keuangan</th>
                <th class="text-end">Nominal Default</th>
                <th>Status</th>
                <th class="text-end">Aksi</th>
              </tr>
            </thead>
            <tbody>
              ${pos_list.length === 0 ? `<tr><td colspan="5" class="text-center text-muted py-4">Belum ada Pos Keuangan.</td></tr>` : pos_list.map(p => `
                <tr>
                  <td><code>${escapeHTML(p.kode_pos)}</code></td>
                  <td class="fw-semibold">${escapeHTML(p.nama_pos)}<div class="small text-muted fw-normal">${escapeHTML(p.keterangan)}</div></td>
                  <td class="text-end">${formatRupiah(p.nominal_default)}</td>
                  <td><span class="badge ${p.status_aktif === 'AKTIF' ? 'bg-success' : 'bg-secondary'}">${escapeHTML(p.status_aktif)}</span></td>
                  <td class="text-end text-nowrap">
                    ${akses.can_edit ? `<button class="btn btn-sm btn-outline-success me-1 btn-edit-pos" data-id="${p.id_pos}"><i class="bi bi-pencil"></i></button>` : ''}
                    ${akses.can_delete ? `<button class="btn btn-sm btn-outline-danger btn-del-pos" data-id="${p.id_pos}"><i class="bi bi-trash"></i></button>` : ''}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const openPosModal = (editItem = null) => {
    Swal.fire({
      title: editItem ? 'Edit Pos Keuangan' : 'Tambah Pos Keuangan',
      html: `
        <div class="text-start">
          <div class="row g-2 mb-2">
            <div class="col-5">
              <label class="form-label small fw-bold">Kode Pos *</label>
              <input id="pos_kode" class="form-control" placeholder="SPP / BOS / OSIS" value="${escapeHTML(editItem?.kode_pos || '')}">
            </div>
            <div class="col-7">
              <label class="form-label small fw-bold">Status</label>
              <select id="pos_status" class="form-select">
                <option value="AKTIF" ${editItem?.status_aktif !== 'NONAKTIF' ? 'selected' : ''}>AKTIF</option>
                <option value="NONAKTIF" ${editItem?.status_aktif === 'NONAKTIF' ? 'selected' : ''}>NONAKTIF</option>
              </select>
            </div>
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">Nama Pos Keuangan *</label>
            <input id="pos_nama" class="form-control" placeholder="Contoh: Dana BOS / SPP Bulanan / Kegiatan OSIS" value="${escapeHTML(editItem?.nama_pos || '')}">
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">Nominal Default (Rp)</label>
            <input type="number" id="pos_nom" class="form-control" min="0" value="${escapeHTML(editItem?.nominal_default || '0')}">
          </div>
          <div>
            <label class="form-label small fw-bold">Keterangan</label>
            <input id="pos_ket" class="form-control" value="${escapeHTML(editItem?.keterangan || '')}">
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Simpan',
      confirmButtonColor: '#047857',
      preConfirm: () => ({
        id_pos: editItem?.id_pos || '',
        kode_pos: document.getElementById('pos_kode').value.trim(),
        nama_pos: document.getElementById('pos_nama').value.trim(),
        nominal_default: Number(document.getElementById('pos_nom').value || 0),
        status_aktif: document.getElementById('pos_status').value,
        keterangan: document.getElementById('pos_ket').value.trim() || '-'
      })
    }).then(async res => {
      if (res.isConfirmed) {
        const save = await apiCall('save_pos_keuangan', res.value, true);
        if (save?.success) {
          Swal.fire('Berhasil', save.message, 'success');
          renderKeuanganSIK(parentContainer);
        } else {
          Swal.fire('Gagal', save?.message || 'Error', 'error');
        }
      }
    });
  };

  document.getElementById('btnAddPos')?.addEventListener('click', () => openPosModal(null));
  el.querySelectorAll('.btn-edit-pos').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = pos_list.find(x => x.id_pos === btn.dataset.id);
      openPosModal(item);
    });
  });
  el.querySelectorAll('.btn-del-pos').forEach(btn => {
    btn.addEventListener('click', async () => {
      const conf = await Swal.fire({
        title: 'Hapus Pos Keuangan?',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#dc2626',
        confirmButtonText: 'Hapus'
      });
      if (conf.isConfirmed) {
        const r = await apiCall('delete_pos_keuangan', { id_pos: btn.dataset.id }, true);
        if (r?.success) {
          Swal.fire('Terhapus', r.message, 'success');
          renderKeuanganSIK(parentContainer);
        }
      }
    });
  });
}
