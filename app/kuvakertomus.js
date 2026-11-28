import {
  limits, voices, id, newBook, newScene, newTurn, newManuscript, validPageCount, splitText,
  manuscriptToPages, parseAiDraft, parseBook, loadDemo, openBooks, packageBook, mediaFile
} from './kuvakertomus-data.js?v=2';
import { decodeAudio, mixBook } from './kuvakertomus-audio.js?v=1';

const $ = name => document.getElementById(name);
window.apiUrl = path => window.SKRIPTLAB_CONFIG.API_BASE_URL + path;
const auth = window.SkriptLabAuth;
const api = window.SkriptLabBookAccess;
const player = $('player');
const token = auth.getToken();
const demoKey = 'demo';
const demo = { title: 'Koivu ja tähti', roles: [], scenes: [] };
const modes = ['manuscript', 'editor', 'reader'];
let starter = newBook();
let db, book, user, selectionKey, saveTimer, mix, mixUrl, mixPromise;
let page = -1, busy = false, mode = 'reader', active = true;
let pendingFocus;
let openScenes = new Set();
let editingUrls = new Set();
let readingUrls = new Set();
let visualProject;

function element(tag, value = '', className = '') {
  const item = document.createElement(tag);
  if (value) item.textContent = value;
  if (className) item.className = className;
  return item;
}

function button(text, action, className = '') {
  const item = element('button', text, className);
  item.type = 'button';
  item.addEventListener('click', action);
  return item;
}

function status(text = '', error = false) {
  $('notice').textContent = text;
  $('notice').classList.toggle('error', error);
}

function checkSession() {
  if (auth.getToken() !== token) throw new Error('Istunto vaihtui. Avaa Kuvakertomus uudelleen.');
}

async function request(path, options = {}) {
  checkSession();
  const result = await api.request(path, { signal: AbortSignal.timeout(180000), ...options });
  checkSession();
  return result;
}

function canUse(module) {
  const decision = api.getSnapshot()?.actions?.['module.' + module];
  if (decision) return decision.allowed;
  return user.allowed_modules == null || user.allowed_modules.includes(module);
}

function busyControls(value) {
  for (const control of document.querySelectorAll('#workspace :is(button,input,select,textarea), #new-book, #import-book')) {
    if (value && !control.disabled) {
      control.disabled = true;
      control.dataset.waiting = '1';
    } else if (!value && control.dataset.waiting) {
      control.disabled = false;
      delete control.dataset.waiting;
    }
  }
}

async function run(label, work) {
  if (busy) return;
  busy = true;
  busyControls(true);
  status(label);
  try {
    checkSession();
    await work();
  } catch (error) {
    status(error.name === 'TimeoutError' ? 'Vastausta ei saatu ajoissa. Aiempi työ säilyi.' : error.message, true);
  } finally {
    busy = false;
    busyControls(false);
    updateTransport();
    pendingFocus?.focus();
    pendingFocus = null;
  }
}

async function save() {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (book === demo) return;
  checkSession();
  await db.put(book);
  $('save-state').textContent = 'Tallennettu tähän selaimeen.';
}
function changed() {
  clearTimeout(saveTimer);
  $('save-state').textContent = 'Tallennetaan…';
  saveTimer = setTimeout(() => save().catch(error => {
    $('save-state').textContent = 'Tallennus epäonnistui.';
    status(error.message || 'Tallennus epäonnistui.', true);
  }), 300);
}

async function refreshBooks() {
  const options = [new Option(demo.title + ' · Demo', demoKey)];
  for (const item of await db.all()) options.push(new Option(item.title || 'Nimetön kertomus', item.id));
  $('books').replaceChildren(...options);
  $('books').value = book === demo ? demoKey : book.id;
}

async function prepareDemo() {
  if (!demo.scenes.length) Object.assign(demo, await loadDemo());
}

function removeUrls(urls) {
  for (const url of urls) URL.revokeObjectURL(url);
  urls.clear();
}

function pauseAudio() {
  document.querySelectorAll('audio').forEach(audio => audio.pause());
}

function mediaUrl(blob, urls) {
  const url = URL.createObjectURL(blob);
  urls.add(url);
  return url;
}

function resetMix() {
  player.pause();
  player.removeAttribute('src');
  player.load();
  if (mixUrl) URL.revokeObjectURL(mixUrl);
  mix = mixUrl = mixPromise = null;
}

function voicedTurns() {
  return book.scenes.flatMap(scene => scene.turns).filter(turn => turn.text.trim() && turn.audio);
}
function allVoiced() {
  const turns = book.scenes.flatMap(scene => scene.turns).filter(turn => turn.text.trim());
  return turns.length > 0 && turns.every(turn => turn.audio);
}

function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}

function updateTransport() {
  if (!book) return;
  $('prev-scene').disabled = busy || page < 0;
  $('next-scene').disabled = busy || page >= book.scenes.length - 1;
  $('play').disabled = busy || !voicedTurns().length;
  $('play').textContent = player.paused ? 'Kuuntele' : 'Tauko';
  $('scrub').disabled = busy || !mix;
  $('scrub').max = mix?.duration || 0;
  $('scrub').value = player.currentTime || 0;
  const time = formatTime(player.currentTime || 0);
  const total = formatTime(mix?.duration || 0);
  $('scrub').setAttribute('aria-valuetext', time + ' / ' + total);
  $('timecode').textContent = mix ? time + ' / ' + total : time;
  $('export-wav').disabled = busy || !allVoiced();
}

