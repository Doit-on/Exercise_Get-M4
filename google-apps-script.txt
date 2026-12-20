/**
 * =========================================================================
 * Google Apps Script — TWPnex Get INVOLVED! M.4 Online Exercise & E-Cert
 * Database: TWP_GetInvolved_M4_Database | Entity: ENT-TWP
 * Compliant with Antigravity WebApp Master Standard v2.2.3
 * =========================================================================
 */

const APP_VERSION = "v2.1.1";
const APP_UPDATED = "2026-12-20";
const ENTITY_ID = "ENT-TWP";
const TIMEZONE = "Asia/Bangkok";

// Sheet names (Schema Contract Lock — existing columns preserved, new cols right-appended)
const SHEET_STUDENTS = "Students_DB";
const SHEET_NAME_BASE = "Name_base";
const SHEET_LOGIN_LOGS = "Login_Logs";
const SHEET_SCORES = "Scores_Log";
const SHEET_CERTS = "Certificates";
const SHEET_CONFIG = "Teacher_Config";
const SHEET_INQUIRIES = "Inquiries";

const REQUIRED_TABS = [
  SHEET_STUDENTS, SHEET_NAME_BASE, SHEET_LOGIN_LOGS,
  SHEET_SCORES, SHEET_CERTS, SHEET_CONFIG, SHEET_INQUIRIES
];

const AUTH_MAX_ATTEMPTS = 5;
const AUTH_LOCKOUT_SECONDS = 300;
const SESSION_TTL_SECONDS = 14400; // 4 hours
const IDEMPOTENCY_TTL_SECONDS = 300;

/**
 * Add TWPnex Admin Menu on Spreadsheet Open
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🎓 ระบบ TWPnex ม.4')
    .addItem('⚡ ตรวจสอบและสร้างชีตที่ขาด (Safe Schema Setup)', 'ensureDatabaseSchema')
    .addItem('🔐 ตั้งรหัสผ่านครูผู้สอน (Script Properties)', 'promptSetTeacherPasscode')
    .addItem('🔓 ปลดล็อคการล็อกอินครู (Reset Auth Lockout)', 'resetAuthLockout')
    .addItem('📊 อัปเดตสถิติภาพรวม', 'refreshSummaryStats')
    .addToUi();
}

/**
 * Idempotent & Zero-Destruction Schema Setup (Additive-Only — NEVER calls clear/delete)
 */
