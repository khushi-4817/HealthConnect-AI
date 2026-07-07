/* ============================================================
   HealthConnect AI — Application JavaScript
   Handles: Chat, Dashboard, Appointments, BMI, Profile,
            Health Tips, FAQs, Dark Mode, Particles
   ============================================================ */

'use strict';

// ════════════════════════════════════════════════════════════
//  State
// ════════════════════════════════════════════════════════════
const State = {
  currentTab    : 'dashboard',
  isDark        : false,
  appointments  : [],
  doctors       : [],
  patients      : {},
  tips          : [],
  faqs          : [],
  isTyping      : false,
};

// ════════════════════════════════════════════════════════════
//  Tab Navigation
// ════════════════════════════════════════════════════════════
function switchTab(tab) {
  // hide all
  document.querySelectorAll('.tab-section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-tab-btn').forEach(b => b.classList.remove('active'));

  const section = document.getElementById('tab-' + tab);
  if (section) section.classList.add('active');

  const btn = document.querySelector(`[data-tab="${tab}"]`);
  if (btn) btn.classList.add('active');

  State.currentTab = tab;

  // Lazy-load tab data
  if (tab === 'chat' && document.getElementById('chatMessages').children.length === 0) {
    showWelcomeMessage();
  }
  if (tab === 'appointments') {
    renderFullAppointments();
  }
  if (tab === 'profile') {
    updateProfileCountBadge();
    renderPatientList();
  }
  if (tab === 'tips' && document.getElementById('tipsGrid').children.length === 0) {
    renderTips();
  }
  if (tab === 'faqs' && document.getElementById('faqAccordion').children.length === 0) {
    renderFAQs();
  }

  // Collapse navbar on mobile
  const navToggle = document.querySelector('.navbar-toggler');
  const navMenu   = document.getElementById('navMenu');
  if (navMenu && navMenu.classList.contains('show')) {
    navToggle && navToggle.click();
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Wire up navbar links
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.nav-tab-btn').forEach(btn => {
    btn.addEventListener('click', e => {
      e.preventDefault();
      switchTab(btn.dataset.tab);
    });
  });
  init();
});

// ════════════════════════════════════════════════════════════
//  Initialisation
// ════════════════════════════════════════════════════════════
async function init() {
  // Dark mode preference
  const saved = localStorage.getItem('hc-theme');
  if (saved === 'dark') enableDark(false);

  // Theme toggle
  document.getElementById('themeToggle').addEventListener('click', toggleTheme);

  // Particles
  spawnParticles();

  // Fetch data
  await Promise.all([
    fetchStats(),
    fetchDoctors(),
    fetchAppointments(),
    fetchTips(),
    fetchFAQs(),
  ]);

  // Set min datetime for booking
  const now = new Date();
  now.setDate(now.getDate() + 1);
  const aptDateEl = document.getElementById('aptDate');
  if (aptDateEl) aptDateEl.min = now.toISOString().slice(0, 16);
}

// ════════════════════════════════════════════════════════════
//  Data Fetching
// ════════════════════════════════════════════════════════════
async function fetchStats() {
  try {
    const res  = await fetch('/api/dashboard-stats');
    const data = await res.json();
    animateCounter('stat-total',     data.total_appointments);
    animateCounter('stat-confirmed', data.confirmed);
    animateCounter('stat-pending',   data.pending);
    animateCounter('stat-doctors',   data.doctors_available);
    animateCounter('stat-patients',  data.total_patients);
  } catch (e) { console.error('Stats fetch failed:', e); }
}

async function fetchDoctors() {
  try {
    const res  = await fetch('/api/doctors');
    const data = await res.json();
    State.doctors = data.doctors || [];
    renderDoctors();
  } catch (e) { console.error('Doctors fetch failed:', e); }
}

async function fetchAppointments() {
  try {
    const res  = await fetch('/api/appointments');
    const data = await res.json();
    State.appointments = data.appointments || [];
    renderMiniAppointments();
  } catch (e) { console.error('Appointments fetch failed:', e); }
}

async function fetchTips() {
  try {
    const res  = await fetch('/api/health-tips');
    const data = await res.json();
    State.tips = data.tips || [];
  } catch (e) { console.error('Tips fetch failed:', e); }
}

async function fetchFAQs() {
  try {
    const res  = await fetch('/api/faqs');
    const data = await res.json();
    State.faqs = data.faqs || [];
  } catch (e) { console.error('FAQs fetch failed:', e); }
}