function paintPage() {
  removeUrls(readingUrls);
  const scene = book.scenes[page];
  const plate = scene ? scene.image : book.cover || book.scenes[0]?.image;
  const imageSide = element('figure', '', 'book-image');
  if (plate) {
    const image = document.createElement('img');
    image.src = mediaUrl(plate, readingUrls);
    image.alt = scene?.caption ? '' : (scene ? scene.title : book.title) + ' – kuvitus';
    imageSide.append(image);
    if (scene?.caption) imageSide.append(element('figcaption', scene.caption));
  } else {
    imageSide.append(element('div', 'Lisää kuvitus muokkausnäkymässä.', 'empty-image'));
  }
  const copy = element('article', '', scene ? 'book-copy' : 'book-copy cover-copy');
  if (!scene) {
    copy.append(element('h2', book.title || 'Nimetön kertomus'));
    if (book.author) copy.append(element('p', book.author, 'cover-author'));
    if (book.description) copy.append(element('p', book.description, 'cover-description'));
    if (book.source) copy.append(element('p', book.source, 'cover-source'));
  } else {
    copy.append(element('h2', scene.title || 'Nimetön kohtaus', 'chapter-title'));
    const transcript = element('ol', '', 'spoken-lines');
    for (const turn of scene.turns.filter(turn => turn.text.trim())) {
      const line = element('li');
      line.dataset.turn = turn.id;
      const content = turn.audio
        ? button('', () => listen(turn.id), 'line-copy')
        : element('div', '', 'line-copy');
      content.append(element('span', book.roles.find(role => role.id === turn.role)?.name || 'Kertoja', 'speaker'),
        element('span', turn.text, 'spoken-text'));
      line.append(content);
      transcript.append(line);
    }
    copy.append(transcript);
    if (!transcript.childElementCount) copy.append(element('p', 'Lisää kertojan teksti tai puheenvuoro muokkausnäkymässä.'));
  }
  $('spread').replaceChildren(imageSide, copy);
  for (const item of $('scene-menu').querySelectorAll('button')) {
    if (Number(item.dataset.page) === page) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  }
}

function paintReader() {
  const menu = [['Kansi', -1], ...book.scenes.map((scene, index) => [scene.title || 'Nimetön kohtaus', index])];
  $('scene-menu').replaceChildren(...menu.map(([label, index]) => {
    const item = element('li');
    const control = button(label, () => navigate(index));
    control.dataset.page = index;
    item.append(control);
    return item;
  }));
  paintPage();
  updateTransport();
}

function navigate(index) {
  if (busy || index < -1 || index >= book.scenes.length || index === page) return;
  page = index;
  if (mix) {
    const track = mix.tracks.find(item => item.scene === book.scenes[page]?.id);
    if (!track) player.pause();
    if (track || page < 0) player.currentTime = track?.start || 0;
  }
  paintPage();
  updateTransport();
}

function followTime(followPage) {
  if (!mix || mode !== 'reader') return;
  const time = player.currentTime;
  // Gaps retain the last page while the spoken line itself stops highlighting.
  const track = mix.tracks.find(item => item.start <= time && time < item.end);
  if (track && followPage) {
    const index = book.scenes.findIndex(scene => scene.id === track.scene);
    if (index !== page) {
      page = index;
      paintPage();
    }
  }
  for (const line of $('spread').querySelectorAll('[data-turn]')) {
    if (line.dataset.turn === track?.turn && page >= 0 && time < mix.duration) line.setAttribute('aria-current', 'true');
    else line.removeAttribute('aria-current');
  }
  updateTransport();
}

async function prepareMix() {
  if (mix) return mix;
  const pending = mixPromise ??= mixBook(book);
  try {
    const result = await pending;
    if (mixPromise !== pending) throw new Error('Kertomus vaihtui.');
    if (!mix) {
      mix = result;
      mixUrl = URL.createObjectURL(result.audio);
      player.src = mixUrl;
    }
    return mix;
  } catch (error) {
    if (mixPromise === pending) mixPromise = null;
    throw error;
  }
}

function listen(turnId) {
  if (busy) return;
  if (!turnId && !player.paused) {
    player.pause();
    return;
  }
  run('Valmistellaan luentaa…', async () => {
    const hadMix = Boolean(mix);
    const result = await prepareMix();
    const scene = book.scenes[page];
    const track = turnId ? result.tracks.find(track => track.turn === turnId)
      : scene && result.tracks.find(track => track.scene === scene.id);
    if (scene && !track) throw new Error('Tässä kohtauksessa ei vielä ole luentaa.');
    if (!active || mode !== 'reader') { status(); return; }
    if (track && (!hadMix || turnId || player.ended)) player.currentTime = track.start;
    if (page < 0) player.currentTime = 0;
    await player.play();
    followTime(true);
    status(allVoiced() ? '' : 'Kuuntelu toistaa ne vuorot, joihin on lisätty ääni.');
  });
}

player.addEventListener('timeupdate', () => followTime(!player.paused));
player.addEventListener('pause', updateTransport);
player.addEventListener('play', updateTransport);
player.addEventListener('ended', () => followTime(false));
$('scrub').addEventListener('input', () => {
  if (!mix) return;
  player.currentTime = Number($('scrub').value);
  followTime(true);
});
$('prev-scene').onclick = () => navigate(page - 1);
$('next-scene').onclick = () => navigate(page + 1);
$('play').onclick = () => listen();

async function selectBook(value, nextMode = 'reader', focus = false) {
  if (value === demo && nextMode === 'reader') await prepareDemo();
  resetMix();
  book = value;
  visualProject = null;
  page = -1;
  openScenes = new Set();
  localStorage.setItem(selectionKey, value === demo ? demoKey : value.id);
  await refreshBooks();
  setMode(nextMode);
  if (focus && busy) pendingFocus = $('show-' + nextMode);
  else if (focus) $('show-' + nextMode).focus();
}