function ensureDatabaseSchema() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const specs = [
    {
      name: SHEET_STUDENTS, color: "#1D1D1F", textCols: ["A:A", "F:F"],
      headers: ["Student ID", "ชื่อ-นามสกุล", "โรงเรียน", "ระดับชั้น", "ห้อง", "อีเมล (Email)", "รหัสผ่าน (Password)", "สถานะ (Status)", "วันที่ลงทะเบียน", "is_deleted", "updated_at"]
    },
    {
      name: SHEET_NAME_BASE, color: "#3A3A3C", textCols: ["A:A"],
      headers: ["Student ID", "ชื่อ-นามสกุล", "โรงเรียน", "ระดับชั้น", "อีเมลอ้างอิง"]
    },
    {
      name: SHEET_LOGIN_LOGS, color: "#48484A", textCols: [],
      headers: ["Timestamp", "อีเมล", "ชื่อ-นามสกุล", "โรงเรียน", "สถานะการล็อกอิน", "User Agent / Device"]
    },
    {
      name: SHEET_SCORES, color: "#0071E3", textCols: ["B:B"],
      headers: ["Timestamp", "Student ID", "อีเมล", "ชื่อ-นามสกุล", "โรงเรียน", "Unit", "Part 1 (Video)", "Part 2 (Vocab)", "Part 3 (Grammar)", "คะแนนรวม (Total)", "คะแนนเต็ม (Max)", "ร้อยละ (%)", "สถานะผ่าน", "รายละเอียดคำตอบ (JSON)", "request_id", "entity_id"]
    },
    {
      name: SHEET_CERTS, color: "#8E8E93", textCols: ["A:A", "B:B"],
      headers: ["Cert Number", "Student ID", "อีเมล", "ชื่อ-นามสกุล", "โรงเรียน", "คะแนนเฉลี่ย (%)", "วันที่ออกเกียรติบัตร", "Digital Signature Hash", "จำนวนครั้งที่ดาวน์โหลด"]
    },
    {
      name: SHEET_CONFIG, color: "#1D1D1F", textCols: [],
      headers: ["Config Key", "Config Value", "คำอธิบาย"]
    },
    {
      name: SHEET_INQUIRIES, color: "#4F46E5", textCols: ["A:A", "B:B"],
      headers: ["Timestamp", "Email", "Name", "School", "UnitId", "SectionTitle", "QuestionRef", "Message", "Status", "inquiry_id", "is_deleted", "deleted_at", "deleted_by"]
    }
  ];

  const created = [];
  specs.forEach(spec => {
    let sh = ss.getSheetByName(spec.name);
    if (!sh) {
      sh = ss.insertSheet(spec.name);
      sh.getRange(1, 1, 1, spec.headers.length).setValues([spec.headers]);
      formatHeaderRow_(sh, spec.color, "#FFFFFF");
      spec.textCols.forEach(col => sh.getRange(col).setNumberFormat("@"));
      sh.setFrozenRows(1);
      created.push(spec.name);
    } else if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, spec.headers.length).setValues([spec.headers]);
      formatHeaderRow_(sh, spec.color, "#FFFFFF");
      sh.setFrozenRows(1);
    } else {
      // Append any newly added right-side header columns safely without touching existing rows
      const existingCols = sh.getLastColumn();
      if (existingCols < spec.headers.length) {
        const missing = spec.headers.slice(existingCols);
        sh.getRange(1, existingCols + 1, 1, missing.length).setValues([missing]);
        formatHeaderRow_(sh, spec.color, "#FFFFFF");
      }
    }
  });

  // Seed non-secret config rows only if Teacher_Config has only header row
  const cfgSheet = ss.getSheetByName(SHEET_CONFIG);
  if (cfgSheet && cfgSheet.getLastRow() <= 1) {
    const defaults = [
      ["PASSING_PERCENTAGE", "70", "เกณฑ์คะแนนขั้นต่ำในการผ่าน (ร้อยละ 70)"],
      ["ENABLED_UNITS", "unit5,unit6,unit7,unit8", "หน่วยการเรียนรู้ที่เปิดให้ทำแบบฝึกหัด"],
      ["ALLOW_RETAKE", "true", "อนุญาตให้นักเรียนทำซ้ำได้หรือไม่"],
      ["ACADEMIC_YEAR", "2026", "ปีการศึกษาบนเกียรติบัตร"],
      ["ENTITY_ID", ENTITY_ID, "รหัสหน่วยงาน (Federated Entity Isolation)"]
    ];
    cfgSheet.getRange(2, 1, defaults.length, 3).setValues(defaults);
  }

  return okEnvelope_("OK", "ตรวจสอบโครงสร้างฐานข้อมูลเรียบร้อย (Zero-Destruction)", { createdTabs: created });
}

function formatHeaderRow_(sheet, bgColor, textColor) {
  const lastCol = sheet.getLastColumn();
  if (lastCol < 1) return;
  sheet.getRange(1, 1, 1, lastCol)
    .setBackground(bgColor)
    .setFontColor(textColor)
    .setFontWeight("bold")
    .setFontFamily("Sarabun")
    .setHorizontalAlignment("center")
    .setVerticalAlignment("middle");
  sheet.setRowHeight(1, 36);
}

/**
 * Admin Helper: Configure Teacher Passcode in Script Properties (Zero hardcoded secrets)
 */
function promptSetTeacherPasscode() {
  const ui = SpreadsheetApp.getUi();
  const resp = ui.prompt("ตั้งรหัสผ่านคุณครู (Script Properties)", "กรอกรหัสผ่านใหม่สำหรับระบบคุณครู ม.4:", ui.ButtonSet.OK_CANCEL);
  if (resp.getSelectedButton() === ui.Button.OK) {
    const pin = (resp.getResponseText() || "").trim();
    if (pin.length < 4) {
      ui.alert("รหัสผ่านต้องมีความยาวอย่างน้อย 4 ตัวอักษร");
      return;
    }
    PropertiesService.getScriptProperties().setProperty("TEACHER_PASSCODE", pin);
    resetAuthLockout();
    ui.alert("บันทึกรหัสผ่านคุณครูลง Script Properties เรียบร้อยแล้ว");
  }
}

/**
 * Admin Helper: Reset Teacher Brute-Force Lockout
 */
function resetAuthLockout() {
  const cache = CacheService.getScriptCache();
  cache.remove("teacher_auth_fails");
  cache.remove("teacher_auth_locked");
  try {
    SpreadsheetApp.getActiveSpreadsheet().toast("ปลดล็อคการเข้าสู่ระบบคุณครูเรียบร้อยแล้ว", "TWPnex ม.4", 3);
  } catch (e) {
    // Running outside UI context
  }
  return { ok: true, message: "Auth lockout reset." };
}

