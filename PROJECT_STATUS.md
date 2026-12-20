# PROJECT_STATUS — TWPnex Get INVOLVED! ม.4

- **App Name:** TWPnex Get INVOLVED! ม.4 (Academic English Mastery)
- **Entity ID:** `ENT-TWP`
- **Profile:** Profile A — Zero-Build HTML5 + Vanilla ES6 + Tailwind CDN + Google Apps Script
- **Current Version:** `v2.1.1` (`2026-12-20`, Asia/Bangkok)
- **Standard:** Antigravity WebApp Master Standard v2.2.3
- **Lifecycle Stage:** `Production`
- **Repository:** `https://github.com/Doit-on/Exercise_Get-M4`
- **Database:** Google Sheets `TWP_GetInvolved_M4_Database`
- **GAS Web App URL:** `https://script.google.com/macros/s/AKfycbyZ2vQLv9lTlrD1Wt77Qw9vzYr4LwtRgOYbJupFvhlVkSa75OUX5TU6jddM9JXUS_MF/exec`

---

## 2-Minute Rollback Playbook (`[ROLLBACK-PLAYBOOK]`)
- **Last Known-Good Git Commit (pre-v2.1.0):** `14e3ad0` (`Feature: Add student inquiry box to ask teacher and unit completion score summary pop-up modal`)
- **Frontend Rollback:** `git revert HEAD` (or `git checkout 14e3ad0 -- index.html Code.gs`) + push to `main`.
- **GAS Backend Rollback:** Open Apps Script → `Deploy > Manage deployments > Edit` → select previous stable Version → `Deploy`.

---

## Sheet Schema Contract Lock (Strict — Append New Columns Right Only)
1. `Students_DB`: `Student ID | ชื่อ-นามสกุล | โรงเรียน | ระดับชั้น | ห้อง | อีเมล (Email) | รหัสผ่าน (Password) | สถานะ (Status) | วันที่ลงทะเบียน | is_deleted | updated_at`
2. `Name_base`: `Student ID | ชื่อ-นามสกุล | โรงเรียน | ระดับชั้น | อีเมลอ้างอิง`
3. `Login_Logs`: `Timestamp | อีเมล | ชื่อ-นามสกุล | โรงเรียน | สถานะการล็อกอิน | User Agent / Device`
4. `Scores_Log`: `Timestamp | Student ID | อีเมล | ชื่อ-นามสกุล | โรงเรียน | Unit | Part 1 (Video) | Part 2 (Vocab) | Part 3 (Grammar) | คะแนนรวม (Total) | คะแนนเต็ม (Max) | ร้อยละ (%) | สถานะผ่าน | รายละเอียดคำตอบ (JSON) | request_id | entity_id`
5. `Certificates`: `Cert Number | Student ID | อีเมล | ชื่อ-นามสกุล | โรงเรียน | คะแนนเฉลี่ย (%) | วันที่ออกเกียรติบัตร | Digital Signature Hash | จำนวนครั้งที่ดาวน์โหลด`
6. `Teacher_Config`: `Config Key | Config Value | คำอธิบาย`
7. `Inquiries`: `Timestamp | Email | Name | School | UnitId | SectionTitle | QuestionRef | Message | Status | inquiry_id | is_deleted | deleted_at | deleted_by`

---

## [DONE]
- **`v2.1.1` (`2026-12-20`) — Fix `M4_UNITS_DATA` Global Binding & Mobile Header/Footer Polish:**
  - Bound `window.M4_UNITS_DATA = M4_UNITS_DATA` in `m4_units_data.js` and updated `exercise.js` / `inquiry-teacher.js` / `auth.js` so all 4 Unit cards (`#curriculum-grid`) and all 48 questions render immediately on both direct unit selection and top-nav `ทำแบบฝึกหัด`.
  - Added dedicated mobile full-sentence header strip and increased mobile footer clearance (`pb-24 lg:pb-6`) so the PDPA button is never overlapped by the fixed bottom nav.
  - Restored proper `assets/` & `assets/js/` paths in GitHub repo and removed stray root uploads.
- **`v2.1.0` (`2026-12-20`) — Master Standard v2.2.3 Overhaul + TWPnex Rebrand:**
  - Replaced all logos (Favicon, Header, E-Certificate Canvas) with `assets/twpnex-logo.png` (2000×1116, natural aspect ratio) via Brand/Logo SSOT (`assets/js/config.js`).
  - Refactored `index.html` from 2,195-line monolith to ~460 lines + 6 clean modules (`assets/js/config.js`, `api.js`, `auth.js`, `exercise.js`, `certificate.js`, `inquiry-teacher.js`).
  - Upgraded `Code.gs` (and mirrors `google-apps-script.js/.txt`): Zero-Destruction `ensureDatabaseSchema()` (zero `.clear()`), write-only `LockService.tryLock(10000)`, removed nested lock, batch `setValues()` roster import, `requestId` idempotency, Soft-Delete inquiries, Server-Side Teacher Passcode (`ScriptProperties`) + brute-force lockout + `resetAuthLockout()`, `pingHealth`, uniform `{ ok, code, message, data, meta }` JSON.
  - Fixed P0 scoring bugs: real `p1/p2/p3/total/max` sync (`3/5/4` instead of hardcoded `4/4/4` and `12`), CORS-safe `text/plain;charset=utf-8` (no `no-cors`), real `localStorage` offline queue with auto-retry, XSS `escapeHtml()` across all user-supplied fields, and CSP meta header.
  - Removed all hardcoded mock data (Teacher Dashboard fetches live GAS data with Loading / Empty / Error+Retry states; real SheetJS `.xlsx/.csv` import).
  - Enforced `[PDPA-UI-MINIMIZE]` (PDPA Badge + 4-point Thai Modal + Anti-Sensitive PII notice), `[A11Y-MOBILE-READ]` (`viewport-fit=cover`, removed `user-scalable=no`, `>= 14px` base font, `>= 44px` touch targets, `aria-label`, `Esc` closes modals), Whitelisted CDNs (`Sarabun`, `Source Code Pro`, `Material Symbols Outlined`, Tailwind CDN, SheetJS), `@media print` A4 certificate print CSS, and `[VERSION-BUMP-SYNC]` (`version.json` + `?v=2.1.0` + Soft Refresh Prompt).

## [KNOWN ISSUES]
- **GAS Deployment Action Required:** `Code.gs` has been updated locally in this repository. To activate Server-Side Teacher PIN (`verify_teacher_pin`), `pingHealth`, and Batch Roster Import on the live Web App URL, paste the new `Code.gs` into Google Apps Script, set `TEACHER_PASSCODE` via `🎓 ระบบ TWPnex ม.4 > 🔐 ตั้งรหัสผ่านครูผู้สอน`, and deploy a **New Version** (`Deploy > Manage deployments > Edit > Version: New version`).

## [NEXT STEP]
1. Deploy updated `Code.gs` as a New Version in Google Apps Script (`Execute as: Me`, `Who has access: Anyone`) and configure `TEACHER_PASSCODE` in Script Properties.
2. Push `v2.1.0` to GitHub (`origin/main`) once approved or ready to publish.
3. Verify live `?action=pingHealth` returns `ok: true` with `meta.appVersion === "v2.1.0"`.