function setMode(nextMode) {
  mode = nextMode;
  pauseAudio();
  for (const name of modes) {
    const selected = name === mode;
    $(name).hidden = !selected;
    $('show-' + name).setAttribute('aria-selected', String(selected));
    $('show-' + name).tabIndex = selected ? 0 : -1;
  }
  localStorage.setItem(selectionKey + ':tab', mode);
  $('show-editor').textContent = book === demo ? 'Muokkaa kopiota' : 'Muokkaa';
  if (mode === 'editor') renderEditor();
  else removeUrls(editingUrls);
  if (mode === 'reader') paintReader();
  if (mode === 'manuscript') renderManuscript();
  status();
}

$('workspace-tabs').addEventListener('keydown', event => {
  const index = modes.indexOf(event.target.id.replace(/^show-/, ''));
  const targets = { ArrowLeft: (index + 2) % modes.length, ArrowRight: (index + 1) % modes.length, Home: 0, End: modes.length - 1 };
  if (index < 0 || !Object.hasOwn(targets, event.key)) return;
  event.preventDefault();
  $('show-' + modes[targets[event.key]]).focus();
});
$('show-manuscript').onclick = () => setMode('manuscript');
$('show-reader').onclick = () => {
  if (book !== demo || demo.scenes.length) { setMode('reader'); return; }
  run('Ladataan demoa…', async () => {
    await prepareDemo();
    setMode('reader');
  });
};
$('show-editor').onclick = () => {
  if (book !== demo) { setMode('editor'); return; }
  run('Kopioidaan demo…', async () => {
    await prepareDemo();
    const copy = parseBook(demo);
    copy.title += ' – kopio';
    await db.put(copy);
    await selectBook(copy, 'editor', true);
  });
};
$('books').onchange = () => {
  const selected = $('books').value;
  run('Avataan kertomusta…', async () => {
    await save();
    const target = selected === demoKey ? demo : (await db.all()).find(item => item.id === selected);
    if (target) await selectBook(target);
  });
};
$('new-book').onclick = () => run('Luodaan kertomus…', async () => {
  await save();
  const draft = newBook();
  await db.put(draft);
  await selectBook(draft, 'manuscript', true);
});
$('import-book').onchange = () => {
  const file = $('import-book').files[0];
  $('import-book').value = '';
  if (!file) return;
  run('Tuodaan projektia…', async () => {
    if (file.size > limits.package) throw new Error('Projektitiedoston koko saa olla enintään 80 Mt.');
    const imported = parseBook(JSON.parse(await file.text()));
    await save();
    await db.put(imported);
    await selectBook(imported, 'editor', true);
    status('Projekti tuotu.');
  });
};
$('delete-book').onclick = () => {
  if (book === demo || !confirm(`Poistetaanko projekti ”${book.title}” tästä selaimesta?`)) return;
  run('Poistetaan projektia…', async () => {
    clearTimeout(saveTimer);
    await db.delete(book.id);
    await selectBook(demo, 'reader', true);
    status('Projekti poistettu.');
  });
};

function download(blob, extension) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = (book.title.trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'kuvakertomus') + extension;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
$('export-book').onclick = () => run('Kootaan projektitiedostoa…', async () => {
  download(await packageBook(book), '.kuvakertomus.json');
  status('Projektitiedosto on valmis.');
});
$('export-wav').onclick = () => run('Miksataan WAV-tiedostoa…', async () => {
  if (!allVoiced()) throw new Error('Lisää ääni kaikkiin kirjoitettuihin vuoroihin ennen vientiä.');
  download((await prepareMix()).audio, '.wav');
  status('WAV-tiedosto on valmis.');
});

function textField(label, value, onInput, maxLength, rows = 0, className = '') {
  const wrapper = element('label', label, className);
  const input = document.createElement(rows ? 'textarea' : 'input');
  if (rows) input.rows = rows;
  input.maxLength = maxLength;
  input.value = value;
  input.oninput = () => { onInput(input.value); changed(); };
  wrapper.append(input);
  return wrapper;
}

function propertyField(label, object, key, maxLength, rows, className) {
  return textField(label, object[key], value => { object[key] = value; }, maxLength, rows, className);
}

function selectField(label, value, options, onChange) {
  const wrapper = element('label', label);
  const input = document.createElement('select');
  input.replaceChildren(...options.map(([key, text]) => new Option(text, key)));
  input.value = value;
  input.onchange = () => { onChange(input.value); changed(); };
  wrapper.append(input);
  return wrapper;
}

function editStructure(work, audioChanged = true) {
  work();
  if (audioChanged) resetMix();
  changed();
  renderEditor();
}

function assetField(label, object, key, kind, { onReplace, generate, detail } = {}) {
  const card = element('div', '', 'asset-card');
  card.append(element('strong', label));
  const upload = element('label', object[key] ? 'Korvaa tiedosto' : 'Lisää tiedosto');
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = kind === 'image' ? '.png,.jpg,.jpeg,.webp' : '.wav,.mp3,.m4a,.ogg,.webm';
  input.onchange = () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    run('Tarkistetaan tiedostoa…', async () => {
      const blob = mediaFile(file, kind);
      if (kind === 'audio') await decodeAudio(blob);
      editStructure(() => { object[key] = blob; onReplace?.(); }, kind === 'audio');
      await save();
      status('Mediatiedosto lisätty.');
    });
  };
  upload.append(input);
  const controls = element('div', '', 'actions');
  if (object[key]) {
    const media = document.createElement(kind === 'image' ? 'img' : 'audio');
    media.src = mediaUrl(object[key], editingUrls);
    if (kind === 'image') media.alt = label;
    else { media.controls = true; media.preload = 'none'; }
    card.append(media);
    controls.append(button('Poista tiedosto', () => editStructure(() => {
      object[key] = null;
      onReplace?.();
    }, kind === 'audio')));
  }
  card.append(upload);
  if (generate) controls.append(button(generate.label, generate.run));
  if (controls.childElementCount) card.append(controls);
  if (detail) card.append(element('p', detail));
  return card;
}