function refreshSummaryStats() {
  SpreadsheetApp.getActiveSpreadsheet().toast("อัปเดตสถิติเรียบร้อยแล้ว (" + APP_VERSION + ")", "TWPnex ม.4", 3);
}

/**
 * HTTP GET / POST Gateways (CORS-Safe text/plain;charset=utf-8)
 */
function doGet(e) {
  return routeRequest_(e);
}

function doPost(e) {
  return routeRequest_(e);
}

function routeRequest_(e) {
  try {
    const params = parseParams_(e);
    const action = (params.action || "").trim();
    let res;

    switch (action) {
      // Read-only / Fast Public Endpoints (NO ScriptLock!)
      case "ping":
      case "pingHealth":
        res = handlePingHealth_();
        break;
      case "verify_teacher_pin":
      case "verifyPasscode":
        res = handleVerifyTeacherPin_(params);
        break;
      case "logout_teacher":
      case "logout":
        res = handleLogoutTeacher_(params);
        break;
      case "login":
        res = handleStudentLogin_(params);
        break;
      case "lookup_student":
        res = handleStudentLookup_(params);
        break;
      case "get_student_summary":
        res = handleGetStudentSummary_(params);
        break;
      case "get_teacher_dashboard":
        res = handleGetTeacherDashboard_(params);
        break;
      case "get_inquiries":
        res = handleGetInquiries_(params);
        break;

      // Write Endpoints (Wrapped in Fast FIFO LockService < 1s)
      case "submit_score":
        res = withWriteLock_(() => handleScoreSubmission_(params));
        break;
      case "register_certificate":
        res = withWriteLock_(() => handleRegisterCertificate_(params));
        break;
      case "import_roster":
        res = withWriteLock_(() => handleImportRoster_(params));
        break;
      case "submit_inquiry":
      case "submit_question":
        res = withWriteLock_(() => handleStudentInquiry_(params));
        break;
      case "update_inquiry_status":
        res = withWriteLock_(() => handleUpdateInquiryStatus_(params));
        break;
      case "soft_delete_inquiry":
        res = withWriteLock_(() => handleSoftDeleteInquiry_(params));
        break;

      default:
        res = errEnvelope_("ERR_UNKNOWN_ACTION", "Unknown action: " + action);
    }

    return ContentService.createTextOutput(JSON.stringify(res))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify(
      errEnvelope_("ERR_INTERNAL", "Server error occurred. Please retry.")
    )).setMimeType(ContentService.MimeType.JSON);
  }
}

function parseParams_(e) {
  if (e && e.postData && e.postData.contents) {
    try {
      return JSON.parse(e.postData.contents);
    } catch (err) {
      return e.parameter || {};
    }
  }
  return (e && e.parameter) ? e.parameter : {};
}

function withWriteLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    return errEnvelope_("ERR_LOCK_BUSY", "ระบบกำลังบันทึกข้อมูลจำนวนมาก กรุณาลองใหม่อีกครั้ง");
  }
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function okEnvelope_(code, message, data) {
  return {
    ok: true,
    status: "success",
    code: code || "OK",
    message: message || "Success",
    data: data || {},
    meta: {
      appVersion: APP_VERSION,
      releaseDate: APP_UPDATED,
      entityId: ENTITY_ID,
      timestamp: formatBangkokISO_(new Date())
    }
  };
}

function errEnvelope_(code, message, data) {
  return {
    ok: false,
    status: "error",
    code: code || "ERR_GENERIC",
    message: message || "Operation failed",
    data: data || null,
    meta: {
      appVersion: APP_VERSION,
      releaseDate: APP_UPDATED,
      entityId: ENTITY_ID,
      timestamp: formatBangkokISO_(new Date())
    }
  };
}

function formatBangkokISO_(dateObj) {
  return Utilities.formatDate(dateObj, TIMEZONE, "yyyy-MM-dd'T'HH:mm:ss'+07:00'");
}

function formatBangkokDate_(dateObj) {
  return Utilities.formatDate(dateObj, TIMEZONE, "yyyy-MM-dd");
}

function isDuplicateRequest_(requestId) {
  if (!requestId) return false;
  const cache = CacheService.getScriptCache();
  const key = "req_" + requestId;
  if (cache.get(key)) return true;
  cache.put(key, "1", IDEMPOTENCY_TTL_SECONDS);
  return false;
}

