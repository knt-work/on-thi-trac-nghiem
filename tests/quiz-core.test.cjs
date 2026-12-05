const { test } = require('node:test');
const assert = require('node:assert/strict');
const core = require('../quiz-core.js');
require('../questions.js');
const bank = globalThis.QUESTION_BANK;

test('all 300 PDF questions have continuous IDs, complete options and source references', () => {
  assert.equal(bank.length, 300);
  bank.forEach((q, i) => {
    assert.equal(q.id, i + 1);
    assert.ok(q.text.length > 10);
    assert.equal(q.options.length, 4);
    assert.ok(q.options.every(o => typeof o === 'string' && o.length > 0 && !o.includes('Đáp án đúng:')));
    assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 3);
    assert.ok(q.sourcePage >= 1 && q.sourcePage <= 80);
  });
  assert.deepEqual([1, 2, 3].map(group => bank.filter(q => q.group === group).length), [170, 72, 58]);
  assert.equal(bank[170].sourceNumber, 1);
  assert.equal(bank[242].sourceNumber, 1);
  assert.equal(bank[299].sourceNumber, 58);
});
test('ordered mode covers exactly 1–300', () => {
  const session = core.createSession({ mode: 'ordered' }, 300);
  assert.deepEqual(session.order, Array.from({ length: 300 }, (_, i) => i + 1));
  assert.ok(core.validSession(session, 300));
});
test('random and inclusive range cover every question once and avoid repeating across rounds', () => {
  for (const config of [{ mode: 'random' }, { mode: 'range', start: 40, end: 80 }]) {
    for (let run = 0; run < 50; run++) {
      const session = core.createSession(config, 300);
      assert.deepEqual([...session.order].sort((a,b) => a-b), core.pool(config, 300));
      const last = session.order.at(-1);
      const next = core.createSession(config, 300, last);
      assert.notEqual(next.order[0], last);
      assert.ok(core.validSession(next, 300));
    }
  }
  // Deterministic RNG exercises the swap when a new round would start on lastId.
  assert.notEqual(core.createSession({ mode: 'range', start: 1, end: 2 }, 300, 1, () => .99).order[0], 1);
});
test('range rejects invalid bounds and supports a one-question round', () => {
  for (const [start, end] of [[0,40],[1,301],[80,40],[1.5,10],['',10],[NaN,10]]) {
    assert.throws(() => core.createSession({ mode: 'range', start, end }, 300));
  }
  assert.deepEqual(core.createSession({ mode: 'range', start: 40, end: 40 }, 300).order, [40]);
});
test('answer is locked, score updates immediately and serialized progress restores', () => {
  const session = core.createSession({ mode: 'range', start: 1, end: 3 }, 300);
  const first = session.order[0];
  assert.ok(core.answer(session, bank[first - 1].answer));
  assert.equal(core.answer(session, (bank[first - 1].answer + 1) % 4), false);
  assert.deepEqual(core.stats(session, bank), { correct: 1, answered: 1, wrong: 0, total: 3 });
  session.cursor++;
  const second = session.order[1];
  core.answer(session, (bank[second - 1].answer + 1) % 4);
  const restored = JSON.parse(JSON.stringify(session));
  assert.ok(core.validSession(restored, 300));
  assert.deepEqual(core.stats(restored, bank), { correct: 1, answered: 2, wrong: 1, total: 3 });
});
test('restoration rejects corrupted order, cursor, answers and skipped questions', () => {
  const make = () => core.createSession({ mode: 'ordered' }, 300);
  const modifications = [s => s.order[0] = 301, s => s.order[0] = 2, s => s.cursor = -1, s => s.cursor = 2,
    s => s.answers[1] = 7, s => s.answers[999] = 0, s => s.answers[2] = 0,
    s => [s.order[0], s.order[1]] = [2,1], s => s.answers = []];
  for (const modify of modifications) { const s = make(); modify(s); assert.equal(core.validSession(s, 300), false); }
  assert.equal(core.validSession(null, 300), false);
});
test('new round clears score and session keys isolate each mode and range', () => {
  assert.equal(core.key({mode:'range',start:1,end:40}), 'range:1-40');
  assert.notEqual(core.key({mode:'range',start:1,end:40}), core.key({mode:'range',start:40,end:80}));
  const s = core.createSession({mode:'ordered'},300);
  core.answer(s,bank[0].answer);
  const reset = core.createSession(s.config,300);
  assert.equal(core.stats(reset,bank).answered,0);
  assert.equal(core.stats(s,bank).answered,1);
});