const currentProjectId = () => {
  const value = Number(book.manuscript?.projectId || localStorage.getItem('skriptlab_active_project_id'));
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error('Tuo SkriptLabin käsikirjoitus tai valitse yksi Tekstini-näkymässä.');
  return value;
};

const canIllustrate = () => ['cover_illustration', 'video'].some(canUse);

function generateImage(object, field, prompt, label, reference = false) {
  run('Luodaan kuvitusta…', async () => {
    if (!visualProject || visualProject.id !== currentProjectId() || !book.visualChapter) {
      throw new Error('Lataa aktiivisen käsikirjoituksen luvut kirjasi tiedoissa ja valitse kuvituksen lähdeluku.');
    }
    if (!prompt?.trim()) throw new Error('Kirjoita ensin kuvan kuvaus.');
    const projectId = visualProject.id;
    const existing = book.referenceAsset;
    const useReference = !reference && existing?.project === projectId && existing?.id;
    const models = await request('/models/image');
    const model = models.find(model => model.provider === 'gemini' && model.is_default)
      || models.find(model => model.provider === 'gemini')
      || (!useReference && models.find(model => model.is_default))
      || (!useReference && models[0]);
    if (!model) throw new Error('Kuvamallia ei ole käytettävissä näillä käyttöoikeuksilla.');
    const result = await request(`/projects/${projectId}/visual-images`, {
      method: 'POST',
      body: {
        client_request_id: id(), model: model.provider + ':' + model.model_name,
        visual_kind: reference ? 'character' : 'scene', section_label: label,
        chapter_custom_id: book.visualChapter, prompt, aspect_ratio: '16:9',
        image_size: '1K', use_analysis: false, use_project_memory: false,
        reference_images: useReference ? [{ asset_id: existing.id, label: 'Hahmojen ulkoasu' }] : []
      }
    });
    if (!/^data:image\/(jpeg|png|webp);base64,/i.test(result.data_url || '')) {
      throw new Error('Kuvamalli ei palauttanut kelvollista kuvaa.');
    }
    const blob = mediaFile(await (await fetch(result.data_url)).blob(), 'image');
    editStructure(() => {
      object[field] = blob;
      if (reference) book.referenceAsset = { project: projectId, id: result.id };
    }, false);
    await save();
    status('Kuvitus valmis.');
  });
}

function renderBookFields() {
  const fields = $('book-fields');
  const coverPrompt = propertyField('Kansikuvan kuvaus', book, 'coverPrompt', 1800, 3);
  const cover = assetField('Kansikuva', book, 'cover', 'image', {
    generate: canIllustrate() ? {
      label: 'Luo kansikuva',
      run: () => generateImage(book, 'cover', book.coverPrompt, book.title || 'Kansi')
    } : null
  });
  cover.prepend(coverPrompt);
  const reference = assetField('Hahmoviite', book, 'reference', 'image', {
    onReplace: () => { book.referenceAsset = null; },
    generate: canIllustrate() ? {
      label: 'Luo hahmoviite',
      run: () => generateImage(book, 'reference', book.referencePrompt, book.title || 'Hahmoviite', true)
    } : null,
    detail: book.referenceAsset ? 'Palvelussa luotu hahmoviite välitetään samasta käsikirjoituksesta tehtäville kuville.'
      : 'Lisätty kuva toimii työtilan visuaalisena mallina. Tässä luotu hahmoviite välitetään myös kuvamallille.'
  });
  reference.prepend(propertyField('Hahmojen ulkoasu ja kuvitustyyli', book, 'referencePrompt', 1800, 3));
  const music = assetField('Taustamusiikki', book, 'music', 'audio');
  const volume = element('label', 'Musiikin taso ');
  const gain = document.createElement('input');
  const gainOutput = element('output', Math.round(book.musicGain * 100) + ' %');
  gain.type = 'range';
  gain.min = '0';
  gain.max = '35';
  gain.value = String(Math.round(book.musicGain * 100));
  gain.oninput = () => {
    book.musicGain = Number(gain.value) / 100;
    gainOutput.value = gain.value + ' %';
    resetMix();
    changed();
  };
  volume.append(gainOutput, gain);
  music.append(volume);
  fields.replaceChildren(
    textField('Nimi', book.title, value => {
      book.title = value;
      $('books').selectedOptions[0].textContent = value || 'Nimetön kertomus';
    }, 160), propertyField('Kirjailija', book, 'author', 120),
    propertyField('Esittely', book, 'description', 1400, 3),
    propertyField('Lähde ja tuotantotiedot', book, 'source', 800, 3)
  );
  if (canIllustrate()) {
    const context = element('div', '', 'full asset-card');
    context.append(element('p', 'Tekoälykuvitus käyttää aktiivista SkriptLab-käsikirjoitusta. Valitse sille lähdeluku.'));
    context.append(button('Lataa aktiivisen käsikirjoituksen luvut', () => run('Ladataan luvut…', async () => {
      const project = await request('/projects/' + currentProjectId());
      const chapters = (project.chapters || []).filter(chapter => chapter.paragraphs?.some(text => text.trim())
        && (!chapter.kind || chapter.kind === 'main'));
      if (!chapters.length) throw new Error('Aktiivisessa käsikirjoituksessa ei ole tekstillistä lukua.');
      visualProject = { id: project.id, title: project.title, chapters };
      if (book.visualProjectId !== project.id || !chapters.some(chapter => chapter.id === book.visualChapter)) {
        book.visualProjectId = project.id;
        book.visualChapter = chapters[0].id;
        changed();
      }
      renderEditor();
      status('Luvut ladattu.');
    })));
    if (visualProject) {
      context.append(selectField(visualProject.title + ' · Lähdeluku', book.visualChapter,
        visualProject.chapters.map(chapter => [chapter.id, chapter.toc_title || chapter.title || chapter.id]), value => {
          book.visualChapter = value;
        }));
    }
    fields.append(context);
  }
  fields.append(cover, reference, music);
}