/**
 * 0. Startup Health Self-Check (Public, < 1s)
 */
function handlePingHealth_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const missingTabs = REQUIRED_TABS.filter(name => !ss.getSheetByName(name));
  const healthy = missingTabs.length === 0;
  return okEnvelope_("OK", "TWPnex M.4 Backend is live and ready.", {
    status: healthy ? "healthy" : "needs_setup",
    sheetReady: healthy,
    missingTabs: missingTabs
  });
}

/**
 * Server-Side Teacher Passcode Auth + Brute-Force Lockout
 */
function getConfiguredTeacherPasscode_() {
  const propPin = (PropertiesService.getScriptProperties().getProperty("TEACHER_PASSCODE") || "").trim();
  if (propPin) return propPin;

  // Backward-compatible fallback: read from Teacher_Config sheet (never hardcoded in client)
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const cfg = ss.getSheetByName(SHEET_CONFIG);
  if (cfg && cfg.getLastRow() > 1) {
    const rows = cfg.getRange(2, 1, cfg.getLastRow() - 1, 2).getValues();
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0]).trim() === "TEACHER_PASSWORD") {
        const sheetPin = String(rows[i][1] || "").trim();
        if (sheetPin) return sheetPin;
      }
    }
  }
  return "";
}

function handleVerifyTeacherPin_(params) {
  const cache = CacheService.getScriptCache();
  if (cache.get("teacher_auth_locked")) {
    return errEnvelope_("ERR_AUTH_LOCKED", "กรอกรหัสผ่านผิดเกินกำหนด กรุณารอ 5 นาที หรือให้ Admin เรียก resetAuthLockout()");
  }

  const inputPin = String(params.pin || params.password || "").trim();
  const expectedPin = getConfiguredTeacherPasscode_();
  if (!expectedPin) {
    return errEnvelope_("ERR_AUTH_NOT_CONFIGURED", "ยังไม่ได้ตั้งค่ารหัสผ่านครูใน Script Properties (TEACHER_PASSCODE)");
  }

  if (inputPin !== expectedPin) {
    const fails = Number(cache.get("teacher_auth_fails") || 0) + 1;
    cache.put("teacher_auth_fails", String(fails), AUTH_LOCKOUT_SECONDS);
    if (fails >= AUTH_MAX_ATTEMPTS) {
      cache.put("teacher_auth_locked", "1", AUTH_LOCKOUT_SECONDS);
      return errEnvelope_("ERR_AUTH_LOCKED", "กรอกรหัสผ่านผิดครบ 5 ครั้ง ระบบล็อคชั่วคราว 5 นาที");
    }
    return errEnvelope_("ERR_INVALID_PIN", "รหัสผ่านไม่ถูกต้อง (เหลือโอกาสอีก " + (AUTH_MAX_ATTEMPTS - fails) + " ครั้ง)");
  }

  cache.remove("teacher_auth_fails");
  const token = Utilities.getUuid();
  cache.put("teacher_tok_" + token, ENTITY_ID, SESSION_TTL_SECONDS);
  return okEnvelope_("OK", "ยืนยันตัวตนครูผู้สอนสำเร็จ", { token: token, expiresIn: SESSION_TTL_SECONDS });
}

function isTeacherAuthorized_(params) {
  const token = String(params.token || "").trim();
  if (token && CacheService.getScriptCache().get("teacher_tok_" + token)) {
    return true;
  }
  const pass = String(params.password || "").trim();
  const expected = getConfiguredTeacherPasscode_();
  return Boolean(pass && expected && pass === expected);
}

function handleLogoutTeacher_(params) {
  const token = String(params.token || "").trim();
  if (token) CacheService.getScriptCache().remove("teacher_tok_" + token);
  return okEnvelope_("OK", "ออกจากระบบครูผู้สอนเรียบร้อยแล้ว");
}

/**
 * 1. Student Login (Read + Light Audit)
 */
