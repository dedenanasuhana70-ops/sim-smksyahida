import { apiCall } from '../api.js';
import { hasPermission } from '../auth.js';
import { escapeHTML, printDocumentA4 } from '../utils.js';

let adminState = {
  today_date: '',
  surat_list: [],
  inventaris_list: []
};

let activeTab = 'surat';
let selectedMonth = '';

function compressAttachment(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file.'));
    reader.onload = e => {
      const img = new Image();
      img.onerror = () => reject(new Error('File bukan gambar valid (PNG/JPG).'));
      img.onload = () => {
        const maxDim = 420;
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

export async function renderAdministrasiSekolah(container) {
  if (!hasPermission('administrasi', 'view')) {
    container.innerHTML = `<div class="alert alert-danger">Anda tidak memiliki akses ke menu Administrasi Sekolah.</div>`;
    return;
  }

  container.innerHTML = `<div class="text-center py-5"><div class="spinner-border text-success"></div><div class="mt-2 small text-muted">Memuat Data Administrasi...</div></div>`;
  const res = await apiCall('get_administrasi_data', { bulan: selectedMonth });
  if (!res || !res.success) {
    container.innerHTML = `<div class="alert alert-danger">${escapeHTML(res?.message || 'Gagal memuat data administrasi.')}</div>`;
    return;
  }

  adminState = res.data;

  container.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
      <div>
        <h4 class="fw-bold text-success mb-0"><i class="bi bi-folder-fill me-2"></i>Administrasi Sekolah</h4>
        <small class="text-muted">Buku Agenda Surat Masuk/Keluar & Inventaris Sarana Prasarana</small>
      </div>
    </div>

    <ul class="nav nav-pills mb-3 gap-1" id="adminTabs">
      <li class="nav-item">
        <button class="nav-link ${activeTab === 'surat' ? 'active bg-success' : 'text-success bg-white border'}" data-tab="surat">
          <i class="bi bi-envelope-open me-1"></i>Agenda Surat (${adminState.surat_list.length})
        </button>
      </li>
      <li class="nav-item">
        <button class="nav-link ${activeTab === 'inventaris' ? 'active bg-success' : 'text-success bg-white border'}" data-tab="inventaris">
          <i class="bi bi-box-seam me-1"></i>Inventaris & Sarpras (${adminState.inventaris_list.length})
        </button>
      </li>
    </ul>

    <div id="adminTabBody"></div>
  `;

  container.querySelectorAll('#adminTabs button').forEach(btn => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab;
      renderAdministrasiSekolah(container);
    });
  });

  const bodyEl = document.getElementById('adminTabBody');
  if (activeTab === 'surat') renderTabSurat(bodyEl, container);
  else if (activeTab === 'inventaris') renderTabInventaris(bodyEl, container);
}

// ==================== TAB 1: AGENDA SURAT MASUK & KELUAR ====================

function renderTabSurat(el, parentContainer) {
  const { surat_list, today_date } = adminState;
  const canCreate = hasPermission('administrasi', 'create');
  const canEdit = hasPermission('administrasi', 'edit');
  const canDelete = hasPermission('administrasi', 'delete');

  el.innerHTML = `
    <div class="card card-emerald">
      <div class="card-body">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div class="d-flex flex-wrap gap-2">
            <select id="filterJenisSurat" class="form-select form-select-sm w-auto">
              <option value="">Semua Surat</option>
              <option value="MASUK">SURAT MASUK</option>
              <option value="KELUAR">SURAT KELUAR</option>
            </select>
            <input type="month" id="filterBulanSurat" class="form-control form-control-sm w-auto" value="${selectedMonth}" title="Filter Bulan">
            <input type="text" id="searchSurat" class="form-control form-control-sm w-auto" placeholder="Cari nomor, instansi, perihal...">
          </div>
          <div class="d-flex flex-wrap gap-2">
            ${canCreate ? `<button class="btn btn-emerald btn-sm" id="btnAddSurat"><i class="bi bi-plus-circle me-1"></i>Catat Surat</button>` : ''}
            <button class="btn btn-outline-success btn-sm" id="btnExportSurat"><i class="bi bi-file-earmark-excel me-1"></i>Export Excel</button>
            <button class="btn btn-outline-dark btn-sm" id="btnPrintSurat"><i class="bi bi-printer me-1"></i>Cetak Agenda A4</button>
          </div>
        </div>

        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead class="table-light">
              <tr>
                <th>Jenis</th>
                <th>Nomor & Tgl Surat</th>
                <th>Asal / Tujuan</th>
                <th>Perihal & Disposisi</th>
                <th>Arsip</th>
                <th class="text-end">Aksi</th>
              </tr>
            </thead>
            <tbody id="tbodySurat"></tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const getFiltered = () => {
    const jns = document.getElementById('filterJenisSurat')?.value || '';
    const q = (document.getElementById('searchSurat')?.value || '').toLowerCase();
    return surat_list.filter(s => {
      if (jns && s.jenis !== jns) return false;
      return String(s.nomor_surat).toLowerCase().includes(q) ||
        String(s.asal_tujuan).toLowerCase().includes(q) ||
        String(s.perihal).toLowerCase().includes(q);
    });
  };

  const renderTable = () => {
    const list = getFiltered();
    const tbody = document.getElementById('tbodySurat');
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted py-4">Belum ada catatan agenda surat.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map(s => `
      <tr>
        <td><span class="badge ${s.jenis === 'MASUK' ? 'bg-primary' : 'bg-warning text-dark'}">${escapeHTML(s.jenis)}</span></td>
        <td class="text-nowrap">
          <div class="fw-bold">${escapeHTML(s.nomor_surat)}</div>
          <small class="text-muted">Tgl Surat: ${escapeHTML(s.tgl_surat)}</small>
        </td>
        <td class="fw-semibold">${escapeHTML(s.asal_tujuan)}</td>
        <td class="small">
          <div>${escapeHTML(s.perihal)}</div>
          <div class="text-muted"><strong>Disposisi:</strong> ${escapeHTML(s.disposisi)}</div>
        </td>
        <td>
          ${s.file_url
            ? `<button class="btn btn-sm btn-outline-success py-0 px-2 btn-view-surat" data-img="${escapeHTML(s.file_url)}" data-no="${escapeHTML(s.nomor_surat)}"><i class="bi bi-file-image"></i></button>`
            : '-'}
        </td>
        <td class="text-end text-nowrap">
          ${canEdit ? `<button class="btn btn-sm btn-outline-success me-1 btn-edit-surat" data-id="${s.id_surat}"><i class="bi bi-pencil"></i></button>` : ''}
          ${canDelete ? `<button class="btn btn-sm btn-outline-danger btn-del-surat" data-id="${s.id_surat}"><i class="bi bi-trash"></i></button>` : ''}
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('.btn-view-surat').forEach(btn => {
      btn.addEventListener('click', () => {
        Swal.fire({ title: 'Arsip Surat: ' + btn.dataset.no, imageUrl: btn.dataset.img, confirmButtonColor: '#047857' });
      });
    });

    tbody.querySelectorAll('.btn-edit-surat').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = surat_list.find(x => x.id_surat === btn.dataset.id);
        openSuratModal(item);
      });
    });

    tbody.querySelectorAll('.btn-del-surat').forEach(btn => {
      btn.addEventListener('click', async () => {
        const conf = await Swal.fire({
          title: 'Hapus Agenda Surat?',
          icon: 'warning',
          showCancelButton: true,
          confirmButtonColor: '#dc2626',
          confirmButtonText: 'Hapus'
        });
        if (conf.isConfirmed) {
          const r = await apiCall('delete_agenda_surat', { id_surat: btn.dataset.id }, true);
          if (r?.success) {
            Swal.fire('Terhapus', r.message, 'success');
            renderAdministrasiSekolah(parentContainer);
          }
        }
      });
    });
  };

  const openSuratModal = (editItem = null) => {
    let lampiranDataUrl = editItem?.file_url || '';

    Swal.fire({
      title: editItem ? 'Edit Agenda Surat' : 'Catat Agenda Surat Baru',
      width: 620,
      html: `
        <div class="text-start">
          <div class="row g-2 mb-2">
            <div class="col-5">
              <label class="form-label small fw-bold">Jenis Surat *</label>
              <select id="srt_jenis" class="form-select">
                <option value="MASUK" ${editItem?.jenis !== 'KELUAR' ? 'selected' : ''}>SURAT MASUK</option>
                <option value="KELUAR" ${editItem?.jenis === 'KELUAR' ? 'selected' : ''}>SURAT KELUAR</option>
              </select>
            </div>
            <div class="col-7">
              <label class="form-label small fw-bold">Nomor Surat *</label>
              <input id="srt_nomor" class="form-control" placeholder="421.5/012/SMK-SYH/2026" value="${escapeHTML(editItem?.nomor_surat || '')}">
            </div>
          </div>
          <div class="row g-2 mb-2">
            <div class="col-6">
              <label class="form-label small fw-bold">Tanggal Surat *</label>
              <input type="date" id="srt_tgl" class="form-control" value="${escapeHTML(editItem?.tgl_surat || today_date)}">
            </div>
            <div class="col-6">
              <label class="form-label small fw-bold">Tanggal Terima / Kirim</label>
              <input type="date" id="srt_tgl_tk" class="form-control" value="${escapeHTML(editItem?.tgl_terima_kirim || today_date)}">
            </div>
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">Asal Surat (Pengirim) / Tujuan Surat *</label>
            <input id="srt_asal" class="form-control" placeholder="Contoh: Dinas Pendidikan Prov. Jawa Barat" value="${escapeHTML(editItem?.asal_tujuan || '')}">
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">Perihal / Isi Ringkas *</label>
            <textarea id="srt_perihal" class="form-control" rows="2">${escapeHTML(editItem?.perihal || '')}</textarea>
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">Disposisi / Keterangan</label>
            <input id="srt_disp" class="form-control" placeholder="Contoh: Diteruskan ke Waka Kurikulum" value="${escapeHTML(editItem?.disposisi || '')}">
          </div>
          <div>
            <label class="form-label small fw-bold">Foto / Scan Dokumen Surat (Opsional)</label>
            <input type="file" id="srt_file" class="form-control form-control-sm" accept="image/*">
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Simpan',
      confirmButtonColor: '#047857',
      didOpen: () => {
        document.getElementById('srt_file').addEventListener('change', async e => {
          const f = e.target.files?.[0];
          if (f) lampiranDataUrl = await compressAttachment(f);
        });
      },
      preConfirm: () => ({
        id_surat: editItem?.id_surat || '',
        jenis: document.getElementById('srt_jenis').value,
        nomor_surat: document.getElementById('srt_nomor').value.trim(),
        tgl_surat: document.getElementById('srt_tgl').value,
        tgl_terima_kirim: document.getElementById('srt_tgl_tk').value,
        asal_tujuan: document.getElementById('srt_asal').value.trim(),
        perihal: document.getElementById('srt_perihal').value.trim(),
        disposisi: document.getElementById('srt_disp').value.trim() || '-',
        file_url: lampiranDataUrl
      })
    }).then(async res => {
      if (res.isConfirmed) {
        const save = await apiCall('save_agenda_surat', res.value, true);
        if (save?.success) {
          Swal.fire('Tersimpan', save.message, 'success');
          renderAdministrasiSekolah(parentContainer);
        } else {
          Swal.fire('Gagal', save?.message || 'Error', 'error');
        }
      }
    });
  };

  renderTable();
  document.getElementById('filterJenisSurat').addEventListener('change', renderTable);
  document.getElementById('searchSurat').addEventListener('input', renderTable);
  document.getElementById('filterBulanSurat').addEventListener('change', e => {
    selectedMonth = e.target.value;
    renderAdministrasiSekolah(parentContainer);
  });
  document.getElementById('btnAddSurat')?.addEventListener('click', () => openSuratModal(null));

  document.getElementById('btnExportSurat').addEventListener('click', () => {
    const data = getFiltered().map((s, i) => ({
      No: i + 1,
      Jenis: s.jenis,
      Nomor_Surat: s.nomor_surat,
      Tanggal_Surat: s.tgl_surat,
      Tanggal_Terima_Kirim: s.tgl_terima_kirim,
      Asal_Tujuan: s.asal_tujuan,
      Perihal: s.perihal,
      Disposisi: s.disposisi,
      Petugas: s.dicatat_oleh
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Agenda_Surat');
    XLSX.writeFile(wb, 'Agenda_Surat_SMK_Syahida.xlsx');
  });

  document.getElementById('btnPrintSurat').addEventListener('click', () => {
    const list = getFiltered();
    const rowsHtml = list.map((s, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td style="text-align:center;">${escapeHTML(s.jenis)}</td>
        <td>${escapeHTML(s.nomor_surat)}<br><small>${escapeHTML(s.tgl_surat)}</small></td>
        <td>${escapeHTML(s.asal_tujuan)}</td>
        <td>${escapeHTML(s.perihal)}</td>
        <td>${escapeHTML(s.disposisi)}</td>
      </tr>
    `).join('');
    const table = `
      <table class="print-table">
        <thead>
          <tr><th>No</th><th>Jenis</th><th>Nomor & Tanggal</th><th>Asal / Tujuan</th><th>Perihal</th><th>Disposisi</th></tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
    printDocumentA4('BUKU AGENDA SURAT MASUK DAN SURAT KELUAR', table, 'Mengetahui,\nKepala Sekolah', 'Kepala Tata Usaha');
  });
}

// ==================== TAB 2: INVENTARIS & SARPRAS ====================

function renderTabInventaris(el, parentContainer) {
  const { inventaris_list } = adminState;
  const canCreate = hasPermission('administrasi', 'create');
  const canEdit = hasPermission('administrasi', 'edit');
  const canDelete = hasPermission('administrasi', 'delete');

  const totalUnit = inventaris_list.reduce((s, b) => s + Number(b.jumlah || 0), 0);
  const unitBaik = inventaris_list.filter(b => b.kondisi === 'Baik').reduce((s, b) => s + Number(b.jumlah || 0), 0);
  const unitRusak = totalUnit - unitBaik;

  el.innerHTML = `
    <div class="row g-2 mb-3">
      <div class="col-4">
        <div class="card card-emerald p-3">
          <div class="small text-muted">Total Unit Aset</div>
          <div class="fs-4 fw-bold text-success">${totalUnit}</div>
        </div>
      </div>
      <div class="col-4">
        <div class="card card-emerald p-3">
          <div class="small text-muted">Kondisi Baik</div>
          <div class="fs-4 fw-bold text-primary">${unitBaik}</div>
        </div>
      </div>
      <div class="col-4">
        <div class="card card-emerald p-3">
          <div class="small text-muted">Perlu Perbaikan / Rusak</div>
          <div class="fs-4 fw-bold text-danger">${unitRusak}</div>
        </div>
      </div>
    </div>

    <div class="card card-emerald">
      <div class="card-body">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div class="d-flex flex-wrap gap-2">
            <input type="text" id="searchInv" class="form-control form-control-sm w-auto" placeholder="Cari kode, nama barang, ruang...">
            <select id="filterKondisiInv" class="form-select form-select-sm w-auto">
              <option value="">Semua Kondisi</option>
              <option value="Baik">Baik</option>
              <option value="Rusak Ringan">Rusak Ringan</option>
              <option value="Rusak Berat">Rusak Berat</option>
            </select>
          </div>
          <div class="d-flex flex-wrap gap-2">
            ${canCreate ? `<button class="btn btn-emerald btn-sm" id="btnAddInv"><i class="bi bi-plus-circle me-1"></i>Tambah Barang</button>` : ''}
            <button class="btn btn-outline-success btn-sm" id="btnExportInv"><i class="bi bi-file-earmark-excel me-1"></i>Export Excel</button>
            <button class="btn btn-outline-dark btn-sm" id="btnPrintInv"><i class="bi bi-printer me-1"></i>Cetak Inventaris A4</button>
          </div>
        </div>

        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead class="table-light">
              <tr>
                <th>Kode</th>
                <th>Nama Barang & Kategori</th>
                <th class="text-center">Jumlah</th>
                <th>Kondisi</th>
                <th>Lokasi / Ruang</th>
                <th>Tahun & Sumber</th>
                <th class="text-end">Aksi</th>
              </tr>
            </thead>
            <tbody id="tbodyInv"></tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const getFiltered = () => {
    const q = (document.getElementById('searchInv')?.value || '').toLowerCase();
    const knd = document.getElementById('filterKondisiInv')?.value || '';
    return inventaris_list.filter(b => {
      if (knd && b.kondisi !== knd) return false;
      return String(b.kode_barang).toLowerCase().includes(q) ||
        String(b.nama_barang).toLowerCase().includes(q) ||
        String(b.lokasi).toLowerCase().includes(q);
    });
  };

  const renderTable = () => {
    const list = getFiltered();
    const tbody = document.getElementById('tbodyInv');
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted py-4">Belum ada data inventaris barang.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map(b => {
      const badgeKnd = b.kondisi === 'Baik' ? 'bg-success' : (b.kondisi === 'Rusak Ringan' ? 'bg-warning text-dark' : 'bg-danger');
      return `
        <tr>
          <td><code>${escapeHTML(b.kode_barang)}</code></td>
          <td>
            <div class="fw-semibold">${escapeHTML(b.nama_barang)}</div>
            <small class="text-muted">${escapeHTML(b.kategori)}</small>
          </td>
          <td class="text-center fw-bold">${b.jumlah}</td>
          <td><span class="badge ${badgeKnd}">${escapeHTML(b.kondisi)}</span></td>
          <td>${escapeHTML(b.lokasi)}</td>
          <td class="small">${escapeHTML(b.tahun_perolehan)} (${escapeHTML(b.sumber_dana)})</td>
          <td class="text-end text-nowrap">
            ${canEdit ? `<button class="btn btn-sm btn-outline-success me-1 btn-edit-inv" data-id="${b.id_barang}"><i class="bi bi-pencil"></i></button>` : ''}
            ${canDelete ? `<button class="btn btn-sm btn-outline-danger btn-del-inv" data-id="${b.id_barang}"><i class="bi bi-trash"></i></button>` : ''}
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('.btn-edit-inv').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = inventaris_list.find(x => x.id_barang === btn.dataset.id);
        openInvModal(item);
      });
    });

    tbody.querySelectorAll('.btn-del-inv').forEach(btn => {
      btn.addEventListener('click', async () => {
        const conf = await Swal.fire({
          title: 'Hapus Barang Inventaris?',
          icon: 'warning',
          showCancelButton: true,
          confirmButtonColor: '#dc2626',
          confirmButtonText: 'Hapus'
        });
        if (conf.isConfirmed) {
          const r = await apiCall('delete_inventaris', { id_barang: btn.dataset.id }, true);
          if (r?.success) {
            Swal.fire('Terhapus', r.message, 'success');
            renderAdministrasiSekolah(parentContainer);
          }
        }
      });
    });
  };

  const openInvModal = (editItem = null) => {
    Swal.fire({
      title: editItem ? 'Edit Barang Inventaris' : 'Tambah Barang Inventaris',
      width: 620,
      html: `
        <div class="text-start">
          <div class="row g-2 mb-2">
            <div class="col-5">
              <label class="form-label small fw-bold">Kode Barang</label>
              <input id="inv_kode" class="form-control" placeholder="INV-LAB-01" value="${escapeHTML(editItem?.kode_barang || '')}">
            </div>
            <div class="col-7">
              <label class="form-label small fw-bold">Nama Barang *</label>
              <input id="inv_nama" class="form-control" placeholder="Komputer PC Core i5" value="${escapeHTML(editItem?.nama_barang || '')}">
            </div>
          </div>
          <div class="row g-2 mb-2">
            <div class="col-5">
              <label class="form-label small fw-bold">Kategori</label>
              <select id="inv_kat" class="form-select">
                ${['Peralatan & Mesin', 'Mebelair / Furniture', 'Alat Praktik Kejuruan', 'Elektronik & Jaringan', 'Buku & Perpustakaan', 'Lainnya'].map(k => `<option value="${k}" ${editItem?.kategori === k ? 'selected' : ''}>${k}</option>`).join('')}
              </select>
            </div>
            <div class="col-3">
              <label class="form-label small fw-bold">Jumlah *</label>
              <input type="number" id="inv_jml" class="form-control" min="1" value="${escapeHTML(editItem?.jumlah || '1')}">
            </div>
            <div class="col-4">
              <label class="form-label small fw-bold">Kondisi</label>
              <select id="inv_kondisi" class="form-select">
                ${['Baik', 'Rusak Ringan', 'Rusak Berat'].map(c => `<option value="${c}" ${editItem?.kondisi === c ? 'selected' : ''}>${c}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="row g-2 mb-2">
            <div class="col-5">
              <label class="form-label small fw-bold">Lokasi / Ruangan</label>
              <input id="inv_lokasi" class="form-control" placeholder="Lab TKJ 1" value="${escapeHTML(editItem?.lokasi || '')}">
            </div>
            <div class="col-3">
              <label class="form-label small fw-bold">Tahun</label>
              <input id="inv_tahun" class="form-control" placeholder="2026" value="${escapeHTML(editItem?.tahun_perolehan || '2026')}">
            </div>
            <div class="col-4">
              <label class="form-label small fw-bold">Sumber Dana</label>
              <input id="inv_sumber" class="form-control" placeholder="BOS / Yayasan" value="${escapeHTML(editItem?.sumber_dana || 'BOS')}">
            </div>
          </div>
          <div>
            <label class="form-label small fw-bold">Keterangan</label>
            <input id="inv_ket" class="form-control" value="${escapeHTML(editItem?.keterangan || '')}">
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Simpan',
      confirmButtonColor: '#047857',
      preConfirm: () => ({
        id_barang: editItem?.id_barang || '',
        kode_barang: document.getElementById('inv_kode').value.trim() || '-',
        nama_barang: document.getElementById('inv_nama').value.trim(),
        kategori: document.getElementById('inv_kat').value,
        jumlah: Number(document.getElementById('inv_jml').value || 0),
        kondisi: document.getElementById('inv_kondisi').value,
        lokasi: document.getElementById('inv_lokasi').value.trim() || '-',
        tahun_perolehan: document.getElementById('inv_tahun').value.trim() || '-',
        sumber_dana: document.getElementById('inv_sumber').value.trim() || '-',
        keterangan: document.getElementById('inv_ket').value.trim() || '-'
      })
    }).then(async res => {
      if (res.isConfirmed) {
        const save = await apiCall('save_inventaris', res.value, true);
        if (save?.success) {
          Swal.fire('Tersimpan', save.message, 'success');
          renderAdministrasiSekolah(parentContainer);
        } else {
          Swal.fire('Gagal', save?.message || 'Error', 'error');
        }
      }
    });
  };

  renderTable();
  document.getElementById('searchInv').addEventListener('input', renderTable);
  document.getElementById('filterKondisiInv').addEventListener('change', renderTable);
  document.getElementById('btnAddInv')?.addEventListener('click', () => openInvModal(null));

  document.getElementById('btnExportInv').addEventListener('click', () => {
    const data = getFiltered().map((b, i) => ({
      No: i + 1,
      Kode_Barang: b.kode_barang,
      Nama_Barang: b.nama_barang,
      Kategori: b.kategori,
      Jumlah: b.jumlah,
      Kondisi: b.kondisi,
      Lokasi: b.lokasi,
      Tahun_Perolehan: b.tahun_perolehan,
      Sumber_Dana: b.sumber_dana,
      Keterangan: b.keterangan
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Inventaris_Sarpras');
    XLSX.writeFile(wb, 'Inventaris_Sarpras_SMK_Syahida.xlsx');
  });

  document.getElementById('btnPrintInv').addEventListener('click', () => {
    const list = getFiltered();
    const rowsHtml = list.map((b, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td>${escapeHTML(b.kode_barang)}</td>
        <td>${escapeHTML(b.nama_barang)}</td>
        <td style="text-align:center;">${b.jumlah}</td>
        <td style="text-align:center;">${escapeHTML(b.kondisi)}</td>
        <td>${escapeHTML(b.lokasi)}</td>
        <td>${escapeHTML(b.tahun_perolehan)} (${escapeHTML(b.sumber_dana)})</td>
      </tr>
    `).join('');
    const table = `
      <table class="print-table">
        <thead>
          <tr><th>No</th><th>Kode</th><th>Nama Barang</th><th>Jml</th><th>Kondisi</th><th>Lokasi</th><th>Tahun / Sumber</th></tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
    printDocumentA4('DAFTAR INVENTARIS SARANA DAN PRASARANA SEKOLAH', table, 'Mengetahui,\nKepala Sekolah', 'Waka Sarpras / TU');
  });
}
