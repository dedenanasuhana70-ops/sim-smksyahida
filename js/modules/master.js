import { apiCall } from '../api.js';
import { AuthState, hasPermission } from '../auth.js';
import { escapeHTML, printDocumentA4 } from '../utils.js';

let masterCache = {
  profil_sekolah: {},
  gtk: [],
  siswa: [],
  referensi: []
};

let activeTab = 'profil';

function compressLogoToDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = evt => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak valid.'));
      img.onload = () => {
        const tryEncode = (maxDim, mime, quality) => {
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w > h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          return canvas.toDataURL(mime, quality);
        };

        let dataUrl = tryEncode(180, 'image/png');
        if (dataUrl.length > 45000) {
          dataUrl = tryEncode(140, 'image/png');
        }
        if (dataUrl.length > 45000) {
          dataUrl = tryEncode(160, 'image/webp', 0.85);
        }
        if (dataUrl.length > 45000) {
          dataUrl = tryEncode(150, 'image/jpeg', 0.8);
        }
        resolve(dataUrl);
      };
      img.src = evt.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function generateAndDownloadPWAIcons(logoSrc) {
  return new Promise((resolve, reject) => {
    if (!logoSrc) {
      reject(new Error('Unggah logo sekolah terlebih dahulu sebelum membuat ikon PWA.'));
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onerror = () => reject(new Error('Gagal memuat gambar logo untuk konversi ikon.'));
    img.onload = () => {
      const sizes = [
        { size: 192, filename: 'icon-192.png' },
        { size: 512, filename: 'icon-512.png' }
      ];

      sizes.forEach((item, idx) => {
        const canvas = document.createElement('canvas');
        canvas.width = item.size;
        canvas.height = item.size;
        const ctx = canvas.getContext('2d');

        // Latar putih bersih dengan sudut rapi agar ikon tidak terpotong di Android (maskable)
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, item.size, item.size);

        const padding = Math.round(item.size * 0.12);
        const avail = item.size - padding * 2;
        const scale = Math.min(avail / img.width, avail / img.height);
        const drawW = Math.round(img.width * scale);
        const drawH = Math.round(img.height * scale);
        const offsetX = Math.round((item.size - drawW) / 2);
        const offsetY = Math.round((item.size - drawH) / 2);

        ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

        setTimeout(() => {
          const link = document.createElement('a');
          link.download = item.filename;
          link.href = canvas.toDataURL('image/png');
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        }, idx * 400);
      });

      resolve();
    };
    img.src = logoSrc;
  });
}