// ════════════════════════════════════════════════════════════
//  Render Functions
// ════════════════════════════════════════════════════════════

// ── Doctors ──────────────────────────────────────────────────
function renderDoctors() {
  const el = document.getElementById('doctorsList');
  if (!el || !State.doctors.length) return;
  el.innerHTML = State.doctors.map(d => `
    <div class="doctor-item" onclick="quickChat('Book an appointment with ${d.name}')">
      <div class="doctor-avatar"><i class="fas fa-user-md"></i></div>
      <div class="flex-grow-1">
        <div class="doctor-name">${esc(d.name)}</div>
        <div class="doctor-spec">${esc(d.specialty)} · ⭐ ${d.rating} · ${d.experience} yrs</div>
        <div class="mt-1">
          <span class="badge hc-badge-success doctor-badge">Available</span>
          <span class="text-muted" style="font-size:0.7rem"> Next: ${esc(d.next_available)}</span>
        </div>
      </div>
    </div>
  `).join('');
}

// ── Mini Appointments ─────────────────────────────────────────
function renderMiniAppointments() {
  const el = document.getElementById('appointmentsList');
  if (!el) return;
  if (!State.appointments.length) {
    el.innerHTML = '<p class="text-center text-muted py-4 small">No appointments found.</p>';
    return;
  }
  el.innerHTML = State.appointments.map(a => appointmentHTML(a)).join('');
}

// ── Full Appointments ─────────────────────────────────────────
function renderFullAppointments() {
  const el = document.getElementById('fullAppointmentsList');
  if (!el) return;

  const query       = (document.getElementById('aptSearch')?.value || '').toLowerCase();
  const statusFilter = document.getElementById('aptStatusFilter')?.value || '';

  const filtered = State.appointments.filter(a => {
    const matchQ = !query ||
      a.patient_name.toLowerCase().includes(query) ||
      a.doctor.toLowerCase().includes(query) ||
      a.department.toLowerCase().includes(query) ||
      a.id.toLowerCase().includes(query);
    const matchS = !statusFilter || a.status === statusFilter;
    return matchQ && matchS;
  });

  if (!State.appointments.length) {
    el.innerHTML = `
      <div class="empty-state text-center py-5">
        <i class="fas fa-calendar-times empty-icon"></i>
        <p class="mt-3 text-muted">No appointments yet.</p>
        <p class="text-muted small">Use the form on the left to book your first appointment.</p>
      </div>`;
    return;
  }
  if (!filtered.length) {
    el.innerHTML = '<p class="text-center text-muted py-4 small">No appointments match your search.</p>';
    return;
  }

  el.innerHTML = filtered.map(a => `
    <div class="appointment-item apt-card" id="apt-${esc(a.id)}">
      <div class="apt-status-dot ${a.status.toLowerCase()}"></div>
      <div class="flex-grow-1 min-w-0">
        <div class="d-flex justify-content-between align-items-start gap-2 flex-wrap">
          <div>
            <div class="apt-title">${esc(a.patient_name)}</div>
            <div class="apt-type-badge">${esc(a.type)}</div>
          </div>
          <span class="badge ${statusBadge(a.status)} ms-auto">${esc(a.status)}</span>
        </div>
        <div class="apt-info mt-1"><i class="fas fa-user-md me-1 text-info"></i>${esc(a.doctor)} &nbsp;·&nbsp; ${esc(a.department)}</div>
        <div class="apt-info"><i class="fas fa-calendar-alt me-1 text-success"></i>${esc(a.date)}</div>
        <div class="apt-info"><i class="fas fa-id-badge me-1 text-warning"></i>ID: <strong>${esc(a.id)}</strong></div>
        ${a.notes ? `<div class="apt-info mt-1"><i class="fas fa-notes-medical me-1 text-muted"></i><em>${esc(a.notes)}</em></div>` : ''}
        <div class="d-flex gap-2 mt-2">
          <button class="btn btn-apt-action btn-apt-cancel" onclick="deleteAppointment('${esc(a.id)}')">
            <i class="fas fa-times me-1"></i>Remove
          </button>
        </div>
      </div>
    </div>
  `).join('');
}

function filterAppointments() { renderFullAppointments(); }

