import { apiCall } from '../api.js';
import { AuthState, hasPermission } from '../auth.js';
import { escapeHTML } from '../utils.js';

export async function renderManajemenUser(container) {
  if (!hasPermission('manajemen_user', 'view')) {
    container.innerHTML = `<div class="alert alert-danger">Anda tidak memiliki akses ke menu ini.</div>`;
    return;
  }

  container.innerHTML = `<div class="text-center py-5"><div class="spinner-border text-success"></div></div>`;
  const res = await apiCall('get_users');
  if (!res || !res.success) {
    container.innerHTML = `<div class="alert alert-danger">${escapeHTML(res?.message || 'Gagal memuat data.')}</div>`;
    return;
  }

  const isSuperAdmin = AuthState.user.role === 'SUPER_ADMIN';
  const users = (res.data.users || []).filter(u => isSuperAdmin || u.role !== 'SUPER_ADMIN');
  const roles = res.data.roles || [];
  const canCreate = hasPermission('manajemen_user', 'create');
  const canEdit = hasPermission('manajemen_user', 'edit');
  const canDelete = hasPermission('manajemen_user', 'delete');

  container.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
      <div>
        <h4 class="fw-bold text-success mb-0"><i class="bi bi-people-fill me-2"></i>Manajemen Pengguna</h4>
        <small class="text-muted">Kelola akun Kepala Sekolah, Bendahara, Guru, Piket, dan Kesiswaan/BK</small>
      </div>
      ${canCreate ? `<button class="btn btn-emerald" id="btnAddUser"><i class="bi bi-person-plus me-1"></i>Tambah Pengguna</button>` : ''}
    </div>

    <div class="card card-emerald">
      <div class="card-body table-responsive">
        <table class="table table-hover align-middle">
          <thead class="table-light">
            <tr>
              <th>Nama Lengkap</th>
              <th>Username</th>
              <th>NIP/NUPTK</th>
              <th>Role</th>
              <th>Status</th>
              <th class="text-end">Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${users.length === 0 ? `<tr><td colspan="6" class="text-center text-muted py-4">Belum ada data pengguna.</td></tr>` : users.map(u => `
              <tr>
                <td class="fw-semibold">${escapeHTML(u.nama_lengkap)}</td>
                <td><code>${escapeHTML(u.username)}</code></td>
                <td>${escapeHTML(u.nip_nuptk)}</td>
                <td><span class="badge badge-role">${escapeHTML(u.role)}</span></td>
                <td><span class="badge ${u.status_aktif === 'AKTIF' ? 'bg-success' : 'bg-secondary'}">${escapeHTML(u.status_aktif)}</span></td>
                <td class="text-end">
                  ${canEdit ? `<button class="btn btn-sm btn-outline-success me-1 btn-edit-user" data-id="${u.id_user}"><i class="bi bi-pencil"></i></button>` : ''}
                  ${canDelete && u.role !== 'SUPER_ADMIN' ? `<button class="btn btn-sm btn-outline-danger btn-del-user" data-id="${u.id_user}" data-name="${escapeHTML(u.nama_lengkap)}"><i class="bi bi-trash"></i></button>` : ''}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  const openUserModal = (editUser = null) => {
    const allowedRoles = isSuperAdmin
      ? roles
      : roles.filter(r => r !== 'SUPER_ADMIN');

    Swal.fire({
      title: editUser ? 'Edit Pengguna' : 'Tambah Pengguna Baru',
      html: `
        <div class="text-start">
          <div class="mb-2">
            <label class="form-label small fw-bold">Nama Lengkap</label>
            <input id="sw_nama" class="form-control" value="${escapeHTML(editUser?.nama_lengkap || '')}">
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">Username</label>
            <input id="sw_username" class="form-control" value="${escapeHTML(editUser?.username || '')}">
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">NIP / NUPTK</label>
            <input id="sw_nip" class="form-control" value="${escapeHTML(editUser?.nip_nuptk || '-')}">
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">Role</label>
            <select id="sw_role" class="form-select">
              ${allowedRoles.map(r => `<option value="${r}" ${editUser?.role === r ? 'selected' : ''}>${r}</option>`).join('')}
            </select>
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">Status</label>
            <select id="sw_status" class="form-select">
              <option value="AKTIF" ${editUser?.status_aktif !== 'NONAKTIF' ? 'selected' : ''}>AKTIF</option>
              <option value="NONAKTIF" ${editUser?.status_aktif === 'NONAKTIF' ? 'selected' : ''}>NONAKTIF</option>
            </select>
          </div>
          <div class="mb-2">
            <label class="form-label small fw-bold">Password ${editUser ? '(Kosongkan jika tidak diubah)' : '(Wajib)'}</label>
            <input id="sw_pass" type="password" class="form-control" placeholder="Minimal 6 karakter">
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Simpan',
      confirmButtonColor: '#047857',
      preConfirm: () => ({
        id_user: editUser?.id_user || '',
        nama_lengkap: document.getElementById('sw_nama').value.trim(),
        username: document.getElementById('sw_username').value.trim(),
        nip_nuptk: document.getElementById('sw_nip').value.trim(),
        role: document.getElementById('sw_role').value,
        status_aktif: document.getElementById('sw_status').value,
        password: document.getElementById('sw_pass').value
      })
    }).then(async result => {
      if (result.isConfirmed) {
        const saveRes = await apiCall('save_user', result.value, true);
        if (saveRes?.success) {
          Swal.fire('Berhasil', saveRes.message, 'success');
          renderManajemenUser(container);
        } else {
          Swal.fire('Gagal', saveRes?.message || 'Terjadi kesalahan', 'error');
        }
      }
    });
  };

  document.getElementById('btnAddUser')?.addEventListener('click', () => openUserModal(null));
  container.querySelectorAll('.btn-edit-user').forEach(btn => {
    btn.addEventListener('click', () => {
      const found = users.find(x => x.id_user === btn.dataset.id);
      openUserModal(found);
    });
  });
  container.querySelectorAll('.btn-del-user').forEach(btn => {
    btn.addEventListener('click', async () => {
      const conf = await Swal.fire({
        title: 'Hapus Pengguna?',
        text: `Akun "${btn.dataset.name}" akan dihapus permanen.`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#dc2626',
        confirmButtonText: 'Ya, Hapus'
      });
      if (conf.isConfirmed) {
        const delRes = await apiCall('delete_user', { id_user: btn.dataset.id }, true);
        if (delRes?.success) {
          Swal.fire('Terhapus', delRes.message, 'success');
          renderManajemenUser(container);
        } else {
          Swal.fire('Gagal', delRes?.message || 'Error', 'error');
        }
      }
    });
  });
}

