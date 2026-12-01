// SkriptLabAuth uses the API root of the current application page.
const apiUrl = path => window.SKRIPTLAB_CONFIG.API_BASE_URL + path;

(() => {
  'use strict';
  const auth = window.SkriptLabAuth;
  if (!auth.requireLogin()) return;
  const accountToken = auth.getToken();
  const access = window.SkriptLabBookAccess;
  const core = window.SkriptLabHaivytin;
  const { modelRef, modelLabel } = window.SkriptLabTextModelSettings;
  const $ = id => document.getElementById(id);
  const number = n => n.toLocaleString('fi-FI');
  const percent = new Intl.NumberFormat('fi-FI', { style: 'percent', maximumFractionDigits: 1 });
  let models = [], book = null, plan = null, run = null;
  let loading = false, running = false, pauseRequested = false;

  function status(text, error = false) {
    $('status').textContent = text;
    $('status').classList.toggle('error', error);
  }
  function checkSession() {
    if (auth.getToken() !== accountToken) {
      window.location.replace('login.html');
      throw new Error('Kirjaudu uudelleen.');
    }
  }
  window.addEventListener('storage', event => {
    if (!event.key || event.key === auth.tokenKey) checkSession();
  });
  const isBook = () => document.querySelector('[name="scope"]:checked').value === 'book';
  function source() {
    return isBook() ? book : { title: '', author: '', chapters: [{ title: '', text: $('draft').value }] };
  }
  function selectedModels() {
    return [$('model').value, $('alternate').value].filter(Boolean).map(ref => models.find(m => modelRef(m) === ref)).filter(Boolean);
  }
  function controls() {
    const locked = Boolean(run) || loading;
    $('source-choice').disabled = locked;
    $('draft').readOnly = locked;
    for (const id of ['note', 'load-book', 'file']) $(id).disabled = locked;
    $('model').disabled = locked || !models.length;
    $('alternate').disabled = locked || models.length < 2;
    $('sample-pane').hidden = isBook();
    $('book-pane').hidden = !isBook();
    $('start').disabled = running || loading || !plan?.length || !models.length;
    $('start').hidden = Boolean(run && (running || run.done === run.parts.length));
    $('start').textContent = run ? 'Jatka käsittelyä' : 'Aloita muokkaus';
    $('pause').hidden = !running;
    $('pause').disabled = pauseRequested;
    $('reset').hidden = !run || running;
    $('download').disabled = !run?.done;
  }
  function updatePlan() {
    const material = source();
    const roster = selectedModels();
    const limit = Math.min(4200, ...roster.map(m => m.max_input_chars).filter(n => n > 0));
    try {
      plan = core.planChapters(material?.chapters || [], roster.length > 1, limit);
      const words = plan.reduce((n, p) => n + core.wordCount(p.source), 0);
      $('plan').textContent = plan.length
        ? number(words) + (words === 1 ? ' sana · ' : ' sanaa · ') +
          number(plan.length) + (plan.length === 1 ? ' mallikutsu' : ' mallikutsua') +
          (roster.length > 1 && plan.length === 1 ? ' · Jakso käsitellään ensimmäisellä mallilla.' : '')
        : '0 sanaa';
    } catch (error) {
      plan = null;
      $('plan').textContent = error.message;
    }
    controls();
  }
  function alternateOptions() {
    const previous = $('alternate').value;
    $('alternate').replaceChildren(new Option('Käytä yhtä mallia', ''));
    for (const model of models) {
      if (modelRef(model) !== $('model').value) $('alternate').add(new Option(modelLabel(model), modelRef(model)));
    }
    if ([...$('alternate').options].some(o => o.value === previous)) $('alternate').value = previous;
  }
  async function loadModels() {
    loading = true;
    controls();
    try {
      checkSession();
      const catalog = await access.request('/models/text?purpose=write_edit', { signal: AbortSignal.timeout(30000) });
      checkSession();
      models = catalog.filter(m => modelRef(m) && m.is_enabled !== false);
      if (!models.length) throw new Error('Tilillä ei ole käytettävissä tekstimalleja.');
      $('model').replaceChildren(...models.map(m => new Option(modelLabel(m), modelRef(m))));
      $('model').value = modelRef(models.find(m => m.is_default) || models[0]);
      alternateOptions();
      $('model-retry').hidden = true;
      status('');
    } catch (error) {
      models = [];
      $('model').replaceChildren(new Option('Ei malleja saatavilla', ''));
      $('model-retry').hidden = false;
      status('Malliluetteloa ei saatu käyttöön. ' + error.message, true);
    } finally { loading = false; updatePlan(); }
  }
  $('model').onchange = () => { alternateOptions(); updatePlan(); };
  $('model-retry').onclick = loadModels;
  $('alternate').onchange = updatePlan;
  $('source-choice').onchange = () => { status(''); updatePlan(); };
  $('draft').oninput = updatePlan;

  async function readBook(reader) {
    if (loading || run) return;
    loading = true;
    controls();
    status('Luetaan teosta…');
    try {
      checkSession();
      const next = await reader();
      checkSession();
      if (!next.chapters.some(c => c.text.trim())) throw new Error('Teoksessa ei ole muokattavaa tekstiä.');
      book = next;
      $('book-name').textContent = book.title + (book.projectId ? ' · ' + book.chapters.length + ' lukua' : '');
      status('Teos on valmis käsiteltäväksi.');
    } catch (error) {
      book = null;
      $('book-name').textContent = 'Valitse käsikirjoitus tai tekstitiedosto.';
      status(error.message, true);
    } finally { loading = false; updatePlan(); }
  }
  $('load-book').onclick = () => readBook(async () => {
    const projectId = access.projectId();
    if (!projectId) throw new Error('Avaa ensin käsikirjoitus Tekstini-näkymässä tai tuo TXT-tiedosto.');
    const current = window.parent.manuscriptData;
    const project = Number(current?.id) === projectId && current.chapters?.length
      ? current : await access.request('/projects/' + projectId, { signal: AbortSignal.timeout(30000) });
    if (projectId !== access.projectId()) throw new Error('Avoin käsikirjoitus vaihtui. Lue teos uudelleen.');
    return { projectId, title: project.title || 'Nimetön käsikirjoitus', author: project.author || '',
      chapters: project.chapters.map(c => ({ title: c.title || '', text: c.paragraphs.join('\n\n') })) };
  });
  $('file').onchange = () => {
    const file = $('file').files[0];
    if (file) readBook(async () => ({ filename: file.name, title: file.name, author: '',
      chapters: [{ title: '', text: await file.text() }] }));
    $('file').value = '';
  };

  function showPassage() {
    const part = run?.parts[Number($('passage').value)];
    if (!part) return;
    $('original').textContent = part.source;
    $('edited').textContent = part.edited ?? 'Odottaa käsittelyä.';
    $('used-model').textContent = 'Kielimalli · ' + modelLabel(part.model);
  }
  $('passage').onchange = showPassage;
  function showProgress() {
    $('progress').value = run.done;
    $('download').textContent = run.done === run.parts.length ? 'Lataa muokattu TXT' : 'Lataa keskeneräinen TXT';
    if (run.done) {
      $('review').hidden = false;
      $('download').disabled = false;
      showPassage();
    }
  }
  function reportText(group, key) {
    return group.parts.map((part, index) => {
      if (!index) return part[key];
      const previous = group.parts[index - 1];
      const gap = previous.chapterIndex === part.chapterIndex
        ? run.material.chapters[part.chapterIndex].text.slice(previous.end, part.start) : '\n\n';
      return gap + part[key];
    }).join('');
  }
  async function assess(text) {
    if (core.wordCount(text) < 1000) return { reason: 'Näytteessä on alle 1 000 sanaa.' };
    if (new Blob([text]).size > 512000) return { reason: 'Näyte ylittää tunnistimen 500 kt:n rajan.' };
    try {
      const response = await fetch(apiUrl('/api/ai-tunnistin/pika-arvio'), { method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, credentials: 'omit', cache: 'no-store',
        body: text, signal: AbortSignal.timeout(55000) });
      const data = await response.json();
      if (response.ok && data.words > 0 && Array.isArray(data.sections) && Array.isArray(data.observations)) return data;
      return { reason: typeof data.detail === 'string' ? data.detail : 'Tunnistin ei palauttanut arviota.' };
    } catch { return { reason: 'Yhteys tunnistimeen epäonnistui.' }; }
  }
  function addReport(group) {
    const row = group.row || document.createElement('details');
    const before = group.before, after = group.after;
    const line = document.createElement('summary');
    line.textContent = 'Jaksot ' + group.first + '–' + group.last + ' · ' +
      (before?.sections && after?.sections
        ? percent.format(core.markedShare(before)) + ' → ' + percent.format(core.markedShare(after))
        : before?.sections ? 'Alkuarvio valmis' : 'Alkuarvio puuttuu');
    row.replaceChildren(line);
    for (const [label, report] of [['Ennen', before], ['Jälkeen', after]]) {
      const p = document.createElement('p');
      p.textContent = label + ' · ' + (report?.summary || report?.reason || 'Odottaa muokkausta.');
      row.append(p);
      if (report?.sections) {
        const measured = document.createElement('p');
        measured.className = 'meta';
        measured.textContent = 'Erottuviksi merkittyjen jaksojen osuus näytteen sanoista ' +
          percent.format(core.markedShare(report)) + ' (' + number(report.words) + ' sanaa arvioitu).';
        row.append(measured);
        const list = document.createElement('ul');
        for (const item of report.observations) {
          const li = document.createElement('li');
          li.textContent = item.name + ' · ' + item.value + (item.example ? ' · ' + item.example : '');
          list.append(li);
        }
        if (list.childElementCount) row.append(list);
      }
    }
    if (!group.row) $('reports').append(row);
    group.row = row;
  }

  function begin() {
    const material = source(), roster = selectedModels();
    const groups = core.assessmentGroups(plan);
    plan.forEach((p, index) => {
      p.model = roster[index % roster.length];
      p.key = crypto.randomUUID();
      p.number = index + 1;
    });
    for (const group of groups) {
      group.first = group.parts[0].number;
      group.last = group.parts.at(-1).number;
    }
    run = { material, projectId: material.projectId || access.projectId(), parts: plan, groups,
      note: $('note').value.trim(), done: 0 };
    $('passage').replaceChildren(...plan.map(p => new Option('Jakso ' + p.number +
      (material.chapters[p.chapterIndex].title ? ' · ' + material.chapters[p.chapterIndex].title : ''), p.number - 1)));
    $('progress').max = plan.length;
    $('progress').hidden = false;
    showProgress();
  }
  function checkContext() {
    checkSession();
    if (run.projectId !== access.projectId()) throw new Error('Avoin projekti vaihtui. Palaa samaan projektiin jatkaaksesi käsittelyä.');
  }
  function promptFor(part, group) {
    const instructions = [
      'Muokkaa jakson ilmaisua sen omalla kielellä. Vaihtele luontevasti virkkeiden rytmiä ja aloituksia. Pura kaavamaisia rinnastuksia ja vaihda yleiset täyteilmaukset täsmällisiin sanoihin vain, jos se palvelee ajatusta.',
      'Säilytä merkitys, yksityiskohdat, nimet, luvut, otsikot, näkökulma, kertojan ääni, suorat lainaukset, kappalejako ja tarkoituksellinen toisto. Älä tiivistä, jatka tarinaa tai lisää johdantoa. Palauta vain jakson koko teksti.'
    ];
    if (run.note) instructions.push('Kirjoittajan tyyliohje: ' + run.note);
    const observations = group.before?.observations || [];
    if (observations.length) instructions.push('Tunnistimen havainnot laajemmasta näytteestä. Sovella vain tähän jaksoon osuvia havaintoja: ' +
      observations.map(o => o.name + (o.example && part.source.includes(o.example) ? ' (' + o.example + ')' : '')).join(', ') + '.');
    return instructions.join('\n');
  }
  async function processRun() {
    if (running || loading || !plan?.length) return;
    running = true;
    pauseRequested = false;
    try {
      if (!run) begin();
      controls();
      checkContext();
      for (const group of run.groups) {
        if (pauseRequested) break;
        if (!group.before) {
          status('Tarkistetaan alkuperäistä tekstiä · jaksot ' + group.first + '–' + group.last);
          group.before = await assess(reportText(group, 'source'));
          addReport(group);
        }
        for (const part of group.parts) {
          if (part.edited !== null) continue;
          if (pauseRequested) break;
          checkContext();
          status('Muokataan jaksoa ' + part.number + '/' + run.parts.length + ' · ' + modelLabel(part.model));
          const response = await access.request('/edit', { method: 'POST', signal: AbortSignal.timeout(240000),
            body: { project_id: run.projectId, purpose: 'write_edit', text: part.source, model: modelRef(part.model),
              prompt: promptFor(part, group), temperature: 0.55, max_output_tokens: 8000, idempotency_key: part.key } });
          checkSession();
          const edited = response?.edited_text?.trim();
          if (!edited) throw new Error('Kielimalli palautti tyhjän vastauksen. Jatka yrittääksesi jaksoa uudelleen.');
          part.edited = edited;
          run.done++;
          showProgress();
        }
        if (!group.after && group.parts.at(-1).edited !== null && (!pauseRequested || run.done === run.parts.length)) {
          status('Verrataan muokattua tekstiä · jaksot ' + group.first + '–' + group.last);
          group.after = await assess(reportText(group, 'edited'));
          addReport(group);
        }
      }
      status(run.done === run.parts.length ? 'Muokkaus valmis. Tarkista jaksot ja lataa muokattu teksti.'
        : 'Käsittely keskeytetty. Valmiina ' + run.done + '/' + run.parts.length + ' jaksoa.');
    } catch (error) {
      status((error.name === 'TimeoutError' ? 'Pyyntö aikakatkaistiin.' : error.message) +
        (run ? ' Valmiina ' + run.done + '/' + run.parts.length + ' jaksoa.' : ''), true);
    } finally { running = false; controls(); }
  }
  $('start').onclick = processRun;
  $('pause').onclick = () => { pauseRequested = true; controls(); status('Keskeytetään meneillään olevan pyynnön jälkeen.'); };
  $('reset').onclick = () => {
    if (run.done && !window.confirm('Aloitetaanko uusi käsittely? Tämän näkymän muokkaustulos poistuu.')) return;
    run = null;
    $('reports').replaceChildren();
    $('review').hidden = $('progress').hidden = true;
    status('');
    updatePlan();
  };
  $('download').onclick = () => {
    if (!run?.done) return;
    const { chapters, title, author, filename } = run.material;
    const partial = run.done < run.parts.length;
    const raw = core.exportText(chapters, run.parts, filename ? '' : title, author);
    const url = URL.createObjectURL(new Blob([raw], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = (title || 'Tekstikatkelma').replace(/\.txt$/i, '').replace(/[\\/:*?"<>|]/g, '-') +
      (partial ? '-keskenerainen' : '-muokattu') + '.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    if (partial) status('Keskeneräinen TXT ladattu. Käsittelemättömät jaksot ovat tiedostossa alkuperäisessä muodossaan.');
  };

  if (window.parent !== window) {
    const parentRoot = window.parent.document.documentElement;
    const syncTheme = () => { document.documentElement.dataset.theme = parentRoot.dataset.theme || 'light'; };
    syncTheme();
    new MutationObserver(syncTheme).observe(parentRoot, { attributes: true, attributeFilter: ['data-theme'] });
  }
  loadModels();
})();