test('answer shuffling defaults off and legacy saved progress remains valid', () => {
  const session = core.createSession({mode:'ordered'},300);
  assert.equal(session.config.shuffleAnswers,false);
  assert.equal(core.key(session.config),'ordered');
  assert.deepEqual(core.optionOrder(session,1),[0,1,2,3]);
  assert.equal(session.optionOrders,undefined);
  delete session.config.shuffleAnswers; // Session created before the switch existed.
  core.answer(session,bank[0].answer);
  assert.ok(core.validSession(session,300));
  assert.equal(core.stats(session,bank).correct,1);
});

test('displayed choices map to correct content in all modes for every question', () => {
  const before = JSON.stringify(bank);
  for (const mode of ['ordered','random','range']) {
    const config={mode,start:1,end:300,shuffleAnswers:true};
    const session=core.createSession(config,300,null,()=>0);
    assert.ok(core.key(config).endsWith(':shuffled'));
    assert.notEqual(core.key(config),core.key({...config,shuffleAnswers:false}));
    for(let cursor=0;cursor<session.order.length;cursor++) {
      session.cursor=cursor;
      const id=session.order[cursor];
      const order=core.optionOrder(session,id);
      assert.deepEqual([...order].sort(),[0,1,2,3]);
      assert.notDeepEqual(order,[0,1,2,3]);
      const correctPosition=order.indexOf(bank[id-1].answer);
      assert.ok(core.answerAtPosition(session,correctPosition));
      assert.equal(session.answers[id],bank[id-1].answer);
      assert.equal(core.answerAtPosition(session,(correctPosition+1)%4),false);
    }
    assert.deepEqual(core.stats(session,bank),{correct:300,answered:300,wrong:0,total:300});
    assert.ok(core.validSession(session,300));
  }
  assert.equal(JSON.stringify(bank),before);
});

test('shuffled wrong answer, positions and score survive serialization and restart', () => {
  const session=core.createSession({mode:'range',start:1,end:2,shuffleAnswers:true},300,null,()=>0);
  const id=session.order[0];
  const order=[...core.optionOrder(session,id)];
  const correctPosition=order.indexOf(bank[id-1].answer);
  assert.ok(core.answerAtPosition(session,(correctPosition+1)%4));
  const restored=JSON.parse(JSON.stringify(session));
  assert.ok(core.validSession(restored,300));
  assert.deepEqual(core.optionOrder(restored,id),order);
  assert.deepEqual(core.stats(restored,bank),{correct:0,answered:1,wrong:1,total:2});
  for(const invalid of [-1,4,1.5,NaN]) assert.equal(core.answerAtPosition(restored,invalid),false);
  const reset=core.createSession(restored.config,300);
  assert.equal(reset.config.shuffleAnswers,true);
  assert.ok(core.validSession(reset,300));
  assert.equal(core.stats(reset,bank).answered,0);
});

test('restoration rejects missing or corrupt answer permutations', () => {
  const make=()=>core.createSession({mode:'range',start:40,end:41,shuffleAnswers:true},300);
  const mutations=[s=>delete s.optionOrders,s=>delete s.optionOrders[40],
    s=>s.optionOrders[40]=[0,0,2,3],s=>s.optionOrders[40]=[0,1,2,4],
    s=>s.optionOrders[40]=[0,1,2],s=>s.optionOrders[99]=[0,1,2,3],s=>s.config.shuffleAnswers='true'];
  for(const mutate of mutations){const s=make();mutate(s);assert.equal(core.validSession(s,300),false);}
});

test('aggregate choices keep their meaning when moved above other choices', () => {
  for(const id of [212,217,290]) {
    const q=bank[id-1];
    const index=q.options.findIndex(text=>text.includes('đáp án trên'));
    assert.ok(index>=0);
    const original=q.options[index];
    assert.equal(core.optionText({config:{shuffleAnswers:false}},q,index),original);
    assert.equal(core.optionText({config:{shuffleAnswers:true}},q,index),original.replace('trên','còn lại'));
    assert.equal(q.options[index],original);
  }
});
