/* Static application: no account, build step, or server API required. */
(() => {
  'use strict';
  const bank = globalThis.QUESTION_BANK;
  const core = globalThis.QuizCore;
  const main = document.querySelector('#main');
  const dialog = document.querySelector('#restart-dialog');
  const encouragement = document.querySelector('#encouragement');
  const STORAGE_KEY = 'ca-mau-quiz:v1';
  const letters = 'ABCD';
  const names = { ordered: 'Ôn theo thứ tự', random: 'Ôn ngẫu nhiên', range: 'Ôn theo miền' };
  let state = { version: 1, settings: { mode: 'ordered', start: 1, end: 40, shuffleAnswers: false }, sessions: {}, active: null, view: 'home' };
  let reviewFilter = 'wrong';
  let pendingRestart = null;
  let encouragementTimer = null;
  const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const hasAnswer = (session, id) => Object.hasOwn(session.answers, id);
  const current = () => state.sessions[state.active];
  const stats = session => core.stats(session, bank);

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved.version !== 1 || !saved.sessions || typeof saved.sessions !== 'object') return;
      if (saved.settings && ['ordered', 'random', 'range'].includes(saved.settings.mode)) {
        try {
          core.pool({ mode: 'range', start: saved.settings.start, end: saved.settings.end }, bank.length);
          state.settings = { ...saved.settings, shuffleAnswers: saved.settings.shuffleAnswers === true };
        } catch { /* Retain default settings. */ }
      }
      for (const [key, session] of Object.entries(saved.sessions)) {
        if (core.validSession(session, bank.length) && core.key(session.config) === key) state.sessions[key] = session;
      }
      if (Object.hasOwn(state.sessions, saved.active)) {
        state.active = saved.active;
        if (saved.view === 'quiz' || saved.view === 'results') state.view = saved.view;
        if (state.view === 'results' && stats(current()).answered !== current().order.length) state.view = 'quiz';
      }
    } catch (error) {
      if (error.name !== 'SyntaxError') storageUnavailable();
    }
  }
  function storageUnavailable() {
    document.querySelector('#storage-warning').hidden = false;
    document.querySelector('#save-status').textContent = 'Tiến độ chỉ giữ trong lần mở trang này';
  }
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch { storageUnavailable(); }
  }
  function configFromForm() {
    const mode = main.querySelector('input[name="mode"]:checked').value;
    return { mode, start: Number(main.querySelector('#range-start').value), end: Number(main.querySelector('#range-end').value), shuffleAnswers: main.querySelector('#shuffle-answers').checked };
  }
  function label(session) {
    const base = session.config.mode === 'range' ? `Câu ${session.config.start}–${session.config.end} · Ngẫu nhiên` : `Câu 1–${bank.length} · ${session.config.mode === 'ordered' ? 'Theo thứ tự' : 'Ngẫu nhiên'}`;
    return base + (session.config.shuffleAnswers ? ' · Xáo trộn đáp án' : '');
  }
  function progress(percent) {
    return `<div class="progress-track" aria-hidden="true"><div class="progress-fill" style="width:${percent}%"></div></div>`;
  }
  function home() {
    const setting = state.settings;
    main.innerHTML = `
      <div class="home-layout">
        <section class="panel"><div class="section-heading"><h1>Chọn chế độ ôn tập</h1></div>
          <form id="mode-form" novalidate>
            <div class="mode-list" role="radiogroup" aria-label="Chế độ ôn tập">
              ${[
                ['ordered', '≡', 'Theo thứ tự', 'Đi lần lượt từ câu 1 đến câu 300.'],
                ['random', '⤨', 'Ngẫu nhiên', 'Xáo trộn 300 câu, hết một lượt mới lặp.'],
                ['range', '▦', 'Chọn miền câu hỏi', 'Tập trung ôn một khoảng câu bạn chọn.'],
              ].map(([value, icon, title, description]) => `<label class="mode-card"><span class="mode-icon" aria-hidden="true">${icon}</span><span class="mode-copy"><strong>${title}</strong><span class="mode-description">${description}</span></span><input type="radio" name="mode" value="${value}" ${setting.mode === value ? 'checked' : ''}></label>`).join('')}
            </div>
            <div class="range-fields" id="range-fields" ${setting.mode !== 'range' ? 'hidden' : ''}>
              <div class="range-inputs"><label for="range-start">Từ câu<input type="number" id="range-start" min="1" max="300" step="1" required inputmode="numeric" value="${setting.start}"></label><label for="range-end">Đến câu<input type="number" id="range-end" min="1" max="300" step="1" required inputmode="numeric" value="${setting.end}"></label></div>
              <p class="range-hint">Bao gồm cả hai đầu. Câu hỏi trong miền được xáo trộn và không lặp trong một lượt.</p>
            </div>
            <label class="shuffle-setting" for="shuffle-answers"><span><strong>Xáo trộn</strong><small id="shuffle-description">Đổi vị trí đáp án A/B/C/D cho mọi chế độ.</small></span><span class="switch-control"><input type="checkbox" role="switch" id="shuffle-answers" aria-label="Xáo trộn" aria-describedby="shuffle-description" ${setting.shuffleAnswers ? 'checked' : ''}><span class="switch-track" aria-hidden="true"></span></span></label>
            <p id="range-error" class="field-error" role="alert" hidden></p>
            <div id="resume-summary"></div>
            <div class="start-row"><p>Chọn đáp án để biết đúng/sai ngay.<br>Tiến độ được tự động lưu.</p><button type="submit" class="button primary" id="start-button">Bắt đầu ôn tập</button></div>
          </form>
        </section>
        <aside class="aside-stack"><section class="panel topic-panel"><h2>Nội dung ôn tập</h2><div class="topic-row"><span>1–170</span><p>Lịch sử Đảng bộ và nhân vật lịch sử</p></div><div class="topic-row"><span>171–242</span><p>Di tích, văn hóa, vùng đất và con người</p></div><div class="topic-row"><span>243–300</span><p>Thành tựu, địa giới hành chính và Đại hội Đảng bộ</p></div><p class="topic-note">Câu hỏi được đánh số liên tục 1–300 theo thứ tự trong tài liệu.</p></section>
          <section class="panel source-note"><h3>Học theo tài liệu gốc</h3><p>Giữ nguyên nội dung câu hỏi và đáp án. Mỗi câu có nhóm, số câu gốc và số trang để đối chiếu với tài liệu của bạn.</p></section>
        </aside>
      </div>`;
    const form = main.querySelector('#mode-form');
    form.addEventListener('change', () => {
      const config = configFromForm();
      main.querySelector('#range-fields').hidden = config.mode !== 'range';
      rememberSettings(config);
      updateResume();
    });
    form.addEventListener('input', () => { updateResume(); });
    form.addEventListener('submit', event => {
      event.preventDefault();
      const config = configFromForm();
      try { core.pool(config, bank.length); }
      catch (error) {
        const element = main.querySelector('#range-error');
        element.textContent = error.message;
        element.hidden = false;
        return;
      }
      rememberSettings(config);
      const key = core.key(config);
      if (!Object.hasOwn(state.sessions, key)) state.sessions[key] = core.createSession(config, bank.length);
      state.active = key;
      const session = current();
      state.view = stats(session).answered === session.order.length ? 'results' : 'quiz';
      reviewFilter = 'wrong';
      save();
      render(true);
    });
    updateResume();
  }
  function rememberSettings(config) {
    const setting = { ...state.settings, mode: config.mode, shuffleAnswers: config.shuffleAnswers };
    try {
      core.pool({ ...config, mode: 'range' }, bank.length);
      setting.start = config.start;
      setting.end = config.end;
    } catch { /* Invalid typing must not replace the saved range. */ }
    state.settings = setting;
    save();
  }
  function updateResume() {
    const config = configFromForm();
    const button = main.querySelector('#start-button');
    const summary = main.querySelector('#resume-summary');
    const error = main.querySelector('#range-error');
    summary.innerHTML = '';
    error.hidden = true;
    button.textContent = 'Bắt đầu ôn tập';
    try { core.pool(config, bank.length); } catch { return; }
    const session = state.sessions[core.key(config)];
    if (!session) return;
    const s = stats(session);
    button.textContent = s.answered === s.total ? 'Xem kết quả' : 'Tiếp tục ôn tập';
    summary.innerHTML = `<div class="resume"><div class="resume-top"><strong>${s.answered === s.total ? 'Đã hoàn thành lượt ôn' : 'Tiếp tục từ lần trước'}</strong><span>Đúng ${s.correct}/${s.total}</span></div>${progress(s.answered / s.total * 100)}<p class="range-hint">Đã trả lời ${s.answered}/${s.total} câu. Bạn có thể làm lại sau khi vào lượt ôn.</p></div>`;
  }
  function top(session) {
    return `<div class="workspace-top"><button class="button quiet" id="go-home">Đổi chế độ</button><div class="workspace-label">${names[session.config.mode]}<small>${label(session)}</small></div></div>`;
  }
  function sourceRef(q) {
    return `Nhóm ${q.group} · Câu ${q.sourceNumber} trong PDF · Trang ${q.sourcePage}`;
  }
  function quiz(focus) {
    const session = current();
    const s = stats(session);
    const q = bank[session.order[session.cursor] - 1];
    const answered = hasAnswer(session, q.id);
    const choice = session.answers[q.id];
    main.innerHTML = `${top(session)}<div class="mobile-progress" aria-label="Điểm và tiến độ"><strong>Đúng ${s.correct}/${s.total}</strong><span>Đã làm ${s.answered}/${s.total}</span></div><div class="workspace-layout"><section class="panel question-card" aria-labelledby="question-title">
      <div class="question-meta"><span class="tag">Câu ${q.id}</span><span>Vị trí ${session.cursor + 1} / ${s.total}</span></div>
      <h1 class="question-title" id="question-title" tabindex="-1">${escape(q.text)}</h1>
      <div class="options" role="group" aria-label="Chọn đáp án">${core.optionOrder(session, q.id).map((i, position) => {
        const correct = answered && i === q.answer;
        const wrong = answered && choice === i && i !== q.answer;
        return `<button class="option ${correct ? 'correct' : ''} ${wrong ? 'wrong' : ''}" data-answer="${position}" ${answered ? 'disabled' : ''}><span class="option-letter">${letters[position]}</span><span>${escape(core.optionText(session, q, i))}</span>${correct ? '<span class="option-label">Đáp án đúng</span>' : wrong ? '<span class="option-label">Bạn đã chọn</span>' : ''}</button>`;
      }).join('')}</div>
      <div id="feedback" role="status" aria-live="polite" aria-atomic="true">${answered ? feedback(q, choice) : ''}</div>
      <p class="source-ref">${sourceRef(q)}</p>
      <div class="question-actions"><button class="button secondary" id="previous" ${session.cursor === 0 ? 'disabled' : ''}>Câu trước</button><button class="button primary" id="next" ${!answered ? 'disabled' : ''}>${session.cursor === s.total - 1 ? 'Xem kết quả' : 'Câu tiếp theo'}</button></div>
      <p class="keyboard-note">Phím tắt: 1–4 chọn đáp án · Enter sang câu tiếp theo</p>
    </section><aside class="panel stat-panel" aria-label="Tiến độ ôn tập"><h2>Lượt ôn của bạn</h2><div class="big-score" aria-label="Đúng ${s.correct} trên ${s.total} câu">${s.correct}<span> / ${s.total}</span></div><p class="score-caption">câu trả lời đúng</p>${progress(s.answered / s.total * 100)}<div class="stat-line"><span>Đã trả lời</span><strong>${s.answered}/${s.total}</strong></div><div class="stat-line"><span>Trả lời sai</span><strong>${s.wrong} câu</strong></div><div class="stat-line"><span>Độ chính xác</span><strong>${s.answered ? Math.round(s.correct / s.answered * 100) : 0}%</strong></div>
      <div class="legend"><span><i class="correct-dot"></i>Đúng</span><span><i class="wrong-dot"></i>Sai</span><span><i></i>Chưa làm</span></div><div class="question-map" aria-label="Danh sách câu trong lượt ôn">${session.order.map((id, i) => {
        const done = hasAnswer(session, id);
        const result = done ? (session.answers[id] === bank[id - 1].answer ? 'correct' : 'wrong') : '';
        return `<button class="map-cell ${result} ${i === session.cursor ? 'current' : ''}" data-position="${i}" ${!done && i !== s.answered ? 'disabled' : ''} ${i === session.cursor ? 'aria-current="step"' : ''} aria-label="Câu ${id}, ${done ? result === 'correct' ? 'đúng' : 'sai' : 'chưa làm'}">${id}</button>`;
      }).join('')}</div><button class="button quiet restart-button" id="restart">Làm lại lượt ôn</button></aside></div>`;
    main.querySelector('#go-home').onclick = goHome;
    main.querySelector('#restart').onclick = askRestart;
    main.querySelector('#previous').onclick = () => move(session.cursor - 1);
    main.querySelector('#next').onclick = next;
    main.querySelectorAll('[data-position]').forEach(button => { button.onclick = () => move(Number(button.dataset.position)); });
    main.querySelectorAll('[data-answer]').forEach(button => { button.onclick = () => choose(Number(button.dataset.answer)); });
    if (focus) focusTop('#question-title');
  }
  function feedback(q, choice) {
    const correct = choice === q.answer;
    return `<div class="answer-feedback ${correct ? '' : 'incorrect'}"><strong>${correct ? 'Chính xác!' : `Chưa đúng. Bạn đã chọn ${optionLetter(q, choice)}.`}</strong><p>Đáp án đúng: <b>${optionLetter(q, q.answer)}.</b> ${escape(core.optionText(current(), q, q.answer))}</p></div>`;
  }
  function optionLetter(q, originalIndex) {
    return letters[core.optionOrder(current(), q.id).indexOf(originalIndex)];
  }
  function choose(choice) {
    const session = current();
    const question = bank[session.order[session.cursor] - 1];
    if (!core.answerAtPosition(session, choice)) return;
    const incorrect = session.answers[question.id] !== question.answer;
    save();
    quiz(false);
    if (incorrect) showEncouragement();
    main.querySelector('#next').focus({ preventScroll: true });
  }
  function showEncouragement() {
    hideEncouragement();
    // Flush the hidden state so a new wrong answer restarts the entrance animation.
    void encouragement.offsetWidth;
    encouragement.hidden = false;
    encouragementTimer = setTimeout(hideEncouragement, 3000);
  }
  function hideEncouragement() {
    clearTimeout(encouragementTimer);
    encouragementTimer = null;
    encouragement.hidden = true;
  }
  function move(position) {
    const session = current();
    if (position < 0 || position >= session.order.length || position > stats(session).answered) return;
    session.cursor = position;
    save();
    quiz(true);
  }
  function next() {
    const session = current();
    if (!hasAnswer(session, session.order[session.cursor])) return;
    if (session.cursor < session.order.length - 1) move(session.cursor + 1);
    else {
      state.view = 'results';
      reviewFilter = 'wrong';
      save();
      render(true);
    }
  }
  function results(focus) {
    const session = current();
    const s = stats(session);
    const accuracy = Math.round(s.correct / s.total * 100);
    const filtered = session.order.filter(id => reviewFilter === 'all' || session.answers[id] !== bank[id - 1].answer);
    main.innerHTML = `${top(session)}<section class="panel result-hero"><div class="result-icon" aria-hidden="true">✓</div><span class="eyebrow">HOÀN THÀNH LƯỢT ÔN</span><h1 class="result-title" id="result-title" tabindex="-1">${s.wrong ? 'Thêm một bước tiến bộ.' : 'Bạn đã làm đúng tất cả!'}</h1><p>${s.wrong ? 'Xem lại những câu chưa đúng để nhớ chắc hơn ở lượt tiếp theo.' : 'Hãy ôn thêm một lượt để củng cố kiến thức của mình.'}</p><div class="result-stats"><div class="result-stat"><strong>${s.correct}/${s.total}</strong><span>Câu đúng</span></div><div class="result-stat wrong"><strong>${s.wrong}</strong><span>Câu sai</span></div><div class="result-stat"><strong>${accuracy}%</strong><span>Độ chính xác</span></div></div><div class="result-buttons"><button class="button primary" id="new-round">Ôn lượt mới</button><button class="button secondary" id="result-home">Chọn chế độ khác</button></div>${s.total === 1 ? '<p class="range-hint">Miền chỉ có 1 câu nên lượt mới sẽ lặp lại câu đó.</p>' : ''}</section>
      <section aria-label="Xem lại đáp án"><div class="review-header"><h2>Xem lại bài làm</h2><div class="review-filters" role="group" aria-label="Lọc câu hỏi"><button data-filter="wrong" aria-pressed="${reviewFilter === 'wrong'}">Câu sai (${s.wrong})</button><button data-filter="all" aria-pressed="${reviewFilter === 'all'}">Tất cả (${s.total})</button></div></div><div>${filtered.length ? filtered.map(id => {
        const q = bank[id - 1];
        const choice = session.answers[id];
        const wrong = choice !== q.answer;
        return `<details class="review-item ${wrong ? 'is-wrong' : ''}"><summary><span>CÂU ${q.id} · ${wrong ? 'CHƯA ĐÚNG' : 'CHÍNH XÁC'}</span>${escape(q.text)}</summary>${wrong ? `<p class="review-choice">Bạn chọn: <b>${optionLetter(q, choice)}.</b> ${escape(core.optionText(session, q, choice))}</p>` : ''}<p class="review-answer">Đáp án đúng: <b>${optionLetter(q, q.answer)}.</b> ${escape(core.optionText(session, q, q.answer))}</p><p class="source-ref">${sourceRef(q)}</p></details>`;
      }).join('') : '<div class="empty-review">Không có câu sai trong lượt ôn này. Rất tốt!</div>'}</div></section>`;
    main.querySelector('#go-home').onclick = goHome;
    main.querySelector('#result-home').onclick = goHome;
    main.querySelector('#new-round').onclick = () => restart();
    main.querySelectorAll('[data-filter]').forEach(button => { button.onclick = () => {
      reviewFilter = button.dataset.filter;
      results(false);
      main.querySelector(`[data-filter="${reviewFilter}"]`).focus({ preventScroll: true });
    }; });
    if (focus) focusTop('#result-title');
  }
  function askRestart() {
    pendingRestart = state.active;
    dialog.showModal();
  }
  dialog.addEventListener('close', () => {
    if (dialog.returnValue === 'restart' && state.active === pendingRestart) restart();
    pendingRestart = null;
  });
  function restart() {
    hideEncouragement();
    const session = current();
    const last = session.order[session.cursor];
    state.sessions[state.active] = core.createSession(session.config, bank.length, last);
    state.view = 'quiz';
    save();
    render(true);
  }
  function focusTop(selector) {
    const element = selector === '#main' ? main : main.querySelector(selector);
    if (element) element.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  function goHome() {
    hideEncouragement();
    state.view = 'home';
    save();
    render(true);
  }
  function render(focus = false) {
    if (state.view !== 'home' && !current()) state.view = 'home';
    if (state.view === 'quiz') quiz(focus);
    else if (state.view === 'results') results(focus);
    else { home(); if (focus) focusTop('#main'); }
  }
  document.querySelector('#brand-home').addEventListener('click', event => { event.preventDefault(); goHome(); });
  document.addEventListener('keydown', event => {
    if (state.view !== 'quiz' || dialog.open || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
    if (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(event.target.tagName)) return;
    if (/^[1-4]$/.test(event.key)) { event.preventDefault(); choose(Number(event.key) - 1); }
    if (event.key === 'Enter') { event.preventDefault(); next(); }
  });
  if (!bank || bank.length !== 300 || !core) {
    main.innerHTML = '<section class="panel"><h1>Chưa tải được bộ câu hỏi</h1><p>Hãy tải lại trang và kiểm tra các tệp questions.js, quiz-core.js đã có trong cùng thư mục.</p></section>';
    return;
  }
  load();
  render();
})();
