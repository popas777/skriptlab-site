/* Each passage has offsets into its own chapter. Whitespace between passages
   and chapter titles never goes through the language model. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SkriptLabHaivytin = api;
})(globalThis, function () {
  'use strict';
  function wordCount(text) {
    return (text.match(/[A-Za-zÅÄÖåäöÜüÉéÕõŠšŽž]+(?:[-’'][A-Za-zÅÄÖåäöÜüÉéÕõŠšŽž]+|:[a-zåäö]{1,5}(?![\p{L}\p{N}_]))*/gu) || []).length;
  }

  function boundary(text, start, limit) {
    const end = Math.min(start + limit, text.length);
    if (end === text.length) return end;
    const window = text.slice(start, end);
    let fallback = /\s/u.test(text[end]) ? end : 0;
    for (const pattern of [/\n[ \t]*\n/gu, /(?<=[.!?…][»”"']?)\s+/gu, /\s+/gu]) {
      let best = -1;
      for (const match of window.matchAll(pattern)) {
        if (match.index > 0) best = match.index;
      }
      if (best >= Math.min(120, window.length * 0.3)) return start + best;
      if (best > 0) fallback = Math.max(fallback, start + best);
    }
    if (fallback) return fallback;
    // A very long unbroken token should not be cut in half.
    throw new Error('Tekstissä on liian pitkä katkeamaton merkkijono. Tarkista aineiston sanavälit.');
  }

  function planChapters(chapters, rotate, limit = 4200) {
    const parts = [];
    const populated = chapters.filter(chapter => chapter.text.trim()).length;
    chapters.forEach((chapter, chapterIndex) => {
      const text = chapter.text;
      let start = 0;
      while (start < text.length) {
        while (start < text.length && /\s/u.test(text[start])) start++;
        if (start === text.length) break;
        // For a small sample, rotate at a paragraph or sentence boundary only.
        const short = rotate && !parts.length && populated === 1 && text.length - start <= limit;
        let end;
        if (short) {
          const breaks = [...text.slice(start).matchAll(/\n[ \t]*\n|(?<=[.!?…][»”"']?)\s+/gu)]
            .map(match => start + match.index).filter(i => i > start && text.slice(i).trim());
          const middle = (start + text.length) / 2;
          end = breaks.reduce((best, i) => Math.abs(i - middle) < Math.abs(best - middle) ? i : best, text.length);
        } else {
          end = boundary(text, start, limit);
        }
        let trimmedEnd = end;
        while (trimmedEnd > start && /\s/u.test(text[trimmedEnd - 1])) trimmedEnd--;
        const source = text.slice(start, trimmedEnd);
        if (source) parts.push({ chapterIndex, start, end: trimmedEnd, source, edited: null });
        start = end;
      }
    });
    return parts;
  }

  // Match copied highlights against the original chapter, keeping its offsets
  // even when a report wrapped a line or collapsed several spaces.
  function planExcerpts(chapters, excerptText, rotate, limit) {
    const excerpts = [...new Set(excerptText.trim().split(/\r?\n[\t ]*\r?\n/u)
      .map(s => s.trim().replace(/\s+/gu, ' ')).filter(Boolean))];
    if (!excerpts.length) throw new Error('Liitä raportista vähintään yksi tekstikohta.');
    const ranges = [];
    for (const [index, excerpt] of excerpts.entries()) {
      const escaped = excerpt.split(' ').map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      const pattern = new RegExp(escaped.join('\\s+'), 'gu');
      let found = null;
      for (const [chapterIndex, chapter] of chapters.entries()) {
        pattern.lastIndex = 0;
        let match;
        while ((match = pattern.exec(chapter.text))) {
          if (found) throw new Error('Ote ' + (index + 1) + ' löytyy useasta kohdasta. Pidennä otetta, jotta sijainti on yksiselitteinen.');
          found = { chapterIndex, start: match.index, end: pattern.lastIndex };
          // Include overlapping occurrences. Advance by a full Unicode code point.
          pattern.lastIndex = match.index + (match[0].codePointAt(0) > 0xffff ? 2 : 1);
        }
      }
      if (!found) throw new Error('Otetta ' + (index + 1) + ' ei löytynyt. Kopioi sen sanamuoto ja välimerkit alkutekstistä.');
      ranges.push(found);
    }
    ranges.sort((a, b) => a.chapterIndex - b.chapterIndex || a.start - b.start);
    const merged = [];
    for (const range of ranges) {
      const previous = merged.at(-1);
      if (previous?.chapterIndex === range.chapterIndex && range.start < previous.end) {
        previous.end = Math.max(previous.end, range.end);
      } else merged.push(range);
    }
    const selected = merged.map(r => ({ text: chapters[r.chapterIndex].text.slice(r.start, r.end) }));
    return planChapters(selected, rotate, limit).map(part => {
      const range = merged[part.chapterIndex];
      return { ...part, excerptIndex: part.chapterIndex, chapterIndex: range.chapterIndex,
        start: part.start + range.start, end: part.end + range.start };
    });
  }

  const traits = {
    phrases: { label: 'Johdanto- ja yhteenvetofraasit', instruction: 'Vie lukija suoraan asiaan, kun johdanto tai yhteenveto toistaa virkkeen tehtävän. Säilytä tarpeelliset siirtymät.' },
    repeats: { label: 'Toistuvat sanajonot', instruction: 'Tarkastele useassa virkkeessä toistuvia sanajonoja. Jos ilmaus on maneeri, muotoile ajatus tilanteen ja kertojan mukaan. Säilytä vakiintuneet nimitykset ja tarkoitukselliset kertosäkeet.' },
    openings: { label: 'Toistuvat virkkeenalut', instruction: 'Tarkista toistuvalla sanaparilla alkavat virkkeet. Vaihtele tarpeen mukaan näkökulman painopistettä tai sanajärjestystä.' },
    rhythm: { label: 'Tasapituiset virkejonot', instruction: 'Jäsennä peräkkäisiä samanpituisia virkkeitä ajatuksen ja lukutaukojen mukaan. Säilytä tarkoituksellinen poljento.' }
  };
  // Editorial examples, not corpus frequencies or vendor model features.
  const formula = /(?<![\p{L}\p{M}])(?:on (?:tärkeää|syytä) (?:huomata|muistaa)|kannattaa (?:pitää mielessä|huomata)|kuten (?:edellä|aiemmin) (?:mainittiin|todettiin)|kaiken kaikkiaan|yhteenvetona (?:voidaan|voi) (?:sanoa|todeta)|it is (?:important to note|worth noting)|in conclusion|it is worth mentioning)(?![\p{L}\p{M}])/giu;
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('fi', { granularity: 'sentence' }) : null;

  function styleSignals(text) {
    const result = Object.fromEntries(Object.keys(traits).map(key => [key, { count: 0, examples: [] }]));
    function record(key, count, example) {
      const item = result[key];
      item.count += count;
      if (item.examples.length < 2 && !item.examples.includes(example)) item.examples.push(example);
    }
    for (const match of text.matchAll(formula)) record('phrases', 1, match[0]);
    const openings = new Map(), phrases = new Map();
    let wordOffset = 0;
    for (const paragraph of text.split(/\r?\n\s*\r?\n/u)) {
      const sentences = segmenter ? [...segmenter.segment(paragraph)].map(s => s.segment)
        : paragraph.match(/[^.!?…]+[.!?…]+|[^.!?…]+$/gu) || [];
      let lengths = [];
      function flushRhythm() {
        if (lengths.length >= 4) record('rhythm', 1, lengths.slice(0, 6).join(' / ') + ' sanaa' + (lengths.length > 6 ? '…' : ''));
        lengths = [];
      }
      for (const sentence of sentences) {
        const words = sentence.match(/[\p{L}\p{M}]+(?:[-’'][\p{L}\p{M}]+)*/gu) || [];
        if (words.length < 4 || !/[.!?…][”’»"')\]]*\s*$/u.test(sentence)) { flushRhythm(); continue; }
        const seenHere = new Set();
        for (let i = 0; i <= words.length - 4; i++) {
          const phrase = words.slice(i, i + 4).join(' ');
          const key = phrase.toLocaleLowerCase('fi');
          if (seenHere.has(key)) continue;
          seenHere.add(key);
          if (!phrases.has(key)) phrases.set(key, { text: phrase, starts: [] });
          phrases.get(key).starts.push(wordOffset + i);
        }
        wordOffset += words.length;
        const opening = words.slice(0, 2).join(' ');
        const key = opening.toLocaleLowerCase('fi');
        const info = openings.get(key) || { text: opening, count: 0 };
        info.count++;
        openings.set(key, info);
        if (lengths.length && Math.max(...lengths, words.length) - Math.min(...lengths, words.length) > 2) {
          // A new sequence can begin in the tail of a shorter, unreported run.
          const tail = lengths.length < 4 ? lengths : [];
          flushRhythm();
          for (let i = tail.length - 1; i >= 0; i--) {
            if (Math.max(...lengths, words.length, tail[i]) - Math.min(...lengths, words.length, tail[i]) > 2) break;
            lengths.unshift(tail[i]);
          }
        }
        lengths.push(words.length);
      }
      flushRhythm();
    }
    for (const info of openings.values()) {
      if (info.count >= 3) record('openings', info.count, info.text + '… (' + info.count + ' kertaa)');
    }
    // Overlapping windows of the same refrain should not inflate the tally.
    const usedWords = new Set();
    const recurring = [...phrases.values()].filter(p => p.starts.length >= 3).sort((a, b) => b.starts.length - a.starts.length);
    for (const phrase of recurring) {
      const positions = phrase.starts.map(start => [start, start + 1, start + 2, start + 3])
        .filter(indices => indices.every(index => !usedWords.has(index)));
      if (positions.length < 3) continue;
      for (const indices of positions) for (const index of indices) usedWords.add(index);
      record('repeats', 1, phrase.text + ' (' + positions.length + ' virkkeessä)');
    }
    return result;
  }

  function assessmentGroups(parts) {
    const groups = [];
    let group = { parts: [], words: 0, bytes: 0 };
    const encoder = new TextEncoder();
    for (const part of parts) {
      group.parts.push(part);
      group.words += wordCount(part.source);
      group.bytes += encoder.encode(part.source).byteLength + 2;
      if (group.words >= 2400 || group.bytes >= 200000) {
        groups.push(group);
        group = { parts: [], words: 0, bytes: 0 };
      }
    }
    if (group.parts.length) {
      const previous = groups.at(-1);
      if (previous && group.words < 1000 && previous.bytes + group.bytes <= 500000) {
        previous.parts.push(...group.parts);
        previous.words += group.words;
        previous.bytes += group.bytes;
      } else groups.push(group);
    }
    return groups;
  }

  function exportText(chapters, parts, title, author) {
    let index = 0;
    const blocks = [title, author].filter(Boolean);
    for (const [chapterIndex, chapter] of chapters.entries()) {
      if (chapter.title) blocks.push(chapter.title);
      const fragments = [];
      let cursor = 0;
      while (index < parts.length && parts[index].chapterIndex === chapterIndex) {
        const part = parts[index++];
        fragments.push(chapter.text.slice(cursor, part.start), part.edited ?? part.source);
        cursor = part.end;
      }
      fragments.push(chapter.text.slice(cursor));
      if (chapter.text) blocks.push(fragments.join(''));
    }
    return blocks.join('\n\n');
  }

  function markedShare(report) {
    const marked = report.sections.filter(s => ['sana', 'lause', 'teksti'].includes(s.level));
    return marked.reduce((sum, s) => sum + s.end - s.start + 1, 0) / report.words;
  }
  return { wordCount, planChapters, planExcerpts, traits, styleSignals, assessmentGroups, exportText, markedShare };
});
