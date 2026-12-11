import { AuthState, hasPermission, loginUser, restoreSession, logoutUser } from './auth.js';
import { escapeHTML } from './utils.js';
import { renderDashboardHome } from './modules/dashboard.js';
import { renderManajemenUser, renderRBACMatrix, renderProfilSaya } from './modules/users.js';
import { renderMasterData } from './modules/master.js';
import { renderPresensiGTK } from './modules/presensi.js';
import { renderAkademikGuru } from './modules/akademik.js';
import { renderPetugasPiket } from './modules/piket.js';
import { renderKesiswaanBK } from './modules/kesiswaan.js';
import { renderAdministrasiSekolah } from './modules/administrasi.js';
import { renderKeuanganSIK } from './modules/keuangan.js';

const MENU_CONFIG = [
  { key: 'dashboard', label: 'Dashboard', icon: 'bi-speedometer2' },
  { key: 'presensi_gtk', label: 'Presensi Pegawai', icon: 'bi-geo-alt-fill' },
  { key: 'akademik', label: 'Tugas Harian Guru', icon: 'bi-journal-bookmark-fill' },
  { key: 'piket', label: 'Petugas Piket', icon: 'bi-clipboard-check-fill' },
  { key: 'kesiswaan', label: 'Kesiswaan & BK', icon: 'bi-award-fill' },
  { key: 'administrasi', label: 'Administrasi Sekolah', icon: 'bi-folder-fill' },
  { key: 'keuangan', label: 'Keuangan (SIK)', icon: 'bi-cash-stack' },
  { key: 'master_data', label: 'Master Data', icon: 'bi-database-fill' },
  { key: 'manajemen_user', label: 'Manajemen Pengguna', icon: 'bi-people-fill' },
  { key: 'rbac', label: 'Hak Akses & Role', icon: 'bi-shield-lock-fill' }
];

let deferredInstallPrompt = null;

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredInstallPrompt = e;
  document.querySelectorAll('.btn-install-pwa').forEach(btn => btn.classList.remove('d-none'));
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  document.querySelectorAll('.btn-install-pwa').forEach(btn => btn.classList.add('d-none'));
});

async function triggerPWAInstall() {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  const choice = await deferredInstallPrompt.userChoice;
  if (choice?.outcome === 'accepted') {
    deferredInstallPrompt = null;
    document.querySelectorAll('.btn-install-pwa').forEach(btn => btn.classList.add('d-none'));
  }
}

function registerPWA() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

function renderLoginView() {
  document.getElementById('app').innerHTML = `
    <div class="login-wrapper">
      <div class="card login-card">
        <div class="login-header">
          <div class="fs-1 mb-1"><i class="bi bi-mortarboard-fill text-warning"></i></div>
          <h5 class="fw-bold mb-0">SIK & PRESENSI TERINTEGRASI</h5>
          <small class="text-warning fw-semibold">SMK SYAHIDA</small>
        </div>
        <div class="card-body p-4">
          <form id="loginForm">
            <div class="mb-3">
              <label class="form-label fw-semibold small">Username</label>
              <div class="input-group">
                <span class="input-group-text"><i class="bi bi-person"></i></span>
                <input type="text" id="loginUser" class="form-control" placeholder="Masukkan username" required>
              </div>
            </div>
            <div class="mb-4">
              <label class="form-label fw-semibold small">Password</label>
              <div class="input-group">
                <span class="input-group-text"><i class="bi bi-lock"></i></span>
                <input type="password" id="loginPass" class="form-control" placeholder="Masukkan password" required>
              </div>
            </div>
            <button type="submit" class="btn btn-emerald w-100 py-2 fw-bold">
              <i class="bi bi-box-arrow-in-right me-1"></i>MASUK APLIKASI
            </button>
          </form>

          <button type="button" class="btn btn-outline-success w-100 mt-3 fw-semibold btn-install-pwa ${deferredInstallPrompt ? '' : 'd-none'}">
            <i class="bi bi-phone-fill me-1"></i>Instal Aplikasi di HP
          </button>
        </div>
      </div>
    </div>
  `;

  document.querySelectorAll('.btn-install-pwa').forEach(btn => {
    btn.addEventListener('click', triggerPWAInstall);
  });

  document.getElementById('loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    const u = document.getElementById('loginUser').value.trim();
    const p = document.getElementById('loginPass').value;
    const res = await loginUser(u, p);
    if (res?.success) {
      renderAppShell();
    } else {
      Swal.fire('Login Gagal', res?.message || 'Periksa kredensial Anda.', 'error');
    }
  });
}