async function deleteAppointment(aptId) {
  if (!confirm(`Remove appointment ${aptId}? This cannot be undone.`)) return;
  try {
    const res = await fetch(`/api/appointments/${aptId}`, { method: 'DELETE' });
    if (res.ok) {
      State.appointments = State.appointments.filter(a => a.id !== aptId);
      renderFullAppointments();
      renderMiniAppointments();
      fetchStats();
      showToast(`Appointment ${aptId} removed.`, 'success');
    } else {
      showToast('Could not remove appointment.', 'danger');
    }
  } catch {
    showToast('Network error. Please try again.', 'danger');
  }
}

function appointmentHTML(a) {
  return `
    <div class="appointment-item">
      <div class="apt-status-dot ${a.status.toLowerCase()}"></div>
      <div class="flex-grow-1">
        <div class="d-flex justify-content-between align-items-start">
          <div class="apt-title">${esc(a.patient_name)}</div>
          <span class="badge ${statusBadge(a.status)}">${esc(a.status)}</span>
        </div>
        <div class="apt-info">${esc(a.doctor)} · ${esc(a.department)}</div>
        <div class="apt-info"><i class="fas fa-calendar me-1"></i>${esc(a.date)}</div>
      </div>
    </div>
  `;
}

function statusBadge(status) {
  if (status === 'Confirmed') return 'hc-badge-success';
  if (status === 'Pending')   return 'hc-badge-warning';
  return 'bg-secondary text-white';
}

// ── Health Tips ───────────────────────────────────────────────
function renderTips() {
  const el = document.getElementById('tipsGrid');
  if (!el || !State.tips.length) return;
  el.innerHTML = State.tips.map(t => `
    <div class="col-sm-6 col-lg-3">
      <div class="tip-card">
        <span class="tip-icon">${t.icon}</span>
        <div class="tip-title">${esc(t.title)}</div>
        <div class="tip-text">${esc(t.tip)}</div>
      </div>
    </div>
  `).join('');
}

// ── FAQs ──────────────────────────────────────────────────────
function renderFAQs() {
  const el = document.getElementById('faqAccordion');
  if (!el || !State.faqs.length) return;
  el.innerHTML = State.faqs.map((f, i) => `
    <div class="accordion-item" data-q="${esc(f.q.toLowerCase())}">
      <h2 class="accordion-header">
        <button class="accordion-button ${i === 0 ? '' : 'collapsed'}"
          type="button" data-bs-toggle="collapse" data-bs-target="#faq${i}">
          <i class="fas fa-question-circle me-2 text-info"></i>${esc(f.q)}
        </button>
      </h2>
      <div id="faq${i}" class="accordion-collapse collapse ${i === 0 ? 'show' : ''}">
        <div class="accordion-body">${esc(f.a)}</div>
      </div>
    </div>
  `).join('');
}

function filterFAQs() {
  const query = document.getElementById('faqSearch').value.toLowerCase();
  document.querySelectorAll('#faqAccordion .accordion-item').forEach(item => {
    item.style.display = (!query || item.dataset.q.includes(query)) ? '' : 'none';
  });
}

// ════════════════════════════════════════════════════════════
//  Profile System
// ════════════════════════════════════════════════════════════
let _currentPatientId = null;

function showProfileSubtab(tab) {
  document.getElementById('profilePanel-create').classList.toggle('d-none', tab !== 'create');
  document.getElementById('profilePanel-view').classList.toggle('d-none', tab !== 'view');
  document.getElementById('subnav-create').classList.toggle('active', tab === 'create');
  document.getElementById('subnav-view').classList.toggle('active', tab === 'view');
  if (tab === 'view') renderPatientList();
}

function updateProfileCountBadge() {
  const badge = document.getElementById('profileCountBadge');
  if (badge) badge.textContent = State.patients ? Object.keys(State.patients).length : 0;
}