function renderRoles() {
  $('roles').replaceChildren(...book.roles.map(role => {
    const row = element('div', '', 'role-row');
    const remove = button('Poista', () => {
      if (book.scenes.some(scene => scene.turns.some(turn => turn.role === role.id))) {
        status('Vaihda rooli ensin niissä vuoroissa, joissa se on käytössä.', true);
        return;
      }
      editStructure(() => { book.roles = book.roles.filter(item => item.id !== role.id); }, false);
    });
    remove.disabled = book.roles.length === 1;
    remove.setAttribute('aria-label', `Poista rooli ${role.name || 'Nimetön rooli'}`);
    row.append(textField('Roolin nimi', role.name, value => {
      role.name = value;
      for (const option of $('scenes').querySelectorAll('select option')) {
        if (option.value === role.id) option.textContent = value || 'Nimetön rooli';
      }
    }, 80), selectField('Gemini-ääni', role.voice, voices.map(voice => [voice, voice]), value => { role.voice = value; }), remove);
    return row;
  }));
  $('add-role').disabled = book.roles.length >= limits.roles;
}

$('add-role').onclick = () => editStructure(() => {
  book.roles.push({ id: id(), name: 'Uusi rooli', voice: voices[book.roles.length % voices.length] });
}, false);

function makeSpeech(scene, turns) {
  run('Valmistellaan puhesynteesiä…', async () => {
    const projectId = currentProjectId();
    if (turns.some(turn => !turn.text.trim() || turn.text.trim().length > 700)) {
      throw new Error('Puhesynteesin vuorossa voi olla 1–700 merkkiä. Jaa pitkä teksti useaan vuoroon.');
    }
    const models = await request('/audio/tts-models');
    if (!models.configured || !models.models.some(model => model.model_name === models.default_model)) {
      throw new Error('Gemini-puhesynteesiä ei ole käytettävissä näillä käyttöoikeuksilla.');
    }
    resetMix();
    for (const [index, turn] of turns.entries()) {
      const role = book.roles.find(role => role.id === turn.role);
      status(`Luetaan kohtaus ”${scene.title}” · ${index + 1}/${turns.length}`);
      const audio = await request('/audio/gemini-tts-preview', {
        method: 'POST', blob: true,
        body: {
          project_id: projectId, text: turn.text.trim(), voice_name: role.voice,
          model_id: models.default_model,
          production_prompt: 'Lue vuoro tarkasti alkuperäisellä kielellä roolissa ' + role.name + '. Käytä luontevaa tempoa ja selkeää artikulaatiota.',
          idempotency_key: id()
        }
      });
      const clip = mediaFile(audio, 'audio');
      await decodeAudio(clip);
      turn.audio = clip;
      await save();
      renderEditor();
      busyControls(true);
    }
    status('Luenta valmis.');
  });
}

function orderActions(label, items, index) {
  const controls = element('div', '', 'actions');
  for (const [offset, arrow, direction] of [[-1, '↑', 'ylös'], [1, '↓', 'alas']]) {
    const position = index + offset;
    const control = button(arrow, () => editStructure(() => {
      [items[index], items[position]] = [items[position], items[index]];
    }));
    control.setAttribute('aria-label', `Siirrä ${label} ${direction}`);
    control.title = `Siirrä ${label} ${direction}`;
    control.disabled = position < 0 || position >= items.length;
    controls.append(control);
  }
  return controls;
}

function renderTurn(scene, turn, index) {
  const card = element('div', '', 'turn-card');
  const header = element('div', '', 'turn-header');
  const role = selectField('Rooli', turn.role, book.roles.map(role => [role.id, role.name || 'Nimetön rooli']), value => {
    turn.role = value;
    if (turn.audio) editStructure(() => { turn.audio = null; });
  });
  const remove = button('Poista vuoro', () => {
    if ((turn.text.trim() || turn.audio) && !confirm('Poistetaanko puheenvuoro ja sen luenta?')) return;
    editStructure(() => { scene.turns.splice(index, 1); });
  }, 'danger');
  header.append(role, orderActions('vuoro', scene.turns, index), remove);
  const asset = () => assetField('Luenta', turn, 'audio', 'audio', {
    generate: canUse('audio') ? { label: turn.audio ? 'Luo luenta uudelleen' : 'Luo luenta', run: () => makeSpeech(scene, [turn]) } : null
  });
  let audioField = asset();
  const text = textField('Vuoron teksti', turn.text, value => {
    turn.text = value;
    if (turn.audio) {
      turn.audio = null;
      resetMix();
      const replacement = asset();
      audioField.replaceWith(replacement);
      audioField = replacement;
    }
    updateTransport();
  }, limits.text, 3);
  card.append(header, text, audioField);
  return card;
}

