// js/api.js - API client & utilities

// Auto-detect API base URL (works locally and in production)
const BASE = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? `http://${window.location.hostname}:5000/api`
  : `${window.location.origin}/api`;

// ===== Token helpers =====
const getToken = () => localStorage.getItem('mb_token');
const getUser = () => {
  try { return JSON.parse(localStorage.getItem('mb_user') || 'null'); } catch { return null; }
};
const setAuth = (token, user) => {
  localStorage.setItem('mb_token', token);
  localStorage.setItem('mb_user', JSON.stringify(user));
};
const clearAuth = () => {
  localStorage.removeItem('mb_token');
  localStorage.removeItem('mb_user');
};
const isLoggedIn = () => !!getToken();
const requireAuth = (redirectTo = '/pages/login.html') => {
  if (!isLoggedIn()) { window.location.href = redirectTo; return false; }
  return true;
};
const requireRole = (role, redirectTo = '/pages/login.html') => {
  const user = getUser();
  if (!user || user.role !== role) { window.location.href = redirectTo; return false; }
  return true;
};
const redirectIfLoggedIn = () => {
  if (!isLoggedIn()) return;
  const u = getUser();
  if (!u) return;
  const map = { student: '/pages/student-dashboard.html', mentor: '/pages/mentor-dashboard.html', admin: '/pages/admin-dashboard.html' };
  window.location.href = map[u.role] || '/';
};

// ===== Fetch wrapper =====
const api = async (endpoint, options = {}) => {
  const token = getToken();
  const config = {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    },
    ...options
  };
  if (config.headers['Content-Type'] === 'application/json' && config.body && typeof config.body !== 'string') {
    config.body = JSON.stringify(config.body);
  }
  if (options.formData) {
    delete config.headers['Content-Type'];
    config.body = options.formData;
    delete config.formData;
  }
  try {
    const res = await fetch(`${BASE}${endpoint}`, config);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return { data, ok: true };
  } catch (err) {
    return { error: err.message, ok: false };
  }
};