function navigateTo(menuKey) {
  const view = document.getElementById('viewContainer');
  document.querySelectorAll('#sidebarNav .nav-link').forEach(el => {
    el.classList.toggle('active', el.dataset.menu === menuKey);
  });

  document.getElementById('sidebar')?.classList.remove('show');
  document.getElementById('sidebarOverlay')?.classList.remove('show');

  switch (menuKey) {
    case 'dashboard':
      renderDashboardHome(view, navigateTo);
      break;
    case 'presensi_gtk':
      renderPresensiGTK(view);
      break;
    case 'akademik':
      renderAkademikGuru(view);
      break;
    case 'piket':
      renderPetugasPiket(view);
      break;
    case 'kesiswaan':
      renderKesiswaanBK(view);
      break;
    case 'administrasi':
      renderAdministrasiSekolah(view);
      break;
    case 'keuangan':
      renderKeuanganSIK(view);
      break;
    case 'master_data':
      renderMasterData(view);
      break;
    case 'manajemen_user':
      renderManajemenUser(view);
      break;
    case 'rbac':
      renderRBACMatrix(view);
      break;
    case 'profil':
      renderProfilSaya(view);
      break;
    default:
      view.innerHTML = `
        <div class="card card-emerald p-4 text-center">
          <i class="bi bi-tools fs-1 text-warning mb-2"></i>
          <h5 class="fw-bold">Modul "${escapeHTML(menuKey)}"</h5>
          <p class="text-muted mb-0">Modul tidak ditemukan.</p>
        </div>
      `;
  }
}

function renderAppShell() {
  const u = AuthState.user;
  const p = AuthState.profilSekolah || {};
  const visibleMenus = MENU_CONFIG.filter(m => hasPermission(m.key, 'view'));
  const logoHtml = p.logo_url
    ? `<img src="${escapeHTML(p.logo_url)}" alt="Logo" style="width:40px;height:40px;object-fit:contain;border-radius:10px;background:#fff;padding:3px;">`
    : `<div class="brand-badge">SS</div>`;

  document.getElementById('app').innerHTML = `
    <div class="sidebar-overlay" id="sidebarOverlay"></div>
    <div class="app-shell">
      <aside class="sidebar" id="sidebar">
        <div class="sidebar-brand">
          <div id="sidebarBrandLogo" style="flex-shrink:0;">${logoHtml}</div>
          <div class="lh-sm">
            <div class="fw-bold text-white small">${escapeHTML(p.nama_sekolah || 'SMK SYAHIDA')}</div>
            <div class="text-warning" style="font-size:11px;">SIK & Presensi Terpadu</div>
          </div>
        </div>
        <nav class="sidebar-nav" id="sidebarNav">
          ${visibleMenus.map(m => `
            <a href="#" class="nav-link" data-menu="${m.key}">
              <i class="bi ${m.icon}"></i><span>${m.label}</span>
            </a>
          `).join('')}
          <hr class="border-light opacity-25 my-2">
          <a href="#" class="nav-link" data-menu="profil">
            <i class="bi bi-person-gear"></i><span>Profil & Password</span>
          </a>
          <a href="#" class="nav-link text-warning" id="btnLogout">
            <i class="bi bi-box-arrow-left"></i><span>Keluar</span>
          </a>
        </nav>
      </aside>

      <div class="main-content">
        <header class="topbar">
          <div class="d-flex align-items-center gap-2">
            <button class="btn btn-outline-success btn-sm d-lg-none" id="btnToggleSidebar">
              <i class="bi bi-list fs-5"></i>
            </button>
            <span class="fw-bold text-success d-none d-sm-inline">${escapeHTML(p.nama_sekolah || 'SMK Syahida')}</span>
          </div>
          <div class="d-flex align-items-center gap-2">
            <button type="button" class="btn btn-gold btn-sm fw-bold btn-install-pwa ${deferredInstallPrompt ? '' : 'd-none'}">
              <i class="bi bi-download me-1"></i>Instal App
            </button>
            <span class="badge badge-role">${escapeHTML(u.role)}</span>
            <span class="small fw-semibold d-none d-md-inline">${escapeHTML(u.nama_lengkap)}</span>
          </div>
        </header>

        <main class="p-3 p-md-4" id="viewContainer"></main>
      </div>
    </div>
  `;

  document.querySelectorAll('.btn-install-pwa').forEach(btn => {
    btn.addEventListener('click', triggerPWAInstall);
  });

  document.getElementById('btnToggleSidebar').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('show');
    document.getElementById('sidebarOverlay').classList.toggle('show');
  });
  document.getElementById('sidebarOverlay').addEventListener('click', () => {
    document.getElementById('sidebar').classList.remove('show');
    document.getElementById('sidebarOverlay').classList.remove('show');
  });

  document.querySelectorAll('#sidebarNav .nav-link[data-menu]').forEach(link => {
    link.addEventListener('click', e => {
      e.preventDefault();
      navigateTo(link.dataset.menu);
    });
  });

  document.getElementById('btnLogout').addEventListener('click', e => {
    e.preventDefault();
    logoutUser();
  });

  navigateTo('dashboard');
}

async function init() {
  registerPWA();
  const isLoggedIn = await restoreSession();
  if (isLoggedIn) {
    renderAppShell();
  } else {
    renderLoginView();
  }
}

init();