function renderScene(scene, index) {
  const panel = element('details', '', 'panel');
  panel.open = openScenes.has(scene.id);
  panel.addEventListener('toggle', () => {
    if (!panel.isConnected) return;
    if (panel.open) openScenes.add(scene.id);
    else openScenes.delete(scene.id);
  });
  const title = element('summary', `${index + 1}. ${scene.title || 'Nimetön kohtaus'}`);
  const body = element('div', '', 'panel-body');
  const toolbar = orderActions('kohtaus', book.scenes, index);
  const remove = button('Poista kohtaus', () => {
    if (!confirm(`Poistetaanko kohtaus ”${scene.title}” ja sen media?`)) return;
    editStructure(() => {
      book.scenes.splice(index, 1);
      book.targetPages = book.scenes.length;
      openScenes.delete(scene.id);
      page = -1;
    });
  }, 'danger');
  remove.disabled = book.scenes.length <= 1;
  toolbar.append(remove);
  const image = assetField('Kohtauskuva', scene, 'image', 'image', {
    generate: canIllustrate() ? {
      label: 'Luo kohtauskuva', run: () => generateImage(scene, 'image', scene.prompt, scene.title || 'Kohtaus')
    } : null
  });
  image.prepend(propertyField('Kuvan kuvaus', scene, 'prompt', 1800, 3));
  const turns = element('div', '', 'turn-list');
  turns.append(...scene.turns.map((turn, index) => renderTurn(scene, turn, index)));
  const add = button('Lisää vuoro', () => editStructure(() => {
    scene.turns.push(newTurn(book.roles[0].id));
  }));
  add.disabled = book.scenes.reduce((sum, scene) => sum + scene.turns.length, 0) >= limits.turns;
  const turnControls = element('div', '', 'actions');
  turnControls.append(add);
  if (canUse('audio')) turnControls.append(button('Luo kohtauksen puuttuvat luennat', () => {
    const missing = scene.turns.filter(turn => turn.text.trim() && !turn.audio);
    if (!missing.length) { status('Kohtauksen kirjoitetut vuorot on jo luettu.'); return; }
    makeSpeech(scene, missing);
  }));
  body.append(toolbar, textField('Kohtauksen otsikko', scene.title, value => {
    scene.title = value;
    title.textContent = `${index + 1}. ${value || 'Nimetön kohtaus'}`;
  }, 160), image, propertyField('Kuvateksti', scene, 'caption', 500), turns, turnControls);
  panel.append(title, body);
  return panel;
}

function renderEditor() {
  removeUrls(editingUrls);
  renderBookFields();
  renderRoles();
  $('scenes').replaceChildren(...book.scenes.map(renderScene));
  $('add-scene').disabled = book.scenes.length >= limits.scenes;
  $('page-editor-title').textContent = `Sivut (${book.scenes.length})`;
  updateTransport();
}

$('add-scene').onclick = () => editStructure(() => {
  const scene = newScene(`Sivu ${book.scenes.length + 1}`, [newTurn(book.roles[0].id)]);
  openScenes.add(scene.id);
  book.scenes.push(scene);
  book.targetPages = book.scenes.length;
});

function setupBook() {
  const draft = book === demo ? starter : book;
  draft.manuscript ??= newManuscript();
  draft.targetPages ??= draft.scenes.length;
  return draft;
}

function editManuscript() {
  if (book === demo) {
    resetMix();
    page = -1;
    book = starter;
    starter = newBook();
    localStorage.setItem(selectionKey, book.id);
    $('books').add(new Option(book.title, book.id, false, true));
    $('show-editor').textContent = 'Muokkaa';
  }
  return setupBook();
}

function updateManuscriptInfo() {
  const { manuscript } = setupBook();
  const count = manuscript.text.length;
  $('source-info').textContent = [manuscript.filename, count ? count.toLocaleString('fi-FI') + ' merkkiä' : ''].filter(Boolean).join(' · ');
  $('ai-pages').disabled = !manuscript.text.trim();
}

function renderManuscript() {
  const { manuscript, targetPages } = setupBook();
  $('script').value = manuscript.text;
  $('target-pages').value = String(targetPages);
  $('ai-option').hidden = !canUse('write_edit');
  updateManuscriptInfo();
}

$('script').oninput = () => {
  editManuscript().manuscript.text = $('script').value;
  changed();
  updateManuscriptInfo();
};

$('target-pages').oninput = () => {
  const count = $('target-pages').valueAsNumber;
  if (!validPageCount(count)) return;
  editManuscript().targetPages = count;
  changed();
};

async function acceptManuscript(text, source = {}) {
  if (typeof text !== 'string' || !text.trim()) throw new Error('Käsikirjoituksesta ei löytynyt tekstiä.');
  if (text.length > limits.manuscript) {
    throw new Error('Käsikirjoituksen enimmäispituus on 500 000 merkkiä. Tuo lyhyempi katkelma.');
  }
  const manuscript = {
    ...newManuscript(), text, filename: String(source.filename || '').slice(0, 255),
    title: String(source.title || '').slice(0, 160), author: String(source.author || '').slice(0, 120)
  };
  if (Number.isSafeInteger(source.projectId) && source.projectId > 0) manuscript.projectId = source.projectId;
  if (book === demo) {
    const draft = { ...starter, manuscript };
    await db.put(draft);
    starter = newBook();
    await selectBook(draft, 'manuscript');
  } else {
    await save();
    const updated = { ...book, manuscript };
    await db.put(updated);
    book = updated;
    visualProject = null;
    renderManuscript();
  }
  status('Käsikirjoitus tuotu.');
}