function handleStudentLogin_(params) {
  const email = String(params.email || "").trim().toLowerCase();
  const password = String(params.password || "").trim();
  if (!email) return errEnvelope_("ERR_VALIDATION", "กรุณาระบุอีเมลนักเรียน");

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_STUDENTS);
  if (!sheet) return errEnvelope_("ERR_SHEET_MISSING", "Students_DB not found.");

  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    const rowEmail = String(data[i][5] || "").trim().toLowerCase();
    const rowPass = String(data[i][6] || "").trim();
    const isDeleted = String(data[i][9] || "").toLowerCase() === "true";
    if (!isDeleted && rowEmail === email && (!rowPass || !password || rowPass === password)) {
      return okEnvelope_("OK", "เข้าสู่ระบบสำเร็จ", {
        student: {
          studentId: String(data[i][0] || ""),
          name: String(data[i][1] || ""),
          school: String(data[i][2] || ""),
          grade: String(data[i][3] || "ม.4"),
          room: String(data[i][4] || "1"),
          email: rowEmail
        }
      });
    }
  }
  return errEnvelope_("ERR_NOT_FOUND", "ไม่พบบัญชีนักเรียนในระบบ");
}

/**
 * 2. Student Lookup
 */
function handleStudentLookup_(params) {
  const query = String(params.query || "").trim().toLowerCase();
  if (!query) return okEnvelope_("OK", "Empty query", { results: [] });

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAME_BASE);
  if (!sheet) return errEnvelope_("ERR_SHEET_MISSING", "Name_base not found.");

  const data = sheet.getDataRange().getValues();
  const matches = [];
  for (let i = 1; i < data.length; i++) {
    const stdId = String(data[i][0] || "").toLowerCase();
    const name = String(data[i][1] || "").toLowerCase();
    const email = String(data[i][4] || "").toLowerCase();
    if (stdId.includes(query) || name.includes(query) || email.includes(query)) {
      matches.push({ studentId: data[i][0], name: data[i][1], school: data[i][2], grade: data[i][3], email: data[i][4] });
      if (matches.length >= 5) break;
    }
  }
  return okEnvelope_("OK", "Lookup complete", { results: matches });
}

/**
 * 3. Submit Score (Idempotent + Server-Side Validation)
 */
function handleScoreSubmission_(params) {
  const requestId = String(params.requestId || "").trim();
  if (isDuplicateRequest_(requestId)) {
    return okEnvelope_("OK_DUPLICATE", "คำขอนี้ถูกบันทึกไปแล้ว (Deduplicated)", { deduplicated: true });
  }

  const email = String(params.email || "").trim().toLowerCase();
  const unit = String(params.unit || "").trim().toLowerCase();
  if (!email || !/^unit[5-8]$/.test(unit)) {
    return errEnvelope_("ERR_VALIDATION", "ข้อมูลอีเมลหรือบทเรียนไม่ถูกต้อง");
  }

  const p1 = Math.max(0, Number(params.p1 || 0));
  const p2 = Math.max(0, Number(params.p2 || 0));
  const p3 = Math.max(0, Number(params.p3 || 0));
  const maxScore = Math.max(1, Number(params.maxScore || 12));
  const total = Math.min(maxScore, Math.max(0, Number(params.total !== undefined ? params.total : (p1 + p2 + p3))));
  const percentage = Math.round((total / maxScore) * 100);
  const isPassed = percentage >= 70 ? "PASSED" : "NEEDS_RETRY";

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_SCORES);
  if (!sheet) return errEnvelope_("ERR_SHEET_MISSING", "Scores_Log not found.");

  const row = [[
    formatBangkokISO_(new Date()),
    "'" + String(params.studentId || "").trim(),
    email,
    String(params.name || "").trim(),
    String(params.school || "").trim(),
    unit, p1, p2, p3, total, maxScore, percentage + "%", isPassed,
    typeof params.details === "object" ? JSON.stringify(params.details) : String(params.details || ""),
    requestId,
    ENTITY_ID
  ]];

  const targetRow = sheet.getLastRow() + 1;
  sheet.getRange(targetRow, 1, 1, row[0].length).setValues(row);

  return okEnvelope_("OK", "บันทึกคะแนนเรียบร้อยแล้ว", {
    summary: { unit: unit, p1: p1, p2: p2, p3: p3, total: total, maxScore: maxScore, percentage: percentage, isPassed: isPassed }
  });
}

/**
 * 4. Student Progress Summary
 */