// ── Create Profile ────────────────────────────────────────────
async function createProfile(e) {
  e.preventDefault();
  const btn = document.getElementById('createProfileBtn');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner-dots"><span class="spinner-dot"></span><span class="spinner-dot"></span><span class="spinner-dot"></span></span> Creating…';

  const payload = {
    name             : document.getElementById('cpName').value.trim(),
    age              : document.getElementById('cpAge').value,
    gender           : document.getElementById('cpGender').value,
    blood_type       : document.getElementById('cpBlood').value,
    phone            : document.getElementById('cpPhone').value.trim(),
    email            : document.getElementById('cpEmail').value.trim(),
    address          : document.getElementById('cpAddress').value.trim(),
    emergency_contact: document.getElementById('cpEmergency').value.trim(),
    conditions       : document.getElementById('cpConditions').value.trim(),
    medications      : document.getElementById('cpMedications').value.trim(),
    allergies        : document.getElementById('cpAllergies').value.trim(),
    last_visit       : document.getElementById('cpLastVisit').value,
    next_appointment : document.getElementById('cpNextAppt').value,
  };

  try {
    const res  = await fetch('/api/patients', {
      method : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body   : JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.ok && data.success) {
      // Store in local state
      if (!State.patients) State.patients = {};
      State.patients[data.patient.id] = data.patient;

      document.getElementById('createProfileForm').reset();
      updateProfileCountBadge();
      showToast(`Profile created! Patient ID: ${data.patient.id}`, 'success');

      // Switch to view and select the new patient
      showProfileSubtab('view');
      setTimeout(() => selectPatient(data.patient.id), 100);
    } else {
      showToast(data.error || 'Failed to create profile.', 'danger');
    }
  } catch (err) {
    showToast('Network error. Please try again.', 'danger');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-user-plus me-2"></i>Create Patient Profile';
  }
}

// ── Patient List (sidebar) ────────────────────────────────────
async function renderPatientList() {
  try {
    const res  = await fetch('/api/patients');
    const data = await res.json();
    State.patients = {};
    (data.patients || []).forEach(p => { State.patients[p.id] = p; });
  } catch (e) { console.error('Patient fetch failed:', e); }

  updateProfileCountBadge();
  _buildPatientListDOM();
}

function _buildPatientListDOM() {
  const el    = document.getElementById('patientListEl');
  const query = (document.getElementById('patientSearchInput')?.value || '').toLowerCase();
  const list  = Object.values(State.patients || {}).filter(p =>
    !query || p.name.toLowerCase().includes(query) || p.id.toLowerCase().includes(query)
  );

  if (!list.length) {
    el.innerHTML = `
      <div class="empty-state text-center py-4">
        <i class="fas fa-user-slash empty-icon" style="font-size:2rem"></i>
        <p class="mt-2 text-muted small">No patients found.</p>
        <button class="btn btn-sm btn-outline-primary mt-1" onclick="showProfileSubtab('create')">
          <i class="fas fa-plus me-1"></i>Add Patient
        </button>
      </div>`;
    return;
  }

  el.innerHTML = list.map(p => `
    <div class="patient-list-item ${_currentPatientId === p.id ? 'active' : ''}"
         id="pli-${esc(p.id)}"
         onclick="selectPatient('${esc(p.id)}')">
      <div class="patient-list-avatar">${esc(p.name.charAt(0).toUpperCase())}</div>
      <div class="flex-grow-1 min-w-0">
        <div class="patient-list-name">${esc(p.name)}</div>
        <div class="patient-list-meta">${esc(p.id)} · ${esc(p.gender || '—')} · ${p.age ? p.age + ' yrs' : '—'}</div>
      </div>
      <div class="patient-list-blood">${esc(p.blood_type || '—')}</div>
    </div>
  `).join('');
}

function filterPatientList() { _buildPatientListDOM(); }

function selectPatient(id) {
  _currentPatientId = id;
  const p = (State.patients || {})[id];
  if (!p) return;

  // Highlight in list
  document.querySelectorAll('.patient-list-item').forEach(el => el.classList.remove('active'));
  const pli = document.getElementById('pli-' + id);
  if (pli) pli.classList.add('active');

  // Show delete button
  const actionBtns = document.getElementById('profileActionBtns');
  if (actionBtns) actionBtns.classList.remove('d-none');

  renderPatientProfile(p);
}

async function deleteCurrentProfile() {
  if (!_currentPatientId) return;
  const p = (State.patients || {})[_currentPatientId];
  if (!confirm(`Delete profile for ${p ? p.name : _currentPatientId}? This cannot be undone.`)) return;

  try {
    const res = await fetch(`/api/patients/${_currentPatientId}`, { method: 'DELETE' });
    if (res.ok) {
      delete State.patients[_currentPatientId];
      _currentPatientId = null;
      updateProfileCountBadge();
      _buildPatientListDOM();
      // Reset detail panel
      document.getElementById('patientDetails').innerHTML = `
        <div class="empty-state text-center py-5">
          <i class="fas fa-user-circle empty-icon"></i>
          <p class="mt-3 text-muted">Select a patient from the list to view their record.</p>
        </div>`;
      document.getElementById('profileActionBtns').classList.add('d-none');
      showToast('Patient profile deleted.', 'success');
    } else {
      showToast('Could not delete profile.', 'danger');
    }
  } catch {
    showToast('Network error. Please try again.', 'danger');
  }
}

// ── Render Detail View ────────────────────────────────────────
function renderPatientProfile(p) {
  const conditions  = (p.conditions  || []).map(c => `<span class="tag tag-red"><i class="fas fa-dot-circle me-1" style="font-size:0.6rem"></i>${esc(c)}</span>`).join('');
  const medications = (p.medications || []).map(m => `<span class="tag tag-blue">${esc(m)}</span>`).join('');
  const allergies   = (p.allergies   || []).map(a => `<span class="tag tag-yellow"><i class="fas fa-exclamation-triangle me-1" style="font-size:0.65rem"></i>${esc(a)}</span>`).join('');

  const patApts = State.appointments.filter(a => a.patient_id === p.id);
  const aptHTML = patApts.length
    ? patApts.map(a => `
      <div class="profile-apt-row">
        <div>
          <div class="profile-apt-doctor">${esc(a.doctor)}</div>
          <div class="profile-apt-meta">${esc(a.date)} &nbsp;·&nbsp; ${esc(a.type)}</div>
        </div>
        <span class="badge ${statusBadge(a.status)}">${esc(a.status)}</span>
      </div>`).join('')
    : '<p class="profile-apt-empty">No appointments linked to this patient.</p>';

  document.getElementById('patientDetails').innerHTML = `
    <!-- Header strip -->
    <div class="profile-detail-header">
      <div class="profile-detail-avatar">${esc(p.name.charAt(0).toUpperCase())}</div>
      <div class="flex-grow-1">
        <h5 class="profile-detail-name">${esc(p.name)}</h5>
        <div class="profile-detail-id">Patient ID: <strong>${esc(p.id)}</strong>
          ${p.created_at ? `&nbsp;·&nbsp; Registered: ${esc(p.created_at)}` : ''}
        </div>
        <div class="d-flex flex-wrap gap-2 mt-2">
          ${p.blood_type ? `<span class="profile-chip chip-red"><i class="fas fa-tint me-1"></i>${esc(p.blood_type)}</span>` : ''}
          ${p.age        ? `<span class="profile-chip chip-blue">${p.age} yrs</span>` : ''}
          ${p.gender     ? `<span class="profile-chip chip-purple">${esc(p.gender)}</span>` : ''}
        </div>
      </div>
    </div>

    <div class="row g-3 mt-1">
      <!-- Personal Info -->
      <div class="col-md-6">
        <div class="profile-info-card">
          <div class="profile-info-card-title"><i class="fas fa-id-card me-2"></i>Personal Information</div>
          <div class="profile-info-grid">
            <div class="profile-info-row"><span class="profile-info-key">Phone</span><span class="profile-info-val">${esc(p.phone || '—')}</span></div>
            <div class="profile-info-row"><span class="profile-info-key">Email</span><span class="profile-info-val">${esc(p.email || '—')}</span></div>
            <div class="profile-info-row"><span class="profile-info-key">Address</span><span class="profile-info-val">${esc(p.address || '—')}</span></div>
            <div class="profile-info-row"><span class="profile-info-key">Emergency</span><span class="profile-info-val">${esc(p.emergency_contact || '—')}</span></div>
            <div class="profile-info-row"><span class="profile-info-key">Last Visit</span><span class="profile-info-val">${esc(p.last_visit || '—')}</span></div>
            <div class="profile-info-row"><span class="profile-info-key">Next Appt.</span><span class="profile-info-val">${esc(p.next_appointment || '—')}</span></div>
          </div>
        </div>
      </div>
      <!-- Medical Info -->
      <div class="col-md-6">
        <div class="profile-info-card">
          <div class="profile-info-card-title"><i class="fas fa-heartbeat me-2"></i>Medical Information</div>
          <div class="mb-3">
            <div class="profile-info-section-label">Conditions</div>
            <div class="record-items">${conditions || '<span class="profile-none-text">None on record</span>'}</div>
          </div>
          <div class="mb-3">
            <div class="profile-info-section-label">Medications</div>
            <div class="record-items">${medications || '<span class="profile-none-text">None on record</span>'}</div>
          </div>
          <div>
            <div class="profile-info-section-label">Allergies</div>
            <div class="record-items">${allergies || '<span class="profile-none-text">None on record</span>'}</div>
          </div>
        </div>
      </div>
      <!-- Appointments -->
      <div class="col-12">
        <div class="profile-info-card">
          <div class="profile-info-card-title"><i class="fas fa-calendar-check me-2"></i>Appointment History</div>
          ${aptHTML}
        </div>
      </div>
    </div>

    <div class="profile-hipaa-note">
      <i class="fas fa-shield-alt me-1"></i>
      This record is HIPAA-protected. Access is logged for compliance purposes.
    </div>
  `;
}

// ════════════════════════════════════════════════════════════
//  Chat System
// ════════════════════════════════════════════════════════════
function showWelcomeMessage() {
  const el = document.getElementById('chatMessages');
  if (!el) return;
  el.innerHTML = '';
  appendMessage('ai', [
    '👋 **Welcome to HealthConnect AI!**',
    '',
    'I\'m your intelligent healthcare assistant powered by **IBM Watsonx Granite**. Here\'s what I can do:',
    '',
    '• 📅 Schedule, cancel & reschedule appointments',
    '• 👨‍⚕️ Find available doctors & specialists',
    '• 📋 Retrieve patient records & appointment history',
    '• 💊 Answer medication & health questions',
    '• 🏥 Provide hospital & service information',
    '• 💡 Share wellness tips & health advice',
    '',
    'How can I assist you today?',
  ].join('\n'));
}

function appendMessage(role, text, time) {
  const el = document.getElementById('chatMessages');
  if (!el) return;

  const ts   = time || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const isAI = role === 'ai';

  const row = document.createElement('div');
  row.className = `msg-row ${isAI ? '' : 'user-row'}`;

  const avatar = `<div class="msg-avatar ${isAI ? 'ai-avatar' : 'user-avatar'}">
    <i class="fas ${isAI ? 'fa-robot' : 'fa-user'}"></i>
  </div>`;

  const formatted = isAI ? formatMarkdown(text) : esc(text);
  const bubble = `<div>
    <div class="msg-bubble ${isAI ? 'ai-bubble' : 'user-bubble'}">${formatted}</div>
    <div class="msg-time">${ts}</div>
  </div>`;

  row.innerHTML = isAI ? `${avatar}${bubble}` : `${bubble}${avatar}`;
  el.appendChild(row);
  el.scrollTop = el.scrollHeight;
}

function showTyping() {
  const el = document.getElementById('chatMessages');
  if (!el) return;
  const div = document.createElement('div');
  div.className = 'msg-row';
  div.id = 'typingIndicator';
  div.innerHTML = `
    <div class="msg-avatar ai-avatar"><i class="fas fa-robot"></i></div>
    <div class="msg-bubble ai-bubble">
      <div class="typing-indicator">
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
      </div>
    </div>`;
  el.appendChild(div);
  el.scrollTop = el.scrollHeight;
}

function hideTyping() {
  const el = document.getElementById('typingIndicator');
  if (el) el.remove();
}

async function sendMessage() {
  if (State.isTyping) return;
  const input = document.getElementById('chatInput');
  const msg   = (input.value || '').trim();
  if (!msg) return;

  appendMessage('user', msg);
  input.value = '';
  input.style.height = 'auto';

  const sendBtn = document.getElementById('sendBtn');
  sendBtn.disabled = true;
  State.isTyping = true;
  showTyping();

  // Switch to chat tab if not already there
  if (State.currentTab !== 'chat') switchTab('chat');

  try {
    const res  = await fetch('/api/chat', {
      method : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body   : JSON.stringify({ message: msg }),
    });
    const data = await res.json();
    hideTyping();
    appendMessage('ai', data.response || 'Sorry, I could not process your request.', data.timestamp);
  } catch (err) {
    hideTyping();
    appendMessage('ai', '⚠️ Connection error. Please check your network and try again.');
  } finally {
    State.isTyping = false;
    sendBtn.disabled = false;
    input.focus();
  }
}

function handleChatKey(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
}

function autoResize(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 120) + 'px';
}

