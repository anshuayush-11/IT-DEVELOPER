/**
 * Attendify API Client
 * Shared across all HTML screens.
 * Handles auth tokens, fetch calls, and navigation.
 *
 * Include this script in every HTML page:
 *   <script src="../frontend/api.js"></script>
 *   (or use the path relative to each HTML file)
 */

const API_BASE =
  window.location.port === '5000' && window.location.origin !== 'null'
    ? '/api'
    : 'http://localhost:5000/api';

// ─── Token Storage ────────────────────────────────────────────────────────────
const Auth = {
  getToken: () => localStorage.getItem('attendify_token'),
  getUser:  () => JSON.parse(localStorage.getItem('attendify_user') || 'null'),
  save: (data) => {
    localStorage.setItem('attendify_token', data.token);
    localStorage.setItem('attendify_user', JSON.stringify(data));
  },
  clear: () => {
    localStorage.removeItem('attendify_token');
    localStorage.removeItem('attendify_user');
  },
  isLoggedIn: () => !!localStorage.getItem('attendify_token'),
};

// ─── Core Fetch Helper ────────────────────────────────────────────────────────
async function apiFetch(endpoint, options = {}) {
  const token = Auth.getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const text = await res.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }

  if (!res.ok) {
    if (res.status === 401 && !endpoint.startsWith('/auth/login') && !endpoint.startsWith('/auth/register')) {
      Auth.clear();
      if (!window.location.pathname.endsWith('/login.html')) {
        window.location.href = '/login.html';
      }
    }
    throw new Error(data.message || 'API request failed');
  }

  return data;
}

// ─── Auth API ─────────────────────────────────────────────────────────────────
const AuthAPI = {
  login: (email, password) =>
    apiFetch('/auth/login', { method: 'POST', body: { email, password } }),

  register: (userData) =>
    apiFetch('/auth/register', { method: 'POST', body: userData }),

  me: () => apiFetch('/auth/me'),

  logout: () => {
    Auth.clear();
    window.location.href = '/login.html';
  },
};

// ─── Classes API ──────────────────────────────────────────────────────────────
const ClassesAPI = {
  getAll: () => apiFetch('/classes'),
  getOne: (id) => apiFetch(`/classes/${id}`),
  create: (data) => apiFetch('/classes', { method: 'POST', body: data }),
  addStudents: (classId, studentIds) =>
    apiFetch(`/classes/${classId}/students`, {
      method: 'PUT',
      body: { studentIds, action: 'add' },
    }),
};

// ─── Attendance API ───────────────────────────────────────────────────────────
const AttendanceAPI = {
  mark: (data) => apiFetch('/attendance', { method: 'POST', body: data }),
  update: (id, records) =>
    apiFetch(`/attendance/${id}`, { method: 'PUT', body: { records } }),
  getByClass: (classId, from, to) => {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to)   params.set('to', to);
    return apiFetch(`/attendance/class/${classId}?${params}`);
  },
  getByStudent: (studentId) => apiFetch(`/attendance/student/${studentId}`),
  getAnalytics: (classId) => apiFetch(`/attendance/analytics/${classId}`),
};

// ─── Students API ─────────────────────────────────────────────────────────────
const StudentsAPI = {
  getAll: (filters = {}) => {
    const params = new URLSearchParams(filters);
    return apiFetch(`/students?${params}`);
  },
  getOne: (id) => apiFetch(`/students/${id}`),
};

// ─── Navigation Helper ────────────────────────────────────────────────────────
const Nav = {
  goTo: (page) => { window.location.href = page; },
  dashboard:  () => Nav.goTo('/teacher-dashboard.html'),
  markAttend: () => Nav.goTo('/mark-attendance.html'),
  records:    () => Nav.goTo('/attendance-records-analytics.html'),
  portal:     () => Nav.goTo('/student-attendance-portal.html'),
};

// ─── Auto-redirect if not logged in ──────────────────────────────────────────
// Call this at the top of any protected page:
//   requireAuth();            // any role
//   requireAuth('teacher');   // only teachers
function requireAuth(role) {
  if (!Auth.isLoggedIn()) {
    window.location.href = '/login.html';
    return null;
  }
  const user = Auth.getUser();
  if (role && user.role !== role) {
    alert(`Access denied. This page is for ${role}s only.`);
    window.location.href = '/index.html';
    return null;
  }
  return user;
}

