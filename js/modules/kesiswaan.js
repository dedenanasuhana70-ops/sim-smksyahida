import { apiCall } from '../api.js';
import { hasPermission } from '../auth.js';
import { escapeHTML, printDocumentA4 } from '../utils.js';

let kesiswaanState = {
  today_date: '',
  poin_list: [],
  rekap_poin: [],
  bk_list: [],
  siswa_list: [],
  kelas_list: []
};

let activeTab = 'poin';
let selectedKelas = '';

export async function renderKesiswaanBK(container) {
  if (!hasPermission('kesiswaan', 'view')) {
    container.innerHTML = `<div class="alert alert-danger">Anda tidak memiliki akses ke menu Kesiswaan & BK.</div>`;
    return;
  }

  container.innerHTML = `<div class="text-center py-5"><div class="spinner-border text-success"></div><div class="mt-2 small text-muted">Memuat Data Kesiswaan & BK...</div></div>`;
  const res = await apiCall('get_kesiswaan_data', { kelas: selectedKelas });
  if (!res || !res.success) {
    container.innerHTML = `<div class="alert alert-danger">${escapeHTML(res?.message || 'Gagal memuat data kesiswaan.')}</div>`;
    return;
  }

  kesiswaanState = res.data;

  container.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
      <div>
        <h4 class="fw-bold text-success mb-0"><i class="bi bi-award-fill me-2"></i>Kesiswaan & Bimbingan Konseling (BK)</h4>
        <small class="text-muted">Poin Pelanggaran & Prestasi Peserta Didik, Rekap Pembinaan & Layanan Konseling BK</small>
      </div>
      <select id="filterKelasKesiswaan" class="form-select form-select-sm w-auto">
        <option value="">Semua Kelas</option>
        ${kesiswaanState.kelas_list.map(k => `<option value="${escapeHTML(k)}" ${selectedKelas === k ? 'selected' : ''}>${escapeHTML(k)}</option>`).join('')}
      </select>
    </div>

    <ul class="nav nav-pills mb-3 gap-1" id="kesiswaanTabs">
      <li class="nav-item">
        <button class="nav-link ${activeTab === 'poin' ? 'active bg-success' : 'text-success bg-white border'}" data-tab="poin">
          <i class="bi bi-list-stars me-1"></i>Catatan Poin (${kesiswaanState.poin_list.length})
        </button>
      </li>
      <li class="nav-item">
        <button class="nav-link ${activeTab === 'rekap' ? 'active bg-success' : 'text-success bg-white border'}" data-tab="rekap">
          <i class="bi bi-bar-chart-steps me-1"></i>Rekap Poin Siswa (${kesiswaanState.rekap_poin.length})
        </button>
      </li>
      <li class="nav-item">
        <button class="nav-link ${activeTab === 'bk' ? 'active bg-success' : 'text-success bg-white border'}" data-tab="bk">
          <i class="bi bi-chat-heart me-1"></i>Layanan BK (${kesiswaanState.bk_list.length})
        </button>
      </li>
    </ul>

    <div id="kesiswaanTabBody"></div>
  `;

  document.getElementById('filterKelasKesiswaan').addEventListener('change', e => {
    selectedKelas = e.target.value;
    renderKesiswaanBK(container);
  });

  container.querySelectorAll('#kesiswaanTabs button').forEach(btn => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab;
      renderKesiswaanBK(container);
    });
  });

  const bodyEl = document.getElementById('kesiswaanTabBody');
  if (activeTab === 'poin') renderTabPoinSiswa(bodyEl, container);
  else if (activeTab === 'rekap') renderTabRekapPoin(bodyEl);
  else if (activeTab === 'bk') renderTabLayananBK(bodyEl, container);
}

// ==================== TAB 1: CATATAN POIN PELANGGARAN & PRESTASI ====================

function renderTabPoinSiswa(el, parentContainer) {
  const { poin_list, siswa_list, today_date } = kesiswaanState;
  const canCreate = hasPermission('kesiswaan', 'create');
  const canEdit = hasPermission('kesiswaan', 'edit');
  const canDelete = hasPermission('kesiswaan', 'delete');

  el.innerHTML = `
    <div class="card card-emerald">
      <div class="card-body">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div class="d-flex flex-wrap gap-2">
            <input type="text" id="searchPoinSiswa" class="form-control form-control-sm w-auto" style="min-width:220px;" placeholder="Cari nama siswa atau jenis catatan...">
            <select id="filterKategoriPoin" class="form-select form-select-sm w-auto">
              <option value="">Semua Kategori</option>
              <option value="PELANGGARAN">PELANGGARAN</option>
              <option value="PRESTASI">PRESTASI</option>
            </select>
          </div>
          <div class="d-flex flex-wrap gap-2">
            ${canCreate ? `<button class="btn btn-emerald btn-sm" id="btnAddPoin"><i class="bi bi-plus-circle me-1"></i>Catat Poin Siswa</button>` : ''}
            <button class="btn btn-outline-success btn-sm" id="btnExportPoin"><i class="bi bi-file-earmark-excel me-1"></i>Export Excel</button>
            <button class="btn btn-outline-dark btn-sm" id="btnPrintPoin"><i class="bi bi-printer me-1"></i>Cetak A4</button>
          </div>
        </div>

        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead class="table-light">
              <tr>
                <th>Tanggal</th>
                <th>Siswa & Kelas</th>
                <th>Kategori</th>
                <th>Uraian Pelanggaran / Prestasi</th>
                <th class="text-center">Poin</th>
                <th>Tindak Lanjut</th>
                <th class="text-end">Aksi</th>
              </tr>
            </thead>
            <tbody id="tbodyPoinSiswa"></tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const getFiltered = () => {
    const q = (document.getElementById('searchPoinSiswa')?.value || '').toLowerCase();
    const kat = document.getElementById('filterKategoriPoin')?.value || '';
    return poin_list.filter(p => {
      if (kat && p.kategori !== kat) return false;
      return String(p.nama_siswa).toLowerCase().includes(q) || String(p.jenis_item).toLowerCase().includes(q);
    });
  };

  const renderTable = () => {
    const list = getFiltered();
    const tbody = document.getElementById('tbodyPoinSiswa');
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted py-4">Belum ada catatan poin siswa.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map(p => `
      <tr>
        <td class="text-nowrap">${escapeHTML(p.tanggal)}</td>
        <td>
          <div class="fw-semibold">${escapeHTML(p.nama_siswa)}</div>
          <small class="text-muted">${escapeHTML(p.kelas)} | NIS: ${escapeHTML(p.nis)}</small>
        </td>
        <td>
          <span class="badge ${p.kategori === 'PRESTASI' ? 'bg-success' : 'bg-danger'}">${escapeHTML(p.kategori)}</span>
        </td>
        <td class="small">
          <div class="fw-semibold">${escapeHTML(p.jenis_item)}</div>
          <div class="text-muted">${escapeHTML(p.deskripsi)}</div>
        </td>
        <td class="text-center fw-bold ${p.kategori === 'PRESTASI' ? 'text-success' : 'text-danger'}">
          ${p.kategori === 'PRESTASI' ? '+' : '-'}${p.poin}
        </td>
        <td class="small">
          ${escapeHTML(p.tindak_lanjut)}
          <div class="text-muted" style="font-size:11px;">Pelapor: ${escapeHTML(p.pelapor)}</div>
        </td>
        <td class="text-end text-nowrap">
          ${canEdit ? `<button class="btn btn-sm btn-outline-success me-1 btn-edit-poin" data-id="${p.id_catatan}"><i class="bi bi-pencil"></i></button>` : ''}
          ${canDelete ? `<button class="btn btn-sm btn-outline-danger btn-del-poin" data-id="${p.id_catatan}"><i class="bi bi-trash"></i></button>` : ''}
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('.btn-edit-poin').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = poin_list.find(x => x.id_catatan === btn.dataset.id);
        openPoinModal(item);
      });
    });

    tbody.querySelectorAll('.btn-del-poin').forEach(btn => {
      btn.addEventListener('click', async () => {
        const conf = await Swal.fire({
          title: 'Hapus Catatan Poin?',
          icon: 'warning',
          showCancelButton: true,
          confirmButtonColor: '#dc2626',
          confirmButtonText: 'Hapus'
        });
        if (conf.isConfirmed) {
          const r = await apiCall('delete_poin_siswa', { id_catatan: btn.dataset.id }, true);
          if (r?.success) {
            Swal.fire('Terhapus', r.message, 'success');
            renderKesiswaanBK(parentContainer);
          }
        }
      });
    });
  };

  const openPoinModal = (editItem = null) => {
    Swal.fire({
      title: editItem ? 'Edit Catatan Poin Siswa' : 'Catat Poin Pelanggaran / Prestasi',
      width: 620,
      html: `
        <div class="text-start">
          <div class="row g-2 mb-2">
            <div class="col-6">
              <label class="form-label small fw-bold">Tanggal *</label>
              <input type="date" id="pn_tgl" class="form-control" value="${escapeHTML(editItem?.tanggal || today_date)}">
            </div>
            <div class="col-6">
              <label class="form-label small fw-bold">Kategori *</label>
              <select id="pn_kat" class="form-select">
                <option value="PELANGGARAN" ${editItem?.kategori !== 'PRESTASI' ? 'selected' : ''}>PELANGGARAN</option>
                <option value="PRESTASI" ${editItem?.kategori === 'PRESTASI' ? 'selected' : ''}>PRESTASI</option>
              </select>
            </div>
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">Pilih Siswa *</label>
            <select id="pn_siswa" class="form-select">
              <option value="">-- Pilih Siswa --</option>
              ${siswa_list.map(s => `<option value="${s.id_siswa}" data-nis="${escapeHTML(s.nis)}" data-nama="${escapeHTML(s.nama_lengkap)}" data-kelas="${escapeHTML(s.kelas)}" ${editItem?.id_siswa === s.id_siswa ? 'selected' : ''}>${escapeHTML(s.kelas)} - ${escapeHTML(s.nama_lengkap)} (${escapeHTML(s.nis)})</option>`).join('')}
            </select>
          </div>
          <div class="row g-2 mb-2">
            <div class="col-8">
              <label class="form-label small fw-bold">Jenis Pelanggaran / Prestasi *</label>
              <input type="text" id="pn_jenis" class="form-control" placeholder="Contoh: Terlambat >15 menit / Juara 1 LKS" value="${escapeHTML(editItem?.jenis_item || '')}">
            </div>
            <div class="col-4">
              <label class="form-label small fw-bold">Bobot Poin *</label>
              <input type="number" id="pn_poin" class="form-control" min="1" value="${escapeHTML(editItem?.poin || '10')}">
            </div>
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">Deskripsi / Kronologi</label>
            <textarea id="pn_desc" class="form-control" rows="2" placeholder="Detail kejadian atau keterangan sertifikat">${escapeHTML(editItem?.deskripsi || '')}</textarea>
          </div>
          <div>
            <label class="form-label small fw-bold">Tindak Lanjut / Pembinaan</label>
            <input type="text" id="pn_tindak" class="form-control" placeholder="Contoh: Teguran lisan & surat pernyataan" value="${escapeHTML(editItem?.tindak_lanjut || '')}">
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Simpan',
      confirmButtonColor: '#047857',
      preConfirm: () => {
        const sel = document.getElementById('pn_siswa');
        const opt = sel.options[sel.selectedIndex];
        if (!sel.value) {
          Swal.showValidationMessage('Pilih siswa terlebih dahulu.');
          return false;
        }
        return {
          id_catatan: editItem?.id_catatan || '',
          tanggal: document.getElementById('pn_tgl').value,
          kategori: document.getElementById('pn_kat').value,
          id_siswa: sel.value,
          nis: opt?.dataset?.nis || '-',
          nama_siswa: opt?.dataset?.nama || '',
          kelas: opt?.dataset?.kelas || '-',
          jenis_item: document.getElementById('pn_jenis').value.trim(),
          poin: Number(document.getElementById('pn_poin').value || 0),
          deskripsi: document.getElementById('pn_desc').value.trim() || '-',
          tindak_lanjut: document.getElementById('pn_tindak').value.trim() || '-'
        };
      }
    }).then(async res => {
      if (res.isConfirmed) {
        const save = await apiCall('save_poin_siswa', res.value, true);
        if (save?.success) {
          Swal.fire('Tersimpan', save.message, 'success');
          renderKesiswaanBK(parentContainer);
        } else {
          Swal.fire('Gagal', save?.message || 'Error', 'error');
        }
      }
    });
  };

  renderTable();
  document.getElementById('searchPoinSiswa').addEventListener('input', renderTable);
  document.getElementById('filterKategoriPoin').addEventListener('change', renderTable);
  document.getElementById('btnAddPoin')?.addEventListener('click', () => openPoinModal(null));

  document.getElementById('btnExportPoin').addEventListener('click', () => {
    const data = getFiltered().map((p, i) => ({
      No: i + 1,
      Tanggal: p.tanggal,
      NIS: p.nis,
      Nama_Siswa: p.nama_siswa,
      Kelas: p.kelas,
      Kategori: p.kategori,
      Jenis: p.jenis_item,
      Poin: p.poin,
      Deskripsi: p.deskripsi,
      Tindak_Lanjut: p.tindak_lanjut,
      Pelapor: p.pelapor
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Catatan_Poin');
    XLSX.writeFile(wb, 'Catatan_Poin_Siswa_SMK_Syahida.xlsx');
  });

  document.getElementById('btnPrintPoin').addEventListener('click', () => {
    const list = getFiltered();
    const rowsHtml = list.map((p, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td>${escapeHTML(p.tanggal)}</td>
        <td>${escapeHTML(p.nama_siswa)}<br><small>${escapeHTML(p.kelas)}</small></td>
        <td style="text-align:center;">${escapeHTML(p.kategori)}</td>
        <td>${escapeHTML(p.jenis_item)}</td>
        <td style="text-align:center;">${p.poin}</td>
        <td>${escapeHTML(p.tindak_lanjut)}</td>
      </tr>
    `).join('');
    const table = `
      <table class="print-table">
        <thead>
          <tr><th>No</th><th>Tanggal</th><th>Nama Siswa & Kelas</th><th>Kategori</th><th>Uraian</th><th>Poin</th><th>Tindak Lanjut</th></tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
    printDocumentA4('LAPORAN CATATAN POIN PELANGGARAN & PRESTASI SISWA', table, 'Mengetahui,\nKepala Sekolah', 'Waka Kesiswaan / Guru BK');
  });
}

// ==================== TAB 2: REKAP POIN PER SISWA ====================

function renderTabRekapPoin(el) {
  const { rekap_poin } = kesiswaanState;

  const getPredikatPembinaan = poinPel => {
    if (poinPel >= 75) return { label: 'SP 3 / Panggilan Ortu Khusus', badge: 'bg-danger' };
    if (poinPel >= 50) return { label: 'SP 2 / Konseling Intensif', badge: 'bg-warning text-dark' };
    if (poinPel >= 25) return { label: 'SP 1 / Pembinaan Wali Kelas', badge: 'bg-info text-dark' };
    return { label: 'Kondusif', badge: 'bg-success' };
  };

  el.innerHTML = `
    <div class="card card-emerald">
      <div class="card-body">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <span class="small text-muted">Diurutkan berdasarkan akumulasi poin pelanggaran tertinggi</span>
          <button class="btn btn-outline-dark btn-sm" id="btnPrintRekapPoin"><i class="bi bi-printer me-1"></i>Cetak Rekap A4</button>
        </div>
        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead class="table-light">
              <tr>
                <th>No</th>
                <th>NIS</th>
                <th>Nama Siswa</th>
                <th>Kelas</th>
                <th class="text-center">Jml Kasus</th>
                <th class="text-center text-danger">Poin Pelanggaran</th>
                <th class="text-center text-success">Poin Prestasi</th>
                <th>Status Pembinaan</th>
              </tr>
            </thead>
            <tbody>
              ${rekap_poin.length === 0 ? `<tr><td colspan="8" class="text-center text-muted py-4">Belum ada data akumulasi poin.</td></tr>` : rekap_poin.map((r, i) => {
                const st = getPredikatPembinaan(r.poin_pelanggaran);
                return `
                  <tr>
                    <td>${i + 1}</td>
                    <td><code>${escapeHTML(r.nis)}</code></td>
                    <td class="fw-semibold">${escapeHTML(r.nama_siswa)}</td>
                    <td>${escapeHTML(r.kelas)}</td>
                    <td class="text-center">${r.jumlah_kasus}</td>
                    <td class="text-center fw-bold text-danger">${r.poin_pelanggaran}</td>
                    <td class="text-center fw-bold text-success">+${r.poin_prestasi}</td>
                    <td><span class="badge ${st.badge}">${st.label}</span></td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  document.getElementById('btnPrintRekapPoin').addEventListener('click', () => {
    const rowsHtml = rekap_poin.map((r, i) => {
      const st = getPredikatPembinaan(r.poin_pelanggaran);
      return `
        <tr>
          <td style="text-align:center;">${i + 1}</td>
          <td>${escapeHTML(r.nis)}</td>
          <td>${escapeHTML(r.nama_siswa)}</td>
          <td>${escapeHTML(r.kelas)}</td>
          <td style="text-align:center;">${r.poin_pelanggaran}</td>
          <td style="text-align:center;">${r.poin_prestasi}</td>
          <td>${st.label}</td>
        </tr>
      `;
    }).join('');
    const table = `
      <table class="print-table">
        <thead>
          <tr><th>No</th><th>NIS</th><th>Nama Siswa</th><th>Kelas</th><th>Poin Pelanggaran</th><th>Poin Prestasi</th><th>Status Pembinaan</th></tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
    printDocumentA4('REKAPITULASI AKUMULASI POIN PESERTA DIDIK', table, 'Mengetahui,\nKepala Sekolah', 'Waka Kesiswaan / Guru BK');
  });
}

// ==================== TAB 3: LAYANAN KONSELING BK ====================

function renderTabLayananBK(el, parentContainer) {
  const { bk_list, siswa_list, today_date } = kesiswaanState;
  const canCreate = hasPermission('kesiswaan', 'create');
  const canEdit = hasPermission('kesiswaan', 'edit');
  const canDelete = hasPermission('kesiswaan', 'delete');

  el.innerHTML = `
    <div class="card card-emerald">
      <div class="card-body">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <h6 class="fw-bold text-success mb-0">Catatan Layanan Bimbingan & Konseling</h6>
          <div class="d-flex gap-2">
            ${canCreate ? `<button class="btn btn-emerald btn-sm" id="btnAddBK"><i class="bi bi-plus-circle me-1"></i>Catat Layanan BK</button>` : ''}
            <button class="btn btn-outline-dark btn-sm" id="btnPrintBK"><i class="bi bi-printer me-1"></i>Cetak Laporan BK</button>
          </div>
        </div>

        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead class="table-light">
              <tr>
                <th>Tanggal</th>
                <th>Siswa & Kelas</th>
                <th>Jenis Layanan</th>
                <th>Permasalahan & Hasil Konseling</th>
                <th>Status</th>
                <th class="text-end">Aksi</th>
              </tr>
            </thead>
            <tbody>
              ${bk_list.length === 0 ? `<tr><td colspan="6" class="text-center text-muted py-4">Belum ada catatan layanan konseling BK.</td></tr>` : bk_list.map(b => `
                <tr>
                  <td class="text-nowrap">${escapeHTML(b.tanggal)}</td>
                  <td>
                    <div class="fw-semibold">${escapeHTML(b.nama_siswa)}</div>
                    <small class="text-muted">${escapeHTML(b.kelas)}</small>
                  </td>
                  <td><span class="badge badge-role">${escapeHTML(b.jenis_layanan)}</span></td>
                  <td class="small">
                    <div><strong>Masalah:</strong> ${escapeHTML(b.permasalahan)}</div>
                    <div class="text-muted"><strong>Hasil:</strong> ${escapeHTML(b.hasil_konseling || '-')}</div>
                    <div class="text-primary"><strong>Rekomendasi:</strong> ${escapeHTML(b.rekomendasi)}</div>
                  </td>
                  <td>
                    <span class="badge ${b.status_kasus === 'Selesai / Tuntas' ? 'bg-success' : 'bg-warning text-dark'}">${escapeHTML(b.status_kasus)}</span>
                    <div class="text-muted" style="font-size:11px;">Konselor: ${escapeHTML(b.konselor)}</div>
                  </td>
                  <td class="text-end text-nowrap">
                    ${canEdit ? `<button class="btn btn-sm btn-outline-success me-1 btn-edit-bk" data-id="${b.id_bk}"><i class="bi bi-pencil"></i></button>` : ''}
                    ${canDelete ? `<button class="btn btn-sm btn-outline-danger btn-del-bk" data-id="${b.id_bk}"><i class="bi bi-trash"></i></button>` : ''}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const openBKModal = (editItem = null) => {
    Swal.fire({
      title: editItem ? 'Edit Catatan Layanan BK' : 'Catat Layanan Bimbingan Konseling',
      width: 650,
      html: `
        <div class="text-start">
          <div class="row g-2 mb-2">
            <div class="col-5">
              <label class="form-label small fw-bold">Tanggal *</label>
              <input type="date" id="bk_tgl" class="form-control" value="${escapeHTML(editItem?.tanggal || today_date)}">
            </div>
            <div class="col-7">
              <label class="form-label small fw-bold">Jenis Layanan *</label>
              <select id="bk_jenis" class="form-select">
                ${['Konseling Individu', 'Konseling Kelompok', 'Home Visit', 'Panggilan Orang Tua', 'Mediasi / Bimbingan Karir'].map(j => `<option value="${j}" ${editItem?.jenis_layanan === j ? 'selected' : ''}>${j}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">Pilih Siswa *</label>
            <select id="bk_siswa" class="form-select">
              <option value="">-- Pilih Siswa --</option>
              ${siswa_list.map(s => `<option value="${s.id_siswa}" data-nama="${escapeHTML(s.nama_lengkap)}" data-kelas="${escapeHTML(s.kelas)}" ${editItem?.id_siswa === s.id_siswa ? 'selected' : ''}>${escapeHTML(s.kelas)} - ${escapeHTML(s.nama_lengkap)}</option>`).join('')}
            </select>
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">Uraian Permasalahan *</label>
            <textarea id="bk_masalah" class="form-control" rows="2">${escapeHTML(editItem?.permasalahan || '')}</textarea>
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">Hasil Konseling / Kesepakatan</label>
            <textarea id="bk_hasil" class="form-control" rows="2">${escapeHTML(editItem?.hasil_konseling || '')}</textarea>
          </div>
          <div class="row g-2">
            <div class="col-7">
              <label class="form-label small fw-bold">Rekomendasi / Tindak Lanjut</label>
              <input type="text" id="bk_rekom" class="form-control" value="${escapeHTML(editItem?.rekomendasi || '')}">
            </div>
            <div class="col-5">
              <label class="form-label small fw-bold">Status Kasus</label>
              <select id="bk_status" class="form-select">
                <option value="Dalam Pantauan" ${editItem?.status_kasus !== 'Selesai / Tuntas' ? 'selected' : ''}>Dalam Pantauan</option>
                <option value="Selesai / Tuntas" ${editItem?.status_kasus === 'Selesai / Tuntas' ? 'selected' : ''}>Selesai / Tuntas</option>
              </select>
            </div>
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Simpan',
      confirmButtonColor: '#047857',
      preConfirm: () => {
        const sel = document.getElementById('bk_siswa');
        const opt = sel.options[sel.selectedIndex];
        if (!sel.value) {
          Swal.showValidationMessage('Pilih siswa terlebih dahulu.');
          return false;
        }
        return {
          id_bk: editItem?.id_bk || '',
          tanggal: document.getElementById('bk_tgl').value,
          jenis_layanan: document.getElementById('bk_jenis').value,
          id_siswa: sel.value,
          nama_siswa: opt?.dataset?.nama || '',
          kelas: opt?.dataset?.kelas || '-',
          permasalahan: document.getElementById('bk_masalah').value.trim(),
          hasil_konseling: document.getElementById('bk_hasil').value.trim() || '-',
          rekomendasi: document.getElementById('bk_rekom').value.trim() || '-',
          status_kasus: document.getElementById('bk_status').value
        };
      }
    }).then(async res => {
      if (res.isConfirmed) {
        const save = await apiCall('save_layanan_bk', res.value, true);
        if (save?.success) {
          Swal.fire('Tersimpan', save.message, 'success');
          renderKesiswaanBK(parentContainer);
        } else {
          Swal.fire('Gagal', save?.message || 'Error', 'error');
        }
      }
    });
  };

  document.getElementById('btnAddBK')?.addEventListener('click', () => openBKModal(null));

  el.querySelectorAll('.btn-edit-bk').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = bk_list.find(x => x.id_bk === btn.dataset.id);
      openBKModal(item);
    });
  });

  el.querySelectorAll('.btn-del-bk').forEach(btn => {
    btn.addEventListener('click', async () => {
      const conf = await Swal.fire({
        title: 'Hapus Catatan BK?',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#dc2626',
        confirmButtonText: 'Hapus'
      });
      if (conf.isConfirmed) {
        const r = await apiCall('delete_layanan_bk', { id_bk: btn.dataset.id }, true);
        if (r?.success) {
          Swal.fire('Terhapus', r.message, 'success');
          renderKesiswaanBK(parentContainer);
        }
      }
    });
  });

  document.getElementById('btnPrintBK').addEventListener('click', () => {
    const rowsHtml = bk_list.map((b, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td>${escapeHTML(b.tanggal)}</td>
        <td>${escapeHTML(b.nama_siswa)}<br><small>${escapeHTML(b.kelas)}</small></td>
        <td>${escapeHTML(b.jenis_layanan)}</td>
        <td>${escapeHTML(b.permasalahan)}<br><em>Hasil: ${escapeHTML(b.hasil_konseling)}</em></td>
        <td>${escapeHTML(b.status_kasus)}</td>
      </tr>
    `).join('');
    const table = `
      <table class="print-table">
        <thead>
          <tr><th>No</th><th>Tanggal</th><th>Nama Siswa & Kelas</th><th>Jenis Layanan</th><th>Permasalahan & Hasil</th><th>Status</th></tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
    printDocumentA4('LAPORAN PELAKSANAAN LAYANAN BIMBINGAN DAN KONSELING (BK)', table, 'Mengetahui,\nKepala Sekolah', 'Koordinator Guru BK');
  });
}