function sendQuickPrompt(text) {
  const input = document.getElementById('chatInput');
  if (input) { input.value = text; }
  sendMessage();
}

function quickChat(text) {
  switchTab('chat');
  setTimeout(() => sendQuickPrompt(text), 150);
}

async function clearHistory() {
  try {
    await fetch('/api/clear-history', { method: 'POST' });
  } catch (_) {}
  const el = document.getElementById('chatMessages');
  if (el) el.innerHTML = '';
  showWelcomeMessage();
  showToast('Chat history cleared.', 'info');
}

// ════════════════════════════════════════════════════════════
//  Appointment Booking
// ════════════════════════════════════════════════════════════
async function bookAppointment(e) {
  e.preventDefault();
  const btn = e.target.querySelector('button[type=submit]');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner-dots"><span class="spinner-dot"></span><span class="spinner-dot"></span><span class="spinner-dot"></span></span> Booking…';

  const doctorSelect = document.getElementById('aptDoctor').value;
  const doctorName   = doctorSelect.split('—')[0].trim();
  const department   = doctorSelect.includes('—') ? doctorSelect.split('—')[1].trim() : '';

  const payload = {
    patient_name: document.getElementById('aptPatientName').value,
    patient_id  : document.getElementById('aptPatientId').value || 'P_NEW',
    doctor      : doctorName,
    department  : department,
    type        : document.getElementById('aptType').value,
    date        : document.getElementById('aptDate').value.replace('T', ' '),
    notes       : document.getElementById('aptNotes').value,
  };

  try {
    const res  = await fetch('/api/appointments', {
      method : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body   : JSON.stringify(payload),
    });
    const data = await res.json();
    if (data.success) {
      const apt = data.appointment;
      State.appointments.unshift(apt);
      renderFullAppointments();
      renderMiniAppointments();
      fetchStats();
      e.target.reset();
      showToast(`✅ Appointment ${apt.id} booked successfully!`, 'success');

      // Auto-send confirmation to chat
      appendMessage('ai', [
        `✅ **Appointment Confirmed!**`,
        ``,
        `**Appointment ID:** ${apt.id}`,
        `**Patient:** ${apt.patient_name}`,
        `**Doctor:** ${apt.doctor}`,
        `**Department:** ${apt.department}`,
        `**Date & Time:** ${apt.date}`,
        `**Type:** ${apt.type}`,
        `**Status:** Confirmed ✅`,
        ``,
        `📩 Confirmation will be sent to your registered email and phone.`,
        `📌 Please arrive 15 minutes early and bring your insurance card.`,
        ``,
        `Is there anything else I can help you with?`,
      ].join('\n'));
    }
  } catch (err) {
    showToast('❌ Booking failed. Please try again.', 'danger');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-check me-2"></i>Confirm Appointment';
  }
}

