export const limits = { scenes: 24, turns: 160, roles: 20, text: 1200, image: 8e6, audio: 16e6, package: 80e6 };
export const voices = ['Charon', 'Kore', 'Aoede', 'Puck', 'Fenrir', 'Orus', 'Leda', 'Zephyr', 'Iapetus'];
export const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];
export const audioTypes = ['audio/wav', 'audio/x-wav', 'audio/wave', 'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/mp4a-latm', 'audio/ogg', 'audio/webm'];
export const id = () => crypto.randomUUID();
export const newTurn = (role, text = '') => ({ id: id(), role, text, audio: null });
export const newScene = (title, turns = []) => ({ id: id(), title, caption: '', prompt: '', image: null, turns });
export const newBook = () => ({
  version: 1, id: id(), title: 'Uusi kuvakertomus', author: '', description: '', source: '',
  cover: null, coverPrompt: '', reference: null, referencePrompt: '', music: null, musicGain: 0.12,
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
    roles, scenes
  };
}

export function scriptToBook(text) {
  if (!text.trim()) throw new Error('Lisää ensin käsikirjoitus.');
  const draft = newBook();
  draft.scenes = [];
  const roles = new Map([['kertoja', draft.roles[0]]]);
  let scene;
  for (const line of text.split(/\r?\n/).map(line => line.trim()).filter(Boolean)) {
    const heading = /^#{1,3}\s+(.+)$/.exec(line);
    if (heading || !scene) {
      scene = newScene(heading ? heading[1].slice(0, 160) : 'Ensimmäinen kohtaus');
      draft.scenes.push(scene);
    }
    if (heading) continue;
    const dialogue = /^([\p{L}][\p{L} .’'-]{0,38}):\s+(.+)$/u.exec(line);
    const name = dialogue ? dialogue[1].trim() : 'Kertoja';
    const key = name.toLocaleLowerCase('fi');
    if (!roles.has(key)) roles.set(key, { id: id(), name, voice: voices[roles.size % voices.length] });
    let spoken = dialogue ? dialogue[2] : line;
    while (spoken.length > 680) {
      const space = spoken.lastIndexOf(' ', 680);
      const end = space > 0 ? space : 680;
      scene.turns.push(newTurn(roles.get(key).id, spoken.slice(0, end)));
      spoken = spoken.slice(end).trimStart();
    }
    if (spoken) scene.turns.push(newTurn(roles.get(key).id, spoken));
  }
  draft.roles = [...roles.values()];
  return parseBook(draft);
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
