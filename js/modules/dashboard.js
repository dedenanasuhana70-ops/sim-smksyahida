import { apiCall } from '../api.js';
import { AuthState, hasPermission } from '../auth.js';
import { escapeHTML, formatRupiah, formatTanggalID, printDocumentA4 } from '../utils.js';

let chartPresensiObj = null;
let chartKeuanganObj = null;
let currentLogsList = [];

function destroyCharts() {
  if (chartPresensiObj) {
    chartPresensiObj.destroy();
    chartPresensiObj = null;
  }
  if (chartKeuanganObj) {
    chartKeuanganObj.destroy();
    chartKeuanganObj = null;
  }
}

export async function renderDashboardHome(container, navigateCallback) {
  destroyCharts();
  const u = AuthState.user;
  const isSuperAdmin = u?.role === 'SUPER_ADMIN';
  const isPosOnlyDashboard = u?.role === 'BENDAHARA' || u?.role === 'SUPER_ADMIN';

  container.innerHTML = `
    <div class="text-center py-5">
      <div class="spinner-border text-success"></div>
      <div class="mt-2 small text-muted">Menyiapkan Ringkasan Dashboard...</div>
    </div>
  `;

  const res = await apiCall('get_dashboard_data');
  if (!res || !res.success) {
    container.innerHTML = `<div class="alert alert-danger">${escapeHTML(res?.message || 'Gagal memuat dashboard.')}</div>`;
    return;
  }

  const data = res.data;
  const { kpi, charts, keuangan, permissions_flag, user_today_presensi, profil_sekolah, today_date } = data;
  const canShowAudit = isSuperAdmin && Boolean(permissions_flag.can_view_audit);
  currentLogsList = canShowAudit ? (data.recent_logs || []) : [];

  // Status Presensi Pribadi Hari Ini
  let presensiUserBadge = `<span class="badge bg-warning text-dark">Belum Absen Masuk</span>`;
  let presensiUserDetail = `Jadwal masuk pukul ${escapeHTML(profil_sekolah.jam_masuk)} WIB`;
  let presensiBtnText = 'Absen Masuk Sekarang';

  if (user_today_presensi) {
    if (user_today_presensi.jam_pulang) {
      presensiUserBadge = `<span class="badge bg-light text-success fw-bold">Selesai (${escapeHTML(user_today_presensi.status)})</span>`;
      presensiUserDetail = `Masuk ${escapeHTML(user_today_presensi.jam_masuk)} | Pulang ${escapeHTML(user_today_presensi.jam_pulang)}`;
      presensiBtnText = 'Lihat Rekap Presensi';
    } else if (['Hadir', 'Terlambat'].includes(user_today_presensi.status)) {
      presensiUserBadge = `<span class="badge bg-warning text-dark">${escapeHTML(user_today_presensi.status)} (${escapeHTML(user_today_presensi.jam_masuk)})</span>`;
      presensiUserDetail = `Belum melakukan absen pulang (Jadwal ${escapeHTML(profil_sekolah.jam_pulang)} WIB)`;
      presensiBtnText = 'Absen Pulang';
    } else {
      presensiUserBadge = `<span class="badge bg-info text-dark">${escapeHTML(user_today_presensi.status)}</span>`;
      presensiUserDetail = 'Status kehadiran tercatat hari ini';
      presensiBtnText = 'Lihat Presensi';
    }
  }

  // Banner Notifikasi Persetujuan Khusus Kepala Sekolah / Super Admin
  const alertsHtml = [];
  if (permissions_flag.can_approve_keuangan && keuangan && keuangan.pending_approval_count > 0) {
    alertsHtml.push(`
      <div class="alert alert-warning border-warning d-flex flex-wrap justify-content-between align-items-center gap-2 shadow-sm mb-2">
        <div>
          <i class="bi bi-exclamation-triangle-fill me-2"></i>
          Terdapat <strong>${keuangan.pending_approval_count} pengajuan pengeluaran</strong> senilai <strong>${formatRupiah(keuangan.total_pengeluaran_pending)}</strong> menunggu persetujuan Kepala Sekolah.
        </div>
        <button class="btn btn-sm btn-warning fw-bold" data-goto="keuangan">Tinjau Pengeluaran</button>
      </div>
    `);
  }
  if (permissions_flag.can_approve_presensi && kpi.izin_gtk_pending > 0) {
    alertsHtml.push(`
      <div class="alert alert-info border-info d-flex flex-wrap justify-content-between align-items-center gap-2 shadow-sm mb-2">
        <div>
          <i class="bi bi-envelope-exclamation-fill me-2"></i>
          Terdapat <strong>${kpi.izin_gtk_pending} pengajuan izin/dinas luar GTK</strong> menunggu persetujuan.
        </div>
        <button class="btn btn-sm btn-primary fw-bold" data-goto="presensi_gtk">Proses Izin GTK</button>
      </div>
    `);
  }

  // Kartu KPI Keuangan & Saldo per Pos Keuangan (Plus & Minus, tanpa saldo 0)
  let keuanganSectionHtml = '';
  if (permissions_flag.can_view_keuangan && keuangan) {
    const saldoPosList = Array.isArray(keuangan.saldo_per_pos) ? keuangan.saldo_per_pos : [];

    const posCardsHtml = saldoPosList.length === 0
      ? `<div class="text-center text-muted py-4 small">Belum ada pos keuangan yang memiliki saldo (seluruh pos bersaldo Rp 0).</div>`
      : `
        <div class="row g-2">
          ${saldoPosList.map(pos => {
            const isPlus = pos.saldo > 0;
            const borderClass = isPlus ? 'border-success' : 'border-danger';
            const textClass = isPlus ? 'text-success' : 'text-danger';
            const badgeClass = isPlus ? 'bg-success-subtle text-success border border-success-subtle' : 'bg-danger-subtle text-danger border border-danger-subtle';
            const badgeLabel = isPlus ? 'Saldo Plus (+)' : 'Saldo Kurang (-)';
            const signPrefix = isPlus ? '+' : '-';
            const absSaldo = formatRupiah(Math.abs(pos.saldo));

            return `
              <div class="col-12 col-md-6 col-xl-4">
                <div class="p-3 rounded-3 bg-light border-start border-4 ${borderClass} h-100 d-flex flex-column justify-content-between">
                  <div>
                    <div class="d-flex justify-content-between align-items-center mb-1">
                      <code class="fw-bold text-dark">${escapeHTML(pos.kode_pos)}</code>
                      <span class="badge ${badgeClass}" style="font-size:11px;">${badgeLabel}</span>
                    </div>
                    <div class="fw-bold text-dark mb-1">${escapeHTML(pos.nama_pos)}</div>
                  </div>
                  <div>
                    <div class="fs-5 fw-bold ${textClass} mb-1">${signPrefix} ${absSaldo}</div>
                    <div class="d-flex justify-content-between text-muted border-top pt-1" style="font-size:11px;">
                      <span>Masuk: <strong class="text-success">${formatRupiah(pos.pemasukan)}</strong></span>
                      <span>Keluar: <strong class="text-danger">${formatRupiah(pos.pengeluaran)}</strong></span>
                    </div>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;

    keuanganSectionHtml = `
      <div class="row g-2 mb-3">
        <div class="col-6 col-xl-3">
          <div class="card card-emerald p-3 h-100 border-start border-4 border-success">
            <div class="d-flex justify-content-between align-items-start">
              <div>
                <div class="small text-muted">Total Pemasukan SIK</div>
                <div class="fs-5 fw-bold text-success">${formatRupiah(keuangan.total_pemasukan)}</div>
              </div>
              <i class="bi bi-arrow-down-left-circle text-success fs-4"></i>
            </div>
          </div>
        </div>
        <div class="col-6 col-xl-3">
          <div class="card card-emerald p-3 h-100 border-start border-4 border-danger">
            <div class="d-flex justify-content-between align-items-start">
              <div>
                <div class="small text-muted">Pengeluaran (Disetujui)</div>
                <div class="fs-5 fw-bold text-danger">${formatRupiah(keuangan.total_pengeluaran_disetujui)}</div>
                ${keuangan.total_pengeluaran_pending > 0 ? `<div class="text-warning fw-semibold" style="font-size:11px;">Pending: ${formatRupiah(keuangan.total_pengeluaran_pending)}</div>` : ''}
              </div>
              <i class="bi bi-arrow-up-right-circle text-danger fs-4"></i>
            </div>
          </div>
        </div>
        <div class="col-6 col-xl-3">
          <div class="card card-emerald p-3 h-100 border-start border-4 border-warning">
            <div class="d-flex justify-content-between align-items-start">
              <div>
                <div class="small text-muted">Saldo Kas Sekolah</div>
                <div class="fs-5 fw-bold ${keuangan.saldo_kas < 0 ? 'text-danger' : 'text-dark'}">${formatRupiah(keuangan.saldo_kas)}</div>
              </div>
              <i class="bi bi-wallet2 text-warning fs-4"></i>
            </div>
          </div>
        </div>
        <div class="col-6 col-xl-3">
          <div class="card card-emerald p-3 h-100 border-start border-4 border-primary">
            <div class="d-flex justify-content-between align-items-start">
              <div>
                <div class="small text-muted">Piutang Tagihan Siswa</div>
                <div class="fs-5 fw-bold text-primary">${formatRupiah(keuangan.total_piutang_siswa)}</div>
              </div>
              <i class="bi bi-receipt text-primary fs-4"></i>
            </div>
          </div>
        </div>
      </div>

      ${isPosOnlyDashboard ? `
        <div class="card card-emerald mb-3">
          <div class="card-header bg-white d-flex flex-wrap justify-content-between align-items-center gap-2 py-3">
            <div>
              <h6 class="fw-bold text-success mb-0"><i class="bi bi-layers-half me-2"></i>Saldo Pos-Pos Keuangan (Plus & Minus)</h6>
              <small class="text-muted">Menampilkan pos keuangan yang memiliki saldo aktif (pos bersaldo Rp 0 disembunyikan)</small>
            </div>
            <button class="btn btn-emerald btn-sm" data-goto="keuangan">
              <i class="bi bi-cash-stack me-1"></i>Kelola Keuangan (SIK)
            </button>
          </div>
          <div class="card-body">
            ${posCardsHtml}
          </div>
        </div>
      ` : ''}
    `;
  }

  // Bagian KPI Operasional Sejajar & Grafik (Disembunyikan untuk Bendahara & Super Admin)
  const operationalAndChartsHtml = !isPosOnlyDashboard ? `
    <div class="row g-2 mb-3">
      <div class="col-6 col-md-4 col-xl-2">
        <div class="card card-emerald p-3 h-100 text-center">
          <div class="small text-muted">GTK Hadir Hari Ini</div>
          <div class="fs-4 fw-bold text-success">${kpi.presensi_hari_ini.hadir + kpi.presensi_hari_ini.terlambat} <span class="fs-6 text-muted fw-normal">/ ${kpi.presensi_hari_ini.total_pegawai}</span></div>
          <div class="text-muted" style="font-size:11px;">Terlambat: ${kpi.presensi_hari_ini.terlambat} | Izin: ${kpi.presensi_hari_ini.izin}</div>
        </div>
      </div>
      <div class="col-6 col-md-4 col-xl-2">
        <div class="card card-emerald p-3 h-100 text-center">
          <div class="small text-muted">Peserta Didik Aktif</div>
          <div class="fs-4 fw-bold text-primary">${kpi.total_siswa}</div>
          <div class="text-muted" style="font-size:11px;">GTK Terdaftar: ${kpi.total_gtk}</div>
        </div>
      </div>
      <div class="col-6 col-md-4 col-xl-2">
        <div class="card card-emerald p-3 h-100 text-center">
          <div class="small text-muted">Jurnal KBM Bulan Ini</div>
          <div class="fs-4 fw-bold text-success">${kpi.jurnal_bulan_ini}</div>
          <div class="text-muted" style="font-size:11px;">Pertemuan tercatat</div>
        </div>
      </div>
      <div class="col-6 col-md-4 col-xl-2">
        <div class="card card-emerald p-3 h-100 text-center">
          <div class="small text-muted">Gate-Pass Aktif</div>
          <div class="fs-4 fw-bold text-warning">${kpi.gatepass_aktif}</div>
          <div class="text-muted" style="font-size:11px;">Belum kembali hari ini</div>
        </div>
      </div>
      <div class="col-6 col-md-4 col-xl-2">
        <div class="card card-emerald p-3 h-100 text-center">
          <div class="small text-muted">Kasus BK Pantauan</div>
          <div class="fs-4 fw-bold text-danger">${kpi.kasus_bk_aktif}</div>
          <div class="text-muted" style="font-size:11px;">Dalam pembinaan</div>
        </div>
      </div>
      <div class="col-6 col-md-4 col-xl-2">
        <div class="card card-emerald p-3 h-100 text-center">
          <div class="small text-muted">Sarpras Kondisi Baik</div>
          <div class="fs-4 fw-bold text-dark">${kpi.aset_baik}</div>
          <div class="text-muted" style="font-size:11px;">Surat bulan ini: ${kpi.surat_bulan_ini}</div>
        </div>
      </div>
    </div>

    <div class="row g-3 mb-4">
      <div class="col-lg-6">
        <div class="card card-emerald h-100">
          <div class="card-header bg-white fw-bold text-success">
            <i class="bi bi-bar-chart-line-fill me-2"></i>Tren Kehadiran GTK (7 Hari Terakhir)
          </div>
          <div class="card-body">
            <div style="height:250px;">
              <canvas id="chartPresensi7Hari"></canvas>
            </div>
          </div>
        </div>
      </div>
      <div class="col-lg-6">
        <div class="card card-emerald h-100">
          <div class="card-header bg-white fw-bold text-success">
            <i class="bi ${permissions_flag.can_view_keuangan ? 'bi-cash-coin' : 'bi-pie-chart-fill'} me-2"></i>
            ${permissions_flag.can_view_keuangan ? 'Arus Kas Pemasukan vs Pengeluaran Disetujui (6 Bulan)' : 'Komposisi Kehadiran GTK Hari Ini'}
          </div>
          <div class="card-body">
            <div style="height:250px;">
              <canvas id="chartSecondSlot"></canvas>
            </div>
          </div>
        </div>
      </div>
    </div>
  ` : '';

  container.innerHTML = `
    <div class="card card-emerald text-white mb-3" style="background: linear-gradient(135deg, #064e3b 0%, #047857 70%, #0f766e 100%);">
      <div class="card-body p-4">
        <div class="row align-items-center g-3">
          <div class="col-lg-7">
            <div class="small text-warning fw-semibold mb-1">${formatTanggalID(today_date)} | TA ${escapeHTML(profil_sekolah.tahun_ajaran_aktif)}</div>
            <h4 class="fw-bold mb-1">Assalamu'alaikum, ${escapeHTML(u.nama_lengkap)}</h4>
            <p class="mb-0 opacity-75 small">Role Aktif: <strong>${escapeHTML(u.role)}</strong> — ${escapeHTML(profil_sekolah.nama_sekolah)}</p>
          </div>
          <div class="col-lg-5">
            <div class="p-3 rounded-3" style="background: rgba(255,255,255,0.12); border: 1px solid rgba(255,255,255,0.2);">
              <div class="d-flex justify-content-between align-items-center mb-1">
                <span class="small fw-semibold">Status Presensi Anda:</span>
                ${presensiUserBadge}
              </div>
              <div class="small opacity-75 mb-2">${presensiUserDetail}</div>
              ${hasPermission('presensi_gtk', 'view') ? `
                <button class="btn btn-gold btn-sm w-100 fw-bold" data-goto="presensi_gtk">
                  <i class="bi bi-geo-alt-fill me-1"></i>${presensiBtnText}
                </button>
              ` : ''}
            </div>
          </div>
        </div>
      </div>
    </div>

    ${alertsHtml.join('')}
    ${keuanganSectionHtml}
    ${operationalAndChartsHtml}

    ${canShowAudit ? `
      <div class="card card-emerald">
        <div class="card-header bg-white d-flex flex-wrap justify-content-between align-items-center gap-2">
          <span class="fw-bold text-success"><i class="bi bi-shield-check me-2"></i>Audit Log Aktivitas Sistem</span>
          <div class="d-flex flex-wrap gap-2">
            <select id="filterModulAudit" class="form-select form-select-sm w-auto">
              <option value="">Semua Modul (Terbaru)</option>
              <option value="AUTH">AUTH</option>
              <option value="USER">USER</option>
              <option value="RBAC">RBAC</option>
              <option value="MASTER">MASTER</option>
              <option value="PRESENSI">PRESENSI</option>
              <option value="AKADEMIK">AKADEMIK</option>
              <option value="PIKET">PIKET</option>
              <option value="KESISWAAN">KESISWAAN</option>
              <option value="ADMINISTRASI">ADMINISTRASI</option>
              <option value="KEUANGAN">KEUANGAN</option>
            </select>
            <button class="btn btn-outline-success btn-sm" id="btnExportAudit"><i class="bi bi-file-earmark-excel me-1"></i>Excel</button>
            <button class="btn btn-outline-dark btn-sm" id="btnPrintAudit"><i class="bi bi-printer me-1"></i>Cetak A4</button>
          </div>
        </div>
        <div class="card-body table-responsive">
          <table class="table table-sm table-hover align-middle mb-0">
            <thead class="table-light">
              <tr>
                <th>Waktu</th>
                <th>Pengguna & Role</th>
                <th>Modul</th>
                <th>Aksi</th>
                <th>Detail Aktivitas</th>
              </tr>
            </thead>
            <tbody id="tbodyAuditLogs"></tbody>
          </table>
        </div>
      </div>
    ` : ''}
  `;

  // Navigasi cepat dari tombol dashboard
  container.querySelectorAll('[data-goto]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (typeof navigateCallback === 'function') {
        navigateCallback(btn.dataset.goto);
      }
    });
  });

  // Render Grafik hanya jika bukan Bendahara & bukan Super Admin
  if (!isPosOnlyDashboard) {
    const ctx1 = document.getElementById('chartPresensi7Hari');
    if (ctx1 && window.Chart) {
      chartPresensiObj = new Chart(ctx1, {
        type: 'bar',
        data: {
          labels: charts.tren_presensi_7hari.map(x => x.label),
          datasets: [
            {
              label: 'Hadir Tepat Waktu',
              data: charts.tren_presensi_7hari.map(x => x.hadir),
              backgroundColor: '#047857'
            },
            {
              label: 'Terlambat',
              data: charts.tren_presensi_7hari.map(x => x.terlambat),
              backgroundColor: '#f59e0b'
            },
            {
              label: 'Izin / Sakit / DL',
              data: charts.tren_presensi_7hari.map(x => x.izin),
              backgroundColor: '#0284c7'
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            x: { stacked: true },
            y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } }
          }
        }
      });
    }

    const ctx2 = document.getElementById('chartSecondSlot');
    if (ctx2 && window.Chart) {
      if (permissions_flag.can_view_keuangan) {
        chartKeuanganObj = new Chart(ctx2, {
          type: 'bar',
          data: {
            labels: charts.arus_kas_6bulan.map(x => x.label),
            datasets: [
              {
                label: 'Pemasukan (Rp)',
                data: charts.arus_kas_6bulan.map(x => x.pemasukan),
                backgroundColor: '#10b981'
              },
              {
                label: 'Pengeluaran Disetujui (Rp)',
                data: charts.arus_kas_6bulan.map(x => x.pengeluaran),
                backgroundColor: '#ef4444'
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
              y: { beginAtZero: true }
            }
          }
        });
      } else {
        const pToday = kpi.presensi_hari_ini;
        chartKeuanganObj = new Chart(ctx2, {
          type: 'doughnut',
          data: {
            labels: ['Hadir Tepat Waktu', 'Terlambat', 'Izin / Sakit / DL', 'Belum Absen'],
            datasets: [{
              data: [pToday.hadir, pToday.terlambat, pToday.izin, pToday.belum_absen],
              backgroundColor: ['#047857', '#f59e0b', '#0284c7', '#9ca3af']
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false
          }
        });
      }
    }
  }

  // Render & Interaksi Audit Log (Khusus Super Admin)
  if (canShowAudit) {
    const renderLogsTable = logs => {
      const tbody = document.getElementById('tbodyAuditLogs');
      if (!tbody) return;
      if (!logs || logs.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted py-3">Belum ada catatan aktivitas.</td></tr>`;
        return;
      }
      tbody.innerHTML = logs.map(l => `
        <tr>
          <td class="text-nowrap small"><code>${escapeHTML(l.timestamp)}</code></td>
          <td class="small"><strong>${escapeHTML(l.username)}</strong> <span class="badge badge-role">${escapeHTML(l.role)}</span></td>
          <td><span class="badge bg-success-subtle text-success border border-success-subtle">${escapeHTML(l.modul)}</span></td>
          <td class="small fw-semibold">${escapeHTML(l.aksi)}</td>
          <td class="small text-muted">${escapeHTML(l.detail)}</td>
        </tr>
      `).join('');
    };

    renderLogsTable(currentLogsList);

    document.getElementById('filterModulAudit')?.addEventListener('change', async e => {
      const mod = e.target.value;
      const logRes = await apiCall('get_audit_logs', { modul: mod, limit: 150 }, true);
      if (logRes?.success) {
        currentLogsList = logRes.data.logs || [];
        renderLogsTable(currentLogsList);
      }
    });

    document.getElementById('btnExportAudit')?.addEventListener('click', () => {
      const data = currentLogsList.map((l, i) => ({
        No: i + 1,
        Waktu: l.timestamp,
        Username: l.username,
        Role: l.role,
        Modul: l.modul,
        Aksi: l.aksi,
        Detail: l.detail
      }));
      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Audit_Log');
      XLSX.writeFile(wb, 'Audit_Log_SIK_SMK_Syahida.xlsx');
    });

    document.getElementById('btnPrintAudit')?.addEventListener('click', () => {
      const rowsHtml = currentLogsList.map((l, i) => `
        <tr>
          <td style="text-align:center;">${i + 1}</td>
          <td>${escapeHTML(l.timestamp)}</td>
          <td>${escapeHTML(l.username)} (${escapeHTML(l.role)})</td>
          <td>${escapeHTML(l.modul)}</td>
          <td>${escapeHTML(l.aksi)}</td>
          <td>${escapeHTML(l.detail)}</td>
        </tr>
      `).join('');
      const table = `
        <table class="print-table">
          <thead>
            <tr><th>No</th><th>Waktu</th><th>Pengguna</th><th>Modul</th><th>Aksi</th><th>Detail Aktivitas</th></tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      `;
      printDocumentA4('LAPORAN JEJAK AKTIVITAS SISTEM (AUDIT LOG)', table, 'Mengetahui,\nKepala Sekolah', 'Super Admin');
    });
  }
}
