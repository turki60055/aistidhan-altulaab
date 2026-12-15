const STORAGE_KEY = 'school_permission_records_v1';
const SETTINGS_KEY = 'school_permission_settings_v1';

let records = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
let settings = JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {
  schoolName: 'مدرسة المستقبل النموذجية',
  adminName: 'أ. خالد السبيعي'
};

// Initialize on load
document.addEventListener('DOMContentLoaded', () => {
  if (records.length === 0) {
    loadSampleData(true);
  }
  applySettingsUI();
  updateClock();
  setInterval(updateClock, 1000);
  refreshAllViews();
});

function updateClock() {
  const now = new Date();
  document.getElementById('live-clock').textContent = now.toLocaleTimeString('ar-SA', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

function saveToStorage() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  refreshAllViews();
}

function switchTab(tabName) {
  document.querySelectorAll('.role-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-content').forEach(sec => {
    sec.classList.toggle('active', sec.id === `tab-${tabName}`);
  });
  refreshAllViews();
}

function playNotificationSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.18);
  } catch (e) {}
}

function showToast(msg) {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<i class="fa-solid fa-bell"></i> <span>${msg}</span>`;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3800);
}

// Submit new permission request (Deputy)
function submitPermission(e) {
  e.preventDefault();
  const now = new Date();
  const newReq = {
    id: 'PRM-' + Math.floor(1000 + Math.random() * 9000),
    date: now.toISOString().split('T')[0],
    requestTime: now.toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
    exitTime: '-',
    studentName: document.getElementById('studentName').value.trim(),
    studentId: document.getElementById('studentId').value.trim() || 'غير مسجل',
    grade: document.getElementById('grade').value,
    classSection: document.getElementById('classSection').value.trim(),
    guardianName: document.getElementById('guardianName').value.trim(),
    relation: document.getElementById('relation').value,
    guardianPhone: document.getElementById('guardianPhone').value.trim(),
    deputyName: document.getElementById('deputyName').value.trim(),
    reason: document.getElementById('reason').value,
    deputyNotes: document.getElementById('deputyNotes').value.trim() || 'لا توجد ملاحظات',
    adminName: '',
    adminNotes: '',
    status: 'pending' // pending | approved | rejected
  };

  records.unshift(newReq);
  saveToStorage();
  playNotificationSound();
  showToast(`تم إرسال طلب استئذان الطالب (${newReq.studentName}) إلى الموظف الإداري`);

  document.getElementById('studentName').value = '';
  document.getElementById('studentId').value = '';
  document.getElementById('guardianName').value = '';
  document.getElementById('guardianPhone').value = '';
  document.getElementById('deputyNotes').value = '';
}

// Admin Approve or Reject
function handleDecision(id, decision) {
  const idx = records.findIndex(r => r.id === id);
  if (idx === -1) return;

  const note = prompt(
    decision === 'approved'
      ? 'إضافة ملاحظة إدارية عند السماح بالخروج (اختياري):'
      : 'يرجى كتابة سبب رفض الاستئذان:'
  );

  if (decision === 'rejected' && note === null) return;

  const now = new Date();
  records[idx].status = decision;
  records[idx].adminName = settings.adminName;
  records[idx].adminNotes = note || (decision === 'approved' ? 'تم التحقق من هوية المستلم' : 'مرفوض من الإدارة');
  records[idx].exitTime = decision === 'approved'
    ? now.toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' })
    : '-';

  saveToStorage();
  showToast(
    decision === 'approved'
      ? `تم اعتماد خروج الطالب: ${records[idx].studentName}`
      : `تم رفض طلب الطالب: ${records[idx].studentName}`
  );

  if (decision === 'approved') {
    openPermitModal(id);
  }
}

function refreshAllViews() {
  const today = new Date().toISOString().split('T')[0];
  const pendingCount = records.filter(r => r.status === 'pending').length;
  const approvedToday = records.filter(r => r.status === 'approved' && r.date === today).length;

  const badge = document.getElementById('pending-badge');
  badge.textContent = pendingCount;
  badge.classList.toggle('pulse', pendingCount > 0);

  document.getElementById('admin-stat-pending').textContent = pendingCount;
  document.getElementById('admin-stat-approved').textContent = approvedToday;

  renderDeputyList();
  renderAdminCards();
  renderReports();
}

function renderDeputyList() {
  const container = document.getElementById('deputy-list');
  const today = new Date().toISOString().split('T')[0];
  const todayRecords = records.filter(r => r.date === today);
  document.getElementById('deputy-today-count').textContent = `${todayRecords.length} طلبات اليوم`;

  if (todayRecords.length === 0) {
    container.innerHTML = `<p class="hint">لا توجد طلبات مسجلة اليوم.</p>`;
    return;
  }

  container.innerHTML = todayRecords.map(r => `
    <div class="req-item">
      <div>
        <h4>${r.studentName} <small>(${r.grade} - ${r.classSection})</small></h4>
        <p>المستلم: ${r.guardianName} (${r.relation}) | السبب: ${r.reason} | الوقت: ${r.requestTime}</p>
      </div>
      <div style="display:flex;align-items:center;gap:0.5rem;">
        ${getStatusBadge(r.status)}
        ${r.status === 'approved' ? `<button class="btn btn-outline btn-sm" onclick="openPermitModal('${r.id}')" title="طباعة التصريح"><i class="fa-solid fa-print"></i></button>` : ''}
      </div>
    </div>
  `).join('');
}

function renderAdminCards() {
  const pendingGrid = document.getElementById('admin-pending-grid');
  const processedGrid = document.getElementById('admin-processed-grid');
  const today = new Date().toISOString().split('T')[0];

  const pending = records.filter(r => r.status === 'pending');
  const processed = records.filter(r => r.status !== 'pending' && r.date === today);

  pendingGrid.innerHTML = pending.length === 0
    ? `<div class="card"><p class="hint">لا توجد طلبات بانتظار السماح بالخروج حالياً.</p></div>`
    : pending.map(r => `
      <div class="admin-card">
        <div class="admin-card-top">
          <div>
            <h4>${r.studentName}</h4>
            <small class="hint">${r.grade} - فصل ${r.classSection} | رقم الطلب: ${r.id}</small>
          </div>
          ${getStatusBadge(r.status)}
        </div>
        <div class="admin-card-details">
          <div><strong>المستلم:</strong> ${r.guardianName} (${r.relation}) - ${r.guardianPhone}</div>
          <div><strong>سبب الاستئذان:</strong> ${r.reason}</div>
          <div><strong>الوكيل المصرّح:</strong> ${r.deputyName} (الساعة ${r.requestTime})</div>
          <div><strong>ملاحظة الوكيل:</strong> ${r.deputyNotes}</div>
        </div>
        <div class="admin-card-actions">
          <button class="btn btn-success" style="flex:1" onclick="handleDecision('${r.id}', 'approved')">
            <i class="fa-solid fa-check"></i> السماح بالخروج وطباعة التصريح
          </button>
          <button class="btn btn-danger" onclick="handleDecision('${r.id}', 'rejected')">
            <i class="fa-solid fa-xmark"></i> رفض
          </button>
        </div>
      </div>
    `).join('');

  processedGrid.innerHTML = processed.length === 0
    ? `<div class="card"><p class="hint">لا توجد طلبات معالجة اليوم بعد.</p></div>`
    : processed.map(r => `
      <div class="admin-card ${r.status}">
        <div class="admin-card-top">
          <div>
            <h4>${r.studentName}</h4>
            <small class="hint">${r.grade} - فصل ${r.classSection}</small>
          </div>
          ${getStatusBadge(r.status)}
        </div>
        <div class="admin-card-details">
          <div><strong>المستلم:</strong> ${r.guardianName} (${r.relation})</div>
          <div><strong>وقت الخروج الفعلي:</strong> ${r.exitTime}</div>
          <div><strong>الموظف الإداري:</strong> ${r.adminName}</div>
        </div>
        <div class="admin-card-actions">
          ${r.status === 'approved' ? `
            <button class="btn btn-primary btn-sm" style="width:100%" onclick="openPermitModal('${r.id}')">
              <i class="fa-solid fa-print"></i> معاينة وطباعة تصريح الخروج
            </button>` : `<span class="hint">السبب: ${r.adminNotes}</span>`}
        </div>
      </div>
    `).join('');
}

function getFilteredRecords() {
  const query = document.getElementById('search-input').value.trim().toLowerCase();
  const status = document.getElementById('filter-status').value;
  const date = document.getElementById('filter-date').value;

  return records.filter(r => {
    const matchQuery = !query ||
      r.studentName.toLowerCase().includes(query) ||
      r.guardianName.toLowerCase().includes(query) ||
      r.id.toLowerCase().includes(query);
    const matchStatus = status === 'all' || r.status === status;
    const matchDate = !date || r.date === date;
    return matchQuery && matchStatus && matchDate;
  });
}

function renderReports() {
  document.getElementById('rep-total').textContent = records.length;
  document.getElementById('rep-approved').textContent = records.filter(r => r.status === 'approved').length;
  document.getElementById('rep-pending').textContent = records.filter(r => r.status === 'pending').length;
  document.getElementById('rep-rejected').textContent = records.filter(r => r.status === 'rejected').length;

  const filtered = getFilteredRecords();
  const tbody = document.getElementById('reports-tbody');

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="11" style="text-align:center;color:#64748b;">لا توجد بيانات مطابقة للبحث</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map((r, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>${r.date}</td>
      <td><strong>${r.studentName}</strong></td>
      <td>${r.grade} (${r.classSection})</td>
      <td>${r.reason}</td>
      <td>${r.deputyName}</td>
      <td>${r.guardianName} (${r.relation})</td>
      <td>${r.requestTime}</td>
      <td>${r.exitTime}</td>
      <td>${getStatusBadge(r.status)}</td>
      <td>
        ${r.status === 'approved' ? `<button class="btn btn-outline btn-sm" onclick="openPermitModal('${r.id}')"><i class="fa-solid fa-print"></i></button>` : '-'}
      </td>
    </tr>
  `).join('');
}