function handleGetStudentSummary_(params) {
  const email = String(params.email || "").trim().toLowerCase();
  if (!email) return errEnvelope_("ERR_VALIDATION", "Email required");

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const scoreSheet = ss.getSheetByName(SHEET_SCORES);
  if (!scoreSheet) return errEnvelope_("ERR_SHEET_MISSING", "Scores_Log not found.");

  const data = scoreSheet.getDataRange().getValues();
  const units = {
    unit5: { completed: false, score: 0, max: 12, percent: 0 },
    unit6: { completed: false, score: 0, max: 12, percent: 0 },
    unit7: { completed: false, score: 0, max: 12, percent: 0 },
    unit8: { completed: false, score: 0, max: 12, percent: 0 }
  };

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][2] || "").trim().toLowerCase() === email) {
      const u = String(data[i][5] || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      const total = Number(data[i][9] || 0);
      const max = Number(data[i][10] || 12);
      const pct = max > 0 ? Math.round((total / max) * 100) : 0;
      if (units[u] && (!units[u].completed || total >= units[u].score)) {
        units[u] = { completed: true, score: total, max: max, percent: pct };
      }
    }
  }

  const allCompleted = ["unit5", "unit6", "unit7", "unit8"].every(u => units[u].completed);
  const avgPercent = allCompleted
    ? Math.round((units.unit5.percent + units.unit6.percent + units.unit7.percent + units.unit8.percent) / 4)
    : 0;

  return okEnvelope_("OK", "Loaded student summary", {
    units: units,
    eligibleForCertificate: allCompleted,
    averagePercent: avgPercent
  });
}

/**
 * 5. Teacher Dashboard (Protected by Session Token)
 */
function handleGetTeacherDashboard_(params) {
  if (!isTeacherAuthorized_(params)) {
    return errEnvelope_("ERR_UNAUTHORIZED", "กรุณายืนยันตัวตนครูผู้สอนก่อนเข้าถึงข้อมูล");
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const studentSheet = ss.getSheetByName(SHEET_STUDENTS);
  const scoreSheet = ss.getSheetByName(SHEET_SCORES);
  const certSheet = ss.getSheetByName(SHEET_CERTS);

  const studentsRaw = studentSheet && studentSheet.getLastRow() > 1 ? studentSheet.getDataRange().getValues().slice(1) : [];
  const scoresRaw = scoreSheet && scoreSheet.getLastRow() > 1 ? scoreSheet.getDataRange().getValues().slice(1) : [];
  const certsRaw = certSheet && certSheet.getLastRow() > 1 ? certSheet.getDataRange().getValues().slice(1) : [];

  // Aggregate best score per student email
  const scoreMap = {};
  scoresRaw.forEach(sc => {
    const em = String(sc[2] || "").trim().toLowerCase();
    const u = String(sc[5] || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const total = Number(sc[9] || 0);
    const max = Number(sc[10] || 12);
    if (!em || !u) return;
    if (!scoreMap[em]) {
      scoreMap[em] = { studentId: String(sc[1] || ""), name: String(sc[3] || ""), school: String(sc[4] || ""), email: em, grade: "ม.4" };
    }
    if (!scoreMap[em][u] || total >= scoreMap[em][u].total) {
      scoreMap[em][u] = { total: total, max: max };
    }
  });

  const roster = [];
  const seenEmails = {};
  studentsRaw.forEach(s => {
    if (String(s[9] || "").toLowerCase() === "true") return;
    const em = String(s[5] || "").trim().toLowerCase();
    if (!em) return;
    seenEmails[em] = true;
    const sc = scoreMap[em] || {};
    const doneCount = ["unit5", "unit6", "unit7", "unit8"].filter(u => sc[u]).length;
    roster.push({
      studentId: String(s[0] || ""),
      name: String(s[1] || ""),
      school: String(s[2] || ""),
      grade: String(s[3] || "ม.4"),
      email: em,
      u5: sc.unit5 ? sc.unit5.total + "/" + sc.unit5.max : "-",
      u6: sc.unit6 ? sc.unit6.total + "/" + sc.unit6.max : "-",
      u7: sc.unit7 ? sc.unit7.total + "/" + sc.unit7.max : "-",
      u8: sc.unit8 ? sc.unit8.total + "/" + sc.unit8.max : "-",
      status: doneCount >= 4 ? "ได้รับเกียรติบัตร" : (doneCount > 0 ? "กำลังศึกษา (" + doneCount + "/4)" : "ยังไม่เริ่ม")
    });
  });

  // Include self-registered students who submitted scores
  Object.keys(scoreMap).forEach(em => {
    if (seenEmails[em]) return;
    const sc = scoreMap[em];
    const doneCount = ["unit5", "unit6", "unit7", "unit8"].filter(u => sc[u]).length;
    roster.push({
      studentId: sc.studentId || "-",
      name: sc.name || em,
      school: sc.school || "-",
      grade: sc.grade || "ม.4",
      email: em,
      u5: sc.unit5 ? sc.unit5.total + "/" + sc.unit5.max : "-",
      u6: sc.unit6 ? sc.unit6.total + "/" + sc.unit6.max : "-",
      u7: sc.unit7 ? sc.unit7.total + "/" + sc.unit7.max : "-",
      u8: sc.unit8 ? sc.unit8.total + "/" + sc.unit8.max : "-",
      status: doneCount >= 4 ? "ได้รับเกียรติบัตร" : "กำลังศึกษา (" + doneCount + "/4)"
    });
  });

  return okEnvelope_("OK", "Dashboard loaded", {
    totalStudents: roster.length,
    totalSubmissions: scoresRaw.length,
    totalCertificates: certsRaw.length,
    roster: roster
  });
}

/**
 * 6. Register E-Certificate
 */
function handleRegisterCertificate_(params) {
  const email = String(params.email || "").trim().toLowerCase();
  if (!email) return errEnvelope_("ERR_VALIDATION", "Email required");

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_CERTS);
  if (!sheet) return errEnvelope_("ERR_SHEET_MISSING", "Certificates sheet not found.");

  const now = new Date();
  const certNumber = "TWPNEX-M4-" + String(now.getTime()).slice(-6);
  const digitalHash = Utilities.base64Encode(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, certNumber + ":" + email + ":" + now.getTime())
  ).substring(0, 16).toUpperCase();

  const row = [[
    "'" + certNumber,
    "'" + String(params.studentId || "").trim(),
    email,
    String(params.name || "").trim(),
    String(params.school || "").trim(),
    String(params.averageScore || "0%"),
    formatBangkokDate_(now),
    digitalHash,
    1
  ]];
  sheet.getRange(sheet.getLastRow() + 1, 1, 1, row[0].length).setValues(row);

  return okEnvelope_("OK", "Certificate registered", {
    certificate: {
      certNumber: certNumber,
      digitalHash: digitalHash,
      issueDate: formatBangkokDate_(now)
    }
  });
}