// ════════════════════════════════════════════════════════════
//  BMI Calculator
// ════════════════════════════════════════════════════════════
async function calculateBMI() {
  const heightEl = document.getElementById('bmiHeight');
  const weightEl = document.getElementById('bmiWeight');
  const resultEl = document.getElementById('bmiResult');

  const h = parseFloat(heightEl.value);
  const w = parseFloat(weightEl.value);

  if (!h || !w || h < 50 || h > 300 || w < 10 || w > 500) {
    showToast('Please enter valid height (50–300 cm) and weight (10–500 kg).', 'warning');
    return;
  }

  try {
    const res  = await fetch('/api/bmi', {
      method : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body   : JSON.stringify({ height: h, weight: w }),
    });
    const data = await res.json();

    const gauge = getBMIGauge(data.bmi);
    resultEl.classList.remove('d-none');
    resultEl.innerHTML = `
      <div class="bmi-value" style="color:${data.color}">${data.bmi}</div>
      <div class="bmi-category fw-bold" style="color:${data.color}">${esc(data.category)}</div>
      <div class="my-2">
        <div style="background:var(--border);border-radius:99px;height:8px;position:relative">
          <div style="width:${gauge}%;background:${data.color};height:8px;border-radius:99px;transition:width 0.8s ease"></div>
        </div>
        <div class="d-flex justify-content-between mt-1" style="font-size:0.65rem;color:var(--text-muted)">
          <span>Underweight</span><span>Normal</span><span>Overweight</span><span>Obese</span>
        </div>
      </div>
      <div class="bmi-advice">${esc(data.advice)}</div>
    `;
  } catch (err) {
    showToast('BMI calculation failed. Please try again.', 'danger');
  }
}