export async function renderMasterData(container) {
  if (!hasPermission('master_data', 'view')) {
    container.innerHTML = `<div class="alert alert-danger">Anda tidak memiliki akses ke menu Master Data.</div>`;
    return;
  }

  container.innerHTML = `<div class="text-center py-5"><div class="spinner-border text-success"></div><div class="mt-2 small text-muted">Memuat Master Data...</div></div>`;
  const res = await apiCall('get_master_all');
  if (!res || !res.success) {
    container.innerHTML = `<div class="alert alert-danger">${escapeHTML(res?.message || 'Gagal memuat data master.')}</div>`;
    return;
  }

  masterCache = res.data;
  AuthState.profilSekolah = res.data.profil_sekolah;

  container.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
      <div>
        <h4 class="fw-bold text-success mb-0"><i class="bi bi-database-fill me-2"></i>Master Data & Profil Sekolah</h4>
        <small class="text-muted">Kelola Identitas Sekolah, GPS Presensi, Data GTK, Data Siswa & Referensi Akademik</small>
      </div>
    </div>

    <ul class="nav nav-pills mb-3 gap-1" id="masterTabs">
      <li class="nav-item">
        <button class="nav-link ${activeTab === 'profil' ? 'active bg-success' : 'text-success bg-white border'}" data-tab="profil">
          <i class="bi bi-building me-1"></i>Profil Sekolah
        </button>
      </li>
      <li class="nav-item">
        <button class="nav-link ${activeTab === 'gtk' ? 'active bg-success' : 'text-success bg-white border'}" data-tab="gtk">
          <i class="bi bi-person-badge me-1"></i>Data GTK (${masterCache.gtk.length})
        </button>
      </li>
      <li class="nav-item">
        <button class="nav-link ${activeTab === 'siswa' ? 'active bg-success' : 'text-success bg-white border'}" data-tab="siswa">
          <i class="bi bi-mortarboard me-1"></i>Data Siswa (${masterCache.siswa.length})
        </button>
      </li>
      <li class="nav-item">
        <button class="nav-link ${activeTab === 'referensi' ? 'active bg-success' : 'text-success bg-white border'}" data-tab="referensi">
          <i class="bi bi-tags me-1"></i>Referensi (${masterCache.referensi.length})
        </button>
      </li>
    </ul>

    <div id="masterTabContent"></div>
  `;

  container.querySelectorAll('#masterTabs button').forEach(btn => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab;
      renderMasterData(container);
    });
  });

  const tabContent = document.getElementById('masterTabContent');
  if (activeTab === 'profil') renderTabProfil(tabContent, container);
  else if (activeTab === 'gtk') renderTabGTK(tabContent, container);
  else if (activeTab === 'siswa') renderTabSiswa(tabContent, container);
  else if (activeTab === 'referensi') renderTabReferensi(tabContent, container);
}

// ==================== TAB 1: PROFIL SEKOLAH ====================

function renderTabProfil(el, parentContainer) {
  const p = masterCache.profil_sekolah || {};
  const canEdit = hasPermission('master_data', 'edit');
  const currentLogo = p.logo_url || '';

  el.innerHTML = `
    <div class="card card-emerald">
      <div class="card-body p-4">
        <form id="formProfilSekolah">
          <h6 class="fw-bold text-success border-bottom pb-2 mb-3">Identitas Lembaga & Kop Surat</h6>
          <div class="row g-3 mb-4">
            <div class="col-md-6">
              <label class="form-label small fw-bold">Nama Yayasan</label>
              <input type="text" class="form-control" name="nama_yayasan" value="${escapeHTML(p.nama_yayasan || '')}" ${!canEdit ? 'disabled' : ''}>
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-bold">Nama Sekolah</label>
              <input type="text" class="form-control" name="nama_sekolah" value="${escapeHTML(p.nama_sekolah || '')}" required ${!canEdit ? 'disabled' : ''}>
            </div>
            <div class="col-md-4">
              <label class="form-label small fw-bold">NPSN</label>
              <input type="text" class="form-control" name="npsn" value="${escapeHTML(p.npsn || '')}" ${!canEdit ? 'disabled' : ''}>
            </div>
            <div class="col-md-4">
              <label class="form-label small fw-bold">Tahun Ajaran Aktif</label>
              <input type="text" class="form-control" name="tahun_ajaran_aktif" value="${escapeHTML(p.tahun_ajaran_aktif || '2026/2027')}" ${!canEdit ? 'disabled' : ''}>
            </div>
            <div class="col-md-4">
              <label class="form-label small fw-bold">No. Telepon</label>
              <input type="text" class="form-control" name="telp" value="${escapeHTML(p.telp || '')}" ${!canEdit ? 'disabled' : ''}>
            </div>
            <div class="col-md-5">
              <label class="form-label small fw-bold">Email Sekolah</label>
              <input type="email" class="form-control" name="email" value="${escapeHTML(p.email || '')}" ${!canEdit ? 'disabled' : ''}>
            </div>
            <div class="col-md-7">
              <label class="form-label small fw-bold">Logo Sekolah (Unggah File PNG / JPG / WebP)</label>
              <div class="d-flex align-items-center gap-3 p-2 border rounded bg-light">
                <div id="logoPreviewBox" class="d-flex align-items-center justify-content-center bg-white border rounded" style="width:68px;height:68px;flex-shrink:0;overflow:hidden;">
                  ${currentLogo
                    ? `<img src="${escapeHTML(currentLogo)}" alt="Logo Sekolah" style="max-width:100%;max-height:100%;object-fit:contain;">`
                    : `<i class="bi bi-image text-muted fs-3"></i>`}
                </div>
                <div class="flex-grow-1">
                  <input type="hidden" name="logo_url" id="inpLogoData" value="${escapeHTML(currentLogo)}">
                  ${canEdit ? `
                    <input type="file" class="form-control form-control-sm mb-1" id="inpLogoFile" accept="image/png,image/jpeg,image/webp">
                    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-1">
                      <button type="button" class="btn btn-outline-success btn-sm py-0 px-2 ${!currentLogo ? 'd-none' : ''}" id="btnDownloadPWAIcons">
                        <i class="bi bi-phone me-1"></i>Unduh Ikon PWA (192 & 512 px)
                      </button>
                      <button type="button" class="btn btn-link btn-sm text-danger p-0 text-decoration-none ${!currentLogo ? 'd-none' : ''}" id="btnClearLogo">
                        <i class="bi bi-trash me-1"></i>Hapus Logo
                      </button>
                    </div>
                  ` : `<small class="text-muted">Logo sekolah untuk Kop Surat</small>`}
                </div>
              </div>
            </div>
            <div class="col-12">
              <label class="form-label small fw-bold">Alamat Lengkap Sekolah</label>
              <textarea class="form-control" name="alamat" rows="2" ${!canEdit ? 'disabled' : ''}>${escapeHTML(p.alamat || '')}</textarea>
            </div>
          </div>

          <h6 class="fw-bold text-success border-bottom pb-2 mb-3">Pejabat Penandatangan Laporan (A4)</h6>
          <div class="row g-3 mb-4">
            <div class="col-md-6">
              <label class="form-label small fw-bold">Nama Kepala Sekolah</label>
              <input type="text" class="form-control" name="nama_kepsek" value="${escapeHTML(p.nama_kepsek || '')}" ${!canEdit ? 'disabled' : ''}>
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-bold">NIP / NUPTK Kepala Sekolah</label>
              <input type="text" class="form-control" name="nip_kepsek" value="${escapeHTML(p.nip_kepsek || '')}" ${!canEdit ? 'disabled' : ''}>
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-bold">Nama Bendahara Sekolah</label>
              <input type="text" class="form-control" name="nama_bendahara" value="${escapeHTML(p.nama_bendahara || '')}" ${!canEdit ? 'disabled' : ''}>
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-bold">NIP / NUPTK Bendahara</label>
              <input type="text" class="form-control" name="nip_bendahara" value="${escapeHTML(p.nip_bendahara || '')}" ${!canEdit ? 'disabled' : ''}>
            </div>
          </div>

          <div class="d-flex justify-content-between align-items-center border-bottom pb-2 mb-3">
            <h6 class="fw-bold text-success mb-0">Titik Koordinat GPS & Jam Presensi GTK</h6>
            ${canEdit ? `<button type="button" class="btn btn-sm btn-outline-success" id="btnGetGPS"><i class="bi bi-crosshair me-1"></i>Ambil Koordinat Lokasi Ini</button>` : ''}
          </div>
          <div class="row g-3 mb-4">
            <div class="col-md-3">
              <label class="form-label small fw-bold">Latitude Sekolah</label>
              <input type="text" class="form-control" id="inpLat" name="lat_sekolah" value="${escapeHTML(p.lat_sekolah || '')}" ${!canEdit ? 'disabled' : ''}>
            </div>
            <div class="col-md-3">
              <label class="form-label small fw-bold">Longitude Sekolah</label>
              <input type="text" class="form-control" id="inpLng" name="lng_sekolah" value="${escapeHTML(p.lng_sekolah || '')}" ${!canEdit ? 'disabled' : ''}>
            </div>
            <div class="col-md-2">
              <label class="form-label small fw-bold">Radius (Meter)</label>
              <input type="number" class="form-control" name="radius_meter" value="${escapeHTML(p.radius_meter || '100')}" ${!canEdit ? 'disabled' : ''}>
            </div>
            <div class="col-md-2">
              <label class="form-label small fw-bold">Jam Masuk</label>
              <input type="time" class="form-control" name="jam_masuk" value="${escapeHTML(p.jam_masuk || '07:00')}" ${!canEdit ? 'disabled' : ''}>
            </div>
            <div class="col-md-2">
              <label class="form-label small fw-bold">Jam Pulang</label>
              <input type="time" class="form-control" name="jam_pulang" value="${escapeHTML(p.jam_pulang || '15:00')}" ${!canEdit ? 'disabled' : ''}>
            </div>
          </div>

          ${canEdit ? `<button type="submit" class="btn btn-emerald px-4 fw-bold"><i class="bi bi-save me-1"></i>Simpan Profil Sekolah</button>` : ''}
        </form>
      </div>
    </div>
  `;

  document.getElementById('inpLogoFile')?.addEventListener('change', async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      Swal.fire('Format Salah', 'Pilih file gambar PNG, JPG, atau WebP.', 'warning');
      e.target.value = '';
      return;
    }

    try {
      const dataUrl = await compressLogoToDataURL(file);
      document.getElementById('inpLogoData').value = dataUrl;
      document.getElementById('logoPreviewBox').innerHTML =
        `<img src="${dataUrl}" alt="Logo Sekolah" style="max-width:100%;max-height:100%;object-fit:contain;">`;
      document.getElementById('btnClearLogo')?.classList.remove('d-none');
      document.getElementById('btnDownloadPWAIcons')?.classList.remove('d-none');
    } catch (err) {
      Swal.fire('Gagal Memproses Gambar', err.message, 'error');
    }
  });

  document.getElementById('btnDownloadPWAIcons')?.addEventListener('click', async () => {
    const logoVal = document.getElementById('inpLogoData')?.value;
    try {
      await generateAndDownloadPWAIcons(logoVal);
      Swal.fire(
        '2 File Ikon Diunduh',
        'File "icon-192.png" dan "icon-512.png" telah diunduh. Unggah kedua file tersebut ke folder "assets/icons/" di repository GitHub Anda.',
        'success'
      );
    } catch (err) {
      Swal.fire('Gagal', err.message, 'error');
    }
  });

  document.getElementById('btnClearLogo')?.addEventListener('click', () => {
    document.getElementById('inpLogoData').value = '';
    const fileInp = document.getElementById('inpLogoFile');
    if (fileInp) fileInp.value = '';
    document.getElementById('logoPreviewBox').innerHTML = `<i class="bi bi-image text-muted fs-3"></i>`;
    document.getElementById('btnClearLogo')?.classList.add('d-none');
    document.getElementById('btnDownloadPWAIcons')?.classList.add('d-none');
  });

  document.getElementById('btnGetGPS')?.addEventListener('click', () => {
    if (!navigator.geolocation) {
      Swal.fire('Tidak Didukung', 'Browser Anda tidak mendukung GPS.', 'warning');
      return;
    }
    Swal.fire({ title: 'Mendeteksi Lokasi...', didOpen: () => Swal.showLoading() });
    navigator.geolocation.getCurrentPosition(
      pos => {
        Swal.close();
        document.getElementById('inpLat').value = pos.coords.latitude.toFixed(6);
        document.getElementById('inpLng').value = pos.coords.longitude.toFixed(6);
        Swal.fire('Lokasi Ditemukan', `Akurasi sekitar ${Math.round(pos.coords.accuracy)} meter.`, 'success');
      },
      err => {
        Swal.close();
        Swal.fire('Gagal GPS', 'Pastikan izin lokasi browser diaktifkan: ' + err.message, 'error');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });

  document.getElementById('formProfilSekolah')?.addEventListener('submit', async e => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const payload = Object.fromEntries(formData.entries());
    const res = await apiCall('save_profil_sekolah', payload, true);
    if (res?.success) {
      AuthState.profilSekolah = res.data.profil_sekolah;
      const brandContainer = document.getElementById('sidebarBrandLogo');
      if (brandContainer) {
        const newLogo = AuthState.profilSekolah.logo_url;
        brandContainer.innerHTML = newLogo
          ? `<img src="${escapeHTML(newLogo)}" alt="Logo" style="width:40px;height:40px;object-fit:contain;border-radius:10px;background:#fff;padding:3px;">`
          : `<div class="brand-badge">SS</div>`;
      }
      Swal.fire('Tersimpan', res.message, 'success');
      renderMasterData(parentContainer);
    } else {
      Swal.fire('Gagal', res?.message || 'Error', 'error');
    }
  });
}

// ==================== TAB 2: DATA GTK ====================

function renderTabGTK(el, parentContainer) {
  const canCreate = hasPermission('master_data', 'create');
  const canEdit = hasPermission('master_data', 'edit');
  const canDelete = hasPermission('master_data', 'delete');

  el.innerHTML = `
    <div class="card card-emerald">
      <div class="card-body">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <input type="text" id="searchGTK" class="form-control w-auto" style="min-width:240px;" placeholder="Cari nama, NIP, atau jabatan...">
          <div class="d-flex flex-wrap gap-2">
            ${canCreate ? `<button class="btn btn-emerald btn-sm" id="btnAddGTK"><i class="bi bi-plus-lg me-1"></i>Tambah GTK</button>` : ''}
            ${canCreate ? `<button class="btn btn-gold btn-sm" id="btnImportGTK"><i class="bi bi-file-earmark-excel me-1"></i>Import Excel/CSV</button>` : ''}
            <button class="btn btn-outline-success btn-sm" id="btnExportGTK"><i class="bi bi-download me-1"></i>Export Excel</button>
            <button class="btn btn-outline-dark btn-sm" id="btnPrintGTK"><i class="bi bi-printer me-1"></i>Cetak A4</button>
          </div>
        </div>

        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead class="table-light">
              <tr>
                <th>No</th>
                <th>NIP / NUPTK</th>
                <th>Nama Lengkap</th>
                <th>L/P</th>
                <th>Jabatan</th>
                <th>Status</th>
                <th>Mapel Diampu</th>
                <th>No. HP</th>
                <th class="text-end">Aksi</th>
              </tr>
            </thead>
            <tbody id="tbodyGTK"></tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const renderRows = (keyword = '') => {
    const q = keyword.toLowerCase();
    const list = masterCache.gtk.filter(g =>
      String(g.nama_lengkap).toLowerCase().includes(q) ||
      String(g.nip_nuptk).toLowerCase().includes(q) ||
      String(g.jabatan).toLowerCase().includes(q)
    );

    const tbody = document.getElementById('tbodyGTK');
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted py-4">Belum ada data GTK.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map((g, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td><code>${escapeHTML(g.nip_nuptk)}</code></td>
        <td class="fw-semibold">${escapeHTML(g.nama_lengkap)}</td>
        <td>${escapeHTML(g.jk)}</td>
        <td>${escapeHTML(g.jabatan)} <span class="badge bg-light text-dark border">${escapeHTML(g.status_kepegawaian)}</span></td>
        <td><span class="badge ${g.status_aktif === 'AKTIF' ? 'bg-success' : 'bg-secondary'}">${escapeHTML(g.status_aktif)}</span></td>
        <td>${escapeHTML(g.mapel_diampu)}</td>
        <td>${escapeHTML(g.no_hp)}</td>
        <td class="text-end text-nowrap">
          ${canEdit ? `<button class="btn btn-sm btn-outline-success me-1 btn-edit-gtk" data-id="${g.id_gtk}"><i class="bi bi-pencil"></i></button>` : ''}
          ${canDelete ? `<button class="btn btn-sm btn-outline-danger btn-del-gtk" data-id="${g.id_gtk}" data-name="${escapeHTML(g.nama_lengkap)}"><i class="bi bi-trash"></i></button>` : ''}
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('.btn-edit-gtk').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = masterCache.gtk.find(x => x.id_gtk === btn.dataset.id);
        openGTKModal(item);
      });
    });

    tbody.querySelectorAll('.btn-del-gtk').forEach(btn => {
      btn.addEventListener('click', async () => {
        const conf = await Swal.fire({
          title: 'Hapus Data GTK?',
          text: `Hapus "${btn.dataset.name}" dari Master GTK?`,
          icon: 'warning',
          showCancelButton: true,
          confirmButtonColor: '#dc2626',
          confirmButtonText: 'Hapus'
        });
        if (conf.isConfirmed) {
          const r = await apiCall('delete_gtk', { id_gtk: btn.dataset.id }, true);
          if (r?.success) {
            Swal.fire('Terhapus', r.message, 'success');
            renderMasterData(parentContainer);
          } else {
            Swal.fire('Gagal', r?.message || 'Error', 'error');
          }
        }
      });
    });
  };

  const openGTKModal = (editItem = null) => {
    Swal.fire({
      title: editItem ? 'Edit Data GTK' : 'Tambah Data GTK',
      html: `
        <div class="text-start">
          <div class="mb-2">
            <label class="form-label small fw-bold">Nama Lengkap (dengan Gelar) *</label>
            <input id="gtk_nama" class="form-control" value="${escapeHTML(editItem?.nama_lengkap || '')}">
          </div>
          <div class="row g-2 mb-2">
            <div class="col-8">
              <label class="form-label small fw-bold">NIP / NUPTK</label>
              <input id="gtk_nip" class="form-control" value="${escapeHTML(editItem?.nip_nuptk || '-')}">
            </div>
            <div class="col-4">
              <label class="form-label small fw-bold">L / P</label>
              <select id="gtk_jk" class="form-select">
                <option value="L" ${editItem?.jk !== 'P' ? 'selected' : ''}>L</option>
                <option value="P" ${editItem?.jk === 'P' ? 'selected' : ''}>P</option>
              </select>
            </div>
          </div>
          <div class="row g-2 mb-2">
            <div class="col-7">
              <label class="form-label small fw-bold">Jabatan</label>
              <input id="gtk_jabatan" class="form-control" value="${escapeHTML(editItem?.jabatan || 'Guru Mapel')}">
            </div>
            <div class="col-5">
              <label class="form-label small fw-bold">Status Pegawai</label>
              <select id="gtk_kep" class="form-select">
                ${['PNS', 'PPPK', 'GTY', 'GTT', 'PTY', 'PTT'].map(s => `<option value="${s}" ${editItem?.status_kepegawaian === s ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">Mata Pelajaran Diampu</label>
            <input id="gtk_mapel" class="form-control" value="${escapeHTML(editItem?.mapel_diampu || '-')}">
          </div>
          <div class="row g-2">
            <div class="col-7">
              <label class="form-label small fw-bold">No. HP / WhatsApp</label>
              <input id="gtk_hp" class="form-control" value="${escapeHTML(editItem?.no_hp || '-')}">
            </div>
            <div class="col-5">
              <label class="form-label small fw-bold">Status Aktif</label>
              <select id="gtk_status" class="form-select">
                <option value="AKTIF" ${editItem?.status_aktif !== 'NONAKTIF' ? 'selected' : ''}>AKTIF</option>
                <option value="NONAKTIF" ${editItem?.status_aktif === 'NONAKTIF' ? 'selected' : ''}>NONAKTIF</option>
              </select>
            </div>
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Simpan',
      confirmButtonColor: '#047857',
      preConfirm: () => ({
        id_gtk: editItem?.id_gtk || '',
        nama_lengkap: document.getElementById('gtk_nama').value.trim(),
        nip_nuptk: document.getElementById('gtk_nip').value.trim(),
        jk: document.getElementById('gtk_jk').value,
        jabatan: document.getElementById('gtk_jabatan').value.trim(),
        status_kepegawaian: document.getElementById('gtk_kep').value,
        mapel_diampu: document.getElementById('gtk_mapel').value.trim(),
        no_hp: document.getElementById('gtk_hp').value.trim(),
        status_aktif: document.getElementById('gtk_status').value
      })
    }).then(async res => {
      if (res.isConfirmed) {
        const save = await apiCall('save_gtk', res.value, true);
        if (save?.success) {
          Swal.fire('Berhasil', save.message, 'success');
          renderMasterData(parentContainer);
        } else {
          Swal.fire('Gagal', save?.message || 'Error', 'error');
        }
      }
    });
  };

  renderRows();
  document.getElementById('searchGTK').addEventListener('input', e => renderRows(e.target.value));
  document.getElementById('btnAddGTK')?.addEventListener('click', () => openGTKModal(null));

  document.getElementById('btnImportGTK')?.addEventListener('click', () => {
    openImportExcelModal({
      title: 'Import Massal Data GTK',
      templateFilename: 'Template_Import_GTK_SMK_Syahida.xlsx',
      sampleRow: [{
        nip_nuptk: '198501012010011001',
        nama_lengkap: 'Ahmad Fauzi, S.Pd.',
        jk: 'L',
        jabatan: 'Guru Mapel',
        status_kepegawaian: 'GTY',
        mapel_diampu: 'Matematika',
        no_hp: '081234567890',
        status_aktif: 'AKTIF'
      }],
      onUpload: async rows => {
        const res = await apiCall('import_gtk_batch', { rows }, true);
        if (res?.success) {
          Swal.fire('Berhasil', res.message, 'success');
          renderMasterData(parentContainer);
        } else {
          Swal.fire('Gagal', res?.message || 'Error', 'error');
        }
      }
    });
  });

  document.getElementById('btnExportGTK').addEventListener('click', () => {
    const data = masterCache.gtk.map((g, i) => ({
      No: i + 1,
      NIP_NUPTK: g.nip_nuptk,
      Nama_Lengkap: g.nama_lengkap,
      JK: g.jk,
      Jabatan: g.jabatan,
      Status_Kepegawaian: g.status_kepegawaian,
      Mapel_Diampu: g.mapel_diampu,
      No_HP: g.no_hp,
      Status_Aktif: g.status_aktif
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Master_GTK');
    XLSX.writeFile(wb, 'Data_GTK_SMK_Syahida.xlsx');
  });

  document.getElementById('btnPrintGTK').addEventListener('click', () => {
    const rowsHtml = masterCache.gtk.map((g, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td>${escapeHTML(g.nip_nuptk)}</td>
        <td>${escapeHTML(g.nama_lengkap)}</td>
        <td style="text-align:center;">${escapeHTML(g.jk)}</td>
        <td>${escapeHTML(g.jabatan)} (${escapeHTML(g.status_kepegawaian)})</td>
        <td>${escapeHTML(g.mapel_diampu)}</td>
      </tr>
    `).join('');
    const table = `
      <table class="print-table">
        <thead>
          <tr><th>No</th><th>NIP / NUPTK</th><th>Nama Lengkap</th><th>L/P</th><th>Jabatan</th><th>Mapel Diampu</th></tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
    printDocumentA4('DAFTAR GURU DAN TENAGA KEPENDIDIKAN (GTK)', table, 'Mengetahui,\nKepala Sekolah', 'Tata Usaha / Admin');
  });
}

// ==================== TAB 3: DATA SISWA ====================

function renderTabSiswa(el, parentContainer) {
  const canCreate = hasPermission('master_data', 'create');
  const canEdit = hasPermission('master_data', 'edit');
  const canDelete = hasPermission('master_data', 'delete');
  const kelasOptions = [...new Set(masterCache.siswa.map(s => s.kelas).filter(Boolean))].sort();

  el.innerHTML = `
    <div class="card card-emerald">
      <div class="card-body">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div class="d-flex flex-wrap gap-2">
            <input type="text" id="searchSiswa" class="form-control w-auto" style="min-width:220px;" placeholder="Cari NIS, NISN, atau nama siswa...">
            <select id="filterKelasSiswa" class="form-select w-auto">
              <option value="">Semua Kelas</option>
              ${kelasOptions.map(k => `<option value="${escapeHTML(k)}">${escapeHTML(k)}</option>`).join('')}
            </select>
          </div>
          <div class="d-flex flex-wrap gap-2">
            ${canCreate ? `<button class="btn btn-emerald btn-sm" id="btnAddSiswa"><i class="bi bi-plus-lg me-1"></i>Tambah Siswa</button>` : ''}
            ${canCreate ? `<button class="btn btn-gold btn-sm" id="btnImportSiswa"><i class="bi bi-file-earmark-excel me-1"></i>Import Excel/CSV</button>` : ''}
            <button class="btn btn-outline-success btn-sm" id="btnExportSiswa"><i class="bi bi-download me-1"></i>Export Excel</button>
            <button class="btn btn-outline-dark btn-sm" id="btnPrintSiswa"><i class="bi bi-printer me-1"></i>Cetak A4</button>
          </div>
        </div>

        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead class="table-light">
              <tr>
                <th>No</th>
                <th>NIS / NISN</th>
                <th>Nama Lengkap</th>
                <th>L/P</th>
                <th>Kelas</th>
                <th>Jurusan</th>
                <th>Orang Tua / HP</th>
                <th>Status</th>
                <th class="text-end">Aksi</th>
              </tr>
            </thead>
            <tbody id="tbodySiswa"></tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const getFilteredSiswa = () => {
    const q = (document.getElementById('searchSiswa')?.value || '').toLowerCase();
    const kls = document.getElementById('filterKelasSiswa')?.value || '';
    return masterCache.siswa.filter(s => {
      const matchQ = String(s.nama_lengkap).toLowerCase().includes(q) ||
        String(s.nis).toLowerCase().includes(q) ||
        String(s.nisn).toLowerCase().includes(q);
      const matchK = !kls || s.kelas === kls;
      return matchQ && matchK;
    });
  };

  const renderRows = () => {
    const list = getFilteredSiswa();
    const tbody = document.getElementById('tbodySiswa');
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted py-4">Belum ada data siswa yang sesuai.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map((s, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td><code>${escapeHTML(s.nis)}</code><br><small class="text-muted">${escapeHTML(s.nisn)}</small></td>
        <td class="fw-semibold">${escapeHTML(s.nama_lengkap)}</td>
        <td>${escapeHTML(s.jk)}</td>
        <td><span class="badge bg-success-subtle text-success border border-success-subtle">${escapeHTML(s.kelas)}</span></td>
        <td>${escapeHTML(s.jurusan)}</td>
        <td><small>${escapeHTML(s.nama_ortu)}<br><span class="text-muted">${escapeHTML(s.no_hp_ortu)}</span></small></td>
        <td><span class="badge ${s.status_siswa === 'AKTIF' ? 'bg-success' : 'bg-secondary'}">${escapeHTML(s.status_siswa)}</span></td>
        <td class="text-end text-nowrap">
          ${canEdit ? `<button class="btn btn-sm btn-outline-success me-1 btn-edit-siswa" data-id="${s.id_siswa}"><i class="bi bi-pencil"></i></button>` : ''}
          ${canDelete ? `<button class="btn btn-sm btn-outline-danger btn-del-siswa" data-id="${s.id_siswa}" data-name="${escapeHTML(s.nama_lengkap)}"><i class="bi bi-trash"></i></button>` : ''}
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('.btn-edit-siswa').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = masterCache.siswa.find(x => x.id_siswa === btn.dataset.id);
        openSiswaModal(item);
      });
    });

    tbody.querySelectorAll('.btn-del-siswa').forEach(btn => {
      btn.addEventListener('click', async () => {
        const conf = await Swal.fire({
          title: 'Hapus Data Siswa?',
          text: `Hapus siswa "${btn.dataset.name}"?`,
          icon: 'warning',
          showCancelButton: true,
          confirmButtonColor: '#dc2626',
          confirmButtonText: 'Hapus'
        });
        if (conf.isConfirmed) {
          const r = await apiCall('delete_siswa', { id_siswa: btn.dataset.id }, true);
          if (r?.success) {
            Swal.fire('Terhapus', r.message, 'success');
            renderMasterData(parentContainer);
          } else {
            Swal.fire('Gagal', r?.message || 'Error', 'error');
          }
        }
      });
    });
  };

  const openSiswaModal = (editItem = null) => {
    const defaultTA = masterCache.profil_sekolah?.tahun_ajaran_aktif || '2026/2027';
    Swal.fire({
      title: editItem ? 'Edit Data Siswa' : 'Tambah Data Siswa',
      html: `
        <div class="text-start">
          <div class="row g-2 mb-2">
            <div class="col-6">
              <label class="form-label small fw-bold">NIS *</label>
              <input id="sis_nis" class="form-control" value="${escapeHTML(editItem?.nis || '')}">
            </div>
            <div class="col-6">
              <label class="form-label small fw-bold">NISN</label>
              <input id="sis_nisn" class="form-control" value="${escapeHTML(editItem?.nisn || '-')}">
            </div>
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">Nama Lengkap Siswa *</label>
            <input id="sis_nama" class="form-control" value="${escapeHTML(editItem?.nama_lengkap || '')}">
          </div>
          <div class="row g-2 mb-2">
            <div class="col-4">
              <label class="form-label small fw-bold">L / P</label>
              <select id="sis_jk" class="form-select">
                <option value="L" ${editItem?.jk !== 'P' ? 'selected' : ''}>L</option>
                <option value="P" ${editItem?.jk === 'P' ? 'selected' : ''}>P</option>
              </select>
            </div>
            <div class="col-4">
              <label class="form-label small fw-bold">Kelas</label>
              <input id="sis_kelas" class="form-control" placeholder="X TKJ 1" value="${escapeHTML(editItem?.kelas || '')}">
            </div>
            <div class="col-4">
              <label class="form-label small fw-bold">Jurusan</label>
              <input id="sis_jurusan" class="form-control" placeholder="TKJ" value="${escapeHTML(editItem?.jurusan || '')}">
            </div>
          </div>
          <div class="row g-2 mb-2">
            <div class="col-6">
              <label class="form-label small fw-bold">Tahun Ajaran</label>
              <input id="sis_ta" class="form-control" value="${escapeHTML(editItem?.tahun_ajaran || defaultTA)}">
            </div>
            <div class="col-6">
              <label class="form-label small fw-bold">Status Siswa</label>
              <select id="sis_status" class="form-select">
                ${['AKTIF', 'LULUS', 'PINDAH', 'NONAKTIF'].map(st => `<option value="${st}" ${editItem?.status_siswa === st ? 'selected' : ''}>${st}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="row g-2">
            <div class="col-6">
              <label class="form-label small fw-bold">Nama Orang Tua/Wali</label>
              <input id="sis_ortu" class="form-control" value="${escapeHTML(editItem?.nama_ortu || '-')}">
            </div>
            <div class="col-6">
              <label class="form-label small fw-bold">No. HP Orang Tua</label>
              <input id="sis_hp" class="form-control" value="${escapeHTML(editItem?.no_hp_ortu || '-')}">
            </div>
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Simpan',
      confirmButtonColor: '#047857',
      preConfirm: () => ({
        id_siswa: editItem?.id_siswa || '',
        nis: document.getElementById('sis_nis').value.trim(),
        nisn: document.getElementById('sis_nisn').value.trim(),
        nama_lengkap: document.getElementById('sis_nama').value.trim(),
        jk: document.getElementById('sis_jk').value,
        kelas: document.getElementById('sis_kelas').value.trim(),
        jurusan: document.getElementById('sis_jurusan').value.trim(),
        tahun_ajaran: document.getElementById('sis_ta').value.trim(),
        status_siswa: document.getElementById('sis_status').value,
        nama_ortu: document.getElementById('sis_ortu').value.trim(),
        no_hp_ortu: document.getElementById('sis_hp').value.trim()
      })
    }).then(async res => {
      if (res.isConfirmed) {
        const save = await apiCall('save_siswa', res.value, true);
        if (save?.success) {
          Swal.fire('Berhasil', save.message, 'success');
          renderMasterData(parentContainer);
        } else {
          Swal.fire('Gagal', save?.message || 'Error', 'error');
        }
      }
    });
  };

  renderRows();
  document.getElementById('searchSiswa').addEventListener('input', renderRows);
  document.getElementById('filterKelasSiswa').addEventListener('change', renderRows);
  document.getElementById('btnAddSiswa')?.addEventListener('click', () => openSiswaModal(null));

  document.getElementById('btnImportSiswa')?.addEventListener('click', () => {
    openImportExcelModal({
      title: 'Import Massal Data Siswa',
      templateFilename: 'Template_Import_Siswa_SMK_Syahida.xlsx',
      sampleRow: [{
        nis: '262710001',
        nisn: '0091234567',
        nama_lengkap: 'Siti Nurhaliza',
        jk: 'P',
        kelas: 'X TKJ 1',
        jurusan: 'Teknik Komputer dan Jaringan',
        tahun_ajaran: '2026/2027',
        nama_ortu: 'H. Dedi Suryadi',
        no_hp_ortu: '081298765432',
        status_siswa: 'AKTIF'
      }],
      onUpload: async rows => {
        const res = await apiCall('import_siswa_batch', { rows }, true);
        if (res?.success) {
          Swal.fire('Berhasil', res.message, 'success');
          renderMasterData(parentContainer);
        } else {
          Swal.fire('Gagal', res?.message || 'Error', 'error');
        }
      }
    });
  });

  document.getElementById('btnExportSiswa').addEventListener('click', () => {
    const data = getFilteredSiswa().map((s, i) => ({
      No: i + 1,
      NIS: s.nis,
      NISN: s.nisn,
      Nama_Lengkap: s.nama_lengkap,
      JK: s.jk,
      Kelas: s.kelas,
      Jurusan: s.jurusan,
      Tahun_Ajaran: s.tahun_ajaran,
      Nama_Ortu: s.nama_ortu,
      No_HP_Ortu: s.no_hp_ortu,
      Status_Siswa: s.status_siswa
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Master_Siswa');
    XLSX.writeFile(wb, 'Data_Siswa_SMK_Syahida.xlsx');
  });

  document.getElementById('btnPrintSiswa').addEventListener('click', () => {
    const list = getFilteredSiswa();
    const klsLabel = document.getElementById('filterKelasSiswa').value || 'SEMUA KELAS';
    const rowsHtml = list.map((s, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td>${escapeHTML(s.nis)}</td>
        <td>${escapeHTML(s.nisn)}</td>
        <td>${escapeHTML(s.nama_lengkap)}</td>
        <td style="text-align:center;">${escapeHTML(s.jk)}</td>
        <td>${escapeHTML(s.kelas)}</td>
        <td>${escapeHTML(s.jurusan)}</td>
      </tr>
    `).join('');
    const table = `
      <table class="print-table">
        <thead>
          <tr><th>No</th><th>NIS</th><th>NISN</th><th>Nama Lengkap</th><th>L/P</th><th>Kelas</th><th>Jurusan</th></tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
    printDocumentA4(`DAFTAR PESERTA DIDIK (${klsLabel})`, table, 'Mengetahui,\nKepala Sekolah', 'Tata Usaha / Admin');
  });
}

// ==================== TAB 4: REFERENSI AKADEMIK ====================

function renderTabReferensi(el, parentContainer) {
  const canCreate = hasPermission('master_data', 'create');
  const canEdit = hasPermission('master_data', 'edit');
  const canDelete = hasPermission('master_data', 'delete');

  el.innerHTML = `
    <div class="card card-emerald">
      <div class="card-body">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <select id="filterTipeRef" class="form-select w-auto">
            <option value="">Semua Tipe Referensi</option>
            <option value="KELAS">KELAS</option>
            <option value="JURUSAN">JURUSAN</option>
            <option value="MAPEL">MATA PELAJARAN (MAPEL)</option>
            <option value="TAHUN_AJARAN">TAHUN AJARAN</option>
          </select>
          ${canCreate ? `<button class="btn btn-emerald btn-sm" id="btnAddRef"><i class="bi bi-plus-lg me-1"></i>Tambah Referensi</button>` : ''}
        </div>

        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead class="table-light">
              <tr>
                <th>Tipe</th>
                <th>Kode</th>
                <th>Nama Item</th>
                <th>Keterangan</th>
                <th>Status</th>
                <th class="text-end">Aksi</th>
              </tr>
            </thead>
            <tbody id="tbodyRef"></tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const renderRows = () => {
    const tipe = document.getElementById('filterTipeRef').value;
    const list = masterCache.referensi.filter(r => !tipe || r.tipe === tipe);
    const tbody = document.getElementById('tbodyRef');

    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted py-4">Belum ada data referensi.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map(r => `
      <tr>
        <td><span class="badge badge-role">${escapeHTML(r.tipe)}</span></td>
        <td><code>${escapeHTML(r.kode)}</code></td>
        <td class="fw-semibold">${escapeHTML(r.nama_item)}</td>
        <td>${escapeHTML(r.keterangan)}</td>
        <td><span class="badge ${r.status_aktif === 'AKTIF' ? 'bg-success' : 'bg-secondary'}">${escapeHTML(r.status_aktif)}</span></td>
        <td class="text-end">
          ${canEdit ? `<button class="btn btn-sm btn-outline-success me-1 btn-edit-ref" data-id="${r.id_ref}"><i class="bi bi-pencil"></i></button>` : ''}
          ${canDelete ? `<button class="btn btn-sm btn-outline-danger btn-del-ref" data-id="${r.id_ref}"><i class="bi bi-trash"></i></button>` : ''}
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('.btn-edit-ref').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = masterCache.referensi.find(x => x.id_ref === btn.dataset.id);
        openRefModal(item);
      });
    });

    tbody.querySelectorAll('.btn-del-ref').forEach(btn => {
      btn.addEventListener('click', async () => {
        const conf = await Swal.fire({
          title: 'Hapus Referensi?',
          icon: 'warning',
          showCancelButton: true,
          confirmButtonColor: '#dc2626',
          confirmButtonText: 'Hapus'
        });
        if (conf.isConfirmed) {
          const r = await apiCall('delete_referensi', { id_ref: btn.dataset.id }, true);
          if (r?.success) {
            Swal.fire('Terhapus', r.message, 'success');
            renderMasterData(parentContainer);
          }
        }
      });
    });
  };

  const openRefModal = (editItem = null) => {
    Swal.fire({
      title: editItem ? 'Edit Referensi' : 'Tambah Referensi',
      html: `
        <div class="text-start">
          <div class="mb-2">
            <label class="form-label small fw-bold">Tipe Referensi</label>
            <select id="ref_tipe" class="form-select">
              ${['KELAS', 'JURUSAN', 'MAPEL', 'TAHUN_AJARAN'].map(t => `<option value="${t}" ${editItem?.tipe === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">Kode (Opsional)</label>
            <input id="ref_kode" class="form-control" placeholder="Contoh: X-TKJ-1 / MTK" value="${escapeHTML(editItem?.kode || '-')}">
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">Nama Item *</label>
            <input id="ref_nama" class="form-control" placeholder="Contoh: X TKJ 1 / Matematika" value="${escapeHTML(editItem?.nama_item || '')}">
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">Keterangan</label>
            <input id="ref_ket" class="form-control" value="${escapeHTML(editItem?.keterangan || '-')}">
          </div>
          <div>
            <label class="form-label small fw-bold">Status</label>
            <select id="ref_status" class="form-select">
              <option value="AKTIF" ${editItem?.status_aktif !== 'NONAKTIF' ? 'selected' : ''}>AKTIF</option>
              <option value="NONAKTIF" ${editItem?.status_aktif === 'NONAKTIF' ? 'selected' : ''}>NONAKTIF</option>
            </select>
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Simpan',
      confirmButtonColor: '#047857',
      preConfirm: () => ({
        id_ref: editItem?.id_ref || '',
        tipe: document.getElementById('ref_tipe').value,
        kode: document.getElementById('ref_kode').value.trim(),
        nama_item: document.getElementById('ref_nama').value.trim(),
        keterangan: document.getElementById('ref_ket').value.trim(),
        status_aktif: document.getElementById('ref_status').value
      })
    }).then(async res => {
      if (res.isConfirmed) {
        const save = await apiCall('save_referensi', res.value, true);
        if (save?.success) {
          Swal.fire('Berhasil', save.message, 'success');
          renderMasterData(parentContainer);
        } else {
          Swal.fire('Gagal', save?.message || 'Error', 'error');
        }
      }
    });
  };

  renderRows();
  document.getElementById('filterTipeRef').addEventListener('change', renderRows);
  document.getElementById('btnAddRef')?.addEventListener('click', () => openRefModal(null));
}

// ==================== HELPER IMPORT EXCEL / CSV (SHEETJS) ====================

function openImportExcelModal({ title, templateFilename, sampleRow, onUpload }) {
  let parsedRows = [];

  Swal.fire({
    title: title,
    html: `
      <div class="text-start">
        <p class="small text-muted mb-2">1. Unduh template Excel di bawah ini agar nama kolom sesuai otomatis:</p>
        <button type="button" id="btnDlTemplate" class="btn btn-sm btn-outline-success mb-3 w-100">
          <i class="bi bi-file-earmark-arrow-down me-1"></i>Download ${escapeHTML(templateFilename)}
        </button>
        <p class="small text-muted mb-2">2. Pilih file Excel (.xlsx / .xls) atau CSV yang sudah diisi:</p>
        <input type="file" id="inpExcelFile" class="form-control mb-2" accept=".xlsx,.xls,.csv">
        <div id="excelPreviewInfo" class="small fw-bold text-success"></div>
      </div>
    `,
    showCancelButton: true,
    confirmButtonText: 'Unggah & Proses',
    confirmButtonColor: '#047857',
    didOpen: () => {
      document.getElementById('btnDlTemplate').addEventListener('click', () => {
        const ws = XLSX.utils.json_to_sheet(sampleRow);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Template');
        XLSX.writeFile(wb, templateFilename);
      });

      document.getElementById('inpExcelFile').addEventListener('change', e => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = evt => {
          const wb = XLSX.read(evt.target.result, { type: 'array' });
          const firstSheet = wb.Sheets[wb.SheetNames[0]];
          parsedRows = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });
          document.getElementById('excelPreviewInfo').textContent =
            `Siap mengimpor ${parsedRows.length} baris data dari "${file.name}".`;
        };
        reader.readAsArrayBuffer(file);
      });
    },
    preConfirm: () => {
      if (!parsedRows.length) {
        Swal.showValidationMessage('Pilih file Excel/CSV yang berisi data terlebih dahulu.');
        return false;
      }
      return parsedRows;
    }
  }).then(res => {
    if (res.isConfirmed && res.value) {
      onUpload(res.value);
    }
  });
}
