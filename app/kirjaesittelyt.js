const apiUrl = path => window.SKRIPTLAB_CONFIG.API_BASE_URL + path;

(() => {
  'use strict';
  const auth = window.SkriptLabAuth;
  if (!auth.requireLogin()) return;

  const themeRoot = window.parent.document.documentElement;
  const syncTheme = () => {
    document.body.dataset.shellTheme = themeRoot.dataset.theme === 'dark' ? 'dark' : 'light';
  };
  syncTheme();
  const themeObserver = new MutationObserver(syncTheme);
  themeObserver.observe(themeRoot, { attributes: true, attributeFilter: ['data-theme'] });

  const form = document.getElementById('presentation-search');
  const query = document.getElementById('presentation-query');
  const list = document.getElementById('presentation-list');
  const status = document.getElementById('presentation-status');
  const retry = document.getElementById('presentation-retry');
  const apiOrigin = new URL(apiUrl('/')).origin;
  const order = new Intl.Collator('fi');
  const initialToken = auth.getToken();
  let presentations = null;
  let loading = false;

  function searchable(text) {
    return text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('fi');
  }

  function presentationRow(book) {
    const url = new URL(book.presentation_url, apiOrigin);
    if (url.origin !== apiOrigin || !/^\/api\/library\/works\/\d+\/assets\/[^/]+\.html$/.test(url.pathname)) {
      throw new Error('Kirjaesittelyn osoite on virheellinen.');
    }

    const item = document.createElement('li');
    const link = document.createElement('a');
    link.className = 'presentation-link';
    link.href = url.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.innerHTML = '<span><span class="presentation-title"></span><span class="author-meta"></span><span class="sr-only">Avautuu uudessa välilehdessä</span></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg>';
    link.querySelector('.presentation-title').textContent = book.title;
    const author = link.querySelector('.author-meta');
    author.textContent = [book.author, book.status === 'draft' ? 'Luonnos' : ''].filter(Boolean).join(' · ');
    author.hidden = !author.textContent;
    item.append(link);
    return item;
  }

  function render() {
    if (!presentations) return;
    const terms = searchable(query.value.trim()).split(/\s+/).filter(Boolean);
    let matches = 0;
    for (const book of presentations) {
      book.row.hidden = !terms.every(term => book.search.includes(term));
      if (!book.row.hidden) matches += 1;
    }
    list.hidden = !matches;
    if (matches) {
      status.textContent = matches === 1 ? '1 kirjaesittely' : `${matches} kirjaesittelyä`;
    } else {
      status.textContent = presentations.length ? 'Haku ei löytänyt kirjaesittelyjä.' : 'Kirjaesittelyjä ei vielä ole.';
    }
  }

  async function loadPresentations() {
    if (loading) return;
    loading = true;
    retry.hidden = true;
    if (!presentations) status.textContent = 'Ladataan kirjaesittelyjä…';
    try {
      const response = await auth.fetch('/api/library/presentations');
      if (!response.ok) {
        const detail = (await response.json().catch(() => ({}))).detail;
        throw new Error(typeof detail === 'string' ? detail : 'Kirjaesittelyjen lataus epäonnistui.');
      }
      if (auth.getToken() !== initialToken) return;
      const books = await response.json();
      presentations = books.sort((left, right) => order.compare(left.title, right.title) || order.compare(left.author, right.author))
        .map(book => ({ row: presentationRow(book), search: searchable(`${book.title} ${book.author || ''}`) }));
      list.replaceChildren(...presentations.map(book => book.row));
      render();
    } catch (error) {
      status.textContent = error.message || 'Kirjaesittelyjen lataus epäonnistui.';
      retry.hidden = false;
    } finally {
      loading = false;
    }
  }

  form.addEventListener('submit', event => { event.preventDefault(); render(); });
  query.addEventListener('input', render);
  retry.addEventListener('click', loadPresentations);
  window.addEventListener('message', event => {
    if (event.source === window.parent && event.origin === location.origin && event.data?.type === 'skriptlab:book-presentations-open') {
      loadPresentations();
    }
  });
  window.addEventListener('storage', () => {
    if (auth.getToken() !== initialToken) location.reload();
  });
  loadPresentations();
})();