/**
 * 7. Batch Roster Import (Protected + Batch setValues — ZERO per-row loop I/O)
 */
function handleImportRoster_(params) {
  if (!isTeacherAuthorized_(params)) {
    return errEnvelope_("ERR_UNAUTHORIZED", "กรุณายืนยันตัวตนครูผู้สอนก่อนนำเข้ารายชื่อ");
  }

  const rows = params.roster || [];
  if (!Array.isArray(rows) || rows.length === 0) {
    return errEnvelope_("ERR_VALIDATION", "ไม่พบรายชื่อสำหรับนำเข้า");
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const studentSheet = ss.getSheetByName(SHEET_STUDENTS);
  const nameSheet = ss.getSheetByName(SHEET_NAME_BASE);
  if (!studentSheet || !nameSheet) return errEnvelope_("ERR_SHEET_MISSING", "Roster sheets not found.");

  const nowIso = formatBangkokISO_(new Date());
  const studentBatch = [];
  const nameBatch = [];

  rows.forEach((r, idx) => {
    const name = String(r.name || "").trim();
    const email = String(r.email || "").trim().toLowerCase();
    if (!name || !email) return;
    const stdId = "'" + String(r.studentId || ("STD-M4-" + (100 + idx))).trim();
    studentBatch.push([
      stdId, name, String(r.school || "").trim(), String(r.grade || "ม.4").trim(),
      String(r.room || "1").trim(), email, "", "Active", formatBangkokDate_(new Date()), false, nowIso
    ]);
    nameBatch.push([stdId, name, String(r.school || "").trim(), String(r.grade || "ม.4").trim(), email]);
  });

  if (studentBatch.length > 0) {
    studentSheet.getRange(studentSheet.getLastRow() + 1, 1, studentBatch.length, studentBatch[0].length).setValues(studentBatch);
    nameSheet.getRange(nameSheet.getLastRow() + 1, 1, nameBatch.length, nameBatch[0].length).setValues(nameBatch);
  }

  return okEnvelope_("OK", "นำเข้ารายชื่อสำเร็จ " + studentBatch.length + " รายการ", { importedCount: studentBatch.length });
}

/**
 * 8. Student Inquiry Submission (Idempotent + No Nested Lock)
 */
function handleStudentInquiry_(params) {
  const requestId = String(params.requestId || "").trim();
  if (isDuplicateRequest_(requestId)) {
    return okEnvelope_("OK_DUPLICATE", "คำถามนี้ถูกส่งไปแล้ว", { deduplicated: true });
  }

  const message = String(params.message || "").trim();
  if (!message) return errEnvelope_("ERR_VALIDATION", "กรุณากรอกข้อความคำถาม");

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_INQUIRIES);
  if (!sheet) {
    ensureDatabaseSchema();
    sheet = ss.getSheetByName(SHEET_INQUIRIES);
  }

  const inquiryId = String(params.inquiryId || ("inq_" + Date.now()));
  const timestamp = formatBangkokISO_(new Date());
  const row = [[
    timestamp,
    String(params.email || "guest@student.twp").trim().toLowerCase(),
    String(params.name || "นักเรียน").trim(),
    String(params.school || "").trim(),
    String(params.unitId || "").trim().toLowerCase(),
    String(params.sectionTitle || "").trim(),
    String(params.questionRef || "").trim(),
    message,
    "รอคุณครูตอบกลับ",
    inquiryId,
    false, "", ""
  ]];

  sheet.getRange(sheet.getLastRow() + 1, 1, 1, row[0].length).setValues(row);
  return okEnvelope_("OK", "บันทึกข้อสงสัยเรียบร้อยแล้ว", { inquiryId: inquiryId, timestamp: timestamp });
}

