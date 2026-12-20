/**
 * TWPnex Get INVOLVED! M.4 — Centralized SSOT Config & Helpers
 * Master Standard v2.2.3 (Zero Hardcoded Secrets, Zero Mock Data)
 */
(function (global) {
  'use strict';

  const CONFIG = Object.freeze({
    APP_VERSION: 'v2.1.1',
    APP_UPDATED: '2026-12-20',
    ENTITY_ID: 'ENT-TWP',
    BRAND_NAME: 'TWPnex',
    BRAND_ORG_TH: 'บริษัท สำนักพิมพ์ ไทยวัฒนาพานิช จำกัด (TWPnex)',
    BRAND_ORG_EN: 'TWPnex • THAI WATANA PANICH PUBLISHING CO., LTD.',
    BRAND_LOGO: 'assets/twpnex-logo.png',
    DEFAULT_GAS_URL: 'https://script.google.com/macros/s/AKfycbyZ2vQLv9lTlrD1Wt77Qw9vzYr4LwtRgOYbJupFvhlVkSa75OUX5TU6jddM9JXUS_MF/exec',
    UNIT_IDS: Object.freeze(['unit5', 'unit6', 'unit7', 'unit8']),
    API_TIMEOUT_MS: 28000,
    STORAGE_KEYS: Object.freeze({
      GAS_URL: 'twp_m4_gas_url',
      STUDENT: 'twp_m4_student',
      PROGRESS_PREFIX: 'twp_m4_progress_',
      INQUIRIES: 'twp_m4_inquiries',
      OFFLINE_QUEUE: 'twp_m4_offline_queue',
      CERT_PREFIX: 'twp_m4_cert_',
      TEACHER_TOKEN: 'twp_m4_teacher_token'
    })
  });

  function safeJsonParse(raw, fallback) {
    try {
      const parsed = JSON.parse(raw);
      return parsed !== null && parsed !== undefined ? parsed : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function escapeHtml(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function compareSemver(a, b) {
    const pa = String(a || '0.0.0').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
    const pb = String(b || '0.0.0').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
    for (let i = 0; i < 3; i++) {
      if ((pa[i] || 0) > (pb[i] || 0)) return 1;
      if ((pa[i] || 0) < (pb[i] || 0)) return -1;
    }
    return 0;
  }

  function formatNumber(n) {
    const num = Number(n);
    return Number.isFinite(num) ? num.toLocaleString('th-TH') : '0';
  }

  function formatThaiDate(dateObj) {
    const d = dateObj instanceof Date ? dateObj : new Date();
    return new Intl.DateTimeFormat('th-TH', {
      timeZone: 'Asia/Bangkok',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(d);
  }

  function formatBangkokDateTime(dateObj) {
    const d = dateObj instanceof Date ? dateObj : new Date();
    return new Intl.DateTimeFormat('th-TH', {
      timeZone: 'Asia/Bangkok',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(d);
  }

  function generateRequestId(prefix) {
    return (prefix || 'req') + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  }

  function createGuestStudent() {
    return {
      studentId: '',
      name: '',
      school: '',
      grade: 'ม.4',
      room: '',
      email: '',
      isLoggedIn: false
    };
  }

  const savedStudent = safeJsonParse(localStorage.getItem(CONFIG.STORAGE_KEYS.STUDENT), null);
  const savedInquiries = safeJsonParse(localStorage.getItem(CONFIG.STORAGE_KEYS.INQUIRIES), []);

  // Shared application state (Single Source of Truth — zero fake mock records)
  global.M4Config = CONFIG;
  global.M4Utils = {
    safeJsonParse,
    escapeHtml,
    compareSemver,
    formatNumber,
    formatThaiDate,
    formatBangkokDateTime,
    generateRequestId,
    createGuestStudent
  };
  global.M4State = {
    gasUrl: localStorage.getItem(CONFIG.STORAGE_KEYS.GAS_URL) || CONFIG.DEFAULT_GAS_URL,
    teacherToken: sessionStorage.getItem(CONFIG.STORAGE_KEYS.TEACHER_TOKEN) || '',
    isTeacherAuthenticated: Boolean(sessionStorage.getItem(CONFIG.STORAGE_KEYS.TEACHER_TOKEN)),
    currentStudent: (savedStudent && savedStudent.isLoggedIn && savedStudent.email) ? savedStudent : createGuestStudent(),
    activeUnitId: 'unit5',
    activeSectionIdx: 0,
    userAnswers: {},
    submittedSections: {},
    sectionScores: {},
    isDirty: false,
    rosterDB: [],
    studentInquiries: Array.isArray(savedInquiries) ? savedInquiries : [],
    healthStatus: 'checking'
  };
})(window);
