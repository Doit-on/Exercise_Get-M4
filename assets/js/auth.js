/**
 * TWPnex Get INVOLVED! M.4 — Authentication, Navigation & Accessible Modals
 * Enforces [PASSCODE-SERVER-ONLY], Account-Isolated Logout, Esc Modal Close & Dirty Guard
 */
(function (global) {
  'use strict';

  const C = global.M4Config;
  const U = global.M4Utils;
  const S = global.M4State;

  function getStudentUnitStatus() {
    const units = {
      unit5: { done: false, score: 0, total: 12, pct: 0 },
      unit6: { done: false, score: 0, total: 12, pct: 0 },
      unit7: { done: false, score: 0, total: 12, pct: 0 },
      unit8: { done: false, score: 0, total: 12, pct: 0 }
    };

    if (!S.currentStudent || !S.currentStudent.isLoggedIn || !S.currentStudent.email) {
      return units;
    }

    const emailKey = S.currentStudent.email.trim().toLowerCase();
    const saved = U.safeJsonParse(localStorage.getItem(C.STORAGE_KEYS.PROGRESS_PREFIX + emailKey), {});
    C.UNIT_IDS.forEach(u => {
      if (saved[u] && saved[u].completed) {
        const sc = Number(saved[u].score || 0);
        const mx = Number(saved[u].max || 12);
        units[u] = { done: true, score: sc, total: mx, pct: mx > 0 ? Math.round((sc / mx) * 100) : 0 };
      }
    });
    return units;
  }

  function getCompletedUnitsCount() {
    const status = getStudentUnitStatus();
    return C.UNIT_IDS.filter(u => status[u].done).length;
  }

  function showView(viewName) {
    if (viewName === 'teacher' && !S.isTeacherAuthenticated) {
      requestTeacherAccess();
      return;
    }

    ['curriculum', 'exercise', 'certificate', 'teacher'].forEach(v => {
      const el = document.getElementById('view-' + v);
      const navBtn = document.getElementById('nav-btn-' + v);
      const mobileBtn = document.getElementById('mobile-nav-' + v);

      if (el) el.classList.toggle('hidden', v !== viewName);

      if (navBtn) {
        navBtn.className = v === viewName
          ? 'min-h-[40px] px-3.5 py-2 text-sm font-semibold rounded-full bg-white text-apple-textPrimary shadow-apple-sm transition flex items-center gap-1'
          : 'min-h-[40px] px-3.5 py-2 text-sm font-medium rounded-full text-apple-textSecondary hover:text-apple-textPrimary transition flex items-center gap-1';
      }

      if (mobileBtn) {
        mobileBtn.className = v === viewName
          ? 'flex-1 min-h-[48px] flex flex-col items-center justify-center py-1 rounded-xl text-apple-accent font-bold transition relative'
          : 'flex-1 min-h-[48px] flex flex-col items-center justify-center py-1 rounded-xl text-apple-textSecondary font-medium transition relative';
      }
    });

    if (viewName === 'certificate' && global.M4Cert) {
      global.M4Cert.updateCertificateStatus();
      global.M4Cert.drawCertificateCanvas();
    } else if (viewName === 'teacher' && global.M4Teacher) {
      global.M4Teacher.loadTeacherDashboardData();
    } else if (viewName === 'exercise') {
      if (global.M4Exercise) {
        const exBox = document.getElementById('exercise-content-container');
        if (exBox && !exBox.innerHTML.trim()) {
          global.M4Exercise.startUnit(S.activeUnitId || 'unit5');
          return;
        }
      }
      if (global.M4Teacher) global.M4Teacher.renderStudentInquiries();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function requestTeacherAccess() {
    if (S.isTeacherAuthenticated) {
      showView('teacher');
      return;
    }
    const modal = document.getElementById('teacherAuthModal');
    const input = document.getElementById('teacher-pin-input');
    const err = document.getElementById('teacher-pin-error');
    if (modal) modal.classList.remove('hidden');
    if (err) {
      err.classList.add('hidden');
      err.textContent = '';
    }
    if (input) {
      input.value = '';
      setTimeout(() => input.focus(), 80);
    }
  }

  function closeTeacherAuthModal() {
    const modal = document.getElementById('teacherAuthModal');
    if (modal) modal.classList.add('hidden');
  }

  async function verifyTeacherPin() {
    const input = document.getElementById('teacher-pin-input');
    const err = document.getElementById('teacher-pin-error');
    const btn = document.getElementById('btn-teacher-unlock');
    const pin = (input ? input.value : '').trim();

    if (!pin) {
      showInlineError(err, 'กรุณากรอกรหัสผ่านคุณครู');
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.textContent = 'กำลังตรวจสอบรหัสผ่าน...';
    }
    if (err) err.classList.add('hidden');

    const res = await global.M4Api.callGasApi('verify_teacher_pin', { pin: pin });
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'ยืนยันรหัสผ่าน (Unlock)';
    }

    if (res.ok && res.data && res.data.token) {
      S.teacherToken = res.data.token;
      S.isTeacherAuthenticated = true;
      sessionStorage.setItem(C.STORAGE_KEYS.TEACHER_TOKEN, res.data.token);
      closeTeacherAuthModal();
      showView('teacher');
    } else {
      const code = res.code ? `[${res.code}] ` : '';
      showInlineError(err, code + (res.message || 'รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง'));
      if (input) {
        input.classList.add('border-red-500', 'bg-red-50');
        setTimeout(() => input.classList.remove('border-red-500', 'bg-red-50'), 1000);
      }
    }
  }

  function showInlineError(el, msg) {
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  async function lockTeacherDashboard() {
    const tok = S.teacherToken;
    S.teacherToken = '';
    S.isTeacherAuthenticated = false;
    sessionStorage.removeItem(C.STORAGE_KEYS.TEACHER_TOKEN);
    if (tok) {
      global.M4Api.callGasApi('logout_teacher', { token: tok });
    }
    showView('curriculum');
  }

  function toggleStudentDropdown(e) {
    if (e) e.stopPropagation();
    const menu = document.getElementById('student-dropdown-menu');
    if (menu) menu.classList.toggle('hidden');
  }

  function closeStudentDropdown() {
    const menu = document.getElementById('student-dropdown-menu');
    if (menu) menu.classList.add('hidden');
  }

  function toggleAuthModal() {
    const modal = document.getElementById('auth-modal');
    const err = document.getElementById('auth-inline-error');
    if (err) err.classList.add('hidden');
    if (modal) modal.classList.toggle('hidden');
  }

  async function performLogin() {
    const emailEl = document.getElementById('auth-email-input');
    const nameEl = document.getElementById('auth-name-input');
    const schoolEl = document.getElementById('auth-school-input');
    const errEl = document.getElementById('auth-inline-error');
    const btn = document.getElementById('btn-student-signin');

    const email = (emailEl ? emailEl.value : '').trim().toLowerCase();
    const name = (nameEl ? nameEl.value : '').trim();
    const school = (schoolEl ? schoolEl.value : '').trim();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showInlineError(errEl, 'กรุณากรอกอีเมลให้ถูกต้อง เช่น student.m4@gmail.com');
      return;
    }
    if (!name) {
      showInlineError(errEl, 'กรุณากรอกชื่อ-นามสกุลจริงสำหรับออกเกียรติบัตร');
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.textContent = 'กำลังเข้าสู่ระบบและซิงค์ข้อมูล...';
    }

    S.currentStudent = {
      studentId: 'STD-M4-' + String(Date.now()).slice(-4),
      name: name,
      school: school || 'ระดับชั้นมัธยมศึกษาปีที่ 4',
      grade: 'ม.4',
      room: '1',
      email: email,
      isLoggedIn: true
    };
    localStorage.setItem(C.STORAGE_KEYS.STUDENT, JSON.stringify(S.currentStudent));

    // Hydrate existing progress from Google Sheets if available
    const summaryRes = await global.M4Api.callGasApi('get_student_summary', { email: email }, { timeoutMs: 12000 });
    if (summaryRes.ok && summaryRes.data && summaryRes.data.units) {
      const localProg = U.safeJsonParse(localStorage.getItem(C.STORAGE_KEYS.PROGRESS_PREFIX + email), {});
      C.UNIT_IDS.forEach(u => {
        const remote = summaryRes.data.units[u];
        if (remote && remote.completed) {
          const curScore = localProg[u] ? Number(localProg[u].score || 0) : 0;
          if (!localProg[u] || remote.score >= curScore) {
            localProg[u] = { completed: true, score: remote.score, max: remote.max || 12 };
          }
        }
      });
      localStorage.setItem(C.STORAGE_KEYS.PROGRESS_PREFIX + email, JSON.stringify(localProg));
    }

    if (btn) {
      btn.disabled = false;
      btn.textContent = 'เข้าสู่ระบบและเริ่มเรียน (Sign In)';
    }

    updateUserDisplay();
    if (global.M4Exercise) global.M4Exercise.initCurriculumGrid();
    if (global.M4Cert) {
      global.M4Cert.updateCertificateStatus();
      global.M4Cert.drawCertificateCanvas();
    }
    toggleAuthModal();
  }

  async function performLogout() {
    closeStudentDropdown();
    const pending = global.M4Api.getOfflineQueue().length;
    const msg = S.isDirty
      ? 'คุณมีคำตอบที่ยังไม่ได้กดตรวจในหน้านี้ ต้องการออกจากระบบใช่หรือไม่?'
      : (pending > 0 ? `มีข้อมูลรอซิงค์ ${pending} รายการ ระบบจะพยายามซิงค์ก่อนออกจากระบบ ยืนยันหรือไม่?` : 'คุณต้องการออกจากระบบใช่หรือไม่?');

    if (!confirm(msg)) return;
    if (pending > 0) await global.M4Api.flushOfflineQueue();

    S.currentStudent = U.createGuestStudent();
    localStorage.removeItem(C.STORAGE_KEYS.STUDENT);
    S.userAnswers = {};
    S.submittedSections = {};
    S.sectionScores = {};
    S.isDirty = false;

    updateUserDisplay();
    if (global.M4Exercise) global.M4Exercise.initCurriculumGrid();
    if (global.M4Teacher) global.M4Teacher.renderStudentInquiries();
    if (global.M4Cert) {
      global.M4Cert.updateCertificateStatus();
      global.M4Cert.drawCertificateCanvas();
    }
    showView('curriculum');
  }

  function updateUserDisplay() {
    const isLogged = Boolean(S.currentStudent && S.currentStudent.isLoggedIn && S.currentStudent.email);
    const displayName = isLogged ? `${S.currentStudent.name}` : 'เข้าสู่ระบบ';

    const setEl = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setEl('user-display-name', displayName);
    setEl('dropdown-student-name', isLogged ? S.currentStudent.name : 'ยังไม่ได้เข้าสู่ระบบ');
    setEl('dropdown-student-school', isLogged ? `${S.currentStudent.school} • ${S.currentStudent.grade}` : 'กรุณาเข้าสู่ระบบเพื่อบันทึกผลการทำแบบฝึกหัด');
    setEl('dropdown-student-email', isLogged ? S.currentStudent.email : '-');

    const logoutBtn = document.getElementById('logout-button');
    const logoutDiv = document.getElementById('logout-divider');
    const authMenuText = document.getElementById('auth-menu-text');
    if (logoutBtn) logoutBtn.classList.toggle('hidden', !isLogged);
    if (logoutDiv) logoutDiv.classList.toggle('hidden', !isLogged);
    if (authMenuText) authMenuText.textContent = isLogged ? 'สลับบัญชีผู้ใช้งาน' : 'เข้าสู่ระบบ (Sign In)';

    if (global.M4Teacher) global.M4Teacher.renderStudentInquiries();
  }

  function toggleConfigModal() {
    const modal = document.getElementById('config-modal');
    if (modal) modal.classList.toggle('hidden');
  }

  function openConfigModal() {
    const input = document.getElementById('gas-url-input');
    if (input) input.value = S.gasUrl;
    toggleConfigModal();
  }

  function saveGASUrl() {
    const input = document.getElementById('gas-url-input');
    const val = (input ? input.value : '').trim();
    S.gasUrl = val || C.DEFAULT_GAS_URL;
    localStorage.setItem(C.STORAGE_KEYS.GAS_URL, S.gasUrl);
    toggleConfigModal();
    global.M4Api.runPingHealth();
  }

  function togglePdpaModal() {
    const modal = document.getElementById('pdpa-modal');
    if (modal) modal.classList.toggle('hidden');
  }

  // Global keyboard accessibility (Esc closes any open modal or dropdown)
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    closeStudentDropdown();
    ['unitSummaryModal', 'teacherAuthModal', 'auth-modal', 'config-modal', 'pdpa-modal'].forEach(id => {
      const m = document.getElementById(id);
      if (m && !m.classList.contains('hidden')) m.classList.add('hidden');
    });
  });

  document.addEventListener('click', (e) => {
    const container = document.getElementById('student-menu-container');
    if (container && !container.contains(e.target)) {
      closeStudentDropdown();
    }
  });

  window.addEventListener('beforeunload', (e) => {
    if (S.isDirty) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  global.M4Auth = {
    getStudentUnitStatus,
    getCompletedUnitsCount,
    showView,
    requestTeacherAccess,
    closeTeacherAuthModal,
    verifyTeacherPin,
    lockTeacherDashboard,
    toggleStudentDropdown,
    closeStudentDropdown,
    toggleAuthModal,
    performLogin,
    performLogout,
    updateUserDisplay,
    toggleConfigModal,
    openConfigModal,
    saveGASUrl,
    togglePdpaModal
  };

  // Expose clean global hooks for HTML onclick attributes
  Object.assign(global, {
    showView,
    requestTeacherAccess,
    closeTeacherAuthModal,
    verifyTeacherPin,
    lockTeacherDashboard,
    toggleStudentDropdown,
    closeStudentDropdown,
    toggleAuthModal,
    performLogin,
    performLogout,
    toggleConfigModal,
    openConfigModal,
    saveGASUrl,
    togglePdpaModal
  });
})(window);
