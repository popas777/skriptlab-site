const test = require('node:test');
const assert = require('node:assert/strict');
const { wordCount, planChapters, assessmentGroups, exportText, markedShare } = require('../ai-haivytin-core');

test('an unfinished work retains every original character between edits, including empty chapters', () => {
  const chapters = [
    { title: 'Alku', text: '  Hän tuli.\r\n\r\nKello löi.\t' },
    { title: 'Välilehti', text: '' },
    { title: 'Loppu', text: '  He lähtivät.' }
  ];
  const parts = planChapters(chapters, true, 14);
  assert.deepEqual(parts.map(p => p.source), ['Hän tuli.', 'Kello löi.', 'He lähtivät.']);
  parts[1].edited = 'Kello soi.';
  assert.equal(exportText(chapters, parts, 'Teos', 'Tekijä'),
    'Teos\n\nTekijä\n\nAlku\n\n  Hän tuli.\r\n\r\nKello soi.\t\n\nVälilehti\n\nLoppu\n\n  He lähtivät.');
});

test('two models can share a short sample without breaking a sentence in half', () => {
  const make = text => [{ title: '', text }];
  assert.equal(planChapters(make('Kello soi. Hän nousi.'), true).length, 2);
  assert.equal(planChapters(make('Kello soi. Hän nousi.'), false).length, 1);
  assert.equal(planChapters(make('Kello soi kerran.'), true).length, 1);
  assert.throws(() => planChapters(make('ääääääää'), false, 4), /merkkijono/);
  assert.equal(planChapters(make('yksi kaksi'), false, 5).length, 2);
});

test('large manuscripts split within editing limits and retain detector coverage across short chapters', () => {
  const text = 'Hän avasi oven, ja eteinen oli tyhjä. '.repeat(13000);
  const chapters = [{ title: '', text }];
  const parts = planChapters(chapters, true);
  assert.ok(parts.every(p => p.source.length <= 4200));
  assert.equal(exportText(chapters, parts, '', ''), text);
  const groups = assessmentGroups(parts);
  assert.ok(groups.length > 10);
  assert.ok(groups.every(g => g.words >= 1000 && Buffer.byteLength(g.parts.map(p => p.source).join('\n\n')) < 512000));
  assert.deepEqual(groups.flatMap(g => g.parts), parts);
  assert.equal(wordCount('EU:ssa hän sanoi niin.'), 4);
  assert.equal(markedShare({ words: 1000, sections: [{ start: 1, end: 250, level: 'sana' }, { start: 251, end: 1000, level: 'ei' }] }), 0.25);
  const shortChapters = Array.from({ length: 420 }, () => ({ title: '', text: 'Sade on tauonnut.' }));
  assert.deepEqual(assessmentGroups(planChapters(shortChapters, true)).map(g => g.words), [1260]);
});
