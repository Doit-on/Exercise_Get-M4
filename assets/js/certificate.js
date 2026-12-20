/**
 * TWPnex Get INVOLVED! M.4 — Progressive E-Certificate Engine
 * Uses TWPnex Logo SSOT (natural aspect ratio), Single-Family Sarabun,
 * Grapheme Cluster Thai reveal (zero floating vowels), and real dynamic date/grade/serial.
 */
(function (global) {
  'use strict';

  const C = global.M4Config;
  const U = global.M4Utils;
  const S = global.M4State;

  const brandLogoImg = new Image();
  brandLogoImg.src = C.BRAND_LOGO;

  function getProgressiveRevealedName(fullName, completedUnitsCount, totalUnits) {
    const totalReq = totalUnits || 4;
    if (!fullName || !fullName.trim() || !S.currentStudent.isLoggedIn) {
      return { revealed: '', masked: '● ● ● ● ● ● ● ●', full: '', pct: 0, completedCount: 0, isComplete: false };
    }
    const cleanName = fullName.trim();
    const clusters = cleanName.match(/\P{M}\p{M}*/gu) || Array.from(cleanName);
    const total = clusters.length;
    const ratio = Math.min(Math.max(completedUnitsCount / totalReq, 0), 1);
    const pct = Math.round(ratio * 100);

    if (ratio >= 1) {
      return { revealed: cleanName, masked: '', full: cleanName, pct: 100, completedCount: completedUnitsCount, isComplete: true };
    }
    if (ratio === 0) {
      return { revealed: '', masked: '● '.repeat(Math.min(total, 8)).trim(), full: cleanName, pct: 0, completedCount: 0, isComplete: false };
    }

    const revealCount = Math.max(1, Math.ceil(total * ratio));
    const revealedPart = clusters.slice(0, revealCount).join('');
    const remainingCount = Math.max(0, total - revealCount);
    const maskPart = '● '.repeat(Math.min(remainingCount, 8)).trim();
    return { revealed: revealedPart, masked: maskPart, full: cleanName, pct: pct, completedCount: completedUnitsCount, isComplete: false };
  }

  function computeStudentGradeSummary() {
    const status = global.M4Auth.getStudentUnitStatus();
    const doneUnits = C.UNIT_IDS.filter(u => status[u].done);
    if (doneUnits.length === 0) return { avgPct: 0, label: 'รอผลการประเมินจากแบบฝึกหัดทั้ง 4 บทเรียน' };
    const avgPct = Math.round(doneUnits.reduce((sum, u) => sum + status[u].pct, 0) / doneUnits.length);
    if (avgPct >= 90) return { avgPct, label: `ผลการประเมินเฉลี่ย ${avgPct}% — ระดับดีเยี่ยมยอด (Grade A+)` };
    if (avgPct >= 75) return { avgPct, label: `ผลการประเมินเฉลี่ย ${avgPct}% — ระดับดีเยี่ยม (Grade A)` };
    if (avgPct >= 60) return { avgPct, label: `ผลการประเมินเฉลี่ย ${avgPct}% — ระดับดี (Grade B)` };
    return { avgPct, label: `ผลการประเมินเฉลี่ย ${avgPct}% — ผ่านการฝึกฝน (Completed)` };
  }

  async function ensureCertificateSerial(avgPct) {
    if (!S.currentStudent.isLoggedIn || !S.currentStudent.email) return null;
    const key = C.STORAGE_KEYS.CERT_PREFIX + S.currentStudent.email.trim().toLowerCase();
    const cached = U.safeJsonParse(localStorage.getItem(key), null);
    if (cached && cached.certNumber) return cached;

    const res = await global.M4Api.callGasApi('register_certificate', {
      email: S.currentStudent.email,
      studentId: S.currentStudent.studentId,
      name: S.currentStudent.name,
      school: S.currentStudent.school,
      averageScore: avgPct + '%'
    });

    if (res.ok && res.data && res.data.certificate) {
      localStorage.setItem(key, JSON.stringify(res.data.certificate));
      return res.data.certificate;
    }

    const fallback = {
      certNumber: 'TWPNEX-M4-' + String(Date.now()).slice(-6),
      issueDate: U.formatThaiDate(new Date())
    };
    localStorage.setItem(key, JSON.stringify(fallback));
    return fallback;
  }

  async function drawCertificateCanvas() {
    const canvas = document.getElementById('certificateCanvas');
    if (!canvas) return;
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    const ctx = canvas.getContext('2d');
    const w = canvas.width = 1200;
    const h = canvas.height = 850;
    const fontFamily = '"Sarabun", "TH Sarabun New", sans-serif';

    const isLogged = Boolean(S.currentStudent && S.currentStudent.isLoggedIn && S.currentStudent.email);
    const completedCount = isLogged ? global.M4Auth.getCompletedUnitsCount() : 0;
    const studentName = isLogged ? S.currentStudent.name : '';
    const revealInfo = getProgressiveRevealedName(studentName, completedCount, 4);
    const gradeInfo = computeStudentGradeSummary();

    const navPct = document.getElementById('nav-cert-pct');
    if (navPct) navPct.textContent = `${revealInfo.pct}%`;
    const mobileNavPct = document.getElementById('mobile-nav-cert-pct');
    if (mobileNavPct) mobileNavPct.textContent = `${revealInfo.pct}%`;

    let certMeta = null;
    if (isLogged && revealInfo.isComplete) {
      certMeta = await ensureCertificateSerial(gradeInfo.avgPct);
    }

    // 1. Clean Apple White-Gray Background
    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, '#FFFFFF');
    bgGrad.addColorStop(0.5, '#FDFDFD');
    bgGrad.addColorStop(1, '#F5F5F7');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Formal Borders
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#1D1D1F';
    ctx.strokeRect(26, 26, w - 52, h - 52);

    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#D4A017';
    ctx.strokeRect(40, 40, w - 80, h - 80);

    ctx.lineWidth = 1;
    ctx.strokeStyle = '#E5E5EA';
    ctx.strokeRect(47, 47, w - 94, h - 94);

    // Corner Accents
    [[52, 52], [w - 52, 52], [52, h - 52], [w - 52, h - 52]].forEach(([cx, cy]) => {
      ctx.fillStyle = '#D4A017';
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.fill();
    });

    // 3. TOP LOGO: TWPnex with Exact Natural Aspect Ratio (Zero Distortion)
    const drawBrandLogo = (img) => {
      const targetH = 74;
      const ratio = (img.naturalWidth && img.naturalHeight) ? (img.naturalWidth / img.naturalHeight) : 1.792;
      const targetW = Math.round(targetH * ratio);
      ctx.drawImage(img, (w - targetW) / 2, 58, targetW, targetH);
    };
    if (brandLogoImg.complete && brandLogoImg.naturalWidth > 0) {
      drawBrandLogo(brandLogoImg);
    } else {
      brandLogoImg.onload = () => drawCertificateCanvas();
    }

    // 4. Headings (Single-family Sarabun per [A4-DOC-TABLE-SARABUN])
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1D1D1F';
    ctx.font = `700 24px ${fontFamily}`;
    ctx.fillText(C.BRAND_ORG_TH, w / 2, 168);

    ctx.fillStyle = '#6E6E73';
    ctx.font = `600 13px ${fontFamily}`;
    ctx.fillText(`${C.BRAND_ORG_EN} • EXCELLENCE IN DIGITAL EDUCATION`, w / 2, 194);

    ctx.fillStyle = '#0071E3';
    ctx.font = `700 34px ${fontFamily}`;
    ctx.fillText('เกียรติบัตรนี้มอบให้เพื่อแสดงว่า', w / 2, 254);

    ctx.fillStyle = '#6E6E73';
    ctx.font = `600 14px ${fontFamily}`;
    ctx.fillText('CERTIFICATE OF ACADEMIC ACHIEVEMENT', w / 2, 282);

    // Decorative Divider
    ctx.strokeStyle = '#E5E5EA';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(350, 298);
    ctx.lineTo(570, 298);
    ctx.moveTo(630, 298);
    ctx.lineTo(w - 350, 298);
    ctx.stroke();

    ctx.fillStyle = '#D4A017';
    ctx.beginPath();
    ctx.moveTo(600, 291);
    ctx.lineTo(607, 298);
    ctx.lineTo(600, 305);
    ctx.lineTo(593, 298);
    ctx.closePath();
    ctx.fill();

    // 5. Progressive Student Name Reveal
    if (!isLogged) {
      ctx.fillStyle = '#9CA3AF';
      ctx.font = `700 32px ${fontFamily}`;
      ctx.fillText('● ● ● ● ● ● ● ●', w / 2, 374);
      ctx.fillStyle = '#DC2626';
      ctx.font = `700 16px ${fontFamily}`;
      ctx.fillText('กรุณาเข้าสู่ระบบเพื่อสะสมความก้าวหน้าและปลดล็อกชื่อบนเกียรติบัตร (0%)', w / 2, 412);
    } else if (revealInfo.isComplete) {
      ctx.fillStyle = '#1D1D1F';
      ctx.font = `700 46px ${fontFamily}`;
      ctx.fillText(revealInfo.full, w / 2, 376);
    } else {
      ctx.font = `700 44px ${fontFamily}`;
      const revText = revealInfo.revealed;
      const maskText = revealInfo.masked ? ' ' + revealInfo.masked : '';
      const revW = ctx.measureText(revText).width;
      ctx.font = `700 30px ${fontFamily}`;
      const maskW = ctx.measureText(maskText).width;
      const startX = (w - (revW + maskW)) / 2;

      ctx.textAlign = 'left';
      ctx.fillStyle = '#1D1D1F';
      ctx.font = `700 44px ${fontFamily}`;
      ctx.fillText(revText, startX, 376);
      ctx.fillStyle = '#0071E3';
      ctx.font = `700 30px ${fontFamily}`;
      ctx.fillText(maskText, startX + revW, 372);
      ctx.textAlign = 'center';

      ctx.fillStyle = '#B45309';
      ctx.font = `700 16px ${fontFamily}`;
      ctx.fillText(`กำลังปลดล็อกเกียรติบัตร ${revealInfo.pct}% (${revealInfo.completedCount}/4 บท) • ทำแบบฝึกหัดให้ครบเพื่อปลดล็อกชื่อเต็ม`, w / 2, 414);
    }

    // 6. School & Course Details
    ctx.fillStyle = '#52525B';
    ctx.font = `600 19px ${fontFamily}`;
    const schoolText = isLogged
      ? `${S.currentStudent.school} • ระดับชั้นมัธยมศึกษาปีที่ 4 เตรียมขึ้นระดับอุดมศึกษา`
      : 'ระดับชั้นมัธยมศึกษาปีที่ 4 เตรียมขึ้นระดับอุดมศึกษา (ยังไม่ได้เข้าสู่ระบบ)';
    ctx.fillText(schoolText, w / 2, isLogged && revealInfo.isComplete ? 430 : 450);

    ctx.fillStyle = '#2C2C2E';
    ctx.font = `400 18px ${fontFamily}`;
    ctx.fillText('ได้ผ่านการทดสอบและประเมินทักษะภาษาอังกฤษออนไลน์ตามหลักสูตรสากล', w / 2, 498);

    ctx.font = `700 22px ${fontFamily}`;
    ctx.fillText('Get INVOLVED! ม.4 ภาคเรียนที่ 2 (Units 5 - 8)', w / 2, 534);

    ctx.font = `600 18px ${fontFamily}`;
    ctx.fillStyle = '#0071E3';
    ctx.fillText(isLogged ? gradeInfo.label : 'รอเข้าสู่ระบบเพื่อบันทึกผลการประเมิน', w / 2, 570);

    // 7. Footer Line & Official Seal
    ctx.strokeStyle = '#E5E5EA';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(100, 680);
    ctx.lineTo(w - 100, 680);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#1D1D1F';
    ctx.font = `700 16px ${fontFamily}`;
    ctx.fillText('ฝ่ายพัฒนานวัตกรรมการเรียนรู้ดิจิทัล', 100, 716);
    ctx.fillStyle = '#6E6E73';
    ctx.font = `400 14px ${fontFamily}`;
    ctx.fillText(C.BRAND_ORG_TH, 100, 740);

    // Center Seal
    ctx.textAlign = 'center';
    ctx.beginPath();
    ctx.arc(w / 2, 722, 30, 0, Math.PI * 2);
    ctx.strokeStyle = (isLogged && revealInfo.isComplete) ? '#D4A017' : '#D1D5DB';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = (isLogged && revealInfo.isComplete) ? '#B45309' : '#6B7280';
    ctx.font = `700 12px ${fontFamily}`;
    if (isLogged && revealInfo.isComplete) {
      ctx.fillText('VERIFIED', w / 2, 719);
      ctx.fillText('TWPnex', w / 2, 735);
    } else {
      ctx.fillText(isLogged ? 'IN PROGRESS' : 'LOCKED', w / 2, 726);
    }

    // Dynamic Thai Issue Date & Serial
    ctx.textAlign = 'right';
    ctx.fillStyle = '#1D1D1F';
    ctx.font = `700 16px ${fontFamily}`;
    const displayDate = isLogged && revealInfo.isComplete ? U.formatThaiDate(new Date()) : 'รอการอนุมัติเมื่อครบ 4 บท';
    ctx.fillText(`วันที่ออกเอกสาร: ${displayDate}`, w - 100, 716);
    ctx.fillStyle = '#6E6E73';
    ctx.font = `500 14px ${fontFamily}`;
    const serialText = (isLogged && revealInfo.isComplete && certMeta) ? `Serial: ${certMeta.certNumber}` : 'Serial: PENDING COMPLETION';
    ctx.fillText(serialText, w - 100, 740);
  }

  function downloadCertificateImage() {
    const isLogged = Boolean(S.currentStudent && S.currentStudent.isLoggedIn && S.currentStudent.email);
    if (!isLogged) {
      alert('⚠️ กรุณาเข้าสู่ระบบก่อนดาวน์โหลดใบประกาศนียบัตร');
      global.M4Auth.toggleAuthModal();
      return;
    }
    const completedCount = global.M4Auth.getCompletedUnitsCount();
    if (completedCount < 4) {
      if (!confirm(`คุณสำเร็จการทำแบบฝึกหัดไปแล้ว ${completedCount}/4 บท (ปลดล็อกชื่อ ${Math.round((completedCount / 4) * 100)}%)\n\nต้องการดาวน์โหลดภาพเกียรติบัตรในสถานะปัจจุบันหรือไม่?`)) {
        return;
      }
    }
    const canvas = document.getElementById('certificateCanvas');
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `TWPnex_Certificate_M4_${S.currentStudent.name.replace(/\s+/g, '_')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  function updateCertificateStatus() {
    const grid = document.getElementById('cert-requirements-grid');
    if (!grid) return;
    grid.innerHTML = '';

    const isLogged = Boolean(S.currentStudent && S.currentStudent.isLoggedIn && S.currentStudent.email);
    const status = global.M4Auth.getStudentUnitStatus();
    const unitNames = ['Unit 5: Art', 'Unit 6: Travel', 'Unit 7: Choices', 'Unit 8: Media'];

    C.UNIT_IDS.forEach((u, i) => {
      const isDone = isLogged && status[u].done;
      const item = document.createElement('div');
      item.className = 'p-3.5 rounded-2xl bg-white hairline-border shadow-apple-sm text-center space-y-1';
      item.innerHTML = `
        <div class="text-xs font-bold text-apple-textSecondary">${unitNames[i]}</div>
        <div class="text-xs font-semibold ${isDone ? 'text-green-700' : 'text-gray-500'} flex items-center justify-center gap-1">
          <span class="material-symbols-outlined text-base" aria-hidden="true">${isDone ? 'check_circle' : 'schedule'}</span>
          <span>${isDone ? `ผ่าน (${status[u].score}/${status[u].total})` : (isLogged ? 'รอทำแบบฝึกหัด' : 'รอเข้าสู่ระบบ')}</span>
        </div>
      `;
      grid.appendChild(item);
    });
  }

  global.M4Cert = {
    drawCertificateCanvas,
    downloadCertificateImage,
    updateCertificateStatus
  };

  Object.assign(global, {
    downloadCertificateImage
  });
})(window);
