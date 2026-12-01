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
  return { wordCount, planChapters, assessmentGroups, exportText, markedShare };
});
