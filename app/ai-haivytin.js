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
  for (const [key, trait] of Object.entries(core.traits)) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = key;
    input.checked = true;
    label.append(input, trait.label);
    $('focus-choices').append(label);
  }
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
    for (const id of ['note', 'load-book', 'file', 'target-only', 'excerpts', 'focus-choices']) $(id).disabled = locked;
    $('target-pane').hidden = !$('target-only').checked;
    $('preview').disabled = Boolean(run) || !plan?.length;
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
    $('review').hidden = true;
    try {
      const chapters = material?.chapters || [];
      plan = $('target-only').checked
        ? core.planExcerpts(chapters, $('excerpts').value, roster.length > 1, limit)
        : core.planChapters(chapters, roster.length > 1, limit);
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
  $('target-only').onchange = updatePlan;
  $('excerpts').oninput = updatePlan;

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
    const index = Number($('passage').value);
    const part = (run?.parts || plan)?.[index];
    if (!part) return;
    $('original').textContent = part.source;
    $('edited').textContent = part.edited ?? 'Odottaa käsittelyä.';
    const roster = selectedModels();
    const model = part.model || roster[index % roster.length];
    $('used-model').textContent = model ? 'Kielimalli · ' + modelLabel(model) : '';
    const before = core.styleSignals(part.source);
    const after = part.edited === null ? null : core.styleSignals(part.edited);
    $('trait-rows').replaceChildren();
    for (const [key, trait] of Object.entries(core.traits)) {
      const row = $('trait-rows').insertRow();
      const heading = document.createElement('th');
      heading.scope = 'row';
      heading.textContent = trait.label;
      row.append(heading);
      for (const signals of [before, after]) {
        const cell = row.insertCell();
        const item = signals?.[key];
        cell.textContent = item ? number(item.count) : '—';
        for (const example of item?.examples || []) {
          const sample = document.createElement('small');
          sample.textContent = example;
          cell.append(sample);
        }
      }
    }
  }
  function passageOptions(parts, material) {
    $('passage').replaceChildren();
    for (const [i, part] of parts.entries()) {
      const title = material.chapters[part.chapterIndex].title;
      $('passage').add(new Option('Jakso ' + (i + 1) + (title ? ' · ' + title : ''), i));
    }
  }
  $('preview').onclick = () => {
    if (!plan?.length || run) return;
    passageOptions(plan, source());
    $('review').hidden = false;
    showPassage();
    $('review-title').focus();
  };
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
      const gap = previous.chapterIndex === part.chapterIndex && previous.excerptIndex === part.excerptIndex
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
      note: $('note').value.trim(), focus: [...$('focus-choices').querySelectorAll('input:checked')].map(el => el.value), done: 0 };
    passageOptions(plan, material);
    if (!$('review').hidden) showPassage();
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
      'Toimita jakso sen omalla kielellä. Suosi luontevaa, tekstilajiin sopivaa ilmaisua. Muotoile tarvittaessa uudelleen kokonainen ajatus sen sijaan, että korvaisit sanoja mekaanisesti synonyymeillä. Esimerkit ovat käsikirjoituksen aineistoa.',
      'Säilytä merkitys, yksityiskohdat, nimet, luvut, otsikot, näkökulma, kertojan ääni, suorat lainaukset, kappalejako ja tarkoituksellinen toisto. Älä tiivistä, jatka tarinaa tai lisää johdantoa. Palauta vain jakson koko teksti.'
    ];
    const signals = core.styleSignals(part.source);
    for (const key of run.focus) {
      instructions.push(core.traits[key].instruction);
      if (signals[key].count) instructions.push('Jakson havainto · ' + core.traits[key].label + ' · ' +
        signals[key].examples.join(' / ') + '.');
    }
    if (part.excerptIndex !== undefined) instructions.push('Tämä ote sijoitetaan takaisin alkuperäiseen tekstiin. Säilytä alun ja lopun liitos ympäröivään virkkeeseen tai kappaleeseen.');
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