/**
 * 9. Fetch Active (Non-Deleted) Inquiries for Teacher
 */
function handleGetInquiries_(params) {
  if (!isTeacherAuthorized_(params)) {
    return errEnvelope_("ERR_UNAUTHORIZED", "กรุณายืนยันตัวตนครูผู้สอน");
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_INQUIRIES);
  if (!sheet || sheet.getLastRow() <= 1) {
    return okEnvelope_("OK", "No inquiries", { inquiries: [] });
  }

  const cols = Math.max(9, sheet.getLastColumn());
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, cols).getValues();
  const list = [];
  data.forEach((r, idx) => {
    const isDeleted = String(r[10] || "").toLowerCase() === "true";
    if (isDeleted) return;
    list.push({
      id: String(r[9] || ("row_" + (idx + 2))),
      timestamp: String(r[0] || ""),
      email: String(r[1] || ""),
      name: String(r[2] || ""),
      school: String(r[3] || ""),
      unitId: String(r[4] || ""),
      sectionTitle: String(r[5] || ""),
      questionRef: String(r[6] || ""),
      message: String(r[7] || ""),
      status: String(r[8] || "รอคุณครูตอบกลับ")
    });
  });

  return okEnvelope_("OK", "Inquiries loaded", { inquiries: list.reverse() });
}

/**
 * 10. Update Inquiry Status / Soft-Delete Inquiry (Protected)
 */
function handleUpdateInquiryStatus_(params) {
  if (!isTeacherAuthorized_(params)) return errEnvelope_("ERR_UNAUTHORIZED", "Unauthorized");
  const id = String(params.inquiryId || "").trim();
  const status = String(params.status || "ตอบเรียบร้อยแล้ว ✓").trim();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_INQUIRIES);
  if (!sheet || sheet.getLastRow() <= 1) return errEnvelope_("ERR_NOT_FOUND", "Not found");

  const cols = Math.max(10, sheet.getLastColumn());
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, cols).getValues();
  for (let i = 0; i < data.length; i++) {
    if (String(data[i][9] || ("row_" + (i + 2))) === id) {
      sheet.getRange(i + 2, 9).setValue(status);
      return okEnvelope_("OK", "Updated status", { id: id, status: status });
    }
  }
  return errEnvelope_("ERR_NOT_FOUND", "Inquiry not found");
}

function handleSoftDeleteInquiry_(params) {
  if (!isTeacherAuthorized_(params)) return errEnvelope_("ERR_UNAUTHORIZED", "Unauthorized");
  const id = String(params.inquiryId || "").trim();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_INQUIRIES);
  if (!sheet || sheet.getLastRow() <= 1) return errEnvelope_("ERR_NOT_FOUND", "Not found");

  const cols = Math.max(13, sheet.getLastColumn());
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, cols).getValues();
  for (let i = 0; i < data.length; i++) {
    if (String(data[i][9] || ("row_" + (i + 2))) === id) {
      sheet.getRange(i + 2, 11, 1, 3).setValues([[true, formatBangkokISO_(new Date()), "teacher"]]);
      return okEnvelope_("OK", "Soft-deleted inquiry", { id: id });
    }
  }
  return errEnvelope_("ERR_NOT_FOUND", "Inquiry not found");
}