function getBMIGauge(bmi) {
  if (bmi < 18.5) return Math.max(5,  Math.round((bmi / 18.5) * 25));
  if (bmi < 25)   return Math.round(25 + ((bmi - 18.5) / 6.5) * 25);
  if (bmi < 30)   return Math.round(50 + ((bmi - 25) / 5) * 25);
  return Math.min(98, Math.round(75 + ((bmi - 30) / 10) * 25));
}

// ════════════════════════════════════════════════════════════
//  Dark Mode
// ════════════════════════════════════════════════════════════
function toggleTheme() {
  State.isDark ? enableLight() : enableDark();
}

function enableDark(save = true) {
  document.documentElement.setAttribute('data-theme', 'dark');
  document.getElementById('themeToggle').innerHTML = '<i class="fas fa-sun"></i>';
  State.isDark = true;
  if (save) localStorage.setItem('hc-theme', 'dark');
}

function enableLight(save = true) {
  document.documentElement.setAttribute('data-theme', 'light');
  document.getElementById('themeToggle').innerHTML = '<i class="fas fa-moon"></i>';
  State.isDark = false;
  if (save) localStorage.setItem('hc-theme', 'light');
}

// ════════════════════════════════════════════════════════════
//  Particles
// ════════════════════════════════════════════════════════════
function spawnParticles() {
  const container = document.getElementById('particles');
  if (!container) return;
  for (let i = 0; i < 18; i++) {
    const p = document.createElement('div');
    p.className = 'hero-particle';
    const size = 4 + Math.random() * 16;
    p.style.cssText = `
      width:${size}px; height:${size}px;
      left:${Math.random() * 100}%;
      animation-duration:${6 + Math.random() * 10}s;
      animation-delay:${Math.random() * 8}s;
    `;
    container.appendChild(p);
  }
}

