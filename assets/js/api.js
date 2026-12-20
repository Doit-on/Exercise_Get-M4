/**
 * TWPnex Get INVOLVED! M.4 — CORS-Safe GAS API Client, Health Check & Offline Queue
 * Enforces [GAS-CORS], [GAS-ACCESS-ANYONE], [GAS-LATENCY], [OFFLINE-QUEUE-SYNC], [SEMVER-COMPARE]
 */
(function (global) {
  'use strict';

  const C = global.M4Config;
  const U = global.M4Utils;
  const S = global.M4State;

  function getOfflineQueue() {
    const q = U.safeJsonParse(localStorage.getItem(C.STORAGE_KEYS.OFFLINE_QUEUE), []);
    return Array.isArray(q) ? q : [];
  }

  function saveOfflineQueue(queue) {
    localStorage.setItem(C.STORAGE_KEYS.OFFLINE_QUEUE, JSON.stringify(queue));
    updateSyncIndicator();
  }

  function enqueueOffline(payload) {
    const queue = getOfflineQueue();
    if (!queue.some(item => item.requestId && item.requestId === payload.requestId)) {
      queue.push({ ...payload, queuedAt: new Date().toISOString() });
      saveOfflineQueue(queue);
    }
  }

  async function callGasApi(action, payload, options) {
    const opts = options || {};
    const url = S.gasUrl || C.DEFAULT_GAS_URL;
    if (!url) {
      return { ok: false, code: 'ERR_NO_API_URL', message: 'ยังไม่ได้ตั้งค่า Google Apps Script URL' };
    }

    const body = Object.assign({
      action: action,
      entityId: C.ENTITY_ID,
      requestId: opts.requestId || U.generateRequestId(action)
    }, payload || {});

    const controller = new AbortController();
    const timeoutMs = opts.timeoutMs || C.API_TIMEOUT_MS;
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(body),
        redirect: 'follow',
        signal: controller.signal
      });

      const rawText = await response.text();
      if (/accounts\.google\.com|<html|<!doctype html/i.test(rawText.slice(0, 300))) {
        return {
          ok: false,
          code: 'ERR_GAS_ACCESS_DENIED',
          message: 'สิทธิ์ GAS Web App ไม่ถูกต้อง (ต้องตั้งค่า Execute as: Me และ Who has access: Anyone)'
        };
      }

      const json = U.safeJsonParse(rawText, null);
      if (!json) {
        return { ok: false, code: 'ERR_INVALID_JSON', message: 'เซิร์ฟเวอร์ตอบกลับไม่ใช่ JSON ที่ถูกต้อง' };
      }

      // Normalize backward-compatible { status: "success" } or standard { ok: true }
      const isOk = json.ok === true || json.status === 'success';
      if (json.meta && json.meta.appVersion) {
        checkForRemoteUpdate(json.meta.appVersion);
      }

      return {
        ok: isOk,
        code: json.code || (isOk ? 'OK' : 'ERR_API'),
        message: json.message || (isOk ? 'สำเร็จ' : 'เกิดข้อผิดพลาดจากเซิร์ฟเวอร์'),
        data: json.data !== undefined ? json.data : json,
        meta: json.meta || null
      };
    } catch (err) {
      const isAbort = err && err.name === 'AbortError';
      return {
        ok: false,
        code: isAbort ? 'ERR_TIMEOUT' : 'ERR_NETWORK',
        message: isAbort ? 'การเชื่อมต่อหมดเวลา (Cold Start) กรุณาลองใหม่' : 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ (ออฟไลน์)'
      };
    } finally {
      clearTimeout(timer);
    }
  }

  function updateSyncIndicator(stateOverride, textOverride) {
    const dot = document.getElementById('sync-status-dot');
    const text = document.getElementById('sync-status-text');
    const pending = getOfflineQueue().length;

    if (!dot || !text) return;
    const state = stateOverride || S.healthStatus;

    if (pending > 0) {
      dot.className = 'w-2 h-2 rounded-full bg-amber-500 animate-pulse';
      text.textContent = `รอซิงค์ (${pending})`;
      return;
    }

    if (state === 'healthy') {
      dot.className = 'w-2 h-2 rounded-full bg-green-500';
      text.textContent = textOverride || 'พร้อมทำงาน';
    } else if (state === 'checking') {
      dot.className = 'w-2 h-2 rounded-full bg-blue-500 animate-pulse';
      text.textContent = textOverride || 'กำลังตรวจสอบ...';
    } else if (state === 'offline') {
      dot.className = 'w-2 h-2 rounded-full bg-amber-500';
      text.textContent = textOverride || 'ออฟไลน์';
    } else {
      dot.className = 'w-2 h-2 rounded-full bg-red-500';
      text.textContent = textOverride || 'เชื่อมต่อมีปัญหา';
    }
  }

  async function runPingHealth() {
    S.healthStatus = 'checking';
    updateSyncIndicator('checking', 'กำลังตรวจสอบ...');

    const res = await callGasApi('pingHealth', {}, { timeoutMs: 12000 });
    if (res.ok) {
      S.healthStatus = 'healthy';
      updateSyncIndicator('healthy', 'พร้อมทำงาน');
      flushOfflineQueue();
    } else if (res.code === 'ERR_NETWORK' || res.code === 'ERR_TIMEOUT') {
      S.healthStatus = 'offline';
      updateSyncIndicator('offline', res.code);
    } else {
      S.healthStatus = 'error';
      updateSyncIndicator('error', res.code);
    }
    return res;
  }

  async function flushOfflineQueue() {
    const queue = getOfflineQueue();
    if (queue.length === 0 || !navigator.onLine) return;

    const remaining = [];
    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      const res = await callGasApi(item.action, item, { requestId: item.requestId });
      if (!res.ok) {
        remaining.push(item);
      }
    }
    saveOfflineQueue(remaining);
  }

  function checkForRemoteUpdate(remoteVersion) {
    if (!remoteVersion) return;
    if (U.compareSemver(remoteVersion, C.APP_VERSION) > 0) {
      const banner = document.getElementById('version-update-banner');
      const label = document.getElementById('version-update-label');
      if (label) label.textContent = `พบเวอร์ชันใหม่ ${remoteVersion} (ปัจจุบัน ${C.APP_VERSION})`;
      if (banner) banner.classList.remove('hidden');
    }
  }

  async function checkLocalVersionFile() {
    try {
      const res = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.appVersion) checkForRemoteUpdate(data.appVersion);
    } catch (e) {
      // Static file:// preview fallback — ignore safely
    }
  }

  async function syncScoreToGoogleSheet(unitKey, partScores, totalScore, maxScore, requestId) {
    if (!S.currentStudent || !S.currentStudent.email) return { ok: false, code: 'ERR_GUEST' };
    const payload = {
      action: 'submit_score',
      requestId: requestId || U.generateRequestId('score'),
      email: S.currentStudent.email,
      studentId: S.currentStudent.studentId,
      name: S.currentStudent.name,
      school: S.currentStudent.school,
      unit: unitKey,
      p1: Number(partScores[0] || 0),
      p2: Number(partScores[1] || 0),
      p3: Number(partScores[2] || 0),
      total: Number(totalScore || 0),
      maxScore: Number(maxScore || 12)
    };

    const res = await callGasApi('submit_score', payload, { requestId: payload.requestId });
    if (!res.ok) {
      enqueueOffline(payload);
    }
    return res;
  }

  window.addEventListener('online', () => {
    runPingHealth();
  });

  global.M4Api = {
    callGasApi,
    runPingHealth,
    flushOfflineQueue,
    enqueueOffline,
    getOfflineQueue,
    updateSyncIndicator,
    checkLocalVersionFile,
    syncScoreToGoogleSheet
  };
})(window);
