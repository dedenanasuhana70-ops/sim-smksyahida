import { apiCall } from '../api.js';
import { hasPermission } from '../auth.js';
import { escapeHTML, printDocumentA4 } from '../utils.js';

let piketState = {
  today_date: '',
  now_time: '',
  laporan_list: [],
  gatepass_list: [],
  siswa_list: [],
  gtk_list: []
};

let activeTab = 'laporan';
let selectedMonth = new Date().toISOString().slice(0, 7);

export async function renderPetugasPiket(container) {
  if (!hasPermission('piket', 'view')) {
    container.innerHTML = `<div class="alert alert-danger">Anda tidak memiliki akses ke menu Petugas Piket.</div>`;
    return;
  }

  container.innerHTML = `<div class="text-center py-5"><div class="spinner-border text-success"></div><div class="mt-2 small text-muted">Memuat Data Piket Sekolah...</div></div>`;
  const res = await apiCall('get_piket_data', { bulan: selectedMonth });
  if (!res || !res.success) {
    container.innerHTML = `<div class="alert alert-danger">${escapeHTML(res?.message || 'Gagal memuat data piket.')}</div>`;
    return;
  }

  piketState = res.data;
  const belumKembaliCount = piketState.gatepass_list.filter(g => g.status_kembali === 'Belum Kembali').length;

  container.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
      <div>
        <h4 class="fw-bold text-success mb-0"><i class="bi bi-clipboard-check-fill me-2"></i>Petugas Piket Sekolah</h4>
        <small class="text-muted">Laporan KBM Harian Piket & Gate-Pass (Izin Keluar/Masuk & Keterlambatan)</small>
      </div>
    </div>

    <ul class="nav nav-pills mb-3 gap-1" id="piketTabs">
      <li class="nav-item">
        <button class="nav-link ${activeTab === 'laporan' ? 'active bg-success' : 'text-success bg-white border'}" data-tab="laporan">
          <i class="bi bi-journal-check me-1"></i>Laporan Piket Harian (${piketState.laporan_list.length})
        </button>
      </li>
      <li class="nav-item">
        <button class="nav-link ${activeTab === 'gatepass' ? 'active bg-success' : 'text-success bg-white border'}" data-tab="gatepass">
          <i class="bi bi-door-open me-1"></i>Gate-Pass Keluar/Masuk
          ${belumKembaliCount > 0 ? `<span class="badge bg-warning text-dark ms-1">${belumKembaliCount}</span>` : ''}
        </button>
      </li>
    </ul>

    <div id="piketTabBody"></div>
  `;

  container.querySelectorAll('#piketTabs button').forEach(btn => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab;
      renderPetugasPiket(container);
    });
  });

  const bodyEl = document.getElementById('piketTabBody');
  if (activeTab === 'laporan') renderTabLaporanPiket(bodyEl, container);
  else if (activeTab === 'gatepass') renderTabGatePass(bodyEl, container);
}

// ==================== TAB 1: LAPORAN PIKET HARIAN ====================

function renderTabLaporanPiket(el, parentContainer) {
  const { laporan_list, today_date } = piketState;
  const canCreate = hasPermission('piket', 'create');
  const canEdit = hasPermission('piket', 'edit');
  const canDelete = hasPermission('piket', 'delete');

  el.innerHTML = `
    <div class="card card-emerald">
      <div class="card-body">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <input type="month" id="filterBulanPiket" class="form-control form-control-sm w-auto" value="${selectedMonth}">
          <div class="d-flex flex-wrap gap-2">
            ${canCreate ? `<button class="btn btn-emerald btn-sm" id="btnAddLaporanPiket"><i class="bi bi-plus-circle me-1"></i>Input Laporan Piket</button>` : ''}
            <button class="btn btn-outline-success btn-sm" id="btnExportPiket"><i class="bi bi-file-earmark-excel me-1"></i>Export Excel</button>
            <button class="btn btn-outline-dark btn-sm" id="btnPrintPiket"><i class="bi bi-printer me-1"></i>Cetak A4</button>
          </div>
        </div>

        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead class="table-light">
              <tr>
                <th>Tanggal & Petugas</th>
                <th>Guru Tidak Hadir</th>
                <th>Kelas Kosong & Tugas Pengganti</th>
                <th>Kejadian Khusus & Tindak Lanjut</th>
                <th class="text-end">Aksi</th>
              </tr>
            </thead>
            <tbody>
              ${laporan_list.length === 0 ? `<tr><td colspan="5" class="text-center text-muted py-4">Belum ada laporan piket pada bulan ini.</td></tr>` : laporan_list.map(l => `
                <tr>
                  <td class="text-nowrap">
                    <div class="fw-bold">${escapeHTML(l.tanggal)}</div>
                    <small class="text-success fw-semibold">${escapeHTML(l.nama_petugas)}</small>
                  </td>
                  <td class="small">${escapeHTML(l.guru_tidak_hadir)}</td>
                  <td class="small">
                    <div><strong>Kelas:</strong> ${escapeHTML(l.kelas_kosong)}</div>
                    <div class="text-muted"><strong>Tugas:</strong> ${escapeHTML(l.tugas_pengganti)}</div>
                  </td>
                  <td class="small">
                    <div>${escapeHTML(l.kejadian_khusus)}</div>
                    <div class="text-primary"><strong>Tindak Lanjut:</strong> ${escapeHTML(l.tindak_lanjut)}</div>
                  </td>
                  <td class="text-end text-nowrap">
                    ${canEdit ? `<button class="btn btn-sm btn-outline-success me-1 btn-edit-piket" data-id="${l.id_piket}"><i class="bi bi-pencil"></i></button>` : ''}
                    ${canDelete ? `<button class="btn btn-sm btn-outline-danger btn-del-piket" data-id="${l.id_piket}"><i class="bi bi-trash"></i></button>` : ''}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const openLaporanModal = (editItem = null) => {
    Swal.fire({
      title: editItem ? 'Edit Laporan Piket Harian' : 'Input Laporan Piket Harian',
      width: 650,
      html: `
        <div class="text-start">
          <div class="mb-2">
            <label class="form-label small fw-bold">Tanggal Piket *</label>
            <input type="date" id="pkt_tgl" class="form-control" value="${escapeHTML(editItem?.tanggal || today_date)}">
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">Daftar Guru Tidak Hadir (Izin/Sakit/Tugas)</label>
            <textarea id="pkt_guru" class="form-control" rows="2" placeholder="Contoh: 1. Budi Santoso, S.Pd (Sakit)">${escapeHTML(editItem?.guru_tidak_hadir || '')}</textarea>
          </div>
          <div class="row g-2 mb-2">
            <div class="col-md-6">
              <label class="form-label small fw-bold">Kelas Kosong / Jam Ke-</label>
              <input type="text" id="pkt_kelas" class="form-control" placeholder="Contoh: X TKJ 1 (Jam 3-4)" value="${escapeHTML(editItem?.kelas_kosong || '')}">
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-bold">Tugas Pengganti / Guru Badal</label>
              <input type="text" id="pkt_tugas" class="form-control" placeholder="Contoh: Mengerjakan LKS Bab 2" value="${escapeHTML(editItem?.tugas_pengganti || '')}">
            </div>
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">Catatan Kejadian Khusus / Ketertiban</label>
            <textarea id="pkt_kejadian" class="form-control" rows="2" placeholder="Situasi keamanan, kebersihan, atau insiden di sekolah">${escapeHTML(editItem?.kejadian_khusus || '')}</textarea>
          </div>
          <div>
            <label class="form-label small fw-bold">Tindak Lanjut Petugas Piket</label>
            <input type="text" id="pkt_tindak" class="form-control" placeholder="Langkah penanganan yang dilakukan" value="${escapeHTML(editItem?.tindak_lanjut || '')}">
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Simpan Laporan',
      confirmButtonColor: '#047857',
      preConfirm: () => ({
        id_piket: editItem?.id_piket || '',
        tanggal: document.getElementById('pkt_tgl').value,
        guru_tidak_hadir: document.getElementById('pkt_guru').value.trim() || '-',
        kelas_kosong: document.getElementById('pkt_kelas').value.trim() || '-',
        tugas_pengganti: document.getElementById('pkt_tugas').value.trim() || '-',
        kejadian_khusus: document.getElementById('pkt_kejadian').value.trim() || '-',
        tindak_lanjut: document.getElementById('pkt_tindak').value.trim() || '-'
      })
    }).then(async res => {
      if (res.isConfirmed) {
        const save = await apiCall('save_laporan_piket', res.value, true);
        if (save?.success) {
          Swal.fire('Tersimpan', save.message, 'success');
          renderPetugasPiket(parentContainer);
        } else {
          Swal.fire('Gagal', save?.message || 'Error', 'error');
        }
      }
    });
  };

  document.getElementById('filterBulanPiket').addEventListener('change', e => {
    selectedMonth = e.target.value;
    renderPetugasPiket(parentContainer);
  });

  document.getElementById('btnAddLaporanPiket')?.addEventListener('click', () => openLaporanModal(null));

  el.querySelectorAll('.btn-edit-piket').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = laporan_list.find(x => x.id_piket === btn.dataset.id);
      openLaporanModal(item);
    });
  });

  el.querySelectorAll('.btn-del-piket').forEach(btn => {
    btn.addEventListener('click', async () => {
      const conf = await Swal.fire({
        title: 'Hapus Laporan Piket?',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#dc2626',
        confirmButtonText: 'Hapus'
      });
      if (conf.isConfirmed) {
        const r = await apiCall('delete_laporan_piket', { id_piket: btn.dataset.id }, true);
        if (r?.success) {
          Swal.fire('Terhapus', r.message, 'success');
          renderPetugasPiket(parentContainer);
        }
      }
    });
  });

  document.getElementById('btnExportPiket').addEventListener('click', () => {
    const data = laporan_list.map((l, i) => ({
      No: i + 1,
      Tanggal: l.tanggal,
      Petugas_Piket: l.nama_petugas,
      Guru_Tidak_Hadir: l.guru_tidak_hadir,
      Kelas_Kosong: l.kelas_kosong,
      Tugas_Pengganti: l.tugas_pengganti,
      Kejadian_Khusus: l.kejadian_khusus,
      Tindak_Lanjut: l.tindak_lanjut
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Laporan_Piket');
    XLSX.writeFile(wb, `Laporan_Piket_${selectedMonth}.xlsx`);
  });

  document.getElementById('btnPrintPiket').addEventListener('click', () => {
    const rowsHtml = laporan_list.map((l, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td>${escapeHTML(l.tanggal)}<br><small>${escapeHTML(l.nama_petugas)}</small></td>
        <td>${escapeHTML(l.guru_tidak_hadir)}</td>
        <td>${escapeHTML(l.kelas_kosong)}<br><em>(${escapeHTML(l.tugas_pengganti)})</em></td>
        <td>${escapeHTML(l.kejadian_khusus)}<br><strong>TL:</strong> ${escapeHTML(l.tindak_lanjut)}</td>
      </tr>
    `).join('');
    const table = `
      <p style="margin-bottom:8px;"><strong>Periode Bulan:</strong> ${escapeHTML(selectedMonth)}</p>
      <table class="print-table">
        <thead>
          <tr><th>No</th><th>Tanggal / Petugas</th><th>Guru Tidak Hadir</th><th>Kelas Kosong & Tugas</th><th>Kejadian & Tindak Lanjut</th></tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
    printDocumentA4('REKAPITULASI LAPORAN HARIAN PETUGAS PIKET', table, 'Mengetahui,\nKepala Sekolah', 'Koordinator Piket');
  });
}

// ==================== TAB 2: GATE-PASS IZIN KELUAR / MASUK ====================

function renderTabGatePass(el, parentContainer) {
  const { gatepass_list, today_date, now_time, siswa_list, gtk_list } = piketState;
  const canCreate = hasPermission('piket', 'create');
  const canEdit = hasPermission('piket', 'edit');
  const canDelete = hasPermission('piket', 'delete');

  el.innerHTML = `
    <div class="card card-emerald">
      <div class="card-body">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div class="d-flex flex-wrap gap-2">
            <input type="month" id="filterBulanGatePass" class="form-control form-control-sm w-auto" value="${selectedMonth}">
            <select id="filterStatusGatePass" class="form-select form-select-sm w-auto">
              <option value="">Semua Status</option>
              <option value="Belum Kembali">Belum Kembali</option>
              <option value="Sudah Kembali">Sudah Kembali</option>
              <option value="Selesai / Pulang">Selesai / Pulang</option>
            </select>
          </div>
          <div class="d-flex flex-wrap gap-2">
            ${canCreate ? `<button class="btn btn-emerald btn-sm" id="btnAddGatePass"><i class="bi bi-plus-circle me-1"></i>Catat Gate-Pass</button>` : ''}
            <button class="btn btn-outline-success btn-sm" id="btnExportGatePass"><i class="bi bi-file-earmark-excel me-1"></i>Export Excel</button>
            <button class="btn btn-outline-dark btn-sm" id="btnPrintGatePass"><i class="bi bi-printer me-1"></i>Cetak A4</button>
          </div>
        </div>

        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead class="table-light">
              <tr>
                <th>Tanggal & Jam</th>
                <th>Nama & Kelas/Jabatan</th>
                <th>Jenis Izin</th>
                <th>Alasan</th>
                <th>Status</th>
                <th class="text-end">Aksi</th>
              </tr>
            </thead>
            <tbody id="tbodyGatePass"></tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const getFilteredGatePass = () => {
    const st = document.getElementById('filterStatusGatePass')?.value || '';
    return gatepass_list.filter(g => !st || g.status_kembali === st);
  };

  const renderTable = () => {
    const list = getFilteredGatePass();
    const tbody = document.getElementById('tbodyGatePass');
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted py-4">Belum ada catatan izin keluar/masuk.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map(g => {
      const badgeSt = g.status_kembali === 'Belum Kembali'
        ? 'bg-warning text-dark'
        : (g.status_kembali === 'Sudah Kembali' ? 'bg-success' : 'bg-secondary');
      return `
        <tr>
          <td class="text-nowrap">
            <div class="fw-semibold">${escapeHTML(g.tanggal)}</div>
            <small class="text-muted">Pukul ${escapeHTML(g.waktu)} WIB</small>
          </td>
          <td>
            <span class="badge ${g.tipe_subjek === 'SISWA' ? 'bg-info text-dark' : 'bg-primary'} me-1">${escapeHTML(g.tipe_subjek)}</span>
            <strong>${escapeHTML(g.nama_subjek)}</strong>
            <div class="small text-muted">${escapeHTML(g.kelas_jabatan)}</div>
          </td>
          <td><span class="badge badge-role">${escapeHTML(g.jenis)}</span></td>
          <td class="small">${escapeHTML(g.alasan)}<div class="text-muted" style="font-size:11px;">Piket: ${escapeHTML(g.petugas_piket)}</div></td>
          <td><span class="badge ${badgeSt}">${escapeHTML(g.status_kembali)}</span></td>
          <td class="text-end text-nowrap">
            ${canEdit && g.status_kembali === 'Belum Kembali' ? `<button class="btn btn-sm btn-success me-1 btn-kembali-gp" data-id="${g.id_gatepass}" title="Tandai Sudah Kembali"><i class="bi bi-check2-circle"></i></button>` : ''}
            ${canEdit ? `<button class="btn btn-sm btn-outline-success me-1 btn-edit-gp" data-id="${g.id_gatepass}"><i class="bi bi-pencil"></i></button>` : ''}
            ${canDelete ? `<button class="btn btn-sm btn-outline-danger btn-del-gp" data-id="${g.id_gatepass}"><i class="bi bi-trash"></i></button>` : ''}
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('.btn-kembali-gp').forEach(btn => {
      btn.addEventListener('click', async () => {
        const r = await apiCall('toggle_gatepass_status', { id_gatepass: btn.dataset.id, status_kembali: 'Sudah Kembali' }, true);
        if (r?.success) {
          Swal.fire('Diperbarui', r.message, 'success');
          renderPetugasPiket(parentContainer);
        }
      });
    });

    tbody.querySelectorAll('.btn-edit-gp').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = gatepass_list.find(x => x.id_gatepass === btn.dataset.id);
        openGatePassModal(item);
      });
    });

    tbody.querySelectorAll('.btn-del-gp').forEach(btn => {
      btn.addEventListener('click', async () => {
        const conf = await Swal.fire({
          title: 'Hapus Catatan Gate-Pass?',
          icon: 'warning',
          showCancelButton: true,
          confirmButtonColor: '#dc2626',
          confirmButtonText: 'Hapus'
        });
        if (conf.isConfirmed) {
          const r = await apiCall('delete_gatepass', { id_gatepass: btn.dataset.id }, true);
          if (r?.success) {
            Swal.fire('Terhapus', r.message, 'success');
            renderPetugasPiket(parentContainer);
          }
        }
      });
    });
  };

  const openGatePassModal = (editItem = null) => {
    const allSubjekOptions = [
      ...siswa_list.map(s => `<option value="${escapeHTML(s.nama_lengkap)}" data-info="${escapeHTML(s.kelas)}">[SISWA] ${escapeHTML(s.nama_lengkap)} (${escapeHTML(s.kelas)})</option>`),
      ...gtk_list.map(g => `<option value="${escapeHTML(g.nama_lengkap)}" data-info="${escapeHTML(g.jabatan)}">[GTK] ${escapeHTML(g.nama_lengkap)} (${escapeHTML(g.jabatan)})</option>`)
    ].join('');

    Swal.fire({
      title: editItem ? 'Edit Gate-Pass Keluar/Masuk' : 'Catat Gate-Pass Keluar/Masuk',
      html: `
        <div class="text-start">
          <div class="row g-2 mb-2">
            <div class="col-6">
              <label class="form-label small fw-bold">Tanggal *</label>
              <input type="date" id="gp_tgl" class="form-control" value="${escapeHTML(editItem?.tanggal || today_date)}">
            </div>
            <div class="col-6">
              <label class="form-label small fw-bold">Waktu (WIB) *</label>
              <input type="time" id="gp_waktu" class="form-control" value="${escapeHTML((editItem?.waktu || now_time).slice(0, 5))}">
            </div>
          </div>
          <div class="row g-2 mb-2">
            <div class="col-5">
              <label class="form-label small fw-bold">Kategori</label>
              <select id="gp_tipe" class="form-select">
                <option value="SISWA" ${editItem?.tipe_subjek !== 'GTK' ? 'selected' : ''}>SISWA</option>
                <option value="GTK" ${editItem?.tipe_subjek === 'GTK' ? 'selected' : ''}>GTK / GURU</option>
              </select>
            </div>
            <div class="col-7">
              <label class="form-label small fw-bold">Jenis Izin *</label>
              <select id="gp_jenis" class="form-select">
                ${['Izin Keluar Sementara', 'Terlambat Masuk', 'Pulang Awal / Sakit', 'Tugas Luar'].map(j => `<option value="${j}" ${editItem?.jenis === j ? 'selected' : ''}>${j}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">Nama Siswa / GTK *</label>
            <input list="gpSubjekList" id="gp_nama" class="form-control" placeholder="Ketik atau pilih nama..." value="${escapeHTML(editItem?.nama_subjek || '')}">
            <datalist id="gpSubjekList">${allSubjekOptions}</datalist>
          </div>
          <div class="row g-2 mb-2">
            <div class="col-6">
              <label class="form-label small fw-bold">Kelas / Jabatan</label>
              <input type="text" id="gp_kelas" class="form-control" placeholder="Contoh: XI TKJ 2" value="${escapeHTML(editItem?.kelas_jabatan || '')}">
            </div>
            <div class="col-6">
              <label class="form-label small fw-bold">Status Kembali</label>
              <select id="gp_status" class="form-select">
                ${['Belum Kembali', 'Sudah Kembali', 'Selesai / Pulang'].map(st => `<option value="${st}" ${editItem?.status_kembali === st ? 'selected' : ''}>${st}</option>`).join('')}
              </select>
            </div>
          </div>
          <div>
            <label class="form-label small fw-bold">Alasan / Keterangan *</label>
            <input type="text" id="gp_alasan" class="form-control" placeholder="Contoh: Berobat ke puskesmas / Mengurus administrasi" value="${escapeHTML(editItem?.alasan || '')}">
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Simpan',
      confirmButtonColor: '#047857',
      didOpen: () => {
        document.getElementById('gp_nama').addEventListener('change', e => {
          const val = e.target.value;
          const foundSiswa = siswa_list.find(s => s.nama_lengkap === val);
          if (foundSiswa) {
            document.getElementById('gp_tipe').value = 'SISWA';
            document.getElementById('gp_kelas').value = foundSiswa.kelas;
            return;
          }
          const foundGtk = gtk_list.find(g => g.nama_lengkap === val);
          if (foundGtk) {
            document.getElementById('gp_tipe').value = 'GTK';
            document.getElementById('gp_kelas').value = foundGtk.jabatan;
          }
        });
      },
      preConfirm: () => ({
        id_gatepass: editItem?.id_gatepass || '',
        tanggal: document.getElementById('gp_tgl').value,
        waktu: document.getElementById('gp_waktu').value,
        tipe_subjek: document.getElementById('gp_tipe').value,
        nama_subjek: document.getElementById('gp_nama').value.trim(),
        kelas_jabatan: document.getElementById('gp_kelas').value.trim() || '-',
        jenis: document.getElementById('gp_jenis').value,
        status_kembali: document.getElementById('gp_status').value,
        alasan: document.getElementById('gp_alasan').value.trim()
      })
    }).then(async res => {
      if (res.isConfirmed) {
        const save = await apiCall('save_gatepass', res.value, true);
        if (save?.success) {
          Swal.fire('Tersimpan', save.message, 'success');
          renderPetugasPiket(parentContainer);
        } else {
          Swal.fire('Gagal', save?.message || 'Error', 'error');
        }
      }
    });
  };

  renderTable();
  document.getElementById('filterBulanGatePass').addEventListener('change', e => {
    selectedMonth = e.target.value;
    renderPetugasPiket(parentContainer);
  });
  document.getElementById('filterStatusGatePass').addEventListener('change', renderTable);
  document.getElementById('btnAddGatePass')?.addEventListener('click', () => openGatePassModal(null));

  document.getElementById('btnExportGatePass').addEventListener('click', () => {
    const data = getFilteredGatePass().map((g, i) => ({
      No: i + 1,
      Tanggal: g.tanggal,
      Waktu: g.waktu,
      Kategori: g.tipe_subjek,
      Nama: g.nama_subjek,
      Kelas_Jabatan: g.kelas_jabatan,
      Jenis_Izin: g.jenis,
      Alasan: g.alasan,
      Status: g.status_kembali,
      Petugas_Piket: g.petugas_piket
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'GatePass');
    XLSX.writeFile(wb, `GatePass_Piket_${selectedMonth}.xlsx`);
  });

  document.getElementById('btnPrintGatePass').addEventListener('click', () => {
    const list = getFilteredGatePass();
    const rowsHtml = list.map((g, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td>${escapeHTML(g.tanggal)}<br>${escapeHTML(g.waktu)}</td>
        <td>[${escapeHTML(g.tipe_subjek)}] ${escapeHTML(g.nama_subjek)}<br><small>${escapeHTML(g.kelas_jabatan)}</small></td>
        <td>${escapeHTML(g.jenis)}</td>
        <td>${escapeHTML(g.alasan)}</td>
        <td style="text-align:center;">${escapeHTML(g.status_kembali)}</td>
      </tr>
    `).join('');
    const table = `
      <p style="margin-bottom:8px;"><strong>Periode Bulan:</strong> ${escapeHTML(selectedMonth)}</p>
      <table class="print-table">
        <thead>
          <tr><th>No</th><th>Tanggal / Jam</th><th>Nama & Kelas/Jabatan</th><th>Jenis Izin</th><th>Alasan</th><th>Status</th></tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
    printDocumentA4('LOG IZIN KELUAR / MASUK & KETERLAMBATAN (GATE-PASS)', table, 'Mengetahui,\nKepala Sekolah', 'Petugas Piket');
  });
}