// ════════════════════════════════════════════════════════════
//  Counter Animation
// ════════════════════════════════════════════════════════════
function animateCounter(id, target) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add('animate');
  let current = 0;
  const step  = Math.ceil(target / 30);
  const timer = setInterval(() => {
    current += step;
    if (current >= target) { current = target; clearInterval(timer); }
    el.textContent = current;
  }, 40);
}

// ════════════════════════════════════════════════════════════
//  Toast Notification
// ════════════════════════════════════════════════════════════
function showToast(message, type = 'info') {
  const toastEl  = document.getElementById('toastMsg');
  const toastBody = document.getElementById('toastBody');
  if (!toastEl || !toastBody) return;

  const colorMap = { success: '#10b981', danger: '#ef4444', warning: '#f59e0b', info: '#3b5bdb' };
  toastEl.style.borderLeftColor  = colorMap[type] || colorMap.info;
  toastEl.style.borderLeftWidth  = '4px';
  toastBody.textContent = message;

  const toast = bootstrap.Toast.getOrCreateInstance(toastEl, { delay: 4000 });
  toast.show();
}

// ════════════════════════════════════════════════════════════
//  Markdown Formatter (lightweight)
// ════════════════════════════════════════════════════════════
function formatMarkdown(text) {
  let html = esc(text);
  // Bold **text**
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  // Italic *text*
  html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');
  // Headers
  html = html.replace(/^### (.+)$/gm, '<h6 class="mt-2 mb-1">$1</h6>');
  html = html.replace(/^## (.+)$/gm,  '<h5 class="mt-2 mb-1">$1</h5>');
  // Bullet lists
  html = html.replace(/^[•\-\*] (.+)$/gm, '<li>$1</li>');
  html = html.replace(/(<li>[\s\S]*?<\/li>)/g, '<ul class="mb-1">$1</ul>');
  // Numbered lists
  html = html.replace(/^\d+\. (.+)$/gm, '<li>$1</li>');
  // Code inline
  html = html.replace(/`(.+?)`/g, '<code>$1</code>');
  // Line breaks
  html = html.replace(/\n/g, '<br>');
  // Clean double <br> inside lists
  html = html.replace(/<br><\/li>/g, '</li>');
  html = html.replace(/<br><ul/g, '<ul');
  return html;
}

// ════════════════════════════════════════════════════════════
//  XSS Escape
// ════════════════════════════════════════════════════════════
function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
