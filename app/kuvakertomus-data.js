export const limits = { scenes: 24, turns: 160, roles: 20, text: 1200, manuscript: 500000, image: 8e6, audio: 16e6, package: 80e6 };
export const defaultPages = 3;
export const voices = ['Charon', 'Kore', 'Aoede', 'Puck', 'Fenrir', 'Orus', 'Leda', 'Zephyr', 'Iapetus'];
export const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];
export const audioTypes = ['audio/wav', 'audio/x-wav', 'audio/wave', 'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/mp4a-latm', 'audio/ogg', 'audio/webm'];
export const id = () => crypto.randomUUID();
export const newTurn = (role, text = '') => ({ id: id(), role, text, audio: null });
export const newScene = (title, turns = []) => ({ id: id(), title, caption: '', prompt: '', image: null, turns });
export const newManuscript = () => ({ text: '', filename: '', title: '', author: '' });
export const newBook = () => ({
  version: 1, id: id(), title: 'Uusi kuvakertomus', author: '', description: '', source: '',
  cover: null, coverPrompt: '', reference: null, referencePrompt: '', music: null, musicGain: 0.12,
  manuscript: newManuscript(), targetPages: defaultPages,
  roles: [{ id: 'narrator', name: 'Kertoja', voice: 'Charon' }],
  scenes: [newScene('Ensimmäinen kohtaus', [newTurn('narrator')])]
});

const fail = () => { throw new Error('Tiedosto ei vastaa Kuvakertomuksen projektimuotoa tai ylittää sen kokorajan.'); };
function string(value, max) {
  if (typeof value !== 'string' || value.length > max) fail();
  return value;
}
function list(value, min, max) {
  if (!Array.isArray(value) || value.length < min || value.length > max) fail();
  return value;
}
function distinct(items) {
  if (new Set(items.map(item => item.id)).size !== items.length) fail();
  return items;
}

export function validPageCount(value) {
  return Number.isInteger(value) && value >= 1 && value <= limits.scenes;
}

export function mediaFile(blob, kind) {
  const allowed = kind === 'image' ? imageTypes : audioTypes;
  if (!allowed.includes(blob.type)) {
    throw new Error(kind === 'image' ? 'Valitse JPEG-, PNG- tai WebP-kuva.' : 'Valitse WAV-, MP3-, M4A-, OGG- tai WebM-äänitiedosto.');
  }
  if (!blob.size || blob.size > limits[kind]) {
    throw new Error(`Tiedoston koko saa olla enintään ${limits[kind] / 1e6} Mt.`);
  }
  return blob;
}

function parseAsset(data, kind) {
  if (data == null) return null;
  if (data instanceof Blob) return mediaFile(data, kind);
  const match = /^data:([a-z0-9/+.-]+);base64,([A-Za-z0-9+/=]+)$/i.exec(string(data, Math.ceil(limits[kind] * 4 / 3) + 100));
  if (!match) fail();
  const bytes = Uint8Array.from(atob(match[2]), char => char.charCodeAt(0));
  return mediaFile(new Blob([bytes], { type: match[1] }), kind);
}

export function parseBook(input) {
  if (input?.version !== 1) fail();
  const roles = distinct(list(input.roles, 1, limits.roles).map(role => ({
    id: string(role?.id, 80), name: string(role?.name, 80),
    voice: voices.includes(role?.voice) ? role.voice : 'Charon'
  })));
  const roleIds = new Set(roles.map(role => role.id));
  const scenes = distinct(list(input.scenes, 1, limits.scenes).map(scene => ({
    id: string(scene?.id, 80), title: string(scene?.title, 160),
    caption: string(scene?.caption ?? '', 500), prompt: string(scene?.prompt ?? '', 1800),
    image: parseAsset(scene?.image, 'image'),
    turns: list(scene?.turns, 0, limits.turns).map(turn => {
      if (!roleIds.has(turn?.role)) fail();
      return {
        id: string(turn.id, 80), role: turn.role,
        text: string(turn.text, limits.text), audio: parseAsset(turn.audio, 'audio')
      };
    })
  })));
  distinct(list(scenes.flatMap(scene => scene.turns), 0, limits.turns));
  return {
    version: 1, id: id(), title: string(input.title, 160), author: string(input.author ?? '', 120),
    description: string(input.description ?? '', 1400), source: string(input.source ?? '', 800),
    cover: parseAsset(input.cover, 'image'), coverPrompt: string(input.coverPrompt ?? '', 1800),
    reference: parseAsset(input.reference, 'image'),
    referencePrompt: string(input.referencePrompt ?? '', 1800), music: parseAsset(input.music, 'audio'),
    musicGain: Number.isFinite(input.musicGain) ? Math.max(0, Math.min(0.35, input.musicGain)) : 0.12,
    manuscript: {
      text: string(input.manuscript?.text ?? '', limits.manuscript),
      filename: string(input.manuscript?.filename ?? '', 255),
      title: string(input.manuscript?.title ?? '', 160),
      author: string(input.manuscript?.author ?? '', 120)
    },
    targetPages: validPageCount(input.targetPages) ? input.targetPages : scenes.length,
    roles, scenes
  };
}

