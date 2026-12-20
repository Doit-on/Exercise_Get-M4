/**
 * TWPnex Get INVOLVED! M.4 — Exercise Runner & Real Score Summary Engine
 * Preserves M.1-3 Early Exit rule + fixes real 3/5/4 part scoring & idempotency
 */
(function (global) {
  'use strict';

  const C = global.M4Config;
  const U = global.M4Utils;
  const S = global.M4State;

  let selectedLeftMatch = null;
  let isSubmittingPart = false;

  function getUnitsData() {
    if (typeof M4_UNITS_DATA !== 'undefined') return M4_UNITS_DATA;
    return global.M4_UNITS_DATA || null;
  }

  function initCurriculumGrid() {
    const grid = document.getElementById('curriculum-grid');
    const unitsData = getUnitsData();
    if (!grid || !unitsData) return;

    const status = global.M4Auth.getStudentUnitStatus();
    grid.innerHTML = '';

    Object.keys(unitsData).forEach(unitKey => {
      const unit = unitsData[unitKey];
      const st = status[unitKey];
      const totalItems = unit.sections.reduce((acc, s) => acc + s.questions.length, 0);
      const card = document.createElement('div');
      card.className = 'bg-white p-6 rounded-3xl hairline-border shadow-apple-card hover:shadow-apple-depth transition duration-300 relative flex flex-col justify-between';

      card.innerHTML = `
        <div>
          <div class="flex items-center justify-between mb-4">
            <span class="text-xs font-bold px-3 py-1 rounded-full ${st.done ? 'bg-green-100 text-green-800' : 'bg-blue-50 text-apple-accent'} hairline-border">
              ${U.escapeHtml(unit.id.toUpperCase())} ${st.done ? `✓ ผ่านแล้ว (${st.score}/${st.total})` : ''}
            </span>
            <span class="text-xs font-mono font-semibold text-apple-textTertiary tabular-nums">${totalItems} Items • ${unit.sections.length} Parts</span>
          </div>
          <h3 class="text-lg font-bold text-apple-textPrimary">${U.escapeHtml(unit.name)}</h3>
          <p class="mt-1.5 text-sm text-apple-textSecondary leading-relaxed">${U.escapeHtml(unit.description)}</p>
        </div>
        <div class="mt-6 pt-4 border-t border-gray-100 flex items-center justify-between gap-2">
          <span class="text-xs font-semibold text-apple-textSecondary">${U.escapeHtml(C.BRAND_NAME)} • Get INVOLVED!</span>
          <button type="button" onclick="startUnit('${U.escapeHtml(unit.id)}')" class="tactile-btn min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold ${st.done ? 'bg-gray-100 hover:bg-gray-200 text-apple-textPrimary' : 'bg-apple-textPrimary text-white'} shadow-apple-btn-dark">
            ${st.done ? 'ทบทวนข้อสอบ' : 'เริ่มทำแบบฝึกหัด'}
          </button>
        </div>
      `;
      grid.appendChild(card);
    });
  }

  function startUnit(unitId) {
    const unitsData = getUnitsData();
    if (!unitsData || !unitsData[unitId]) return;
    S.activeUnitId = unitId;
    S.activeSectionIdx = 0;

    const unit = unitsData[unitId];
    const badge = document.getElementById('active-unit-badge');
    const title = document.getElementById('active-unit-title');
    const desc = document.getElementById('active-unit-desc');
    if (badge) badge.textContent = unit.id.toUpperCase();
    if (title) title.textContent = unit.name;
    if (desc) desc.textContent = unit.description;

    switchSection(0);
    if (global.M4Teacher) global.M4Teacher.renderStudentInquiries();
    global.M4Auth.showView('exercise');
  }

  function switchSection(secIdx) {
    S.activeSectionIdx = secIdx;
    for (let i = 0; i < 3; i++) {
      const btn = document.getElementById('sec-btn-' + i);
      if (btn) {
        btn.className = i === secIdx
          ? 'flex-1 md:flex-none whitespace-nowrap min-h-[44px] px-4 py-2 text-sm font-semibold rounded-xl bg-white text-apple-textPrimary shadow-apple-sm transition'
          : 'flex-1 md:flex-none whitespace-nowrap min-h-[44px] px-4 py-2 text-sm font-medium rounded-xl text-apple-textSecondary hover:text-apple-textPrimary transition';
      }
    }
    renderCurrentSection();
  }

  function navigateSection(delta) {
    const nextIdx = S.activeSectionIdx + delta;
    if (nextIdx >= 0 && nextIdx <= 2) {
      switchSection(nextIdx);
    }
  }

  function renderCurrentSection() {
    const unitsData = getUnitsData();
    if (!unitsData || !unitsData[S.activeUnitId]) return;
    const unit = unitsData[S.activeUnitId];
    const section = unit.sections[S.activeSectionIdx];
    const container = document.getElementById('exercise-content-container');
    if (!container || !section) return;
    container.innerHTML = '';

    const secKey = `${S.activeUnitId}_${S.activeSectionIdx}`;
    const isSubmitted = Boolean(S.submittedSections[secKey]);

    const wrapper = document.createElement('div');
    wrapper.className = 'bg-white p-5 sm:p-8 rounded-3xl hairline-border shadow-apple-card space-y-6';

    const header = document.createElement('div');
    header.className = 'border-b border-gray-100 pb-4 flex flex-wrap items-center justify-between gap-2';
    header.innerHTML = `
      <div>
        <span class="text-xs font-bold uppercase tracking-wider text-apple-accent">${U.escapeHtml(section.title)}</span>
        <p class="text-sm text-apple-textSecondary mt-1">${U.escapeHtml(section.description)}</p>
      </div>
      <div class="flex items-center gap-2">
        <span class="text-xs font-semibold px-3 py-1 rounded-full ${isSubmitted ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-700'}">
          ${isSubmitted ? 'ตรวจคำตอบแล้ว' : 'กำลังทำ'}
        </span>
        <span class="text-xs font-mono font-semibold px-3 py-1 rounded-full bg-gray-100 text-apple-textSecondary tabular-nums">
          ${section.questions.length} ข้อ
        </span>
      </div>
    `;
    wrapper.appendChild(header);

    if (section.type === 'multiple_choice') {
      renderMCSection(wrapper, section, isSubmitted);
    } else if (section.type === 'matching') {
      renderMatchingSection(wrapper, section, isSubmitted);
    } else if (section.type === 'fill_in') {
      renderGrammarSection(wrapper, section, isSubmitted);
    }

    container.appendChild(wrapper);

    const btnCheck = document.getElementById('btn-check-part');
    if (btnCheck) {
      btnCheck.innerHTML = isSubmitted
        ? `<span class="material-symbols-outlined text-lg" aria-hidden="true">refresh</span><span>ตรวจคำตอบอีกครั้ง</span>`
        : `<span class="material-symbols-outlined text-lg" aria-hidden="true">check_circle</span><span>ตรวจคำตอบ & ดูเฉลยละเอียดของส่วนนี้</span>`;
    }
  }

  function renderMCSection(wrapper, section, isSubmitted) {
    const list = document.createElement('div');
    list.className = 'space-y-6';

    section.questions.forEach(q => {
      const item = document.createElement('div');
      item.className = 'p-5 rounded-2xl bg-gray-50/80 hairline-border space-y-4';
      const hasAnswer = Boolean(S.userAnswers[q.id]);

      item.innerHTML = `
        <div class="text-base font-semibold text-apple-textPrimary leading-relaxed">${U.escapeHtml(q.prompt)}</div>
        <div class="space-y-2.5" id="mc-options-${U.escapeHtml(q.id)}"></div>
        <div class="${isSubmitted && hasAnswer ? '' : 'hidden'} p-4 rounded-xl bg-blue-50/80 border border-blue-100 text-sm text-apple-textPrimary leading-relaxed">
          <strong class="text-apple-accent">คำอธิบายจากติวเตอร์:</strong> ${U.escapeHtml(q.explanation)}
        </div>
        <div class="${isSubmitted && !hasAnswer ? '' : 'hidden'} p-3 rounded-xl bg-gray-100 text-gray-600 text-sm italic">
          [ข้อนี้ไม่ได้ทำ - ไม่เปิดเฉลยคำตอบตามกฎการสอบ]
        </div>
      `;

      const optContainer = item.querySelector(`#mc-options-${q.id}`);
      q.choices.forEach(ch => {
        const optCard = document.createElement('button');
        optCard.type = 'button';
        const isSelected = S.userAnswers[q.id] === ch;
        let cardStyle = 'option-card w-full min-h-[48px] text-left p-3.5 rounded-xl bg-white hairline-border shadow-apple-sm flex items-center justify-between gap-2 text-sm';
        let badgeHtml = '';

        if (isSelected) cardStyle += ' selected';
        if (isSubmitted && isSelected) {
          const isCorrect = ch.trim() === q.answer.trim();
          cardStyle += isCorrect ? ' bg-green-50 border-green-500' : ' bg-red-50 border-red-400';
          badgeHtml = `<span class="text-xs font-bold flex-shrink-0 ${isCorrect ? 'text-green-700' : 'text-red-600'}">${isCorrect ? '✓ คำตอบถูกต้อง' : '✕ ยังไม่ถูกต้อง'}</span>`;
        }

        optCard.className = cardStyle;
        optCard.innerHTML = `<span class="font-medium text-apple-textPrimary">${U.escapeHtml(ch)}</span>${badgeHtml}`;
        optCard.onclick = () => {
          S.userAnswers[q.id] = ch;
          S.isDirty = true;
          optContainer.querySelectorAll('.option-card').forEach(c => c.classList.remove('selected'));
          optCard.classList.add('selected');
        };
        optContainer.appendChild(optCard);
      });

      list.appendChild(item);
    });

    wrapper.appendChild(list);
  }

  function renderMatchingSection(wrapper, section, isSubmitted) {
    selectedLeftMatch = null;
    const grid = document.createElement('div');
    grid.className = 'grid grid-cols-1 md:grid-cols-2 gap-6';

    const leftCol = document.createElement('div');
    leftCol.className = 'space-y-3';
    leftCol.innerHTML = '<div class="text-xs font-bold text-apple-textSecondary uppercase tracking-wider px-1">Vocabulary Terms</div>';

    section.questions.forEach(q => {
      const card = document.createElement('button');
      card.type = 'button';
      const pairedCode = S.userAnswers[q.id];
      let cardClass = 'match-card w-full min-h-[48px] text-left p-4 rounded-2xl bg-white hairline-border shadow-apple-sm flex items-center justify-between gap-2 text-sm font-semibold text-apple-textPrimary';

      if (pairedCode) cardClass += ' paired';
      if (isSubmitted && pairedCode) {
        const isCorrect = pairedCode.trim().toLowerCase() === q.answer.trim().toLowerCase();
        cardClass += isCorrect ? ' checked-correct' : ' checked-wrong';
      }

      let statusText = pairedCode
        ? `<span class="text-xs text-blue-700 font-bold">→ (${U.escapeHtml(pairedCode)})</span>`
        : `<span class="material-symbols-outlined text-base text-gray-400" aria-hidden="true">arrow_forward</span>`;

      if (isSubmitted && pairedCode) {
        const isCorrect = pairedCode.trim().toLowerCase() === q.answer.trim().toLowerCase();
        statusText = `<span class="text-xs font-bold ${isCorrect ? 'text-green-700' : 'text-red-600'}">${isCorrect ? '✓' : '✕'} (${U.escapeHtml(pairedCode)})</span>`;
      } else if (isSubmitted && !pairedCode) {
        statusText = '<span class="text-xs text-gray-500 italic">[ไม่ได้ตอบ]</span>';
      }

      card.className = cardClass;
      card.innerHTML = `<span>${U.escapeHtml(q.term)}</span>${statusText}`;
      card.onclick = () => {
        leftCol.querySelectorAll('.match-card').forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
        selectedLeftMatch = { qId: q.id };
      };
      leftCol.appendChild(card);
    });

    const rightCol = document.createElement('div');
    rightCol.className = 'space-y-3';
    rightCol.innerHTML = '<div class="text-xs font-bold text-apple-textSecondary uppercase tracking-wider px-1">English Definitions</div>';

    section.options.forEach(opt => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'match-card w-full min-h-[48px] text-left p-4 rounded-2xl bg-white hairline-border shadow-apple-sm flex items-center justify-between gap-2 text-sm font-medium text-apple-textPrimary';
      card.innerHTML = `<span>${U.escapeHtml(opt.code)}) ${U.escapeHtml(opt.label)}</span>`;
      card.onclick = () => {
        if (!selectedLeftMatch) {
          alert('กรุณาแตะเลือกคำศัพท์ฝั่งซ้ายก่อน แล้วจึงมาแตะคำนิยามฝั่งขวา');
          return;
        }
        S.userAnswers[selectedLeftMatch.qId] = opt.code;
        S.isDirty = true;
        renderCurrentSection();
      };
      rightCol.appendChild(card);
    });

    grid.appendChild(leftCol);
    grid.appendChild(rightCol);
    wrapper.appendChild(grid);

    if (isSubmitted) {
      const expBox = document.createElement('div');
      expBox.className = 'p-5 rounded-2xl bg-blue-50/70 border border-blue-200 text-sm text-gray-800 space-y-2 mt-4';
      let expHtml = '<div class="font-bold text-blue-800">💡 เฉลยและคำอธิบายความหมายภาษาไทย (เฉพาะข้อที่ทำ):</div><div class="space-y-1.5 leading-relaxed">';
      let hasAnyAttempt = false;

      section.questions.forEach(q => {
        if (S.userAnswers[q.id]) {
          hasAnyAttempt = true;
          const isCorrect = S.userAnswers[q.id].trim().toLowerCase() === q.answer.trim().toLowerCase();
          expHtml += `<div>• <strong class="${isCorrect ? 'text-green-700' : 'text-red-700'}">${U.escapeHtml(q.term)}</strong>: ${U.escapeHtml(q.explanation)}</div>`;
        }
      });

      if (!hasAnyAttempt) {
        expHtml += '<div class="text-gray-600 italic">ไม่มีข้อที่ทำในส่วนนี้ จึงไม่แสดงเฉลย</div>';
      }
      expBox.innerHTML = expHtml + '</div>';
      wrapper.appendChild(expBox);
    }
  }

  function renderGrammarSection(wrapper, section, isSubmitted) {
    const list = document.createElement('div');
    list.className = 'space-y-5';

    section.questions.forEach(q => {
      const item = document.createElement('div');
      item.className = 'p-5 rounded-2xl bg-gray-50/80 hairline-border space-y-3';
      const savedVal = S.userAnswers[q.id] || '';
      let statusBadge = '';
      let inputClass = 'min-h-[44px] px-3.5 py-2 rounded-xl border border-gray-300 text-sm font-semibold text-apple-accent bg-white outline-none focus:ring-2 focus:ring-apple-accent min-w-[220px] flex-1 sm:flex-initial';

      if (isSubmitted) {
        if (savedVal.trim() !== '') {
          const isCorrect = q.acceptableAnswers.some(a => a.trim().toLowerCase() === savedVal.trim().toLowerCase());
          statusBadge = isCorrect
            ? '<span class="text-green-700 font-bold text-sm">✓ คำตอบถูกต้อง</span>'
            : '<span class="text-red-600 font-bold text-sm">✕ คำตอบยังไม่ถูกต้อง</span>';
          inputClass += isCorrect ? ' border-green-500 bg-green-50/50' : ' border-red-400 bg-red-50/50';
        } else {
          statusBadge = '<span class="text-gray-500 italic text-sm">[ข้อนี้ไม่ได้ทำ - ไม่เปิดเฉลย]</span>';
        }
      }

      item.innerHTML = `
        <div class="text-base font-medium text-apple-textPrimary leading-relaxed">${U.escapeHtml(q.prompt)}</div>
        <div class="flex flex-wrap items-center gap-3 pt-1">
          <input type="text" id="input-${U.escapeHtml(q.id)}" value="${U.escapeHtml(savedVal)}" placeholder="พิมพ์คำตอบภาษาอังกฤษ..." aria-label="${U.escapeHtml(q.prompt)}" class="${inputClass}">
          ${statusBadge}
        </div>
        <div class="${isSubmitted && savedVal.trim() !== '' ? '' : 'hidden'} p-4 rounded-xl bg-blue-50/80 border border-blue-100 text-sm text-apple-textPrimary leading-relaxed">
          ${U.escapeHtml(q.explanation)}
        </div>
      `;

      const inputEl = item.querySelector(`#input-${q.id}`);
      if (inputEl) {
        inputEl.oninput = (e) => {
          S.userAnswers[q.id] = e.target.value;
          S.isDirty = true;
        };
      }
      list.appendChild(item);
    });

    wrapper.appendChild(list);
  }

  async function submitCurrentPart() {
    if (isSubmittingPart) return;
    const unitsData = getUnitsData();
    if (!unitsData || !unitsData[S.activeUnitId]) return;
    const unit = unitsData[S.activeUnitId];
    const section = unit.sections[S.activeSectionIdx];
    const questions = section.questions;
    const attempted = questions.filter(q => S.userAnswers[q.id] && String(S.userAnswers[q.id]).trim() !== '');

    if (attempted.length === 0) {
      alert('⚠️ คุณยังไม่ได้ทำข้อสอบในส่วนนี้เลยแม้แต่ข้อเดียว กรุณาลองทำอย่างน้อย 1 ข้อก่อนตรวจคำตอบครับ');
      return;
    }

    if (attempted.length < questions.length) {
      const msg = `คุณยังทำข้อสอบไม่ครบทุกข้อ (ทำไป ${attempted.length} จาก ${questions.length} ข้อ)\n\nต้องการจบการทำแบบฝึกหัดในส่วนนี้และตรวจคำตอบเลยหรือไม่?\n\n• ระบบจะสรุปคะแนนเฉพาะ ${attempted.length} ข้อที่คุณได้ทำไปเท่านั้น\n• ส่วนข้อที่ไม่ได้ทำจะไม่เปิดเฉลย เพื่อรักษาความโปร่งใสของผลการประเมิน`;
      if (!confirm(msg)) return;
    }

    isSubmittingPart = true;
    const btnCheck = document.getElementById('btn-check-part');
    if (btnCheck) btnCheck.disabled = true;

    try {
      let partScore = 0;
      attempted.forEach(q => {
        const userVal = String(S.userAnswers[q.id]).trim().toLowerCase();
        if (section.type === 'multiple_choice' && S.userAnswers[q.id].trim() === q.answer.trim()) partScore++;
        else if (section.type === 'matching' && userVal === q.answer.trim().toLowerCase()) partScore++;
        else if (section.type === 'fill_in' && q.acceptableAnswers.some(a => a.trim().toLowerCase() === userVal)) partScore++;
      });

      const secKey = `${S.activeUnitId}_${S.activeSectionIdx}`;
      S.submittedSections[secKey] = true;
      S.sectionScores[secKey] = partScore;
      S.isDirty = false;

      const allPartsSubmitted = [0, 1, 2].every(idx => S.submittedSections[`${S.activeUnitId}_${idx}`]);
      if (allPartsSubmitted) {
        const pScores = [0, 1, 2].map(idx => Number(S.sectionScores[`${S.activeUnitId}_${idx}`] || 0));
        const pMaxes = unit.sections.map(sec => sec.questions.length);
        const totalUnitScore = pScores.reduce((a, b) => a + b, 0);
        const maxUnitScore = pMaxes.reduce((a, b) => a + b, 0);

        if (S.currentStudent && S.currentStudent.isLoggedIn && S.currentStudent.email) {
          const emailKey = S.currentStudent.email.trim().toLowerCase();
          const savedProgress = U.safeJsonParse(localStorage.getItem(C.STORAGE_KEYS.PROGRESS_PREFIX + emailKey), {});
          savedProgress[S.activeUnitId] = {
            completed: true,
            score: totalUnitScore,
            max: maxUnitScore,
            partScores: pScores,
            timestamp: new Date().toISOString()
          };
          localStorage.setItem(C.STORAGE_KEYS.PROGRESS_PREFIX + emailKey, JSON.stringify(savedProgress));
          await global.M4Api.syncScoreToGoogleSheet(S.activeUnitId, pScores, totalUnitScore, maxUnitScore);
        }

        if (global.M4Cert) {
          global.M4Cert.updateCertificateStatus();
          global.M4Cert.drawCertificateCanvas();
        }
        initCurriculumGrid();
        renderCurrentSection();
        openUnitSummaryModal(S.activeUnitId, totalUnitScore, maxUnitScore, pScores, pMaxes);
        return;
      }

      renderCurrentSection();
      const remaining = 3 - [0, 1, 2].filter(idx => S.submittedSections[`${S.activeUnitId}_${idx}`]).length;
      alert(`🎉 ตรวจคำตอบของ Part ${S.activeSectionIdx + 1} เรียบร้อยแล้ว!\n\nคะแนนของคุณ: ${partScore} / ${attempted.length} ข้อที่ทำ\nทำต่ออีก ${remaining} ส่วนเพื่อให้ครบทั้ง 3 ส่วนและสรุปคะแนนรวมของบทครับ`);
    } finally {
      isSubmittingPart = false;
      if (btnCheck) btnCheck.disabled = false;
    }
  }

  function openUnitSummaryModal(unitId, totalScore, maxScore, partScores, partMaxes) {
    const modal = document.getElementById('unitSummaryModal');
    if (!modal) return;
    const unitsData = getUnitsData() || {};
    const unit = unitsData[unitId] || { name: unitId.toUpperCase(), sections: [] };
    const maxTotal = maxScore || unit.sections.reduce((a, s) => a + s.questions.length, 0) || 12;
    const pctScore = Math.round((totalScore / maxTotal) * 100);

    const setEl = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
    setEl('summary-unit-title', unit.name);
    setEl('summary-student-info', S.currentStudent.isLoggedIn
      ? `${S.currentStudent.name} • ${S.currentStudent.school} • ${S.currentStudent.grade}`
      : 'บัญชีผู้เยี่ยมชม (เข้าสู่ระบบเพื่อบันทึกเกียรติบัตรถาวร)');
    setEl('summary-total-score', String(totalScore));
    setEl('summary-max-score', ` / ${maxTotal}`);

    let gradeText = `Needs Revision (${pctScore}%)`;
    if (pctScore >= 90) gradeText = `Grade A+ (${pctScore}%) • ดีเยี่ยมยอด`;
    else if (pctScore >= 75) gradeText = `Grade A (${pctScore}%) • ดีเยี่ยม`;
    else if (pctScore >= 60) gradeText = `Grade B (${pctScore}%) • ดี`;
    else if (pctScore >= 50) gradeText = `Grade C (${pctScore}%) • ผ่านเกณฑ์`;
    setEl('summary-grade-badge', gradeText);

    const partsBox = document.getElementById('summary-parts-breakdown');
    if (partsBox) {
      partsBox.innerHTML = '';
      const labels = ['Part 1: Video', 'Part 2: Vocabulary', 'Part 3: Grammar'];
      const descs = ['ความเข้าใจวิดีโอ', 'คำศัพท์และการจับคู่', 'การประยุกต์ไวยากรณ์'];
      for (let i = 0; i < 3; i++) {
        const sc = Number(partScores[i] || 0);
        const mx = Number((partMaxes && partMaxes[i]) || (unit.sections[i] ? unit.sections[i].questions.length : 4));
        const div = document.createElement('div');
        div.className = 'p-3 rounded-2xl bg-gray-50 hairline-border text-center space-y-1';
        div.innerHTML = `
          <div class="text-xs font-bold text-apple-textSecondary">${labels[i]}</div>
          <div class="text-lg font-mono font-extrabold tabular-nums ${sc >= Math.ceil(mx * 0.7) ? 'text-green-700' : 'text-apple-accent'}">
            ${sc} <span class="text-xs text-gray-500 font-normal">/ ${mx}</span>
          </div>
          <div class="text-xs text-gray-500">${descs[i]}</div>
        `;
        partsBox.appendChild(div);
      }
    }

    const completedCount = global.M4Auth.getCompletedUnitsCount();
    const certPct = Math.round((completedCount / 4) * 100);
    setEl('summary-cert-pct-badge', `ปลดล็อก ${certPct}%`);
    const bar = document.getElementById('summary-cert-progress-bar');
    if (bar) bar.style.width = `${certPct}%`;
    setEl('summary-cert-tip', completedCount >= 4
      ? '🎉 คุณทำแบบฝึกหัดครบทั้ง 4 บทเรียน 100% แล้ว! ชื่อเต็มและตราประทับทองคำได้รับการปลดล็อกอย่างสมบูรณ์'
      : `ทำสำเร็จแล้ว ${completedCount} จาก 4 บทเรียน • ชื่อ-นามสกุลของคุณได้รับการเปิดเผยแล้ว ${certPct}% บนใบประกาศนียบัตร`);

    modal.classList.remove('hidden');
  }

  function closeUnitSummaryModal() {
    const modal = document.getElementById('unitSummaryModal');
    if (modal) modal.classList.add('hidden');
  }

  function scrollToInquiryBox() {
    closeUnitSummaryModal();
    global.M4Auth.showView('exercise');
    const box = document.getElementById('student-inquiry-box');
    if (box) {
      box.scrollIntoView({ behavior: 'smooth' });
      setTimeout(() => {
        const txt = document.getElementById('inquiry-message-input');
        if (txt) txt.focus();
      }, 300);
    }
  }

  global.M4Exercise = { initCurriculumGrid, startUnit, switchSection, navigateSection, renderCurrentSection, submitCurrentPart, openUnitSummaryModal, closeUnitSummaryModal, scrollToInquiryBox };
  Object.assign(global, { startUnit, switchSection, navigateSection, submitCurrentPart, closeUnitSummaryModal, scrollToInquiryBox });
})(window);