function getStatusBadge(status) {
  if (status === 'approved') return `<span class="status-badge status-approved">تم الخروج</span>`;
  if (status === 'rejected') return `<span class="status-badge status-rejected">مرفوض</span>`;
  return `<span class="status-badge status-pending">بانتظار البوابة</span>`;
}

// Generate Official Permit HTML
function buildPermitHTML(r) {
  return `
    <div class="permit-slip">
      <div class="permit-header">
        <div>
          <strong>المملكة العربية السعودية</strong><br/>
          <span>وزارة التعليم</span><br/>
          <span>${settings.schoolName}</span>
        </div>
        <div style="text-align:left;">
          <strong>رقم التصريح: ${r.id}</strong><br/>
          <span>التاريخ: ${r.date}</span><br/>
          <span>وقت الخروج: ${r.exitTime}</span>
        </div>
      </div>

      <div class="permit-title">تصريح خروج طالب أثناء الدوام الرسمي</div>

      <div class="permit-grid">
        <div class="permit-field"><strong>اسم الطالب:</strong> ${r.studentName}</div>
        <div class="permit-field"><strong>الصف والفصل:</strong> ${r.grade} - ${r.classSection}</div>
        <div class="permit-field"><strong>اسم المستلم:</strong> ${r.guardianName}</div>
        <div class="permit-field"><strong>صلة القرابة:</strong> ${r.relation}</div>
        <div class="permit-field"><strong>جوال ولي الأمر:</strong> ${r.guardianPhone}</div>
        <div class="permit-field"><strong>سبب الاستئذان:</strong> ${r.reason}</div>
        <div class="permit-field"><strong>الوكيل المصرّح:</strong> ${r.deputyName} (${r.requestTime})</div>
        <div class="permit-field"><strong>اعتماد البوابة:</strong> ${r.adminName || settings.adminName}</div>
      </div>

      <p style="font-size:0.85rem;color:#334155;">
        <strong>ملاحظات:</strong> ${r.deputyNotes} | ${r.adminNotes}
      </p>

      <div class="permit-signatures">
        <div>
          <strong>وكيل شؤون الطلاب</strong>
          <div class="sig-box"></div>
          <small>${r.deputyName}</small>
        </div>
        <div>
          <strong>الموظف الإداري (البوابة)</strong>
          <div class="sig-box"></div>
          <small>${r.adminName || settings.adminName}</small>
        </div>
        <div>
          <strong>توقيع ولي الأمر المستلم</strong>
          <div class="sig-box"></div>
          <small>${r.guardianName}</small>
        </div>
      </div>
    </div>
  `;
}