$('import-manuscript').onchange = () => {
  const file = $('import-manuscript').files[0];
  $('import-manuscript').value = '';
  if (!file) return;
  if (setupBook().manuscript.text.trim() && !confirm('Korvataanko nykyinen käsikirjoitusteksti tiedoston tekstillä?')) return;
  run('Luetaan käsikirjoitusta…', async () => {
    if (/\.(txt|md)$/iu.test(file.name)) {
      if (file.size > limits.manuscript * 4) throw new Error('Tiedosto on liian suuri tähän työtilaan.');
      const bytes = await file.arrayBuffer();
      let text;
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
      catch { text = new TextDecoder('windows-1252').decode(bytes); }
      await acceptManuscript(text, { filename: file.name, title: file.name.replace(/\.[^.]+$/u, '') });
      return;
    }
    const form = new FormData();
    form.append('file', file);
    const result = await request('/import/text', { method: 'POST', body: form });
    await acceptManuscript(result.text, { filename: result.filename || file.name, title: result.title });
  });
};

$('load-sources').onclick = () => run('Ladataan käsikirjoitukset…', async () => {
  const projects = await request('/projects?summary=true');
  if (!projects.length) throw new Error('SkriptLabista ei löytynyt käsikirjoituksia.');
  const options = projects.map(project => new Option(project.title || 'Nimetön käsikirjoitus', project.id));
  $('source-project').replaceChildren(...options);
  const preferred = String(setupBook().manuscript.projectId || localStorage.getItem('skriptlab_active_project_id') || '');
  if (options.some(option => option.value === preferred)) $('source-project').value = preferred;
  $('source-choice').hidden = false;
  status();
});

$('import-source').onclick = () => {
  const selected = Number($('source-project').value);
  if (!Number.isSafeInteger(selected) || selected <= 0) return;
  if (setupBook().manuscript.text.trim() && !confirm('Korvataanko nykyinen käsikirjoitusteksti valitulla käsikirjoituksella?')) return;
  run('Tuodaan käsikirjoitusta…', async () => {
    const project = await request('/projects/' + selected);
    const text = (project.chapters || []).filter(chapter => chapter.paragraphs?.some(paragraph => paragraph.trim())).map(chapter => {
      const heading = (chapter.toc_title || chapter.title || '').replace(/\s+/gu, ' ').trim();
      return [heading ? '# ' + heading : '', ...chapter.paragraphs].filter(Boolean).join('\n\n');
    }).join('\n\n');
    await acceptManuscript(text, {
      filename: project.title, title: project.title,
      author: project.author === 'Tuntematon' ? '' : project.author, projectId: selected
    });
  });
};

function requestedPages() {
  const count = $('target-pages').valueAsNumber;
  if (!validPageCount(count)) throw new Error('Anna kokonaislukuna 1–24 sivua.');
  return count;
}

function canReplacePages() {
  return book === demo || !book.scenes.some(scene => scene.image || scene.prompt || scene.caption
    || scene.turns.some(turn => turn.text.trim() || turn.audio))
    || confirm('Korvataanko nykyiset sivut, roolit ja sivuille liitetty media?');
}

async function applyDraft(draft) {
  await save();
  const destination = setupBook();
  const { manuscript } = destination;
  const next = {
    ...destination, roles: draft.roles, scenes: draft.scenes, targetPages: draft.targetPages,
    author: destination.author || manuscript.author,
    description: destination.description || draft.description,
    coverPrompt: destination.coverPrompt || draft.coverPrompt,
    referencePrompt: destination.referencePrompt || draft.referencePrompt
  };
  if (!destination.title.trim() || destination.title === 'Uusi kuvakertomus') {
    next.title = manuscript.title || draft.title;
  }
  await db.put(next);
  if (book === demo) starter = newBook();
  await selectBook(next, 'editor', true);
  openScenes.add(next.scenes[0].id);
  renderEditor();
}

$('manual-pages').onclick = () => {
  if (!canReplacePages()) return;
  run('Jaetaan käsikirjoitusta sivuille…', async () => {
    const count = requestedPages();
    await applyDraft(manuscriptToPages(setupBook().manuscript.text, count));
    status(count === 1 ? 'Yksi sivu valmis muokattavaksi.' : `${count} sivua valmiina muokattavaksi.`);
  });
};

