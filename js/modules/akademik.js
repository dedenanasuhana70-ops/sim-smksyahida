import { apiCall } from '../api.js';
import { AuthState, hasPermission } from '../auth.js';
import { escapeHTML, printDocumentA4 } from '../utils.js';

let akademikState = {
  today_date: '',
  jurnal_list: [],
  kelas_list: [],
  mapel_list: [],
  siswa_list: [],
  guru_list: [],
  is_manager: false
};

let activeTab = 'jurnal';
let selectedMonth = new Date().toISOString().slice(0, 7);

export async function renderAkademikGuru(container) {
  if (!hasPermission('akademik', 'view')) {
    container.innerHTML = `<div class="alert alert-danger">Anda tidak memiliki akses ke menu Tugas Harian Guru.</div>`;
    return;
  }

  container.innerHTML = `<div class="text-center py-5"><div class="spinner-border text-success"></div><div class="mt-2 small text-muted">Memuat Data Akademik & Jurnal...</div></div>`;
  const res = await apiCall('get_akademik_data', { bulan: selectedMonth });
  if (!res || !res.success) {
    container.innerHTML = `<div class="alert alert-danger">${escapeHTML(res?.message || 'Gagal memuat data akademik.')}</div>`;
    return;
  }

  akademikState = res.data;

  container.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
      <div>
        <h4 class="fw-bold text-success mb-0"><i class="bi bi-journal-bookmark-fill me-2"></i>Akademik & Tugas Harian Guru</h4>
        <small class="text-muted">Jurnal Kegiatan Belajar Mengajar (KBM), Presensi Siswa per Mapel & Rekap Kehadiran</small>
      </div>
    </div>

    <ul class="nav nav-pills mb-3 gap-1" id="akademikTabs">
      <li class="nav-item">
        <button class="nav-link ${activeTab === 'jurnal' ? 'active bg-success' : 'text-success bg-white border'}" data-tab="jurnal">
          <i class="bi bi-journal-text me-1"></i>Jurnal & Absensi KBM
        </button>
      </li>
      <li class="nav-item">
        <button class="nav-link ${activeTab === 'rekap_siswa' ? 'active bg-success' : 'text-success bg-white border'}" data-tab="rekap_siswa">
          <i class="bi bi-people me-1"></i>Rekap Kehadiran Siswa
        </button>
      </li>
    </ul>

    <div id="akademikTabBody"></div>
  `;

  container.querySelectorAll('#akademikTabs button').forEach(btn => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab;
      renderAkademikGuru(container);
    });
  });

  const bodyEl = document.getElementById('akademikTabBody');
  if (activeTab === 'jurnal') renderTabJurnal(bodyEl, container);
  else if (activeTab === 'rekap_siswa') renderTabRekapSiswa(bodyEl);
}

// ==================== TAB 1: JURNAL & ABSENSI KBM ====================

function renderTabJurnal(el, parentContainer) {
  const { jurnal_list, kelas_list, mapel_list, guru_list, is_manager } = akademikState;
  const canCreate = hasPermission('akademik', 'create');
  const canEdit = hasPermission('akademik', 'edit');
  const canDelete = hasPermission('akademik', 'delete');

  const totalJurnal = jurnal_list.length;
  const totalHadir = jurnal_list.reduce((s, j) => s + Number(j.jml_hadir || 0), 0);
  const totalAbsen = jurnal_list.reduce((s, j) => s + Number(j.jml_tidak_hadir || 0), 0);
  const persenHadir = (totalHadir + totalAbsen) > 0 ? Math.round((totalHadir / (totalHadir + totalAbsen)) * 100) : 100;

  el.innerHTML = `
    <div class="row g-2 mb-3">
      <div class="col-6 col-md-4">
        <div class="card card-emerald p-3">
          <div class="small text-muted">Total Jurnal Bulan Ini</div>
          <div class="fs-4 fw-bold text-success">${totalJurnal} <span class="fs-6 fw-normal text-muted">Pertemuan</span></div>
        </div>
      </div>
      <div class="col-6 col-md-4">
        <div class="card card-emerald p-3">
          <div class="small text-muted">Total Siswa Hadir</div>
          <div class="fs-4 fw-bold text-primary">${totalHadir} <span class="fs-6 fw-normal text-muted">Siswa</span></div>
        </div>
      </div>
      <div class="col-12 col-md-4">
        <div class="card card-emerald p-3">
          <div class="small text-muted">Rata-Rata Kehadiran KBM</div>
          <div class="fs-4 fw-bold text-warning">${persenHadir}%</div>
        </div>
      </div>
    </div>

    <div class="card card-emerald">
      <div class="card-body">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div class="d-flex flex-wrap gap-2">
            <input type="month" id="filterBulanJurnal" class="form-control form-control-sm w-auto" value="${selectedMonth}">
            <select id="filterKelasJurnal" class="form-select form-select-sm w-auto">
              <option value="">Semua Kelas</option>
              ${kelas_list.map(k => `<option value="${escapeHTML(k)}">${escapeHTML(k)}</option>`).join('')}
            </select>
            <select id="filterMapelJurnal" class="form-select form-select-sm w-auto">
              <option value="">Semua Mapel</option>
              ${mapel_list.map(m => `<option value="${escapeHTML(m)}">${escapeHTML(m)}</option>`).join('')}
            </select>
            ${is_manager ? `
              <select id="filterGuruJurnal" class="form-select form-select-sm w-auto">
                <option value="">Semua Guru</option>
                ${guru_list.map(g => `<option value="${g.id_user}">${escapeHTML(g.nama_lengkap)}</option>`).join('')}
              </select>
            ` : ''}
          </div>
          <div class="d-flex flex-wrap gap-2">
            ${canCreate ? `<button class="btn btn-emerald btn-sm" id="btnAddJurnal"><i class="bi bi-plus-circle me-1"></i>Isi Jurnal & Absensi</button>` : ''}
            <button class="btn btn-outline-success btn-sm" id="btnExportJurnal"><i class="bi bi-file-earmark-excel me-1"></i>Export Excel</button>
            <button class="btn btn-outline-dark btn-sm" id="btnPrintJurnal"><i class="bi bi-printer me-1"></i>Cetak A4</button>
          </div>
        </div>

        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead class="table-light">
              <tr>
                <th>Tanggal & Jam</th>
                ${is_manager ? `<th>Nama Guru</th>` : ''}
                <th>Kelas & Mapel</th>
                <th>Materi Pokok & Metode</th>
                <th>Kehadiran Siswa</th>
                <th class="text-end">Aksi</th>
              </tr>
            </thead>
            <tbody id="tbodyJurnal"></tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const getFilteredJurnal = () => {
    const kls = document.getElementById('filterKelasJurnal')?.value || '';
    const mpl = document.getElementById('filterMapelJurnal')?.value || '';
    const gru = document.getElementById('filterGuruJurnal')?.value || '';
    return jurnal_list.filter(j => {
      if (kls && j.kelas !== kls) return false;
      if (mpl && j.mapel !== mpl) return false;
      if (gru && j.id_user !== gru) return false;
      return true;
    });
  };

  const renderTable = () => {
    const list = getFilteredJurnal();
    const tbody = document.getElementById('tbodyJurnal');
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${is_manager ? 6 : 5}" class="text-center text-muted py-4">Belum ada catatan jurnal mengajar pada filter ini.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map(j => `
      <tr>
        <td class="text-nowrap">
          <div class="fw-semibold">${escapeHTML(j.tanggal)}</div>
          <small class="text-muted">Jam ke-${escapeHTML(j.jam_ke)}</small>
        </td>
        ${is_manager ? `<td class="small fw-semibold">${escapeHTML(j.nama_guru)}</td>` : ''}
        <td>
          <span class="badge bg-success-subtle text-success border border-success-subtle">${escapeHTML(j.kelas)}</span>
          <div class="fw-semibold mt-1">${escapeHTML(j.mapel)}</div>
        </td>
        <td>
          <div>${escapeHTML(j.materi_pokok)}</div>
          <small class="text-muted"><i class="bi bi-easel me-1"></i>${escapeHTML(j.metode)}</small>
          ${j.catatan ? `<div class="small text-secondary fst-italic">"${escapeHTML(j.catatan)}"</div>` : ''}
        </td>
        <td class="text-nowrap">
          <span class="badge bg-success">Hadir: ${j.jml_hadir}</span>
          <span class="badge ${j.jml_tidak_hadir > 0 ? 'bg-danger' : 'bg-secondary'}">Tidak Hadir: ${j.jml_tidak_hadir}</span>
        </td>
        <td class="text-end text-nowrap">
          <button class="btn btn-sm btn-outline-primary me-1 btn-detail-jurnal" data-id="${j.id_jurnal}" title="Detail Absensi Siswa"><i class="bi bi-eye"></i></button>
          ${canEdit ? `<button class="btn btn-sm btn-outline-success me-1 btn-edit-jurnal" data-id="${j.id_jurnal}" title="Edit Jurnal"><i class="bi bi-pencil"></i></button>` : ''}
          ${canDelete ? `<button class="btn btn-sm btn-outline-danger btn-del-jurnal" data-id="${j.id_jurnal}" data-title="${escapeHTML(j.kelas + ' - ' + j.mapel)}" title="Hapus"><i class="bi bi-trash"></i></button>` : ''}
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('.btn-detail-jurnal').forEach(btn => {
      btn.addEventListener('click', () => viewJurnalDetailModal(btn.dataset.id));
    });

    tbody.querySelectorAll('.btn-edit-jurnal').forEach(btn => {
      btn.addEventListener('click', async () => {
        const detailRes = await apiCall('get_jurnal_detail', { id_jurnal: btn.dataset.id }, true);
        if (detailRes?.success) {
          openJurnalFormModal(detailRes.data.jurnal, detailRes.data.absensi, parentContainer);
        } else {
          Swal.fire('Gagal', detailRes?.message || 'Error', 'error');
        }
      });
    });

    tbody.querySelectorAll('.btn-del-jurnal').forEach(btn => {
      btn.addEventListener('click', async () => {
        const conf = await Swal.fire({
          title: 'Hapus Jurnal Mengajar?',
          text: `Hapus jurnal "${btn.dataset.title}" beserta seluruh catatan presensi siswanya?`,
          icon: 'warning',
          showCancelButton: true,
          confirmButtonColor: '#dc2626',
          confirmButtonText: 'Ya, Hapus'
        });
        if (conf.isConfirmed) {
          const delRes = await apiCall('delete_jurnal', { id_jurnal: btn.dataset.id }, true);
          if (delRes?.success) {
            Swal.fire('Terhapus', delRes.message, 'success');
            renderAkademikGuru(parentContainer);
          } else {
            Swal.fire('Gagal', delRes?.message || 'Error', 'error');
          }
        }
      });
    });
  };

  renderTable();

  document.getElementById('filterBulanJurnal').addEventListener('change', e => {
    selectedMonth = e.target.value;
    renderAkademikGuru(parentContainer);
  });
  document.getElementById('filterKelasJurnal').addEventListener('change', renderTable);
  document.getElementById('filterMapelJurnal').addEventListener('change', renderTable);
  document.getElementById('filterGuruJurnal')?.addEventListener('change', renderTable);

  document.getElementById('btnAddJurnal')?.addEventListener('click', () => {
    openJurnalFormModal(null, [], parentContainer);
  });

  document.getElementById('btnExportJurnal').addEventListener('click', () => {
    const data = getFilteredJurnal().map((j, idx) => ({
      No: idx + 1,
      Tanggal: j.tanggal,
      Jam_Ke: j.jam_ke,
      Nama_Guru: j.nama_guru,
      Kelas: j.kelas,
      Mata_Pelajaran: j.mapel,
      Materi_Pokok: j.materi_pokok,
      Metode: j.metode,
      Jml_Hadir: j.jml_hadir,
      Jml_Tidak_Hadir: j.jml_tidak_hadir,
      Catatan: j.catatan
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Jurnal_Mengajar');
    XLSX.writeFile(wb, `Jurnal_Mengajar_${selectedMonth}.xlsx`);
  });

  document.getElementById('btnPrintJurnal').addEventListener('click', () => {
    const list = getFilteredJurnal();
    const rowsHtml = list.map((j, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td>${escapeHTML(j.tanggal)}<br><small>Jam ${escapeHTML(j.jam_ke)}</small></td>
        <td>${escapeHTML(j.nama_guru)}</td>
        <td>${escapeHTML(j.kelas)}<br><strong>${escapeHTML(j.mapel)}</strong></td>
        <td>${escapeHTML(j.materi_pokok)}</td>
        <td style="text-align:center;">H: ${j.jml_hadir}<br>TH: ${j.jml_tidak_hadir}</td>
      </tr>
    `).join('');

    const table = `
      <p style="margin-bottom:8px;"><strong>Periode Bulan:</strong> ${escapeHTML(selectedMonth)}</p>
      <table class="print-table">
        <thead>
          <tr>
            <th>No</th>
            <th>Tanggal / Jam</th>
            <th>Guru Pengampu</th>
            <th>Kelas / Mapel</th>
            <th>Materi Pokok</th>
            <th>Kehadiran</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
    printDocumentA4('LAPORAN JURNAL MENGAJAR DAN KEHADIRAN SISWA', table, 'Mengetahui,\nKepala Sekolah', 'Guru / Waka Kurikulum');
  });
}

async function viewJurnalDetailModal(idJurnal) {
  const res = await apiCall('get_jurnal_detail', { id_jurnal: idJurnal }, true);
  if (!res?.success) {
    Swal.fire('Gagal', res?.message || 'Error', 'error');
    return;
  }

  const { jurnal, absensi } = res.data;
  const badgeMap = {
    H: 'bg-success',
    S: 'bg-primary',
    I: 'bg-info text-dark',
    A: 'bg-danger'
  };

  Swal.fire({
    title: `Detail KBM: ${escapeHTML(jurnal.kelas)}`,
    width: 680,
    html: `
      <div class="text-start">
        <div class="p-2 rounded bg-light border small mb-3">
          <div><strong>Mata Pelajaran:</strong> ${escapeHTML(jurnal.mapel)} (Jam ke-${escapeHTML(jurnal.jam_ke)})</div>
          <div><strong>Tanggal / Guru:</strong> ${escapeHTML(jurnal.tanggal)} — ${escapeHTML(jurnal.nama_guru)}</div>
          <div><strong>Materi Pokok:</strong> ${escapeHTML(jurnal.materi_pokok)}</div>
        </div>
        <div class="table-responsive" style="max-height:320px;">
          <table class="table table-sm table-bordered align-middle">
            <thead class="table-light">
              <tr>
                <th>No</th>
                <th>Nama Siswa</th>
                <th class="text-center">Status</th>
                <th>Keterangan</th>
              </tr>
            </thead>
            <tbody>
              ${absensi.length === 0 ? `<tr><td colspan="4" class="text-center text-muted">Tidak ada daftar siswa tercatat.</td></tr>` : absensi.map((a, idx) => `
                <tr>
                  <td>${idx + 1}</td>
                  <td>${escapeHTML(a.nama_siswa)}</td>
                  <td class="text-center"><span class="badge ${badgeMap[a.status] || 'bg-secondary'}">${escapeHTML(a.status)}</span></td>
                  <td class="small text-muted">${escapeHTML(a.keterangan || '-')}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `,
    confirmButtonText: 'Tutup',
    confirmButtonColor: '#047857'
  });
}

function openJurnalFormModal(editJurnal, existingAbsensi, parentContainer) {
  const { today_date, kelas_list, mapel_list, siswa_list } = akademikState;
  const existingMap = {};
  (existingAbsensi || []).forEach(a => { existingMap[a.id_siswa] = a; });

  Swal.fire({
    title: editJurnal ? 'Edit Jurnal & Presensi Siswa' : 'Isi Jurnal & Presensi Siswa',
    width: 780,
    html: `
      <div class="text-start">
        <div class="row g-2 mb-2">
          <div class="col-md-4">
            <label class="form-label small fw-bold">Tanggal KBM *</label>
            <input type="date" id="jrn_tgl" class="form-control form-control-sm" value="${escapeHTML(editJurnal?.tanggal || today_date)}">
          </div>
          <div class="col-md-4">
            <label class="form-label small fw-bold">Kelas *</label>
            <input list="listKelasDatalist" id="jrn_kelas" class="form-control form-control-sm" placeholder="Pilih / ketik kelas" value="${escapeHTML(editJurnal?.kelas || '')}">
            <datalist id="listKelasDatalist">
              ${kelas_list.map(k => `<option value="${escapeHTML(k)}">`).join('')}
            </datalist>
          </div>
          <div class="col-md-4">
            <label class="form-label small fw-bold">Jam Ke- *</label>
            <input type="text" id="jrn_jam" class="form-control form-control-sm" placeholder="Contoh: 1-2" value="${escapeHTML(editJurnal?.jam_ke || '')}">
          </div>
        </div>

        <div class="row g-2 mb-2">
          <div class="col-md-7">
            <label class="form-label small fw-bold">Mata Pelajaran *</label>
            <input list="listMapelDatalist" id="jrn_mapel" class="form-control form-control-sm" placeholder="Pilih / ketik mata pelajaran" value="${escapeHTML(editJurnal?.mapel || '')}">
            <datalist id="listMapelDatalist">
              ${mapel_list.map(m => `<option value="${escapeHTML(m)}">`).join('')}
            </datalist>
          </div>
          <div class="col-md-5">
            <label class="form-label small fw-bold">Metode Pembelajaran</label>
            <select id="jrn_metode" class="form-select form-select-sm">
              ${['Ceramah & Diskusi', 'Praktikum / Lab', 'Project-Based Learning', 'Problem-Based Learning', 'Penugasan / Evaluasi'].map(m => `<option value="${m}" ${editJurnal?.metode === m ? 'selected' : ''}>${m}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="mb-2">
          <label class="form-label small fw-bold">Materi Pokok / Topik Pembahasan *</label>
          <input type="text" id="jrn_materi" class="form-control form-control-sm" placeholder="Uraian singkat materi yang diajarkan" value="${escapeHTML(editJurnal?.materi_pokok || '')}">
        </div>

        <div class="mb-3">
          <label class="form-label small fw-bold">Catatan Kejadian / Hambatan KBM (Opsional)</label>
          <input type="text" id="jrn_catatan" class="form-control form-control-sm" placeholder="Catatan khusus selama pembelajaran" value="${escapeHTML(editJurnal?.catatan || '')}">
        </div>

        <div class="d-flex justify-content-between align-items-center bg-light p-2 border rounded-top">
          <span class="small fw-bold text-success"><i class="bi bi-check2-square me-1"></i>Daftar Presensi Siswa (H / S / I / A)</span>
          <button type="button" class="btn btn-outline-success btn-sm py-0" id="btnSetAllHadir">Set Semua Hadir (H)</button>
        </div>
        <div id="siswaChecklistBox" class="border border-top-0 rounded-bottom p-2" style="max-height:260px;overflow-y:auto;">
          <div class="text-center text-muted small py-3">Pilih kelas terlebih dahulu untuk memuat daftar siswa.</div>
        </div>
      </div>
    `,
    showCancelButton: true,
    confirmButtonText: 'Simpan Jurnal & Absensi',
    confirmButtonColor: '#047857',
    didOpen: () => {
      const renderSiswaChecklist = kelasVal => {
        const box = document.getElementById('siswaChecklistBox');
        const kClean = String(kelasVal || '').trim().toLowerCase();
        const students = siswa_list.filter(s => s.kelas.toLowerCase() === kClean);

        if (students.length === 0) {
          box.innerHTML = `<div class="text-center text-muted small py-3">Tidak ditemukan data siswa aktif pada kelas "${escapeHTML(kelasVal)}". Jurnal tetap dapat disimpan.</div>`;
          return;
        }

        box.innerHTML = `
          <table class="table table-sm align-middle mb-0">
            <thead class="table-light small">
              <tr>
                <th>No</th>
                <th>Nama Siswa</th>
                <th class="text-center">Status Kehadiran</th>
                <th>Keterangan</th>
              </tr>
            </thead>
            <tbody>
              ${students.map((s, idx) => {
                const prev = existingMap[s.id_siswa];
                const curStatus = prev ? prev.status : 'H';
                const curKet = prev ? prev.keterangan : '';
                return `
                  <tr class="siswa-absen-row" data-id="${s.id_siswa}" data-nama="${escapeHTML(s.nama_lengkap)}">
                    <td class="small">${idx + 1}</td>
                    <td class="small fw-semibold">${escapeHTML(s.nama_lengkap)}</td>
                    <td class="text-center text-nowrap">
                      ${['H', 'S', 'I', 'A'].map(st => `
                        <label class="me-1 small" style="cursor:pointer;">
                          <input type="radio" name="st_${s.id_siswa}" value="${st}" ${curStatus === st ? 'checked' : ''}> ${st}
                        </label>
                      `).join('')}
                    </td>
                    <td>
                      <input type="text" class="form-control form-control-sm py-0 ket-siswa" placeholder="Ket..." value="${escapeHTML(curKet)}">
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        `;
      };

      const kelasInput = document.getElementById('jrn_kelas');
      if (kelasInput.value) renderSiswaChecklist(kelasInput.value);
      kelasInput.addEventListener('change', e => renderSiswaChecklist(e.target.value));
      kelasInput.addEventListener('input', e => renderSiswaChecklist(e.target.value));

      document.getElementById('btnSetAllHadir').addEventListener('click', () => {
        document.querySelectorAll('#siswaChecklistBox input[type="radio"][value="H"]').forEach(r => {
          r.checked = true;
        });
      });
    },
    preConfirm: () => {
      const absensiSiswa = [];
      document.querySelectorAll('.siswa-absen-row').forEach(row => {
        const idSiswa = row.dataset.id;
        const namaSiswa = row.dataset.nama;
        const checked = row.querySelector(`input[name="st_${idSiswa}"]:checked`);
        const ket = row.querySelector('.ket-siswa')?.value || '';
        absensiSiswa.push({
          id_siswa: idSiswa,
          nama_siswa: namaSiswa,
          status: checked ? checked.value : 'H',
          keterangan: ket.trim()
        });
      });

      return {
        id_jurnal: editJurnal?.id_jurnal || '',
        tanggal: document.getElementById('jrn_tgl').value,
        kelas: document.getElementById('jrn_kelas').value.trim(),
        jam_ke: document.getElementById('jrn_jam').value.trim(),
        mapel: document.getElementById('jrn_mapel').value.trim(),
        metode: document.getElementById('jrn_metode').value,
        materi_pokok: document.getElementById('jrn_materi').value.trim(),
        catatan: document.getElementById('jrn_catatan').value.trim(),
        absensi_siswa: absensiSiswa
      };
    }
  }).then(async res => {
    if (res.isConfirmed) {
      const saveRes = await apiCall('save_jurnal', res.value, true);
      if (saveRes?.success) {
        Swal.fire('Berhasil', saveRes.message, 'success');
        renderAkademikGuru(parentContainer);
      } else {
        Swal.fire('Gagal', saveRes?.message || 'Terjadi kesalahan.', 'error');
      }
    }
  });
}

// ==================== TAB 2: REKAP KEHADIRAN SISWA ====================

async function renderTabRekapSiswa(el) {
  const { kelas_list, mapel_list } = akademikState;

  el.innerHTML = `
    <div class="card card-emerald">
      <div class="card-body">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div class="d-flex flex-wrap gap-2">
            <input type="month" id="rekapSiswaBulan" class="form-control form-control-sm w-auto" value="${selectedMonth}">
            <select id="rekapSiswaKelas" class="form-select form-select-sm w-auto">
              <option value="">Semua Kelas</option>
              ${kelas_list.map(k => `<option value="${escapeHTML(k)}">${escapeHTML(k)}</option>`).join('')}
            </select>
            <select id="rekapSiswaMapel" class="form-select form-select-sm w-auto">
              <option value="">Semua Mata Pelajaran</option>
              ${mapel_list.map(m => `<option value="${escapeHTML(m)}">${escapeHTML(m)}</option>`).join('')}
            </select>
            <button class="btn btn-emerald btn-sm" id="btnLoadRekapSiswa"><i class="bi bi-search me-1"></i>Tampilkan</button>
          </div>
          <div class="d-flex gap-2">
            <button class="btn btn-outline-success btn-sm" id="btnExportRekapSiswa"><i class="bi bi-file-earmark-excel me-1"></i>Export Excel</button>
            <button class="btn btn-outline-dark btn-sm" id="btnPrintRekapSiswa"><i class="bi bi-printer me-1"></i>Cetak A4</button>
          </div>
        </div>

        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead class="table-light">
              <tr>
                <th>No</th>
                <th>NIS</th>
                <th>Nama Siswa</th>
                <th>Kelas</th>
                <th class="text-center text-success">Hadir (H)</th>
                <th class="text-center text-primary">Sakit (S)</th>
                <th class="text-center text-info">Izin (I)</th>
                <th class="text-center text-danger">Alpha (A)</th>
                <th class="text-center">Kehadiran</th>
              </tr>
            </thead>
            <tbody id="tbodyRekapSiswa">
              <tr><td colspan="9" class="text-center text-muted py-4">Memuat rekap...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  let currentRekapList = [];

  const loadData = async () => {
    const bulan = document.getElementById('rekapSiswaBulan').value;
    const kelas = document.getElementById('rekapSiswaKelas').value;
    const mapel = document.getElementById('rekapSiswaMapel').value;

    const tbody = document.getElementById('tbodyRekapSiswa');
    tbody.innerHTML = `<tr><td colspan="9" class="text-center py-4"><div class="spinner-border spinner-border-sm text-success"></div> Memuat rekap...</td></tr>`;

    const res = await apiCall('get_rekap_absensi_siswa', { bulan, kelas, mapel });
    if (!res?.success) {
      tbody.innerHTML = `<tr><td colspan="9" class="text-center text-danger py-4">${escapeHTML(res?.message || 'Gagal memuat.')}</td></tr>`;
      return;
    }

    currentRekapList = res.data.rekap || [];
    if (currentRekapList.length === 0) {
      tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted py-4">Belum ada data presensi siswa untuk filter ini.</td></tr>`;
      return;
    }

    tbody.innerHTML = currentRekapList.map((r, i) => `
      <tr>
        <td>${i + 1}</td>
        <td><code>${escapeHTML(r.nis)}</code></td>
        <td class="fw-semibold">${escapeHTML(r.nama_siswa)}</td>
        <td>${escapeHTML(r.kelas)}</td>
        <td class="text-center fw-bold text-success">${r.H}</td>
        <td class="text-center fw-bold text-primary">${r.S}</td>
        <td class="text-center fw-bold text-info">${r.I}</td>
        <td class="text-center fw-bold text-danger">${r.A}</td>
        <td class="text-center">
          <span class="badge ${r.persentase >= 80 ? 'bg-success' : (r.persentase >= 60 ? 'bg-warning text-dark' : 'bg-danger')}">${r.persentase}%</span>
        </td>
      </tr>
    `).join('');
  };

  await loadData();
  document.getElementById('btnLoadRekapSiswa').addEventListener('click', loadData);

  document.getElementById('btnExportRekapSiswa').addEventListener('click', () => {
    const data = currentRekapList.map((r, i) => ({
      No: i + 1,
      NIS: r.nis,
      Nama_Siswa: r.nama_siswa,
      Kelas: r.kelas,
      Hadir: r.H,
      Sakit: r.S,
      Izin: r.I,
      Alpha: r.A,
      Persentase_Hadir: r.persentase + '%'
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rekap_Absensi_Siswa');
    XLSX.writeFile(wb, `Rekap_Absensi_Siswa_${document.getElementById('rekapSiswaBulan').value}.xlsx`);
  });

  document.getElementById('btnPrintRekapSiswa').addEventListener('click', () => {
    const bulanVal = document.getElementById('rekapSiswaBulan').value;
    const kelasVal = document.getElementById('rekapSiswaKelas').value || 'Semua Kelas';
    const mapelVal = document.getElementById('rekapSiswaMapel').value || 'Semua Mata Pelajaran';

    const rowsHtml = currentRekapList.map((r, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td>${escapeHTML(r.nis)}</td>
        <td>${escapeHTML(r.nama_siswa)}</td>
        <td>${escapeHTML(r.kelas)}</td>
        <td style="text-align:center;">${r.H}</td>
        <td style="text-align:center;">${r.S}</td>
        <td style="text-align:center;">${r.I}</td>
        <td style="text-align:center;">${r.A}</td>
        <td style="text-align:center;">${r.persentase}%</td>
      </tr>
    `).join('');

    const table = `
      <p style="margin-bottom:8px;">
        <strong>Bulan:</strong> ${escapeHTML(bulanVal)} |
        <strong>Kelas:</strong> ${escapeHTML(kelasVal)} |
        <strong>Mapel:</strong> ${escapeHTML(mapelVal)}
      </p>
      <table class="print-table">
        <thead>
          <tr>
            <th>No</th>
            <th>NIS</th>
            <th>Nama Peserta Didik</th>
            <th>Kelas</th>
            <th>H</th>
            <th>S</th>
            <th>I</th>
            <th>A</th>
            <th>%</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
    printDocumentA4('REKAPITULASI KEHADIRAN PESERTA DIDIK', table, 'Mengetahui,\nKepala Sekolah', 'Guru Pengampu / Wali Kelas');
  });
}