export async function renderRBACMatrix(container) {
  if (!hasPermission('rbac', 'view')) {
    container.innerHTML = `<div class="alert alert-danger">Akses ditolak. Menu ini khusus Super Admin.</div>`;
    return;
  }

  container.innerHTML = `<div class="text-center py-5"><div class="spinner-border text-success"></div></div>`;
  const res = await apiCall('get_rbac');
  if (!res || !res.success) {
    container.innerHTML = `<div class="alert alert-danger">${escapeHTML(res?.message || 'Gagal memuat RBAC.')}</div>`;
    return;
  }

  const { matrix, roles, menus } = res.data;
  const menuMap = Object.fromEntries(menus.map(m => [m.key, m.label]));

  container.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
      <div>
        <h4 class="fw-bold text-success mb-0"><i class="bi bi-shield-lock-fill me-2"></i>Matriks Hak Akses (RBAC)</h4>
        <small class="text-muted">Atur hak Lihat, Tambah, Edit, Hapus, dan Persetujuan untuk setiap Role</small>
      </div>
      <button class="btn btn-gold" id="btnSaveRBAC"><i class="bi bi-save me-1"></i>Simpan Perubahan</button>
    </div>

    <div class="card card-emerald">
      <div class="card-body">
        <div class="mb-3">
          <label class="form-label fw-bold small">Filter Role:</label>
          <select id="filterRoleRBAC" class="form-select w-auto d-inline-block ms-2">
            ${roles.filter(r => r !== 'SUPER_ADMIN').map(r => `<option value="${r}">${r}</option>`).join('')}
          </select>
        </div>
        <div class="table-responsive">
          <table class="table table-bordered align-middle text-center">
            <thead class="table-success">
              <tr>
                <th class="text-start">Menu / Modul</th>
                <th>Lihat</th>
                <th>Tambah</th>
                <th>Edit</th>
                <th>Hapus</th>
                <th>Approve</th>
              </tr>
            </thead>
            <tbody id="rbacTableBody"></tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const renderRows = (selectedRole) => {
    const tbody = document.getElementById('rbacTableBody');
    const filtered = matrix.filter(m => m.role === selectedRole);
    tbody.innerHTML = filtered.map(item => `
      <tr data-id="${item.id_perm}" data-role="${item.role}">
        <td class="text-start fw-semibold">${escapeHTML(menuMap[item.menu_key] || item.menu_key)}</td>
        <td><input type="checkbox" class="form-check-input perm-cb" data-field="can_view" ${item.can_view ? 'checked' : ''}></td>
        <td><input type="checkbox" class="form-check-input perm-cb" data-field="can_create" ${item.can_create ? 'checked' : ''}></td>
        <td><input type="checkbox" class="form-check-input perm-cb" data-field="can_edit" ${item.can_edit ? 'checked' : ''}></td>
        <td><input type="checkbox" class="form-check-input perm-cb" data-field="can_delete" ${item.can_delete ? 'checked' : ''}></td>
        <td><input type="checkbox" class="form-check-input perm-cb" data-field="can_approve" ${item.can_approve ? 'checked' : ''}></td>
      </tr>
    `).join('');

    tbody.querySelectorAll('.perm-cb').forEach(cb => {
      cb.addEventListener('change', () => {
        const idPerm = cb.closest('tr').dataset.id;
        const target = matrix.find(x => x.id_perm === idPerm);
        if (target) target[cb.dataset.field] = cb.checked;
      });
    });
  };

  const selectEl = document.getElementById('filterRoleRBAC');
  renderRows(selectEl.value);
  selectEl.addEventListener('change', () => renderRows(selectEl.value));

  document.getElementById('btnSaveRBAC').addEventListener('click', async () => {
    const saveRes = await apiCall('save_rbac', { matrix }, true);
    if (saveRes?.success) {
      Swal.fire('Berhasil', saveRes.message, 'success');
    } else {
      Swal.fire('Gagal', saveRes?.message || 'Error', 'error');
    }
  });
}