async function aiPageDraft(manuscript, count) {
  const usage = await request('/usage/me');
  const action = api.getSnapshot()?.actions?.['text.improve'];
  const actionLimit = action?.max_input_chars || (user.access_plan_key === 'writer_basic' ? 5000 : Infinity);
  const inputLimit = Math.min(14000, actionLimit, usage.max_short_ai_chars || 14000);
  if (inputLimit < 400) throw new Error('Tilin tekstimallin merkkiraja on liian pieni sivuluonnokselle.');
  const accountRemaining = Number.isInteger(usage.monthly_short_ai_limit) && Number.isInteger(usage.monthly_short_ai_used)
    ? usage.monthly_short_ai_limit - usage.monthly_short_ai_used : Infinity;
  const activeId = Number(localStorage.getItem('skriptlab_active_project_id'));
  const projectId = manuscript.projectId || activeId;
  const bookRemaining = projectId === activeId && Number.isInteger(action?.remaining) ? action.remaining : Infinity;
  let remaining = Math.min(accountRemaining, bookRemaining);
  const edit = async (text, prompt, maxTokens) => {
    if (remaining <= 0) throw new Error('Tekstimallin käyttökerrat ovat täynnä.');
    const result = await request('/edit', {
      method: 'POST', body: {
        text, prompt, purpose: 'write_edit', temperature: 0.28, max_output_tokens: maxTokens,
        ...(Number.isSafeInteger(projectId) && projectId > 0 ? { project_id: projectId } : {})
      }
    });
    remaining--;
    if (typeof result.edited_text !== 'string' || !result.edited_text.trim()) throw new Error('Tekstimalli palautti tyhjän vastauksen.');
    return result.edited_text.trim();
  };

  let source = manuscript.text.trim();
  while (source.length > inputLimit) {
    const parts = splitText(source, inputLimit);
    if (parts.length + 1 > remaining) {
      throw new Error('Käsikirjoituksen sovitus vaatisi enemmän tekstimallin käyttökertoja kuin tilillä on jäljellä.');
    }
    const target = Math.min(1100, Math.max(160, Math.floor(inputLimit * 0.76 / parts.length)));
    const summaries = [];
    for (const [index, part] of parts.entries()) {
      status(`Jäsennetään käsikirjoitusta · osa ${index + 1}/${parts.length}`);
      summaries.push(await edit(part, `Tiivistä tämä käsikirjoituksen osa samalla kielellä noin ${target} merkkiin. Säilytä tapahtumajärjestys, olennaiset roolit, paikat ja seuraaviin osiin vaikuttavat yksityiskohdat. Palauta pelkkä tiivistelmä.`, Math.ceil(target / 2) + 120));
    }
    const compressed = summaries.join('\n\n');
    if (compressed.length >= source.length) throw new Error('Tekstimalli ei pystynyt tiivistämään käsikirjoitusta sivuluonnokseen.');
    source = compressed;
  }
  status(`Luodaan ${count} sivun tekoälyluonnosta…`);
  return parseAiDraft(await edit(source, [
    `Tee täsmälleen ${count} sivun kuvitettu ja kuunneltava lukuversio käsikirjoituksen kielellä. Kansi on erillinen. Säilytä tapahtumien järjestys ja henkilöhahmot. Tiivistä sivumäärän mukaan. Älä keksi uusia käänteitä.`,
    'Palauta pelkkä JSON-olio. Avaimet ovat title, description, coverPrompt, referencePrompt, roles ja pages.',
    'Kirjoita esittely tekstiin description. Kuvaa kansikuva kentässä coverPrompt ja hahmojen yhteinen visuaalinen viite kentässä referencePrompt. Kuvissa ei ole tekstiä.',
    `Roolit ovat olioita {"name":"Kertoja","voice":"Charon"}. Anna samalle roolille sama nimi aina. Käytä eri rooleille eri ääniä tästä luettelosta: ${voices.join(', ')}.`,
    'Jokainen sivu sisältää kentät title, caption, illustrationPrompt ja turns. Anna kuvalle kuvateksti ja konkreettinen kuvaus. Turns sisältää 1–4 lyhyttä oliota muodossa {"role":"Kertoja","text":"Luettava vuoro"}. Käytä roolin tarkkaa nimeä. Pidä yksittäinen vuoro alle 300 merkissä.'
  ].join('\n'), Math.min(9500, 1800 + 320 * count)), count);
}

$('ai-pages').onclick = () => {
  if (!canReplacePages()) return;
  run('Valmistellaan tekoälyluonnosta…', async () => {
    const count = requestedPages();
    const { manuscript } = setupBook();
    if (!manuscript.text.trim()) throw new Error('Lisää ensin käsikirjoitusteksti.');
    await save();
    await applyDraft(await aiPageDraft(manuscript, count));
    status(`${count} sivun luonnos valmis. Tarkista tiedot ja sivut muokkausnäkymässä.`);
  });
};

window.addEventListener('message', event => {
  if (event.origin !== location.origin || event.source !== window.parent || event.data?.type !== 'skriptlab:kuvakertomus-active') return;
  active = Boolean(event.data.active);
  if (!active) pauseAudio();
  if (event.data.theme) document.documentElement.dataset.theme = event.data.theme;
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseAudio();
});
window.addEventListener('storage', event => {
  if (event.key !== auth.tokenKey || event.newValue === token) return;
  pauseAudio();
  location.replace('login.html');
});
window.addEventListener('pagehide', () => {
  if (saveTimer && book && book !== demo && auth.getToken() === token) db.put(book).catch(() => {});
});

async function init() {
  if (!auth.requireLogin()) return;
  try {
    if (window.parent !== window) document.documentElement.dataset.theme = window.parent.document.documentElement.dataset.theme || 'light';
    user = await request('/auth/me');
    if (!canUse('audio')) throw new Error('Kuvakertomus edellyttää Audiotuotannon käyttöoikeutta.');
    selectionKey = 'skriptlab-kuvakertomus-active:' + user.id;
    db = await openBooks(user.id);
    const current = localStorage.getItem(selectionKey);
    const saved = current && current !== demoKey ? (await db.all()).find(item => item.id === current) : null;
    const lastTab = localStorage.getItem(selectionKey + ':tab');
    const initialMode = modes.includes(lastTab) && (lastTab !== 'editor' || saved) ? lastTab
      : (saved || current === demoKey ? 'reader' : 'manuscript');
    await selectBook(saved || demo, initialMode);
    $('loading').hidden = true;
    $('workspace').hidden = false;
  } catch (error) {
    $('loading').textContent = error.message || 'Kuvakertomusta ei saatu avattua.';
    $('loading').classList.add('notice', 'error');
  }
}
$('new-book').disabled = $('import-book').disabled = true;
init().then(() => {
  if (!$('workspace').hidden) $('new-book').disabled = $('import-book').disabled = false;
});