// ─── Toast notification (optional UI helper) ──────────────────────────────────
function showToast(message, type = 'success') {
  const existing = document.getElementById('_toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.id = '_toast';
  const colors = {
    success: 'background:#10B981;color:#fff',
    error:   'background:#ba1a1a;color:#fff',
    info:    'background:#5654a8;color:#fff',
  };
  toast.style.cssText = `
    position:fixed;bottom:24px;right:24px;z-index:9999;
    padding:12px 20px;border-radius:8px;font-family:Inter,sans-serif;
    font-size:14px;font-weight:500;box-shadow:0 4px 12px rgba(0,0,0,0.15);
    transition:opacity .3s;${colors[type] || colors.success}
  `;
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => { toast.style.opacity = '0'; setTimeout(() => toast.remove(), 300); }, 3000);
}

// ─── Wire shared sidebar navigation, user badge, and Sign Out button ──────────
document.addEventListener('DOMContentLoaded', () => {
  const user = Auth.getUser();
  const pathMap = {
    'teacher-dashboard': '/teacher-dashboard.html',
    'mark-attendance': '/mark-attendance.html',
    'attendance-records': '/attendance-records-analytics.html',
    'analytics': '/attendance-records-analytics.html',
    'classes-and-students': '/mark-attendance.html',
    'settings': '/index.html',
  };

  document.querySelectorAll('nav a[data-path]').forEach((link) => {
    const key = link.getAttribute('data-path');
    if (user?.role === 'student') {
      if (key === 'teacher-dashboard' || key === 'attendance-records' || key === 'analytics') {
        link.setAttribute('href', '/student-attendance-portal.html');
      } else if (key === 'settings') {
        link.setAttribute('href', '/index.html');
      } else {
        link.classList.add('hidden');
      }
    } else if (pathMap[key]) {
      link.setAttribute('href', pathMap[key]);
    }
  });

  // Update sidebar role badge & header profile if user is signed in
  if (user) {
    const rolePill = document.querySelector('aside .rounded-full');
    if (rolePill) {
      rolePill.textContent = user.role ? user.role.charAt(0).toUpperCase() + user.role.slice(1) : 'User';
    }
    const headerName = document.querySelector('header .text-right p:first-child');
    const headerSub = document.querySelector('header .text-right p:last-child');
    if (headerName) headerName.textContent = user.name || headerName.textContent;
    if (headerSub) {
      headerSub.textContent = user.department || (user.rollNumber ? `Roll: ${user.rollNumber}` : headerSub.textContent);
    }

    // Add a Sign Out button in header if none is present
    const headerRight = document.querySelector('header > div > div:last-child');
    if (headerRight && !document.querySelector('[data-logout]')) {
      const logoutBtn = document.createElement('button');
      logoutBtn.type = 'button';
      logoutBtn.setAttribute('data-logout', 'true');
      logoutBtn.title = 'Sign out';
      logoutBtn.className = 'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-surface-container-low text-on-surface-variant hover:bg-error-container hover:text-on-error-container transition-colors';
      logoutBtn.innerHTML = '<span class="material-symbols-outlined text-[16px]">logout</span><span class="hidden md:inline">Sign out</span>';
      logoutBtn.addEventListener('click', () => AuthAPI.logout());
      headerRight.appendChild(logoutBtn);
    }
  }

  // Mobile sidebar drawer toggle (< 1024px)
  const sidebar = document.querySelector('body > aside');
  const headerLeft = document.querySelector('header > div > div:first-child');
  if (sidebar && headerLeft && !document.getElementById('_mobileMenuBtn')) {
    const menuBtn = document.createElement('button');
    menuBtn.id = '_mobileMenuBtn';
    menuBtn.type = 'button';
    menuBtn.title = 'Toggle navigation';
    menuBtn.className = 'lg:hidden p-2 rounded-lg text-on-surface-variant hover:bg-surface-container transition-colors shrink-0';
    menuBtn.innerHTML = '<span class="material-symbols-outlined text-[22px]">menu</span>';
    menuBtn.addEventListener('click', () => sidebar.classList.toggle('sidebar-open'));
    headerLeft.prepend(menuBtn);
  }
});