export function renderProfilSaya(container) {
  const u = AuthState.user;
  container.innerHTML = `
    <div class="row justify-content-center">
      <div class="col-md-7 col-lg-6">
        <div class="card card-emerald">
          <div class="card-header bg-success text-white fw-bold">
            <i class="bi bi-person-gear me-2"></i>Profil & Ubah Kredensial Saya
          </div>
          <div class="card-body">
            <form id="formOwnProfile">
              <div class="mb-3">
                <label class="form-label fw-semibold">Nama Lengkap</label>
                <input type="text" class="form-control" id="prof_nama" value="${escapeHTML(u.nama_lengkap)}" required>
              </div>
              <div class="mb-3">
                <label class="form-label fw-semibold">Username</label>
                <input type="text" class="form-control" id="prof_username" value="${escapeHTML(u.username)}" required>
              </div>
              <div class="mb-3">
                <label class="form-label fw-semibold">Password Saat Ini <span class="text-danger">*</span></label>
                <input type="password" class="form-control" id="prof_old_pass" required>
              </div>
              <div class="mb-3">
                <label class="form-label fw-semibold">Password Baru (Opsional)</label>
                <input type="password" class="form-control" id="prof_new_pass" placeholder="Kosongkan jika tidak ingin mengganti password">
              </div>
              <button type="submit" class="btn btn-emerald w-100 fw-bold">
                <i class="bi bi-check-circle me-1"></i>Simpan Perubahan
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('formOwnProfile').addEventListener('submit', async e => {
    e.preventDefault();
    const payload = {
      nama_lengkap: document.getElementById('prof_nama').value.trim(),
      new_username: document.getElementById('prof_username').value.trim(),
      old_password: document.getElementById('prof_old_pass').value,
      new_password: document.getElementById('prof_new_pass').value
    };
    const res = await apiCall('update_own_profile', payload, true);
    if (res?.success) {
      localStorage.setItem('sik_syahida_token', res.data.token);
      AuthState.user = res.data.user;
      await Swal.fire('Berhasil', res.message, 'success');
      window.location.reload();
    } else {
      Swal.fire('Gagal', res?.message || 'Error', 'error');
    }
  });
}