// Prefer a real break toward the end of the available space.
export function splitText(text, limit, wholeWords = false) {
  if (!Number.isSafeInteger(limit) || limit < 2) throw new RangeError('Tekstiosan merkkiraja on liian pieni.');
  const parts = [];
  let start = 0;
  while (start < text.length) {
    while (start < text.length && /\s/u.test(text[start])) start++;
    if (start === text.length) break;
    let end = Math.min(text.length, start + limit);
    if (end < text.length && !/\s/u.test(text[end])) {
      const chunk = text.slice(start, end);
      const paragraph = chunk.lastIndexOf('\n');
      const word = chunk.search(/\s+\S*$/u);
      const boundary = paragraph >= limit * 0.6 ? paragraph : word;
      if (boundary > 0) end = start + boundary;
      else if (wholeWords) {
        const nextSpace = text.slice(end).search(/\s/u);
        end = nextSpace < 0 ? text.length : end + nextSpace;
      }
      if (/[\uDC00-\uDFFF]/u.test(text[end])) end--;
    }
    const value = text.slice(start, end).trim();
    if (value) parts.push(value);
    start = end;
  }
  return parts;
}

function scriptLines(text) {
  const lines = [];
  let headingText = '';
  for (const row of text.split(/\r\n?|\n/u)) {
    const line = row.trim();
    if (!line) continue;
    const heading = /^#{1,3}\s+(.+)$/.exec(line);
    if (heading) {
      headingText = heading[1].slice(0, 160);
      continue;
    }
    const dialogue = /^([\p{L}][\p{L} .’'-]{0,38}):\s+(.+)$/u.exec(line);
    lines.push({ name: dialogue ? dialogue[1].trim() : 'Kertoja', text: dialogue ? dialogue[2] : line, heading: headingText });
    headingText = '';
  }
  return lines;
}

export function manuscriptToPages(text, pageCount) {
  if (!validPageCount(pageCount)) throw new Error('Valitse sivumääräksi 1–24.');
  const draft = newBook();
  const roles = new Map([['kertoja', draft.roles[0]]]);
  const lines = scriptLines(text);
  const totalChars = lines.reduce((sum, line) => sum + line.text.length, 0);
  const targetLength = Math.max(20, Math.min(680, Math.ceil(totalChars / pageCount)));
  let units = [];
  const segmenter = new Intl.Segmenter('fi', { granularity: 'sentence' });
  for (const [lineIndex, line] of lines.entries()) {
    const roleKey = line.name.toLocaleLowerCase('fi');
    if (!roles.has(roleKey)) {
      if (roles.size >= limits.roles) throw new Error('Käsikirjoituksessa on yli 20 puhujaroolia.');
      roles.set(roleKey, { id: id(), name: line.name, voice: voices[roles.size % voices.length] });
    }
    const sentences = [...segmenter.segment(line.text)].flatMap(item => splitText(item.segment, 680));
    for (const [index, sentence] of sentences.entries()) {
      units.push({
        text: sentence, role: roles.get(roleKey).id, heading: index === 0 ? line.heading : '',
        lineIndex
      });
    }
  }
  if (units.length < pageCount) {
    units = units.flatMap(unit => splitText(unit.text, targetLength, true).map((text, index) => ({
      ...unit, text, heading: index === 0 ? unit.heading : ''
    })));
  }

  let position = 0;
  let remainingChars = units.reduce((sum, unit) => sum + unit.text.length, 0);
  draft.scenes = Array.from({ length: pageCount }, (_, index) => {
    const pagesLeft = pageCount - index;
    const endLimit = Math.max(position + 1, units.length - pagesLeft + 1);
    const target = remainingChars / pagesLeft;
    const page = newScene(`Sivu ${index + 1}`);
    let used = 0;
    let previousLine = -1;
    while (position < units.length && position < endLimit) {
      const unit = units[position];
      if (used && pagesLeft > 1 && (used >= target || (unit.heading && used >= target * 0.6))) break;
      if (!used && unit.heading) page.title = unit.heading;
      const previous = page.turns.at(-1);
      const separator = unit.lineIndex === previousLine ? ' ' : '\n';
      if (previous?.role === unit.role && !unit.heading && previous.text.length + unit.text.length + 1 <= 680) {
        previous.text += separator + unit.text;
      } else {
        page.turns.push(newTurn(unit.role, unit.text));
      }
      used += unit.text.length;
      previousLine = unit.lineIndex;
      position++;
    }
    remainingChars -= used;
    return page;
  });
  if (draft.scenes.reduce((sum, scene) => sum + scene.turns.length, 0) > limits.turns) {
    throw new Error('Teksti vaatisi yli 160 puheenvuoroa. Valitse lyhyempi katkelma tai tee tiivis sovitus tekoälyllä.');
  }
  draft.roles = [...roles.values()];
  draft.targetPages = pageCount;
  return draft;
}

export function parseAiDraft(raw, pageCount) {
  let value;
  try {
    value = JSON.parse(String(raw ?? '').trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/iu, '$1'));
  } catch {
    throw new Error('Tekoäly ei palauttanut luettavaa sivuluonnosta.');
  }
  if (!Array.isArray(value?.pages)) throw new Error('Tekoälyn luonnoksesta puuttuivat sivut.');
  if (value.pages.length !== pageCount) {
    throw new Error(`Luonnoksessa oli ${value.pages.length} sivua. Valittu sivumäärä on ${pageCount}.`);
  }
  const draft = newBook();
  const cast = new Map();
  const usedVoices = new Set();
  const clean = (input, max) => typeof input === 'string' ? input.trim().slice(0, max) : '';
  try {
    draft.roles = list(value.roles, 1, limits.roles).map(item => {
      const name = clean(item?.name, 80);
      const key = name.toLocaleLowerCase('fi');
      if (!key || cast.has(key)) fail();
      const proposed = item?.voice;
      const voice = (voices.includes(proposed) && !usedVoices.has(proposed) ? proposed : null)
        || voices.find(choice => !usedVoices.has(choice)) || 'Charon';
      usedVoices.add(voice);
      const role = { id: id(), name, voice };
      cast.set(key, role.id);
      return role;
    });
    draft.scenes = value.pages.map(item => {
      const page = newScene(clean(item?.title, 160));
      page.caption = clean(item?.caption, 500);
      page.prompt = clean(item?.illustrationPrompt, 1800);
      if (!page.title || !page.caption || !page.prompt) fail();
      page.turns = list(item?.turns, 1, limits.turns).flatMap(turn => {
        const role = cast.get(clean(turn?.role, 80).toLocaleLowerCase('fi'));
        if (!role || typeof turn?.text !== 'string' || !turn.text.trim()) fail();
        return splitText(turn.text, 680).map(text => newTurn(role, text));
      });
      return page;
    });
    draft.title = clean(value.title, 160) || draft.title;
    draft.description = clean(value.description, 1400);
    draft.coverPrompt = clean(value.coverPrompt, 1800);
    draft.referencePrompt = clean(value.referencePrompt, 1800);
    if (!draft.description || !draft.coverPrompt || !draft.referencePrompt) fail();
    draft.targetPages = pageCount;
    return parseBook(draft);
  } catch {
    throw new Error('Tekoälyn luonnoksesta puuttui kirjan tietoja, kuvitusohjeita tai roolijako oli virheellinen.');
  }
}

export async function loadDemo() {
  const base = new URL('kuvakertomus-demo/', import.meta.url);
  const response = await fetch(new URL('koivu-ja-tahti.json', base));
  if (!response.ok) throw new Error('Demon tekstiä ei saatu ladattua.');
  const data = await response.json();
  const assets = new Map();
  const load = name => {
    if (!assets.has(name)) assets.set(name, fetch(new URL(name, base)).then(async response => {
      if (!response.ok) throw new Error('Demon mediatiedostoa ei saatu ladattua.');
      const blob = await response.blob();
      return blob.slice(0, blob.size, name.endsWith('.m4a') ? 'audio/mp4' : 'image/jpeg');
    }));
    return assets.get(name);
  };
  await Promise.all(data.scenes.map(async scene => {
    scene.image = await load(scene.image);
    await Promise.all(scene.turns.map(async turn => { turn.audio = await load(turn.audio); }));
  }));
  data.cover = await load(data.cover);
  if (data.music) data.music = await load(data.music);
  return parseBook(data);
}

export async function packageBook(book) {
  const copy = structuredClone(book);
  delete copy.referenceAsset;
  delete copy.visualProjectId;
  delete copy.visualChapter;
  if (copy.manuscript) delete copy.manuscript.projectId;
  const fields = [[copy, 'cover'], [copy, 'reference'], [copy, 'music']];
  for (const scene of copy.scenes) {
    fields.push([scene, 'image'], ...scene.turns.map(turn => [turn, 'audio']));
  }
  const bytes = fields.reduce((sum, [object, field]) => sum + (object[field]?.size || 0), 0);
  if (bytes > limits.package * 0.72) throw new Error('Projektin mediatiedostot ovat liian suuria yhteen siirtotiedostoon.');
  for (const [object, field] of fields) {
    if (!object[field]) continue;
    object[field] = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Mediatiedostoa ei saatu vietyä.'));
      reader.readAsDataURL(object[field]);
    });
  }
  return new Blob([JSON.stringify(copy)], { type: 'application/json' });
}

export function openBooks(account) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('skriptlab-kuvakertomus', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('books');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const key = bookId => [String(account), bookId];
      const transact = (mode, work) => new Promise((resolve, reject) => {
        const tx = db.transaction('books', mode);
        const result = work(tx.objectStore('books'));
        tx.oncomplete = () => resolve(result.result);
        tx.onabort = () => reject(tx.error || new Error('Tallennus keskeytyi.'));
      });
      resolve({
        all: () => transact('readonly', store => store.getAll(IDBKeyRange.bound(key(''), key('\uffff')))),
        put: book => transact('readwrite', store => store.put(book, key(book.id))),
        delete: bookId => transact('readwrite', store => store.delete(key(bookId)))
      });
    };
  });
}
