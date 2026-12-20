/**
 * TWPnex Get INVOLVED! M.4 — Student Inquiries & Teacher Dashboard Engine
 * Enforces XSS-safe rendering (escapeHtml), Zero Mock Data, 3 UI States (Loading/Empty/Error),
 * Real SheetJS Excel/CSV Roster Import, and UTF-8 BOM CSV Export.
 */
(function (global) {
  'use strict';

  const C = global.M4Config;
  const U = global.M4Utils;
  const S = global.M4State;

  let isSendingInquiry = false;

  // =========================================================================
  // STUDENT INQUIRY BOX (XSS-Safe + GAS Sync + Offline Queue)
  // =========================================================================
  function renderStudentInquiries() {
    const container = document.getElementById('student-inquiries-list');
    const itemsBox = document.getElementById('student-inquiry-items');
    const countEl = document.getElementById('student-inquiry-count');
    const senderEl = document.getElementById('inquiry-sender-name');
    const tagEl = document.getElementById('inquiry-active-unit-tag');

    const unitsData = typeof M4_UNITS_DATA !== 'undefined' ? M4_UNITS_DATA : global.M4_UNITS_DATA;
    if (tagEl && unitsData && unitsData[S.activeUnitId]) {
      tagEl.textContent = unitsData[S.activeUnitId].id.toUpperCase();
    }

    if (senderEl) {
      senderEl.textContent = (S.currentStudent.isLoggedIn && S.currentStudent.name)
        ? `${S.currentStudent.name} (${S.currentStudent.email})`
        : 'ผู้เยี่ยมชม (Guest)';
    }

    if (!container || !itemsBox) return;
    const userEmail = (S.currentStudent && S.currentStudent.email) ? S.currentStudent.email.trim().toLowerCase() : '';
    const filtered = S.studentInquiries.filter(item => {
      const matchUnit = item.unitId === S.activeUnitId;
      const matchUser = userEmail ? (String(item.email || '').toLowerCase() === userEmail) : (item.email === 'guest@student.twp');
      return matchUnit && matchUser;
    });

    if (countEl) countEl.textContent = `${U.formatNumber(filtered.length)} รายการ`;
    if (filtered.length === 0) {
      container.classList.add('hidden');
      itemsBox.innerHTML = '';
      return;
    }

    container.classList.remove('hidden');
    itemsBox.innerHTML = '';
    filtered.forEach(item => {
      const div = document.createElement('div');
      div.className = 'p-3.5 rounded-2xl bg-gray-50 hairline-border text-sm space-y-1';
      const isResolved = item.status && item.status.includes('ตอบ');
      div.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <span class="font-bold text-apple-textPrimary">${U.escapeHtml(item.sectionTitle || 'ข้อสงสัย')}${item.questionRef ? ' • ' + U.escapeHtml(item.questionRef) : ''}</span>
          <span class="text-xs px-2.5 py-0.5 rounded-full font-semibold flex-shrink-0 ${isResolved ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}">${U.escapeHtml(item.status || 'รอคุณครูตอบกลับ')}</span>
        </div>
        <p class="text-apple-textSecondary leading-relaxed">${U.escapeHtml(item.message)}</p>
        <div class="text-xs text-gray-500 font-mono text-right">${U.escapeHtml(item.timestamp)}</div>
      `;
      itemsBox.appendChild(div);
    });
  }

  async function handleSendInquiry(e) {
    e.preventDefault();
    if (isSendingInquiry) return;

    const secSelect = document.getElementById('inquiry-section-select');
    const qRefInput = document.getElementById('inquiry-question-ref');
    const msgInput = document.getElementById('inquiry-message-input');
    const submitBtn = document.getElementById('btn-submit-inquiry');

    const message = (msgInput ? msgInput.value : '').trim();
    if (!message) {
      alert('กรุณากรอกข้อความคำถามหรือข้อสงสัยครับ');
      return;
    }

    isSendingInquiry = true;
    if (submitBtn) submitBtn.disabled = true;

    try {
      const secVal = secSelect ? secSelect.value : 'General Doubt';
      const qRefVal = qRefInput ? qRefInput.value.trim() : '';
      const email = (S.currentStudent && S.currentStudent.email) ? S.currentStudent.email : 'guest@student.twp';
      const name = (S.currentStudent && S.currentStudent.name) ? S.currentStudent.name : 'นักเรียน (Guest)';
      const school = (S.currentStudent && S.currentStudent.school) ? S.currentStudent.school : 'ไม่ระบุโรงเรียน';
      const inquiryId = U.generateRequestId('inq');
      const requestId = U.generateRequestId('inqreq');

      const newInquiry = {
        id: inquiryId,
        timestamp: U.formatBangkokDateTime(new Date()),
        email: email,
        name: name,
        school: school,
        unitId: S.activeUnitId,
        sectionTitle: secVal,
        questionRef: qRefVal,
        message: message,
        status: 'รอคุณครูตอบกลับ'
      };

      S.studentInquiries.unshift(newInquiry);
      localStorage.setItem(C.STORAGE_KEYS.INQUIRIES, JSON.stringify(S.studentInquiries));

      const payload = {
        action: 'submit_inquiry',
        requestId: requestId,
        inquiryId: inquiryId,
        email: email,
        name: name,
        school: school,
        unitId: S.activeUnitId,
        sectionTitle: secVal,
        questionRef: qRefVal,
        message: message
      };

      const res = await global.M4Api.callGasApi('submit_inquiry', payload, { requestId: requestId });
      if (!res.ok) {
        global.M4Api.enqueueOffline(payload);
      }

      if (msgInput) msgInput.value = '';
      if (qRefInput) qRefInput.value = '';
      renderStudentInquiries();
      renderTeacherInquiries();
      alert(res.ok
        ? '✓ ส่งคำถามถึงคุณครูเรียบร้อยแล้ว และบันทึกขึ้นระบบคลาวด์แล้วครับ'
        : '✓ บันทึกคำถามไว้ในเครื่องแล้ว ระบบจะซิงค์ส่งถึงคุณครูอัตโนมัติเมื่อออนไลน์ครับ');
    } finally {
      isSendingInquiry = false;
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  // =========================================================================
  // TEACHER DASHBOARD (Real Cloud Fetch + 3 UI States: Loading / Empty / Error)
  // =========================================================================
  async function loadTeacherDashboardData() {
    const tbody = document.getElementById('scores-tbody');
    const inqBody = document.getElementById('inquiries-tbody');
    const errBanner = document.getElementById('teacher-error-banner');
    if (errBanner) errBanner.classList.add('hidden');

    if (tbody) {
      tbody.innerHTML = '<tr><td colspan="9" class="p-6 text-center text-sm text-apple-textSecondary">กำลังโหลดข้อมูลนักเรียนจาก Google Sheets...</td></tr>';
    }
    if (inqBody) {
      inqBody.innerHTML = '<tr><td colspan="6" class="p-6 text-center text-sm text-apple-textSecondary">กำลังโหลดข้อสงสัยจากนักเรียน...</td></tr>';
    }

    const [dashRes, inqRes] = await Promise.all([
      global.M4Api.callGasApi('get_teacher_dashboard', { token: S.teacherToken }),
      global.M4Api.callGasApi('get_inquiries', { token: S.teacherToken })
    ]);

    if (!dashRes.ok) {
      if (dashRes.code === 'ERR_UNAUTHORIZED') {
        global.M4Auth.lockTeacherDashboard();
        return;
      }
      if (errBanner) {
        errBanner.innerHTML = `
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span>ไม่สามารถดึงข้อมูลจากเซิร์ฟเวอร์ได้ (${U.escapeHtml(dashRes.code)}): ${U.escapeHtml(dashRes.message)}</span>
            <button type="button" onclick="loadTeacherDashboardData()" class="min-h-[36px] px-3 py-1 rounded-lg bg-red-600 text-white text-xs font-bold">ลองใหม่อีกครั้ง</button>
          </div>`;
        errBanner.classList.remove('hidden');
      }
      S.rosterDB = [];
      renderScoresTable();
      renderTeacherInquiries();
      return;
    }

    const data = dashRes.data || {};
    S.rosterDB = Array.isArray(data.roster) ? data.roster : [];
    const setStat = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
    setStat('teacher-stat-students', `${U.formatNumber(data.totalStudents || S.rosterDB.length)} คน`);
    setStat('teacher-stat-submissions', `${U.formatNumber(data.totalSubmissions || 0)} ครั้ง`);
    setStat('teacher-stat-certs', `${U.formatNumber(data.totalCertificates || 0)} ใบ`);

    if (inqRes.ok && inqRes.data && Array.isArray(inqRes.data.inquiries)) {
      S.studentInquiries = inqRes.data.inquiries;
      localStorage.setItem(C.STORAGE_KEYS.INQUIRIES, JSON.stringify(S.studentInquiries));
    }

    renderScoresTable();
    renderTeacherInquiries();
  }

  function renderScoresTable() {
    const tbody = document.getElementById('scores-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (S.rosterDB.length === 0) {
      tbody.innerHTML = '<tr><td colspan="9" class="p-8 text-center text-sm text-apple-textSecondary">ยังไม่มีรายชื่อหรือผลการส่งคะแนนในฐานข้อมูล (สามารถนำเข้ารายชื่อ .xlsx/.csv หรือรอรับคะแนนจากนักเรียน)</td></tr>';
      return;
    }

    S.rosterDB.forEach(std => {
      const tr = document.createElement('tr');
      tr.className = 'hover:bg-gray-50/80 transition';
      tr.innerHTML = `
        <td class="p-3.5 font-mono font-bold text-apple-accent tabular-nums">${U.escapeHtml(std.studentId)}</td>
        <td class="p-3.5 font-semibold">${U.escapeHtml(std.name)}</td>
        <td class="p-3.5 text-apple-textSecondary">${U.escapeHtml(std.school)}</td>
        <td class="p-3.5">${U.escapeHtml(std.grade)}</td>
        <td class="p-3.5 font-mono font-semibold tabular-nums ${std.u5 !== '-' ? 'text-green-700' : 'text-gray-400'}">${U.escapeHtml(std.u5)}</td>
        <td class="p-3.5 font-mono font-semibold tabular-nums ${std.u6 !== '-' ? 'text-green-700' : 'text-gray-400'}">${U.escapeHtml(std.u6)}</td>
        <td class="p-3.5 font-mono font-semibold tabular-nums ${std.u7 !== '-' ? 'text-green-700' : 'text-gray-400'}">${U.escapeHtml(std.u7)}</td>
        <td class="p-3.5 font-mono font-semibold tabular-nums ${std.u8 !== '-' ? 'text-green-700' : 'text-gray-400'}">${U.escapeHtml(std.u8)}</td>
        <td class="p-3.5"><span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-green-50 text-green-800">${U.escapeHtml(std.status)}</span></td>
      `;
      tbody.appendChild(tr);
    });
  }

  function filterScoresTable() {
    const q = (document.getElementById('teacher-search-input').value || '').toLowerCase();
    document.querySelectorAll('#scores-tbody tr').forEach(row => {
      row.style.display = row.innerText.toLowerCase().includes(q) ? '' : 'none';
    });
  }

  function renderTeacherInquiries() {
    const tbody = document.getElementById('inquiries-tbody');
    const countEl = document.getElementById('teacher-stat-inquiries');
    if (!tbody) return;
    tbody.innerHTML = '';

    const pendingCount = S.studentInquiries.filter(i => !i.status || !i.status.includes('ตอบ')).length;
    if (countEl) {
      countEl.textContent = `${U.formatNumber(S.studentInquiries.length)} เรื่อง (${U.formatNumber(pendingCount)} รอตรวจ)`;
    }

    if (S.studentInquiries.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="p-6 text-center text-sm text-apple-textSecondary">ยังไม่มีข้อสงสัยจากนักเรียนส่งเข้ามาในขณะนี้</td></tr>';
      return;
    }

    S.studentInquiries.forEach(inq => {
      const tr = document.createElement('tr');
      tr.className = 'hover:bg-gray-50/80 transition';
      const isResolved = inq.status && inq.status.includes('ตอบ');
      const safeId = U.escapeHtml(inq.id);

      tr.innerHTML = `
        <td class="p-3.5 font-mono text-xs text-gray-500 whitespace-nowrap">${U.escapeHtml(inq.timestamp)}</td>
        <td class="p-3.5">
          <div class="font-bold text-apple-textPrimary">${U.escapeHtml(inq.name)}</div>
          <div class="text-xs text-apple-textSecondary">${U.escapeHtml(inq.school)}</div>
          <div class="text-xs font-mono text-gray-500">${U.escapeHtml(inq.email)}</div>
        </td>
        <td class="p-3.5 whitespace-nowrap">
          <span class="px-2 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-apple-accent uppercase">${U.escapeHtml((inq.unitId || '').toUpperCase())}</span>
          <div class="text-xs font-medium text-gray-700 mt-1">${U.escapeHtml(inq.sectionTitle || '-')}</div>
          ${inq.questionRef ? `<div class="text-xs text-gray-500">อ้างอิง: ${U.escapeHtml(inq.questionRef)}</div>` : ''}
        </td>
        <td class="p-3.5 max-w-xs sm:max-w-md"><p class="text-sm text-apple-textPrimary leading-relaxed">${U.escapeHtml(inq.message)}</p></td>
        <td class="p-3.5 whitespace-nowrap">
          <span class="px-2.5 py-0.5 rounded-full text-xs font-bold ${isResolved ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}">${U.escapeHtml(inq.status || 'รอคุณครูตอบกลับ')}</span>
        </td>
        <td class="p-3.5 text-center whitespace-nowrap space-x-1">
          <button type="button" onclick="toggleInquiryStatus('${safeId}')" class="min-h-[40px] px-3 py-1 rounded-lg text-xs font-semibold ${isResolved ? 'bg-gray-100 text-gray-700 hover:bg-gray-200' : 'bg-green-600 text-white hover:bg-green-700'} shadow-apple-sm transition">
            ${isResolved ? 'รีเซ็ตสถานะ' : '✓ ตอบแล้ว'}
          </button>
          <button type="button" onclick="deleteInquiry('${safeId}')" aria-label="ลบข้อสงสัยนี้" class="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50 transition">
            <span class="material-symbols-outlined text-lg" aria-hidden="true">delete</span>
          </button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  async function toggleInquiryStatus(id) {
    const target = S.studentInquiries.find(i => i.id === id);
    if (!target) return;
    target.status = (target.status && target.status.includes('ตอบ')) ? 'รอคุณครูตอบกลับ' : 'ตอบเรียบร้อยแล้ว ✓';
    localStorage.setItem(C.STORAGE_KEYS.INQUIRIES, JSON.stringify(S.studentInquiries));
    renderTeacherInquiries();
    renderStudentInquiries();
    await global.M4Api.callGasApi('update_inquiry_status', { token: S.teacherToken, inquiryId: id, status: target.status });
  }

  async function deleteInquiry(id) {
    if (!confirm('คุณต้องการซ่อน/ลบข้อสงสัยนี้ออกจากรายการใช่หรือไม่? (Soft-Delete)')) return;
    S.studentInquiries = S.studentInquiries.filter(i => i.id !== id);
    localStorage.setItem(C.STORAGE_KEYS.INQUIRIES, JSON.stringify(S.studentInquiries));
    renderTeacherInquiries();
    renderStudentInquiries();
    await global.M4Api.callGasApi('soft_delete_inquiry', { token: S.teacherToken, inquiryId: id });
  }

  function exportScoresToCSV() {
    if (S.rosterDB.length === 0) {
      alert('ยังไม่มีข้อมูลคะแนนสำหรับส่งออกครับ');
      return;
    }
    const qCsv = (v) => '"' + String(v === null || v === undefined ? '' : v).replace(/"/g, '""') + '"';
    let csv = 'Student ID,ชื่อ-นามสกุล,โรงเรียน,ระดับชั้น,Unit 5,Unit 6,Unit 7,Unit 8,สถานะ\n';
    S.rosterDB.forEach(r => {
      csv += [r.studentId, r.name, r.school, r.grade, r.u5, r.u6, r.u7, r.u8, r.status].map(qCsv).join(',') + '\n';
    });
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TWPnex_GetInvolved_M4_Scores_${C.APP_UPDATED}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleRosterUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    if (typeof global.XLSX === 'undefined') {
      alert('ไม่พบไลบรารี SheetJS สำหรับอ่านไฟล์ Excel/CSV');
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const wb = global.XLSX.read(buffer, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rawRows = global.XLSX.utils.sheet_to_json(sheet, { defval: '' });

      const roster = rawRows.map(r => ({
        studentId: String(r['Student ID'] || r.studentId || r['รหัสนักเรียน'] || '').trim(),
        name: String(r['Name'] || r['ชื่อ-นามสกุล'] || r.name || '').trim(),
        school: String(r['School'] || r['โรงเรียน'] || r.school || '').trim(),
        grade: String(r['Grade'] || r['ระดับชั้น'] || r.grade || 'ม.4').trim(),
        room: String(r['Room'] || r['ห้อง'] || r.room || '1').trim(),
        email: String(r['Email'] || r['อีเมล'] || r.email || '').trim().toLowerCase()
      })).filter(r => r.name && r.email);

      if (roster.length === 0) {
        alert('ไม่พบแถวข้อมูลที่มีทั้ง ชื่อ-นามสกุล และ อีเมล ในไฟล์นี้');
        return;
      }

      if (!confirm(`พบรายชื่อนักเรียนที่ถูกต้อง ${U.formatNumber(roster.length)} คน จากไฟล์ ${file.name}\n\nต้องการนำเข้าสู่ Google Sheets ตอนนี้หรือไม่?`)) {
        return;
      }

      const res = await global.M4Api.callGasApi('import_roster', { token: S.teacherToken, roster: roster });
      if (res.ok) {
        alert(`✓ นำเข้ารายชื่อสำเร็จ ${U.formatNumber(res.data.importedCount || roster.length)} คนเรียบร้อยแล้ว`);
        loadTeacherDashboardData();
      } else {
        alert(`ไม่สามารถนำเข้ารายชื่อได้ (${res.code}): ${res.message}`);
      }
    } catch (err) {
      alert('เกิดข้อผิดพลาดในการอ่านไฟล์ กรุณาตรวจสอบรูปแบบไฟล์ .xlsx หรือ .csv');
    } finally {
      event.target.value = '';
    }
  }

  global.M4Teacher = {
    renderStudentInquiries,
    handleSendInquiry,
    loadTeacherDashboardData,
    renderScoresTable,
    filterScoresTable,
    renderTeacherInquiries,
    toggleInquiryStatus,
    deleteInquiry,
    exportScoresToCSV,
    handleRosterUpload
  };

  Object.assign(global, {
    handleSendInquiry,
    loadTeacherDashboardData,
    filterScoresTable,
    toggleInquiryStatus,
    deleteInquiry,
    exportScoresToCSV,
    handleRosterUpload
  });
})(window);
