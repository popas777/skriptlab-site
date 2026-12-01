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

test('report excerpts map to original offsets, tolerate wrapped lines and merge overlapping highlights', () => {
  const { planExcerpts } = require('../ai-haivytin-core');
  const chapters = [{ title: 'Portti', text: 'Säästä tämä. Kello [3].\r\nNyt on yö. Loppu.' },
    { title: 'Piha', text: 'Aamu. Ovi on auki. Ilta.' }];
  const parts = planExcerpts(chapters, 'Ovi on auki.\n\nKello [3]. Nyt\n\nNyt on yö.\n\nOvi on auki.', false, 4200);
  assert.deepEqual(parts.map(p => p.source), ['Kello [3].\r\nNyt on yö.', 'Ovi on auki.']);
  parts[0].edited = 'Kello löi yöllä.';
  assert.equal(exportText(chapters, parts, '', ''), 'Portti\n\nSäästä tämä. Kello löi yöllä. Loppu.\n\nPiha\n\nAamu. Ovi on auki. Ilta.');
  assert.equal(parts[0].excerptIndex, 0);
  assert.equal(parts[1].excerptIndex, 1);
});

test('missing, ambiguous and blank highlights cannot trigger unintended whole-book edits', () => {
  const { planExcerpts } = require('../ai-haivytin-core');
  const chapters = [{text:'Aamu aamu aamu. Ilta.'}, {text:'Ilta.'}];
  assert.throws(() => planExcerpts(chapters, 'Ilta.'), /useasta/);
  assert.throws(() => planExcerpts([{text:'a a a'}], 'a a'), /useasta/);
  assert.throws(() => planExcerpts(chapters, 'Aamu\n\nvieras'), /Otetta 2 ei löytynyt/);
  assert.throws(() => planExcerpts(chapters, '  \n'), /Liitä/);
});

test('large highlights split at the model limit without losing material outside the selection', () => {
  const { planExcerpts } = require('../ai-haivytin-core');
  const target = 'Ensimmäinen sana. ' + 'Hän avasi oven hiljaa. '.repeat(200) + 'Lopputulos.';
  const chapters = [{text:'Otsikko\n\n' + target + '\n\nLoppusanat'}];
  const parts = planExcerpts(chapters, target, true, 250);
  assert.ok(parts.length > 10);
  assert.ok(parts.every(p=>p.source.length <= 250 && p.excerptIndex === 0 && p.source === chapters[0].text.slice(p.start, p.end)));
  assert.equal(exportText(chapters, parts, '', ''), chapters[0].text);
});

test('editorial traits use actual examples and count eligible sentence sequences in each version', () => {
  const { styleSignals } = require('../ai-haivytin-core');
  const before = styleSignals('On tärkeää huomata, että puutarha oli hiljainen. Hän odotti portilla aivan yksin. Hän odotti vastausta koko yön. Hän odotti pitkään tuvan edessä. Aamu sarasti viimein talon takaa.');
  assert.deepEqual(before.phrases, {count:1,examples:['On tärkeää huomata']});
  assert.equal(before.openings.count, 3);
  assert.equal(before.rhythm.count, 1);
  assert.equal(styleSignals('Puutarha oli hiljainen. Portilla hän odotti. Aamun valjetessa tuli vastaus.').rhythm.count, 0);
  assert.equal(styleSignals('Tämä on tärkeää huomataankin.').phrases.count, 0);
  assert.equal(styleSignals('Hän oli vielä täällä. Hän oli vielä siellä.').openings.count, 0);
  assert.equal(styleSignals('Hän oli vielä täällä. Hän jäi silti sinne.\n\nHe olivat vielä siellä. Hän jäi tänne yöksi.').rhythm.count, 0);
});

test('recurring phrases are found in the passage itself, once per sentence and without overlapping counts', () => {
  const { styleSignals } = require('../ai-haivytin-core');
  const found = styleSignals('Leena käveli hiljaa pitkin vanhaa kylätietä. Tuuli kulki hiljaa pitkin vanhaa kylätietä. Aamulla satoi hiljaa pitkin vanhaa kylätietä.').repeats;
  assert.equal(found.count, 1);
  assert.match(found.examples[0], /hiljaa pitkin vanhaa kylätietä \(3 virkkeessä\)/);
  assert.equal(styleSignals('Hiljaa pitkin vanhaa kylätietä, hiljaa pitkin vanhaa kylätietä, hiljaa pitkin vanhaa kylätietä.').repeats.count, 0);
});