function openPermitModal(id) {
  const r = records.find(item => item.id === id);
  if (!r) return;
  const html = buildPermitHTML(r);
  document.getElementById('permit-preview-area').innerHTML = html;
  document.getElementById('print-area').innerHTML = html;
  document.getElementById('permit-modal').classList.add('open');
}

function closePermitModal() {
  document.getElementById('permit-modal').classList.remove('open');
}

function triggerPrint() {
  window.print();
}

// Print Detailed Full Report
function printDetailedReport() {
  const filtered = getFilteredRecords();
  const printArea = document.getElementById('print-area');
  const nowStr = new Date().toLocaleString('ar-SA');

  printArea.innerHTML = `
    <div style="padding:1rem;">
      <div style="display:flex;justify-content:space-between;border-bottom:2px solid #000;padding-bottom:10px;">
        <div>
          <h2>${settings.schoolName}</h2>
          <p>تقرير حركة استئذان الطلاب المفصل</p>
        </div>
        <div style="text-align:left;">
          <p>تاريخ الطباعة: ${nowStr}</p>
          <p>إجمالي السجلات بالتقرير: ${filtered.length}</p>
        </div>
      </div>

      <table class="report-print-table">
        <thead>
          <tr>
            <th>#</th>
            <th>رقم الطلب</th>
            <th>التاريخ</th>
            <th>اسم الطالب</th>
            <th>الصف/الفصل</th>
            <th>السبب</th>
            <th>الوكيل</th>
            <th>المستلم</th>
            <th>وقت الطلب</th>
            <th>وقت الخروج</th>
            <th>الموظف الإداري</th>
            <th>الحالة</th>
          </tr>
        </thead>
        <tbody>
          ${filtered.map((r, idx) => `
            <tr>
              <td>${idx + 1}</td>
              <td>${r.id}</td>
              <td>${r.date}</td>
              <td>${r.studentName}</td>
              <td>${r.grade} (${r.classSection})</td>
              <td>${r.reason}</td>
              <td>${r.deputyName}</td>
              <td>${r.guardianName} (${r.relation})</td>
              <td>${r.requestTime}</td>
              <td>${r.exitTime}</td>
              <td>${r.adminName || '-'}</td>
              <td>${r.status === 'approved' ? 'معتمد' : r.status === 'rejected' ? 'مرفوض' : 'قيد الانتظار'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>

      <div style="display:flex;justify-content:space-between;margin-top:40px;">
        <div><strong>إعداد الموظف الإداري:</strong> ${settings.adminName}</div>
        <div><strong>اعتماد مدير المدرسة:</strong> .................................</div>
      </div>
    </div>
  `;

  window.print();
}

// Export CSV (UTF-8 BOM for Arabic Excel support)
function exportToCSV() {
  const filtered = getFilteredRecords();
  const headers = ['رقم الطلب', 'التاريخ', 'اسم الطالب', 'الصف', 'الفصل', 'السبب', 'الوكيل', 'المستلم', 'صلة القرابة', 'الجوال', 'وقت الطلب', 'وقت الخروج', 'الموظف الإداري', 'الحالة'];
  const rows = filtered.map(r => [
    r.id, r.date, r.studentName, r.grade, r.classSection, r.reason,
    r.deputyName, r.guardianName, r.relation, r.guardianPhone,
    r.requestTime, r.exitTime, r.adminName || '-',
    r.status === 'approved' ? 'تم الخروج' : r.status === 'rejected' ? 'مرفوض' : 'قيد الانتظار'
  ]);

  const csvContent = '\uFEFF' + [headers, ...rows]
    .map(e => e.map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))
    .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `تقرير_استئذان_الطلاب_${new Date().toISOString().split('T')[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// Settings Modal
function openSettingsModal() {
  document.getElementById('setting-school-name').value = settings.schoolName;
  document.getElementById('setting-admin-name').value = settings.adminName;
  document.getElementById('settings-modal').classList.add('open');
}

function closeSettingsModal() {
  document.getElementById('settings-modal').classList.remove('open');
}

function saveSettings() {
  settings.schoolName = document.getElementById('setting-school-name').value.trim() || settings.schoolName;
  settings.adminName = document.getElementById('setting-admin-name').value.trim() || settings.adminName;
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  applySettingsUI();
  closeSettingsModal();
  showToast('تم حفظ إعدادات المدرسة بنجاح');
}

function applySettingsUI() {
  document.getElementById('school-subtitle').textContent = `${settings.schoolName} - البوابة الإلكترونية الموحدة`;
}

function loadSampleData(silent = false) {
  const today = new Date().toISOString().split('T')[0];
  records = [
    {
      id: 'PRM-4821',
      date: today,
      requestTime: '09:45 ص',
      exitTime: '-',
      studentName: 'سعود عبدالعزيز محمد الشهري',
      studentId: '1122334455',
      grade: 'الثاني المتوسط',
      classSection: 'ب',
      guardianName: 'عبدالعزيز محمد الشهري',
      relation: 'الأب',
      guardianPhone: '0551234567',
      deputyName: 'أ. فهد العتيبي',
      reason: 'موعد طبي / مستشفى',
      deputyNotes: 'أحضر ولي الأمر إشعار موعد المستشفى',
      adminName: '',
      adminNotes: '',
      status: 'pending'
    },
    {
      id: 'PRM-4819',
      date: today,
      requestTime: '08:30 ص',
      exitTime: '08:42 ص',
      studentName: 'تركي ناصر عبدالله الدوسري',
      studentId: '1122334499',
      grade: 'الأول الثانوي',
      classSection: '1',
      guardianName: 'بندر ناصر الدوسري',
      relation: 'الأخ',
      guardianPhone: '0509876543',
      deputyName: 'أ. فهد العتيبي',
      reason: 'ظرف عائلي طارئ',
      deputyNotes: 'تم التأكد من اتصال والد الطالب',
      adminName: settings.adminName,
      adminNotes: 'تم التحقق من الهوية الوطنية للمستلم',
      status: 'approved'
    }
  ];
  saveToStorage();
  if (!silent) showToast('تم تحميل البيانات التجريبية');
}

function clearAllData() {
  if (confirm('هل أنت متأكد من مسح جميع سجلات الاستئذان؟')) {
    records = [];
    saveToStorage();
    showToast('تم مسح جميع السجلات');
  }
}
