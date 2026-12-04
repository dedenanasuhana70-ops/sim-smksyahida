import { apiCall } from '../api.js';
import { AuthState, hasPermission } from '../auth.js';
import { escapeHTML, formatTanggalID, printDocumentA4 } from '../utils.js';

let presensiState = {
  today_date: '',
  today_record: null,
  records: [],
  izin_list: [],
  users_list: [],
  is_manager: false,
  can_approve: false,
  profil_sekolah: {}
};

let activeTab = 'absen';
let selectedMonth = new Date().toISOString().slice(0, 7);
let clockTimer = null;
let activeStream = null;

function stopCameraStream() {
  if (activeStream) {
    activeStream.getTracks().forEach(t => t.stop());
    activeStream = null;
  }
}

function haversineDistance(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function compressImageToJPEG(source, maxDim = 280, quality = 0.65) {
  return new Promise((resolve, reject) => {
    const processCanvas = (imgOrVideo, origW, origH) => {
      let w = origW;
      let h = origH;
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
      ctx.drawImage(imgOrVideo, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };

    if (source instanceof HTMLVideoElement) {
      if (!source.videoWidth) return reject(new Error('Kamera belum siap.'));
      processCanvas(source, source.videoWidth, source.videoHeight);
    } else if (source instanceof File) {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      reader.onload = e => {
        const img = new Image();
        img.onerror = () => reject(new Error('File bukan gambar valid.'));
        img.onload = () => processCanvas(img, img.width, img.height);
        img.src = e.target.result;
      };
      reader.readAsDataURL(source);
    } else {
      reject(new Error('Sumber gambar tidak dikenali.'));
    }
  });
}

export async function renderPresensiGTK(container) {
  if (!hasPermission('presensi_gtk', 'view')) {
    container.innerHTML = `<div class="alert alert-danger">Anda tidak memiliki akses ke menu Presensi Pegawai.</div>`;
    return;
  }

  stopCameraStream();
  if (clockTimer) clearInterval(clockTimer);

  container.innerHTML = `<div class="text-center py-5"><div class="spinner-border text-success"></div><div class="mt-2 small text-muted">Memuat Data Presensi...</div></div>`;
  const res = await apiCall('get_presensi_data', { bulan: selectedMonth });
  if (!res || !res.success) {
    container.innerHTML = `<div class="alert alert-danger">${escapeHTML(res?.message || 'Gagal memuat data presensi.')}</div>`;
    return;
  }

  presensiState = res.data;
  const pendingCount = presensiState.izin_list.filter(i => i.status_approval === 'Menunggu Persetujuan').length;

  container.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
      <div>
        <h4 class="fw-bold text-success mb-0"><i class="bi bi-geo-alt-fill me-2"></i>Presensi Pegawai (GTK)</h4>
        <small class="text-muted">Absensi GPS Radius Sekolah, Kamera Selfie, Pengajuan Izin & Rekap Bulanan</small>
      </div>
    </div>

    <ul class="nav nav-pills mb-3 gap-1" id="presensiTabs">
      <li class="nav-item">
        <button class="nav-link ${activeTab === 'absen' ? 'active bg-success' : 'text-success bg-white border'}" data-tab="absen">
          <i class="bi bi-camera-fill me-1"></i>Absen Hari Ini
        </button>
      </li>
      <li class="nav-item">
        <button class="nav-link ${activeTab === 'izin' ? 'active bg-success' : 'text-success bg-white border'}" data-tab="izin">
          <i class="bi bi-envelope-paper me-1"></i>Izin / Dinas Luar
          ${pendingCount > 0 ? `<span class="badge bg-warning text-dark ms-1">${pendingCount}</span>` : ''}
        </button>
      </li>
      <li class="nav-item">
        <button class="nav-link ${activeTab === 'rekap' ? 'active bg-success' : 'text-success bg-white border'}" data-tab="rekap">
          <i class="bi bi-calendar-check me-1"></i>Rekap & Laporan
        </button>
      </li>
    </ul>

    <div id="presensiTabBody"></div>
  `;

  container.querySelectorAll('#presensiTabs button').forEach(btn => {
    btn.addEventListener('click', () => {
      stopCameraStream();
      activeTab = btn.dataset.tab;
      renderPresensiGTK(container);
    });
  });

  const bodyEl = document.getElementById('presensiTabBody');
  if (activeTab === 'absen') renderTabAbsen(bodyEl, container);
  else if (activeTab === 'izin') renderTabIzin(bodyEl, container);
  else if (activeTab === 'rekap') renderTabRekap(bodyEl, container);
}

// ==================== TAB 1: ABSEN HARI INI ====================

function renderTabAbsen(el, parentContainer) {
  const { today_date, today_record, profil_sekolah } = presensiState;
  const canCreate = hasPermission('presensi_gtk', 'create');

  let currentLat = null;
  let currentLng = null;
  let selfieDataUrl = '';

  const statusBadge = () => {
    if (!today_record) return `<span class="badge bg-secondary">Belum Presensi Hari Ini</span>`;
    const color = today_record.status === 'Hadir' ? 'bg-success' : (today_record.status === 'Terlambat' ? 'bg-warning text-dark' : 'bg-info text-dark');
    return `<span class="badge ${color}">${escapeHTML(today_record.status)}</span>`;
  };

  el.innerHTML = `
    <div class="row g-3">
      <div class="col-lg-5">
        <div class="card card-emerald h-100">
          <div class="card-body p-4 text-center">
            <div class="small text-muted fw-semibold">${formatTanggalID(today_date)}</div>
            <div id="liveClock" class="display-5 fw-bold text-success my-1">--:--:--</div>
            <div class="mb-3">${statusBadge()}</div>

            <div class="p-3 rounded bg-light border text-start small mb-3">
              <div class="d-flex justify-content-between mb-1">
                <span class="text-muted">Jam Masuk / Pulang:</span>
                <strong>${escapeHTML(profil_sekolah.jam_masuk)} - ${escapeHTML(profil_sekolah.jam_pulang)} WIB</strong>
              </div>
              <div class="d-flex justify-content-between mb-1">
                <span class="text-muted">Radius Lokasi:</span>
                <strong>Maks. ${escapeHTML(profil_sekolah.radius_meter)} meter</strong>
              </div>
              <div class="d-flex justify-content-between mb-1">
                <span class="text-muted">Jam Masuk Anda:</span>
                <strong class="text-success">${escapeHTML(today_record?.jam_masuk || '-')}</strong>
              </div>
              <div class="d-flex justify-content-between">
                <span class="text-muted">Jam Pulang Anda:</span>
                <strong class="text-primary">${escapeHTML(today_record?.jam_pulang || '-')}</strong>
              </div>
            </div>

            <div id="gpsStatusBox" class="alert alert-warning py-2 small text-start mb-3">
              <i class="bi bi-geo-alt me-1"></i>Mendeteksi lokasi GPS Anda...
            </div>
            <button type="button" class="btn btn-outline-success btn-sm w-100" id="btnRefreshGPS">
              <i class="bi bi-crosshair me-1"></i>Perbarui Titik GPS
            </button>
          </div>
        </div>
      </div>

      <div class="col-lg-7">
        <div class="card card-emerald h-100">
          <div class="card-body p-4">
            <h6 class="fw-bold text-success border-bottom pb-2 mb-3">
              <i class="bi bi-person-bounding-box me-1"></i>Verifikasi Wajah & Kehadiran
            </h6>

            ${!canCreate ? `<div class="alert alert-warning">Role Anda tidak dikonfigurasi untuk input presensi mandiri.</div>` : ''}

            ${today_record && today_record.jam_pulang ? `
              <div class="alert alert-success text-center py-4">
                <i class="bi bi-check-circle-fill fs-1 d-block mb-2"></i>
                <h6 class="fw-bold">Presensi Hari Ini Selesai!</h6>
                <p class="small mb-0">Masuk: <strong>${escapeHTML(today_record.jam_masuk)}</strong> | Pulang: <strong>${escapeHTML(today_record.jam_pulang)}</strong></p>
              </div>
            ` : today_record && !today_record.jam_pulang && ['Hadir', 'Terlambat'].includes(today_record.status) ? `
              <div class="text-center py-3">
                ${today_record.foto_selfie ? `<img src="${today_record.foto_selfie}" class="rounded border mb-3" style="max-height:180px;">` : ''}
                <p class="small text-muted mb-3">Anda sudah tercatat <strong>${escapeHTML(today_record.status)}</strong> pada pukul <strong>${escapeHTML(today_record.jam_masuk)}</strong>. Klik tombol di bawah saat jam pulang.</p>
                <button type="button" class="btn btn-gold btn-lg w-100 fw-bold" id="btnCheckOut" ${!canCreate ? 'disabled' : ''}>
                  <i class="bi bi-box-arrow-right me-2"></i>ABSEN PULANG SEKARANG
                </button>
              </div>
            ` : today_record ? `
              <div class="alert alert-info">
                Anda tercatat berstatus <strong>${escapeHTML(today_record.status)}</strong> hari ini (${escapeHTML(today_record.keterangan)}).
              </div>
            ` : `
              <div class="row g-3 align-items-center mb-3">
                <div class="col-sm-6 text-center">
                  <div class="border rounded bg-dark d-flex align-items-center justify-content-center overflow-hidden position-relative" style="height:210px;">
                    <video id="cameraVideo" autoplay playsinline muted class="w-100 h-100 object-fit-cover d-none"></video>
                    <img id="selfiePreview" class="w-100 h-100 object-fit-cover d-none" alt="Selfie">
                    <div id="cameraPlaceholder" class="text-white-50 p-3 small">
                      <i class="bi bi-camera fs-1 d-block mb-1"></i>
                      Nyalakan kamera atau pilih foto selfie
                    </div>
                  </div>
                </div>
                <div class="col-sm-6">
                  <div class="d-grid gap-2">
                    <button type="button" class="btn btn-outline-success btn-sm" id="btnStartCam">
                      <i class="bi bi-camera-video me-1"></i>Buka Kamera Langsung
                    </button>
                    <button type="button" class="btn btn-success btn-sm d-none" id="btnSnapCam">
                      <i class="bi bi-shutter me-1"></i>Ambil Jepretan
                    </button>
                    <label class="btn btn-outline-secondary btn-sm mb-0">
                      <i class="bi bi-phone me-1"></i>Kamera HP / Unggah Foto
                      <input type="file" id="inpSelfieFile" accept="image/*" capture="user" hidden>
                    </label>
                  </div>
                  <div class="mt-3">
                    <label class="form-label small fw-bold">Catatan (Opsional)</label>
                    <input type="text" id="inpKetMasuk" class="form-control form-control-sm" placeholder="Contoh: Piket pagi / Mengajar jam ke-1">
                  </div>
                </div>
              </div>

              <button type="button" class="btn btn-emerald btn-lg w-100 fw-bold" id="btnCheckIn" ${!canCreate ? 'disabled' : ''}>
                <i class="bi bi-fingerprint me-2"></i>ABSEN MASUK SEKARANG
              </button>
            `}
          </div>
        </div>
      </div>
    </div>
  `;

  // Jam Digital Real-Time
  const updateClock = () => {
    const elClock = document.getElementById('liveClock');
    if (elClock) {
      elClock.textContent = new Date().toLocaleTimeString('id-ID', { hour12: false });
    }
  };
  updateClock();
  clockTimer = setInterval(updateClock, 1000);

  // Deteksi GPS
  const detectLocation = () => {
    const box = document.getElementById('gpsStatusBox');
    if (!box) return;
    if (!navigator.geolocation) {
      box.className = 'alert alert-danger py-2 small text-start mb-3';
      box.innerHTML = `<i class="bi bi-exclamation-triangle me-1"></i>Browser tidak mendukung GPS.`;
      return;
    }
    box.className = 'alert alert-warning py-2 small text-start mb-3';
    box.innerHTML = `<i class="bi bi-arrow-repeat me-1"></i>Mencari satelit GPS...`;

    navigator.geolocation.getCurrentPosition(
      pos => {
        currentLat = pos.coords.latitude;
        currentLng = pos.coords.longitude;
        const latS = parseFloat(profil_sekolah.lat_sekolah);
        const lngS = parseFloat(profil_sekolah.lng_sekolah);
        const maxR = Number(profil_sekolah.radius_meter || 100);

        if (!isNaN(latS) && !isNaN(lngS)) {
          const dist = haversineDistance(currentLat, currentLng, latS, lngS);
          const inRange = maxR <= 0 || dist <= maxR;
          box.className = `alert ${inRange ? 'alert-success' : 'alert-danger'} py-2 small text-start mb-3`;
          box.innerHTML = `
            <i class="bi ${inRange ? 'bi-check-circle-fill' : 'bi-x-circle-fill'} me-1"></i>
            Jarak Anda: <strong>${dist} meter</strong> dari sekolah (${inRange ? 'Dalam Radius' : 'Di Luar Radius ' + maxR + 'm'})
          `;
        } else {
          box.className = 'alert alert-info py-2 small text-start mb-3';
          box.innerHTML = `<i class="bi bi-geo-alt-fill me-1"></i>GPS Terkunci (${currentLat.toFixed(5)}, ${currentLng.toFixed(5)})`;
        }
      },
      err => {
        box.className = 'alert alert-danger py-2 small text-start mb-3';
        box.innerHTML = `<i class="bi bi-exclamation-circle me-1"></i>Gagal GPS: ${escapeHTML(err.message)}. Aktifkan izin lokasi.`;
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  detectLocation();
  document.getElementById('btnRefreshGPS')?.addEventListener('click', detectLocation);

  // Kontrol Kamera WebRTC
  const videoEl = document.getElementById('cameraVideo');
  const previewEl = document.getElementById('selfiePreview');
  const placeholderEl = document.getElementById('cameraPlaceholder');
  const btnSnap = document.getElementById('btnSnapCam');

  document.getElementById('btnStartCam')?.addEventListener('click', async () => {
    try {
      stopCameraStream();
      activeStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 480 } },
        audio: false
      });
      videoEl.srcObject = activeStream;
      videoEl.classList.remove('d-none');
      previewEl.classList.add('d-none');
      placeholderEl.classList.add('d-none');
      btnSnap.classList.remove('d-none');
    } catch (err) {
      Swal.fire('Kamera Tidak Tersedia', 'Gunakan tombol "Kamera HP / Unggah Foto" di bawahnya.', 'info');
    }
  });

  btnSnap?.addEventListener('click', async () => {
    try {
      selfieDataUrl = await compressImageToJPEG(videoEl, 280, 0.65);
      stopCameraStream();
      videoEl.classList.add('d-none');
      btnSnap.classList.add('d-none');
      previewEl.src = selfieDataUrl;
      previewEl.classList.remove('d-none');
    } catch (err) {
      Swal.fire('Gagal', err.message, 'error');
    }
  });

  document.getElementById('inpSelfieFile')?.addEventListener('change', async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      stopCameraStream();
      selfieDataUrl = await compressImageToJPEG(file, 280, 0.65);
      videoEl?.classList.add('d-none');
      btnSnap?.classList.add('d-none');
      placeholderEl?.classList.add('d-none');
      previewEl.src = selfieDataUrl;
      previewEl.classList.remove('d-none');
    } catch (err) {
      Swal.fire('Gagal', err.message, 'error');
    }
  });

  // Submit Check-In
  document.getElementById('btnCheckIn')?.addEventListener('click', async () => {
    if (currentLat === null || currentLng === null) {
      Swal.fire('Lokasi Belum Siap', 'Tunggu hingga titik GPS terdeteksi terlebih dahulu.', 'warning');
      return;
    }
    if (!selfieDataUrl) {
      Swal.fire('Foto Selfie Wajib', 'Ambil foto selfie terlebih dahulu sebelum Absen Masuk.', 'warning');
      return;
    }

    const res = await apiCall('presensi_checkin', {
      lat: currentLat,
      lng: currentLng,
      foto_selfie: selfieDataUrl,
      keterangan: document.getElementById('inpKetMasuk')?.value || ''
    }, true);

    if (res?.success) {
      await Swal.fire('Berhasil', res.message, 'success');
      renderPresensiGTK(parentContainer);
    } else {
      Swal.fire('Presensi Ditolak', res?.message || 'Gagal mencatat presensi.', 'error');
    }
  });

  // Submit Check-Out
  document.getElementById('btnCheckOut')?.addEventListener('click', async () => {
    if (currentLat === null || currentLng === null) {
      Swal.fire('Lokasi Belum Siap', 'Tunggu hingga titik GPS terdeteksi untuk Absen Pulang.', 'warning');
      return;
    }
    const conf = await Swal.fire({
      title: 'Konfirmasi Absen Pulang?',
      text: 'Pastikan kegiatan mengajar/tugas hari ini telah selesai.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#d97706',
      confirmButtonText: 'Ya, Absen Pulang'
    });
    if (!conf.isConfirmed) return;

    const res = await apiCall('presensi_checkout', {
      lat: currentLat,
      lng: currentLng
    }, true);

    if (res?.success) {
      await Swal.fire('Berhasil', res.message, 'success');
      renderPresensiGTK(parentContainer);
    } else {
      Swal.fire('Gagal', res?.message || 'Error', 'error');
    }
  });
}

// ==================== TAB 2: PENGAJUAN & APPROVAL IZIN ====================

function renderTabIzin(el, parentContainer) {
  const { izin_list, can_approve } = presensiState;
  const canCreate = hasPermission('presensi_gtk', 'create');

  el.innerHTML = `
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h6 class="fw-bold text-success mb-0">Daftar Pengajuan Izin / Sakit / Dinas Luar</h6>
      ${canCreate ? `<button class="btn btn-emerald btn-sm" id="btnAddIzin"><i class="bi bi-plus-circle me-1"></i>Ajukan Izin / Dinas Luar</button>` : ''}
    </div>

    <div class="card card-emerald">
      <div class="card-body table-responsive">
        <table class="table table-hover align-middle">
          <thead class="table-light">
            <tr>
              <th>Nama Pegawai</th>
              <th>Jenis</th>
              <th>Tanggal</th>
              <th>Alasan & Bukti</th>
              <th>Status</th>
              <th class="text-end">Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${izin_list.length === 0 ? `<tr><td colspan="6" class="text-center text-muted py-4">Belum ada pengajuan izin.</td></tr>` : izin_list.map(iz => {
              const badgeClass = iz.status_approval === 'Disetujui'
                ? 'bg-success'
                : (iz.status_approval === 'Ditolak' ? 'bg-danger' : 'bg-warning text-dark');
              return `
                <tr>
                  <td class="fw-semibold">${escapeHTML(iz.nama_gtk)}</td>
                  <td><span class="badge badge-role">${escapeHTML(iz.jenis)}</span></td>
                  <td class="small">${escapeHTML(iz.tgl_mulai)} s.d.<br>${escapeHTML(iz.tgl_selesai)}</td>
                  <td class="small">
                    ${escapeHTML(iz.alasan)}
                    ${iz.bukti_url ? `<br><button class="btn btn-link btn-sm p-0 btn-view-bukti" data-img="${escapeHTML(iz.bukti_url)}">Lihat Lampiran</button>` : ''}
                  </td>
                  <td>
                    <span class="badge ${badgeClass}">${escapeHTML(iz.status_approval)}</span>
                    ${iz.diproses_oleh && iz.diproses_oleh !== '-' ? `<div class="text-muted" style="font-size:11px;">Oleh: ${escapeHTML(iz.diproses_oleh)}</div>` : ''}
                  </td>
                  <td class="text-end text-nowrap">
                    ${can_approve && iz.status_approval === 'Menunggu Persetujuan' ? `
                      <button class="btn btn-sm btn-success me-1 btn-approve-izin" data-id="${iz.id_izin}" data-act="Disetujui" title="Setujui"><i class="bi bi-check-lg"></i></button>
                      <button class="btn btn-sm btn-danger btn-approve-izin" data-id="${iz.id_izin}" data-act="Ditolak" title="Tolak"><i class="bi bi-x-lg"></i></button>
                    ` : '-'}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById('btnAddIzin')?.addEventListener('click', () => {
    let buktiBase64 = '';
    const today = presensiState.today_date || new Date().toISOString().slice(0, 10);

    Swal.fire({
      title: 'Ajukan Izin / Sakit / Dinas Luar',
      html: `
        <div class="text-start">
          <div class="mb-2">
            <label class="form-label small fw-bold">Jenis Pengajuan</label>
            <select id="iz_jenis" class="form-select">
              <option value="Izin">Izin Pribadi / Keluarga</option>
              <option value="Sakit">Sakit</option>
              <option value="Dinas Luar">Dinas Luar / Tugas Sekolah</option>
            </select>
          </div>
          <div class="row g-2 mb-2">
            <div class="col-6">
              <label class="form-label small fw-bold">Tanggal Mulai</label>
              <input type="date" id="iz_mulai" class="form-control" value="${today}">
            </div>
            <div class="col-6">
              <label class="form-label small fw-bold">Tanggal Selesai</label>
              <input type="date" id="iz_selesai" class="form-control" value="${today}">
            </div>
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">Keterangan / Alasan *</label>
            <textarea id="iz_alasan" class="form-control" rows="2" placeholder="Jelaskan keperluan izin/tugas..."></textarea>
          </div>
          <div>
            <label class="form-label small fw-bold">Foto Surat Tugas / Surat Dokter (Opsional)</label>
            <input type="file" id="iz_file" class="form-control form-control-sm" accept="image/*">
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Kirim Pengajuan',
      confirmButtonColor: '#047857',
      didOpen: () => {
        document.getElementById('iz_file').addEventListener('change', async e => {
          const f = e.target.files?.[0];
          if (f) {
            buktiBase64 = await compressImageToJPEG(f, 360, 0.65);
          }
        });
      },
      preConfirm: () => ({
        jenis: document.getElementById('iz_jenis').value,
        tgl_mulai: document.getElementById('iz_mulai').value,
        tgl_selesai: document.getElementById('iz_selesai').value,
        alasan: document.getElementById('iz_alasan').value.trim(),
        bukti_url: buktiBase64
      })
    }).then(async res => {
      if (res.isConfirmed) {
        const save = await apiCall('submit_izin_gtk', res.value, true);
        if (save?.success) {
          Swal.fire('Terkirim', save.message, 'success');
          renderPresensiGTK(parentContainer);
        } else {
          Swal.fire('Gagal', save?.message || 'Error', 'error');
        }
      }
    });
  });

  el.querySelectorAll('.btn-view-bukti').forEach(btn => {
    btn.addEventListener('click', () => {
      Swal.fire({
        title: 'Lampiran Bukti Izin',
        imageUrl: btn.dataset.img,
        imageAlt: 'Bukti Izin',
        confirmButtonColor: '#047857'
      });
    });
  });

  el.querySelectorAll('.btn-approve-izin').forEach(btn => {
    btn.addEventListener('click', async () => {
      const act = btn.dataset.act;
      const conf = await Swal.fire({
        title: `${act === 'Disetujui' ? 'Setujui' : 'Tolak'} Pengajuan Ini?`,
        text: act === 'Disetujui' ? 'Status kehadiran pegawai akan otomatis tercatat di rekap presensi.' : 'Pengajuan akan ditandai ditolak.',
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: act === 'Disetujui' ? '#047857' : '#dc2626',
        confirmButtonText: `Ya, ${act}`
      });
      if (conf.isConfirmed) {
        const r = await apiCall('approve_izin_gtk', { id_izin: btn.dataset.id, status_approval: act }, true);
        if (r?.success) {
          Swal.fire('Selesai', r.message, 'success');
          renderPresensiGTK(parentContainer);
        } else {
          Swal.fire('Gagal', r?.message || 'Error', 'error');
        }
      }
    });
  });
}

// ==================== TAB 3: REKAP & LAPORAN BULANAN ====================

function renderTabRekap(el, parentContainer) {
  const { records, users_list, is_manager } = presensiState;

  const countBy = st => records.filter(r => r.status === st).length;

  el.innerHTML = `
    <div class="row g-2 mb-3">
      <div class="col-6 col-md-2">
        <div class="card card-emerald p-3 text-center">
          <div class="small text-muted">Hadir</div>
          <div class="fs-4 fw-bold text-success">${countBy('Hadir')}</div>
        </div>
      </div>
      <div class="col-6 col-md-2">
        <div class="card card-emerald p-3 text-center">
          <div class="small text-muted">Terlambat</div>
          <div class="fs-4 fw-bold text-warning">${countBy('Terlambat')}</div>
        </div>
      </div>
      <div class="col-4 col-md-2">
        <div class="card card-emerald p-3 text-center">
          <div class="small text-muted">Izin</div>
          <div class="fs-4 fw-bold text-info">${countBy('Izin')}</div>
        </div>
      </div>
      <div class="col-4 col-md-2">
        <div class="card card-emerald p-3 text-center">
          <div class="small text-muted">Sakit</div>
          <div class="fs-4 fw-bold text-primary">${countBy('Sakit')}</div>
        </div>
      </div>
      <div class="col-4 col-md-2">
        <div class="card card-emerald p-3 text-center">
          <div class="small text-muted">Dinas Luar</div>
          <div class="fs-4 fw-bold text-secondary">${countBy('Dinas Luar')}</div>
        </div>
      </div>
      <div class="col-12 col-md-2">
        <div class="card card-emerald p-3 text-center">
          <div class="small text-muted">Alpha</div>
          <div class="fs-4 fw-bold text-danger">${countBy('Alpha')}</div>
        </div>
      </div>
    </div>

    <div class="card card-emerald">
      <div class="card-body">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div class="d-flex flex-wrap gap-2">
            <input type="month" id="filterBulanPresensi" class="form-control form-control-sm w-auto" value="${selectedMonth}">
            ${is_manager ? `
              <select id="filterPegawaiPresensi" class="form-select form-select-sm w-auto">
                <option value="">Semua Pegawai</option>
                ${users_list.map(u => `<option value="${u.id_user}">${escapeHTML(u.nama_lengkap)}</option>`).join('')}
              </select>
            ` : ''}
          </div>
          <div class="d-flex flex-wrap gap-2">
            ${is_manager ? `<button class="btn btn-emerald btn-sm" id="btnInputManual"><i class="bi bi-pencil-square me-1"></i>Input Manual</button>` : ''}
            <button class="btn btn-outline-success btn-sm" id="btnExportPresensi"><i class="bi bi-file-earmark-excel me-1"></i>Export Excel</button>
            <button class="btn btn-outline-dark btn-sm" id="btnPrintPresensi"><i class="bi bi-printer me-1"></i>Cetak Rekap A4</button>
          </div>
        </div>

        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead class="table-light">
              <tr>
                <th>Tanggal</th>
                <th>Nama Pegawai</th>
                <th>Masuk</th>
                <th>Pulang</th>
                <th>Status</th>
                <th>Jarak</th>
                <th>Selfie</th>
                <th>Keterangan</th>
              </tr>
            </thead>
            <tbody id="tbodyRekapPresensi"></tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const getFilteredList = () => {
    const uid = document.getElementById('filterPegawaiPresensi')?.value || '';
    return records.filter(r => !uid || r.id_user === uid);
  };

  const renderTable = () => {
    const list = getFilteredList();
    const tbody = document.getElementById('tbodyRekapPresensi');
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted py-4">Tidak ada catatan presensi pada bulan ini.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map(r => {
      const badgeMap = {
        Hadir: 'bg-success',
        Terlambat: 'bg-warning text-dark',
        Izin: 'bg-info text-dark',
        Sakit: 'bg-primary',
        'Dinas Luar': 'bg-secondary',
        Alpha: 'bg-danger'
      };
      return `
        <tr>
          <td class="text-nowrap">${escapeHTML(r.tanggal)}</td>
          <td class="fw-semibold">${escapeHTML(r.nama_gtk)}</td>
          <td><code>${escapeHTML(r.jam_masuk || '-')}</code></td>
          <td><code>${escapeHTML(r.jam_pulang || '-')}</code></td>
          <td><span class="badge ${badgeMap[r.status] || 'bg-secondary'}">${escapeHTML(r.status)}</span></td>
          <td class="small">${r.jarak_meter ? r.jarak_meter + ' m' : '-'}</td>
          <td>
            ${r.foto_selfie
              ? `<button class="btn btn-sm btn-outline-success py-0 px-2 btn-lihat-selfie" data-img="${escapeHTML(r.foto_selfie)}" data-nama="${escapeHTML(r.nama_gtk)}"><i class="bi bi-image"></i></button>`
              : '-'}
          </td>
          <td class="small text-muted">${escapeHTML(r.keterangan)}</td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('.btn-lihat-selfie').forEach(btn => {
      btn.addEventListener('click', () => {
        Swal.fire({
          title: 'Foto Presensi: ' + btn.dataset.nama,
          imageUrl: btn.dataset.img,
          confirmButtonColor: '#047857'
        });
      });
    });
  };

  renderTable();

  document.getElementById('filterBulanPresensi').addEventListener('change', e => {
    selectedMonth = e.target.value;
    renderPresensiGTK(parentContainer);
  });

  document.getElementById('filterPegawaiPresensi')?.addEventListener('change', renderTable);

  document.getElementById('btnInputManual')?.addEventListener('click', () => {
    const today = presensiState.today_date || new Date().toISOString().slice(0, 10);
    Swal.fire({
      title: 'Input / Koreksi Presensi Manual',
      html: `
        <div class="text-start">
          <div class="mb-2">
            <label class="form-label small fw-bold">Pilih Pegawai</label>
            <select id="man_user" class="form-select">
              ${users_list.map(u => `<option value="${u.id_user}" data-nama="${escapeHTML(u.nama_lengkap)}">${escapeHTML(u.nama_lengkap)} (${u.role})</option>`).join('')}
            </select>
          </div>
          <div class="row g-2 mb-2">
            <div class="col-6">
              <label class="form-label small fw-bold">Tanggal</label>
              <input type="date" id="man_tgl" class="form-control" value="${today}">
            </div>
            <div class="col-6">
              <label class="form-label small fw-bold">Status Kehadiran</label>
              <select id="man_status" class="form-select">
                <option value="Hadir">Hadir</option>
                <option value="Terlambat">Terlambat</option>
                <option value="Izin">Izin</option>
                <option value="Sakit">Sakit</option>
                <option value="Dinas Luar">Dinas Luar</option>
                <option value="Alpha">Alpha</option>
              </select>
            </div>
          </div>
          <div class="row g-2 mb-2">
            <div class="col-6">
              <label class="form-label small fw-bold">Jam Masuk</label>
              <input type="text" id="man_masuk" class="form-control" value="07:00:00">
            </div>
            <div class="col-6">
              <label class="form-label small fw-bold">Jam Pulang</label>
              <input type="text" id="man_pulang" class="form-control" value="15:00:00">
            </div>
          </div>
          <div>
            <label class="form-label small fw-bold">Keterangan</label>
            <input type="text" id="man_ket" class="form-control" placeholder="Alasan koreksi / keterangan">
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Simpan',
      confirmButtonColor: '#047857',
      preConfirm: () => {
        const sel = document.getElementById('man_user');
        return {
          id_user: sel.value,
          nama_gtk: sel.options[sel.selectedIndex]?.dataset?.nama || '',
          tanggal: document.getElementById('man_tgl').value,
          status: document.getElementById('man_status').value,
          jam_masuk: document.getElementById('man_masuk').value.trim(),
          jam_pulang: document.getElementById('man_pulang').value.trim(),
          keterangan: document.getElementById('man_ket').value.trim()
        };
      }
    }).then(async res => {
      if (res.isConfirmed) {
        const save = await apiCall('save_presensi_manual', res.value, true);
        if (save?.success) {
          Swal.fire('Tersimpan', save.message, 'success');
          renderPresensiGTK(parentContainer);
        } else {
          Swal.fire('Gagal', save?.message || 'Error', 'error');
        }
      }
    });
  });

  document.getElementById('btnExportPresensi').addEventListener('click', () => {
    const data = getFilteredList().map((r, i) => ({
      No: i + 1,
      Tanggal: r.tanggal,
      Nama_Pegawai: r.nama_gtk,
      Jam_Masuk: r.jam_masuk,
      Jam_Pulang: r.jam_pulang,
      Status: r.status,
      Jarak_Meter: r.jarak_meter,
      Keterangan: r.keterangan
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Presensi_GTK');
    XLSX.writeFile(wb, `Rekap_Presensi_GTK_${selectedMonth}.xlsx`);
  });

  document.getElementById('btnPrintPresensi').addEventListener('click', () => {
    const list = getFilteredList();
    const rowsHtml = list.map((r, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td>${escapeHTML(r.tanggal)}</td>
        <td>${escapeHTML(r.nama_gtk)}</td>
        <td style="text-align:center;">${escapeHTML(r.jam_masuk || '-')}</td>
        <td style="text-align:center;">${escapeHTML(r.jam_pulang || '-')}</td>
        <td style="text-align:center;">${escapeHTML(r.status)}</td>
        <td>${escapeHTML(r.keterangan)}</td>
      </tr>
    `).join('');

    const table = `
      <p style="margin-bottom:8px;"><strong>Periode Bulan:</strong> ${escapeHTML(selectedMonth)}</p>
      <table class="print-table">
        <thead>
          <tr>
            <th>No</th>
            <th>Tanggal</th>
            <th>Nama Guru / Tendik</th>
            <th>Masuk</th>
            <th>Pulang</th>
            <th>Status</th>
            <th>Keterangan</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
    printDocumentA4('REKAPITULASI PRESENSI GURU DAN TENAGA KEPENDIDIKAN', table, 'Mengetahui,\nKepala Sekolah', 'Admin / Kepegawaian');
  });
}