// ===== Toast notifications =====
let toastContainer;
const toast = (msg, type = 'info', duration = 3500) => {
  if (!toastContainer) {
    toastContainer = document.createElement('div');
    toastContainer.className = 'toast-container';
    document.body.appendChild(toastContainer);
  }
  const icons = { success: '✅', error: '❌', info: 'ℹ️' };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span>${icons[type] || '•'}</span><span>${msg}</span>`;
  toastContainer.appendChild(el);
  setTimeout(() => { el.style.animation = 'slideIn 0.3s ease reverse'; setTimeout(() => el.remove(), 300); }, duration);
};

// ===== DOM helpers =====
const $ = (selector, ctx = document) => ctx.querySelector(selector);
const $$ = (selector, ctx = document) => [...ctx.querySelectorAll(selector)];
const html = (el, content) => { if (el) el.innerHTML = content; };
const show = (el) => { if (el) el.style.display = ''; };
const hide = (el) => { if (el) el.style.display = 'none'; };
const loading = (el, text = 'Loading...') => {
  if (el) el.innerHTML = `<div class="loading"><div class="spinner"></div><span>${text}</span></div>`;
};

// ===== UI helpers =====
const skillTagHtml = (skill, matched = false) =>
  `<span class="skill-tag${matched ? ' matched' : ''}">${skill}</span>`;

const badgeHtml = (text, type = 'blue') => `<span class="badge badge-${type}">${text}</span>`;

const statusBadge = (status) => {
  const map = { pending: 'amber', accepted: 'green', rejected: 'red' };
  return badgeHtml(status, map[status] || 'blue');
};

const ratingStars = (rating) => {
  const full = Math.round(rating);
  return Array.from({ length: 5 }, (_, i) =>
    `<span class="star ${i < full ? 'filled' : ''}">★</span>`
  ).join('');
};

const avatarHtml = (name, size = '') =>
  `<div class="avatar ${size}">${(name || 'U').charAt(0).toUpperCase()}</div>`;

const scoreColor = (score) => {
  if (score >= 70) return 'var(--green)';
  if (score >= 45) return 'var(--accent)';
  return 'var(--amber)';
};

const relTime = (dateStr) => {
  const diff = Date.now() - new Date(dateStr);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
};

// ===== Navbar injection =====
const renderNavbar = (activePage = '') => {
  const user = getUser();
  const nav = document.getElementById('navbar');
  if (!nav) return;

  const dashLink = user ? ({ student: '/pages/student-dashboard.html', mentor: '/pages/mentor-dashboard.html', admin: '/pages/admin-dashboard.html' }[user.role] || '/') : '/';

  nav.innerHTML = `
    <a class="navbar-brand" href="/">Mentor<span>Bridge</span></a>
    <nav class="navbar-nav">
      ${!user ? `
        <a class="nav-link ${activePage === 'home' ? 'active' : ''}" href="/">Home</a>
        <a class="nav-link" href="/pages/internships.html">Internships</a>
        <a class="nav-link btn btn-primary btn-sm" href="/pages/login.html">Sign In</a>
      ` : `
        <a class="nav-link" href="${dashLink}">Dashboard</a>
        ${user.role === 'student' ? `
          <a class="nav-link ${activePage === 'match' ? 'active' : ''}" href="/pages/matching.html">Find Mentor</a>
          <a class="nav-link" href="/pages/internships.html">Internships</a>
        ` : ''}
        <div class="navbar-user" id="user-menu-btn">
          ${avatarHtml(user.name)}
          <span style="font-size:13px;font-weight:500">${user.name.split(' ')[0]}</span>
          <span style="color:var(--text3);font-size:12px">▾</span>
        </div>
      `}
    </nav>
  `;

  if (user) {
    document.getElementById('user-menu-btn')?.addEventListener('click', () => {
      clearAuth(); window.location.href = '/pages/login.html';
    });
  }
};

// ===== Sidebar injection =====
const renderSidebar = (active = '') => {
  const user = getUser();
  if (!user) return;
  const el = document.getElementById('sidebar');
  if (!el) return;

  const studentLinks = [
    { id: 'dashboard', label: 'Dashboard', icon: '▦', href: '/pages/student-dashboard.html' },
    { id: 'match', label: 'Find Mentor', icon: '✦', href: '/pages/matching.html' },
    { id: 'internships', label: 'Internships', icon: '◈', href: '/pages/internships.html' },
    { id: 'chatbot', label: 'MentorBot AI', icon: '🤖', href: '/pages/chatbot.html' },
    { id: 'messages', label: 'Messages', icon: '◻', href: '/pages/messages.html' },
    { id: 'profile', label: 'My Profile', icon: '◯', href: '/pages/student-profile.html' },
  ];
  const mentorLinks = [
    { id: 'dashboard', label: 'Dashboard', icon: '▦', href: '/pages/mentor-dashboard.html' },
    { id: 'requests', label: 'Requests', icon: '◈', href: '/pages/mentor-requests.html' },
    { id: 'chatbot', label: 'MentorBot AI', icon: '🤖', href: '/pages/chatbot.html' },
    { id: 'messages', label: 'Messages', icon: '◻', href: '/pages/messages.html' },
    { id: 'profile', label: 'My Profile', icon: '◯', href: '/pages/mentor-profile.html' },
  ];
  const adminLinks = [
    { id: 'dashboard', label: 'Dashboard', icon: '▦', href: '/pages/admin-dashboard.html' },
    { id: 'users', label: 'Users', icon: '◈', href: '/pages/admin-users.html' },
    { id: 'applications', label: 'Applications', icon: '◻', href: '/pages/admin-applications.html' },
    { id: 'internships-manage', label: 'Internships', icon: '✦', href: '/pages/admin-internships.html' },
  ];

  const links = { student: studentLinks, mentor: mentorLinks, admin: adminLinks }[user.role] || [];

  el.innerHTML = `
    <div style="padding:0 12px 20px">
      <div style="display:flex;align-items:center;gap:10px;padding:12px 0;border-bottom:1px solid var(--border);margin-bottom:16px">
        ${avatarHtml(user.name, 'avatar-lg')}
        <div>
          <div style="font-weight:600;font-size:14px">${user.name}</div>
          <div>${badgeHtml(user.role, user.role === 'admin' ? 'purple' : user.role === 'mentor' ? 'blue' : 'green')}</div>
        </div>
      </div>
    </div>
    ${links.map(l => `
      <a class="sidebar-link ${active === l.id ? 'active' : ''}" href="${l.href}">
        <span>${l.icon}</span> ${l.label}
      </a>
    `).join('')}
    <div class="sidebar-divider"></div>
    <a class="sidebar-link" href="#" id="logout-btn">
      <span>⎋</span> Logout
    </a>
  `;

  document.getElementById('logout-btn')?.addEventListener('click', (e) => {
    e.preventDefault();
    clearAuth();
    window.location.href = '/pages/login.html';
  });
};

// ===== Modal =====
const showModal = (title, bodyHtml, onConfirm = null) => {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal">
      <div class="modal-header">
        <h3>${title}</h3>
        <button class="modal-close">✕</button>
      </div>
      <div class="modal-body">${bodyHtml}</div>
      ${onConfirm ? `<div style="display:flex;gap:10px;margin-top:24px;justify-content:flex-end">
        <button class="btn btn-ghost" id="modal-cancel">Cancel</button>
        <button class="btn btn-primary" id="modal-confirm">Confirm</button>
      </div>` : ''}
    </div>
  `;
  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.querySelector('.modal-close').addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  if (onConfirm) {
    overlay.querySelector('#modal-cancel').addEventListener('click', close);
    overlay.querySelector('#modal-confirm').addEventListener('click', () => { onConfirm(); close(); });
  }
  return close;
};

window.MB = { api, toast, $, $$, html, show, hide, loading, skillTagHtml, badgeHtml, statusBadge, ratingStars, avatarHtml, scoreColor, relTime, renderNavbar, renderSidebar, showModal, getUser, getToken, setAuth, clearAuth, isLoggedIn, requireAuth, requireRole, redirectIfLoggedIn };
