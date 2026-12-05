(function (root) {
  'use strict';
  const MODES = ['ordered', 'random', 'range'];
  function pool(config, count) {
    if (!MODES.includes(config.mode)) throw new Error('Chế độ không hợp lệ.');
    const start = config.mode === 'range' ? Number(config.start) : 1;
    const end = config.mode === 'range' ? Number(config.end) : count;
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end > count || start > end) {
      throw new Error(`Nhập miền từ 1 đến ${count}, câu bắt đầu không lớn hơn câu kết thúc.`);
    }
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  }
  function key(config) {
    const base = config.mode === 'range' ? `range:${Number(config.start)}-${Number(config.end)}` : config.mode;
    return config.shuffleAnswers === true ? `${base}:shuffled` : base;
  }
  function shuffle(values, random) {
    for (let i = values.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [values[i], values[j]] = [values[j], values[i]];
    }
    return values;
  }
  function optionOrder(session, id) {
    return session.config.shuffleAnswers === true ? session.optionOrders[id] : [0, 1, 2, 3];
  }
  function optionText(session, question, originalIndex) {
    const text = question.options[originalIndex];
    // The other three choices may no longer appear above this aggregate option.
    return session.config.shuffleAnswers === true
      ? text.replace(/^(Cả (?:3|ba) đáp án) trên([.!?]?)$/u, '$1 còn lại$2')
      : text;
  }
  function answerAtPosition(session, position) {
    if (!Number.isInteger(position) || position < 0 || position > 3) return false;
    return answer(session, optionOrder(session, session.order[session.cursor])[position]);
  }
  function createSession(config, count, lastId = null, random = Math.random) {
    const order = pool(config, count);
    if (config.mode !== 'ordered') {
      shuffle(order, random);
      if (order.length > 1 && order[0] === lastId) [order[0], order[1]] = [order[1], order[0]];
    }
    const session = { config: { mode: config.mode, start: Math.min(...order), end: Math.max(...order), shuffleAnswers: config.shuffleAnswers === true }, order, answers: {}, cursor: 0 };
    if (session.config.shuffleAnswers) {
      session.optionOrders = Object.fromEntries(order.map(id => [id, shuffle([0, 1, 2, 3], random)]));
    }
    return session;
  }
  function stats(session, bank) {
    let correct = 0;
    let answered = 0;
    for (const id of session.order) {
      if (Object.hasOwn(session.answers, id)) {
        answered++;
        if (session.answers[id] === bank[id - 1].answer) correct++;
      }
    }
    return { correct, answered, wrong: answered - correct, total: session.order.length };
  }
  function answer(session, choice) {
    const id = session.order[session.cursor];
    if (!Number.isInteger(choice) || choice < 0 || choice > 3 || Object.hasOwn(session.answers, id)) return false;
    session.answers[id] = choice;
    return true;
  }
  function validSession(session, count) {
    try {
      if (!session || typeof session !== 'object' || !session.config) return false;
      if (session.config.shuffleAnswers !== undefined && typeof session.config.shuffleAnswers !== 'boolean') return false;
      const expected = pool(session.config, count);
      if (!Array.isArray(session.order) || session.order.length !== expected.length || new Set(session.order).size !== expected.length) return false;
      const allowed = new Set(expected);
      if (!session.order.every(id => allowed.has(id))) return false;
      if (session.config.shuffleAnswers) {
        if (!session.optionOrders || typeof session.optionOrders !== 'object' || Array.isArray(session.optionOrders)) return false;
        if (Object.keys(session.optionOrders).length !== expected.length) return false;
        if (!session.order.every(id => {
          const indices = session.optionOrders[id];
          return Array.isArray(indices) && indices.length === 4 && new Set(indices).size === 4 && indices.every(i => Number.isInteger(i) && i >= 0 && i <= 3);
        })) return false;
      }
      if (session.config.mode === 'ordered' && !session.order.every((id, i) => id === i + 1)) return false;
      if (!Number.isInteger(session.cursor) || session.cursor < 0 || session.cursor >= expected.length) return false;
      if (!session.answers || Array.isArray(session.answers) || typeof session.answers !== 'object') return false;
      if (!Object.entries(session.answers).every(([id, value]) => allowed.has(Number(id)) && String(Number(id)) === id && Number.isInteger(value) && value >= 0 && value <= 3)) return false;
      // Answers form a prefix, so restoring cannot silently skip questions.
      let unanswered = false;
      let firstUnanswered = expected.length;
      for (let i = 0; i < session.order.length; i++) {
        if (!Object.hasOwn(session.answers, session.order[i])) {
          unanswered = true;
          firstUnanswered = Math.min(firstUnanswered, i);
        } else if (unanswered) return false;
      }
      return session.cursor <= firstUnanswered;
    } catch { return false; }
  }
  const api = { pool, key, createSession, optionOrder, optionText, answerAtPosition, stats, answer, validSession };
  root.QuizCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
