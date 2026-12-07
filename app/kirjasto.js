(function () {
  "use strict";

  const API_ROOT = "/api/library";
  const CATALOG_VIEW_KEY = "skriptlab_library_catalog_view_v1";
  const READER_SETTINGS_KEY = "skriptlab_library_reader_settings_v1";
  const PROGRESS_KEY_PREFIX = "skriptlab_library_progress_v1";
  const AUTH_TOKEN_KEY = "skriptlab_auth_token";
  const AUTH_USER_KEY = "skriptlab_auth_user";
  const AUDIO_TIMING_FEATURE_ENABLED = false;
  const MAX_PRESENTATION_BYTES = 25 * 1024 * 1024;
  const discovery = window.SkriptLabLibraryDiscovery;
  const pricing = window.SkriptLabLibraryPricing;
  const publication = window.SkriptLabLibraryPublication;
  const originalLanguage = window.SkriptLabLibraryOriginalLanguage;
  const FONT_SIZES = ["xsmall", "small", "medium", "large", "xlarge"];
  const SHELL_MESSAGE_TYPES = new Set([
    "skriptlab:library-context-changed",
    "skriptlab:library-open-publish",
  ]);

  const state = {
    scope: "all",
    query: "",
    media: "",
    theme: "",
    audience: "",
    originalLanguage: "",
    sort: "newest",
    total: 0,
    nextCursor: null,
    continuations: [],
    catalogView: "cards",
    readerSequence: 0,
    browserScroll: 0,
    works: [],
    discoveryWorks: null,
    topMissing: [],
    topAvailabilityKnown: false,
    availableThemes: new Map(),
    selectedWork: null,
    selectedProgress: null,
    chapters: [],
    chapterIndex: 0,
    readerContent: null,
    editionMap: null,
    editionId: null,
    editionLanding: null,
    chapterRender: 0,
    readerMode: "text",
    pdfViewer: null,
    pdfController: null,
    audioTrackIndex: 0,
    audioSequence: 0,
    importTracks: [],
    listController: null,
    listSequence: 0,
    searchTimer: null,
    progressTimer: null,
    progressPayload: null,
    progressWorkId: null,
    audioWork: null,
    audioLastSavedAt: 0,
    pendingAudioPosition: 0,
    audioIntentPlaying: false,
    audioResumeAfterLoad: false,
    audioRefreshInFlight: false,
    audioRefreshWorkId: null,
    audioRefreshAttemptedAt: 0,
    restoreReaderScroll: false,
    readerSwipe: null,
    readerExpanded: false,
    readerNativeFullscreen: false,
    addSource: "import",
    addIntent: "review",
    addBusy: false,
    draftWork: null,
    reviewThemes: [],
    lastModalTrigger: null,
    noticeAction: null,
    projectContext: {
      projectId: null,
      projectTitle: "",
      projectAuthor: "",
      themaClasses: [],
      source: "shell",
      publicationId: null,
      packageId: null,
      editionId: null,
    },
    viewer: null,
    readerSettings: {
      fontSize: "medium",
      fontFamily: "georgia",
      textAlign: "left",
      lineHeight: "comfortable",
      columnWidth: "medium",
      theme: "light",
      followAudio: false,
    },
  };

  const elements = {};
  const shelfUpdates = new Set();

  class LibraryApiError extends Error {
    constructor(message, status, payload) {
      super(message);
      this.name = "LibraryApiError";
      this.status = status;
      this.payload = payload;
    }
  }

  function byId(id) {
    return document.getElementById(id);
  }

  function collectElements() {
    [
      "library-app",
      "reader-editions", "reader-edition", "reader-edition-choices", "reader-edition-status",
      "reader-format", "reader-pdf", "add-work-pdf", "add-audio-order", "add-audio-tracks", "audio-track-select",
      "library-notice",
      "library-notice-text",
      "library-notice-action",
      "library-notice-close",
      "library-browser",
      "library-children-filter",
      "library-adults-filter",
      "library-add-work",
      "library-scope-tabs",
      "library-search-form",
      "library-search-input",
      "library-search-clear",
      "library-media-filters",
      "library-theme-filter",
      "library-original-language-filter",
      "library-ranked-sort",
      "library-top-info",
      "library-top-info-summary",
      "library-top-info-copy",
      "library-top-missing",
      "library-top-sources",
      "library-sort",
      "library-filter-summary",
      "library-active-filters",
      "library-reset-filters",
      "library-pagination",
      "library-page-summary",
      "library-load-more",
      "library-loading",
      "library-loading-text",
      "library-continue-section",
      "library-continue-card",
      "library-results",
      "library-results-title",
      "library-results-description",
      "library-result-count",
      "library-work-grid",
      "library-view-options",
      "library-empty",
      "library-empty-title",
      "library-empty-copy",
      "library-empty-add",
      "library-clear-filters",
      "library-detail",
      "detail-back",
      "detail-owner-actions",
      "detail-edition", "detail-example-visibility", "library-edition-dialog",
      "library-edition-form", "edition-file", "edition-cover", "edition-notice", "edition-save", "edition-cancel",
      "detail-review",
      "detail-unpublish",
      "detail-delete",
      "detail-cover",
      "detail-status",
      "detail-title",
      "detail-author",
      "detail-media-labels",
      "detail-description",
      "detail-audio-info",
      "detail-audio-meta",
      "detail-themes",
      "detail-progress",
      "detail-progress-label",
      "detail-progress-value",
      "detail-progress-bar",
      "detail-read",
      "detail-listen",
      "detail-favorite",
      "detail-finished",
      "detail-meta",
      "library-reader",
      "reader-back",
      "reader-work-title",
      "reader-work-author",
      "reader-contents-toggle",
      "reader-bookmark",
      "reader-settings-toggle",
      "reader-close",
      "reader-backdrop",
      "reader-contents",
      "reader-chapter-list",
      "reader-search-form",
      "reader-search-input",
      "reader-search-status",
      "reader-search-results",
      "reader-previous-chapter",
      "reader-next-chapter",
      "reader-chapter-position",
      "reader-scroll",
      "reader-previous-page", "reader-next-page", "reader-page-position", "reader-fullscreen",
      "reader-page",
      "reader-chapter-title",
      "reader-text",
      "reader-progress-percent",
      "reader-settings",
      "reader-font-family", "reader-font-size-label", "reader-alignment-options",
      "reader-font-decrease",
      "reader-font-increase",
      "reader-line-height-options",
      "reader-width-options",
      "reader-theme-options",
      "reader-follow-audio-setting",
      "reader-follow-audio",
      "library-add-dialog",
      "library-add-form",
      "add-work-title",
      "add-work-description",
      "add-work-close",
      "add-work-notice",
      "add-work-source-step",
      "add-tab-import",
      "add-tab-project",
      "add-panel-import",
      "add-panel-project",
      "add-work-text",
      "add-work-file",
      "add-work-file-name",
      "add-project-name",
      "add-project-id",
      "add-project-id-value",
      "add-work-title-input",
      "add-work-author-input",
      "add-work-description-input",
      "add-work-presentation",
      "add-work-language",
      "add-work-cover",
      "add-work-audio",
      "add-cancel",
      "add-open-saved",
      "add-work-classification-step",
      "classification-title",
      "thema-review-list",
      "thema-review-empty",
      "thema-custom-input",
      "thema-custom-add",
      "add-work-rights",
      "classification-back",
      "classification-keep-draft",
      "classification-publish",
      "library-audio-dock",
      "library-audio",
      "audio-open-work",
      "audio-cover",
      "audio-title",
      "audio-chapter",
      "audio-back-15",
      "audio-previous",
      "audio-play",
      "audio-next",
      "audio-forward-15",
      "audio-time-current",
      "audio-seek",
      "audio-time-duration",
      "audio-speed",
      "audio-mute",
      "audio-volume",
      "audio-collapse",
      "audio-close",
      "mobile-library-nav",
    ].forEach((id) => {
      elements[id] = byId(id);
    });
  }

  function makeIcon(name) {
    const icon = document.createElement("i");
    icon.className = `ph ph-${name}`;
    icon.setAttribute("aria-hidden", "true");
    return icon;
  }

  function text(value, fallback = "") {
    if (value === null || value === undefined) return fallback;
    const normalized = String(value).trim();
    return normalized || fallback;
  }

  function finiteNumber(value, fallback = 0) {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  }

  function clamp(value, minimum, maximum) {
    return Math.min(maximum, Math.max(minimum, value));
  }

  function firstValue(source, keys, fallback = null) {
    for (const key of keys) {
      if (source && source[key] !== undefined && source[key] !== null && source[key] !== "") {
        return source[key];
      }
    }
    return fallback;
  }

  function asArray(value) {
    if (Array.isArray(value)) return value;
    if (value === null || value === undefined || value === "") return [];
    return [value];
  }

  function booleanValue(value) {
    if (typeof value === "boolean") return value;
    if (typeof value === "number") return value !== 0;
    if (typeof value === "string") {
      return ["1", "true", "yes", "on", "available", "ready"].includes(value.trim().toLowerCase());
    }
    return Boolean(value);
  }

  function safePrimitive(value, maximumLength = 500) {
    if (!["string", "number"].includes(typeof value)) return "";
    return String(value).trim().slice(0, maximumLength);
  }

  function apiBase() {
    return text(window.API_BASE_URL || window.SKRIPTLAB_CONFIG?.API_BASE_URL).replace(/\/$/, "");
  }

  function mediaUrl(value) {
    const url = text(value);
    if (!url) return "";
    if (/^(?:https?:|blob:|data:)/i.test(url)) return url;
    if (url.startsWith("/")) return `${apiBase()}${url}`;
    return `${apiBase()}/${url}`;
  }

  function audioTracks(work) {
    const tracks = asArray(work?.raw?.audio_tracks);
    return tracks.length ? tracks : work?.audioUrl ? [{ id: "", title: "Äänite", url: work.audioUrl }] : [];
  }

  function workAudioUrl(work) {
    return mediaUrl(audioTracks(work)[state.audioTrackIndex]?.url || work?.audioUrl || "");
  }

  async function requestJson(path, options = {}) {
    if (!window.SkriptLabAuth?.fetch) {
      throw new LibraryApiError("Kirjautumispalvelu ei ole käytettävissä.", 0, null);
    }

    const requestOptions = { ...options };
    const headers = { ...(requestOptions.headers || {}) };
    if (requestOptions.body && !(requestOptions.body instanceof FormData) && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    requestOptions.headers = headers;

    const response = await window.SkriptLabAuth.fetch(path, requestOptions);
    if (response.status === 204) return null;

    const contentType = response.headers.get("content-type") || "";
    let payload = null;
    if (contentType.includes("application/json")) {
      payload = await response.json().catch(() => null);
    } else {
      const raw = await response.text().catch(() => "");
      payload = raw ? { detail: raw } : null;
    }

    if (!response.ok) {
      const detail = firstValue(payload || {}, ["detail", "message", "error"], null);
      const message = typeof detail === "string" ? detail : `Pyyntö epäonnistui (${response.status}).`;
      throw new LibraryApiError(message, response.status, payload);
    }
    return payload;
  }

  function unwrapWork(payload) {
    if (!payload || typeof payload !== "object") return payload;
    if (payload.work && typeof payload.work === "object") return payload.work;
    if (payload.data?.work && typeof payload.data.work === "object") return payload.data.work;
    if (payload.data && !Array.isArray(payload.data) && typeof payload.data === "object") return payload.data;
    return payload;
  }

  function unwrapWorks(payload) {
    if (Array.isArray(payload)) return payload;
    const candidates = [
      payload?.works,
      payload?.items,
      payload?.results,
      payload?.data?.works,
      payload?.data?.items,
      payload?.data,
    ];
    return candidates.find(Array.isArray) || [];
  }

  function normalizeThema(input) {
    const output = [];

    function push(value) {
      if (value === null || value === undefined || value === "") return;
      if (Array.isArray(value)) {
        value.forEach(push);
        return;
      }
      if (typeof value === "object") {
        if (Array.isArray(value.subjects)) {
          value.subjects.forEach(push);
          return;
        }
        const code = text(firstValue(value, ["code", "thema_code", "id", "value"], ""));
        const label = text(firstValue(value, ["label", "name", "title", "description", "theme"], ""));
        if (code || label) {
          output.push({
            code: code.toUpperCase(),
            label: label || code,
            primary: booleanValue(value.primary),
            status: text(value.status),
            source: text(value.source),
          });
        }
        return;
      }

      const raw = text(value);
      if (!raw) return;
      if ((raw.startsWith("[") || raw.startsWith("{")) && raw.length < 10000) {
        try {
          push(JSON.parse(raw));
          return;
        } catch (_error) {
          // Continue as a human-readable value.
        }
      }
      raw.split(/[;|\n]+/).map((part) => part.trim()).filter(Boolean).forEach((part) => {
        const match = part.match(/^([A-Z][A-Z0-9]{2,6})\s*[·:\-–—]\s*(.+)$/);
        if (match) {
          output.push({ code: match[1].toUpperCase(), label: match[2].trim() });
        } else if (/^[A-Z][A-Z0-9]{2,6}$/.test(part)) {
          output.push({ code: part, label: part });
        } else {
          output.push({ code: "", label: part });
        }
      });
    }

    push(input);
    const seen = new Set();
    return output.filter((item) => {
      const key = `${item.code}|${item.label}`.toLocaleLowerCase("fi");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function mergeThemes(...inputs) {
    const seenLabels = new Set();
    return normalizeThema(inputs).filter((item) => {
      const labelKey = text(item.label || item.code).toLocaleLowerCase("fi");
      if (!labelKey || seenLabels.has(labelKey)) return false;
      seenLabels.add(labelKey);
      return true;
    });
  }

  function normalizeProgress(input) {
    const source = input && typeof input === "object" ? input : {};
    let percent = finiteNumber(firstValue(source, [
      "progress_percent",
      "reading_progress_percent",
      "percent",
      "percentage",
      "progress",
    ], 0));
    // The API uses percentages (0.5 means half a percent, not 50 percent).
    return {
      percent: clamp(percent, 0, 100),
      favorite: source.favorite === true,
      finished: source.finished === true,
      media: ["audio", "pdf"].includes(source.media) ? source.media : "read",
      audioTrackId: text(firstValue(source, ["audio_track_id", "audioTrackId"], "")),
      pdfPage: Math.max(1, Math.floor(finiteNumber(firstValue(source, ["pdf_page", "pdfPage"], 1)))),
      chapterId: text(firstValue(source, ["chapter_id", "chapterId"], "")),
      chapterIndex: Math.max(0, Math.floor(finiteNumber(firstValue(source, ["chapter_index", "chapterIndex"], 0)))),
      chapterProgress: clamp(finiteNumber(firstValue(source, ["chapter_progress", "chapterProgress", "scroll_fraction"], 0)), 0, 1),
      chapterTitle: text(firstValue(source, ["chapter_title", "chapterTitle"], "")),
      audioPosition: Math.max(0, finiteNumber(firstValue(source, ["audio_position_seconds", "audio_position", "audioPosition"], 0))),
      audioDuration: Math.max(0, finiteNumber(firstValue(source, ["audio_duration_seconds", "audio_duration", "audioDuration"], 0))),
      paragraphIndex: Math.max(0, Math.floor(finiteNumber(firstValue(source, ["paragraph_index", "paragraphIndex"], 0)))),
      bookmarks: asArray(source.bookmarks).filter((bookmark) => bookmark && typeof bookmark === "object").map((bookmark) => ({
        chapter_id: text(firstValue(bookmark, ["chapter_id", "chapterId"], "")),
        paragraph_index: Math.max(0, Math.floor(finiteNumber(firstValue(bookmark, ["paragraph_index", "paragraphIndex"], 0)))),
        audio_position_seconds: Math.max(0, finiteNumber(firstValue(bookmark, ["audio_position_seconds", "audioPosition"], 0))),
        label: text(bookmark.label),
        note: text(bookmark.note),
      })),
      updatedAt: text(firstValue(source, ["updated_at", "updatedAt"], "")),
    };
  }

  function readerDescription(description) {
    return description
      .replace(/\bSkriptLab(?:in|issa)\s+(?=uu(?:si|det|tena)\s+suomenn(?:os|ok))/giu, "")
      .replace(/(^|[.!?]\s+)(uusi suomennos)/giu, (_, prefix, value) => prefix + value[0].toUpperCase() + value.slice(1));
  }

  function audioDescriptionPresentation(description) {
    // Legacy imports appended production notes to the synopsis. Keep the raw
    // record intact and expose only listening facts in the reader's info panel.
    const sections = description.split(/(?:^|(?<=[.!?])\s+|\n+)(?=(?:Kuunteluversio\s+v\d+|Kesto\s+\d+|Tekoälyäänet\s*:|Toimituksellinen tila\s*:|(?:Koko teoksen\s+)?kuuntelutarkastus\b))/iu);
    const synopsis = [];
    const info = { duration: "", contents: "", voices: "" };
    sections.forEach((section) => {
      const value = section.trim()
        .replace(/,?\s+(?:versio|version)\s+v\d+(?:\.\d+)*\b/giu, "")
        .replace(/(?:^|(?<=[.!?])\s+)[^.!?\n]*(?:puhetta on hidastettu|sävelkorkeutta muuttamatta)[^.!?\n]*[.!?]?/giu, "")
        .trim();
      if (/^(?:Kuunteluversio\s+v\d+|Toimituksellinen tila\s*:|(?:Koko teoksen\s+)?kuuntelutarkastus\b)/iu.test(value)) return;
      if (/^Kesto\s+\d+/iu.test(value)) {
        const match = value.match(/^Kesto\s+((?:\d+\s*(?:h|min|s)\s*)+)(?:;\s*((?:esipuhe,\s*)?\d+\s+lukua(?:\s+ja\s+epilogi)?))?\.?$/iu);
        if (match) {
          info.duration = match[1].trim();
          info.contents = match[2] || "";
        }
        return;
      }
      if (/^Tekoälyäänet\s*:/iu.test(value)) {
        info.voices = value.replace(/^Tekoälyäänet\s*:\s*/iu, "").split(/(?<=[.!?])\s+/u)[0].replace(/\.$/u, "");
        return;
      }
      const trackFacts = value.match(/(?:^|(?<=[.!?])\s+)(\d+\s+äänilukua),\s+kokonaiskesto\s+(?:noin\s+)?((?:\d+\s*(?:h|min|s)\s*)+)\.?/iu);
      if (trackFacts) {
        info.contents = trackFacts[1];
        info.duration = trackFacts[2].trim();
      }
      const synopsisValue = trackFacts ? value.replace(trackFacts[0], " ").replace(/[ \t]{2,}/gu, " ").trim() : value;
      if (synopsisValue) synopsis.push(synopsisValue);
    });
    return { description: synopsis.join(" "), info };
  }

  function normalizeWork(raw) {
    const source = raw && typeof raw === "object" ? raw : {};
    const media = source.media && typeof source.media === "object" && !Array.isArray(source.media) ? source.media : {};
    const formats = asArray(firstValue(source, ["formats", "available_formats", "media_types"], []))
      .map((value) => text(typeof value === "object" ? value.type || value.kind : value).toLowerCase());
    const progressSource = firstValue(source, ["progress", "user_progress", "reading_progress"], {});
    const status = text(firstValue(source, ["status", "publication_status"], "published")).toLowerCase();
    const hasText = booleanValue(firstValue(source, [
      "has_text",
      "has_content",
      "is_readable",
      "text_available",
      "readable",
    ], media.readable || media.has_text)) || Boolean(source.has_pdf) || formats.some((item) => ["text", "read", "epub", "pdf", "html"].includes(item));
    const hasAudio = booleanValue(firstValue(source, [
      "has_audio",
      "is_listenable",
      "audio_available",
      "listenable",
    ], media.audio || media.has_audio)) || formats.some((item) => ["audio", "mp3", "m4a", "wav", "ogg"].includes(item));

    const chapterCount = Math.max(0, Math.floor(finiteNumber(firstValue(source, ["chapter_count", "chapters_count"], 0))));
    const themaSubjects = normalizeThema(firstValue(source, ["thema", "thema_classes"], []));
    const themeLabels = normalizeThema(firstValue(source, ["theme_labels", "themes", "theme"], []));
    const themes = mergeThemes(themaSubjects, themeLabels);
    const suggestions = themaSubjects.filter((item) => item.status !== "confirmed");
    const managedExample = booleanValue(firstValue(source, ["managed_example", "managedExample", "is_managed_example"], false));
    const shared = managedExample || booleanValue(firstValue(source, ["shared", "is_shared", "shared_work"], false));
    const description = readerDescription(text(firstValue(source, ["description", "summary", "synopsis"], "")));
    const presentation = hasAudio ? audioDescriptionPresentation(description) : { description, info: null };

    return {
      id: text(firstValue(source, ["id", "work_id", "uuid"], "")),
      title: text(firstValue(source, ["title", "name", "work_title"], ""), "Nimetön teos")
        .replace(/\s*\((?:versio\s+)?v\d+(?:\.\d+)*\)\s*$/iu, ""),
      author: text(firstValue(source, ["author", "creator", "author_name"], ""), "Tekijä tuntematon"),
      description: presentation.description,
      audioInfo: presentation.info,
      coverUrl: mediaUrl(firstValue(source, ["cover_data_url", "cover_url", "cover_image_url", "cover", "thumbnail_url"], media.cover_url || "")),
      status,
      language: text(firstValue(source, ["language", "language_code"], "")),
      originalLanguages: originalLanguage?.forWork(source) || [],
      hasText: hasText || chapterCount > 0,
      hasAudio,
      audioUrl: text(firstValue(source, ["audio_url"], media.audio_url || "")),
      themes,
      suggestions: suggestions.length ? suggestions : normalizeThema(firstValue(source, ["thema_suggestions", "suggested_thema", "classification_suggestions"], [])),
      progress: normalizeProgress(progressSource),
      ownerId: text(firstValue(source, ["owner_user_id", "owner_id", "user_id", "created_by"], "")),
      canEdit: booleanValue(firstValue(source, ["can_manage", "can_edit", "editable"], false)),
      canManageExample: booleanValue(source.can_manage_example),
      managedExample,
      shared,
      chapterCount,
      wordCount: Math.max(0, finiteNumber(source.word_count)),
      durationSeconds: Math.max(0, finiteNumber(firstValue(source, ["audio_duration_seconds", "duration_seconds", "audio_duration"], 0))),
      publishedAt: text(firstValue(source, ["published_at", "publication_date"], "")),
      originalPublication: publication?.forWork(source) || null,
      updatedAt: text(firstValue(source, ["updated_at", "modified_at"], "")),
      raw: source,
    };
  }

  function currentUser() {
    return state.viewer || window.SkriptLabAuth?.getUser?.() || null;
  }

  function canPublish() {
    const user = currentUser();
    if (!user) return false;
    const role = text(user.role).toLowerCase();
    if (["admin", "test_user"].includes(role)) return true;
    if (user.allowed_modules === null) return true;
    if (!Array.isArray(user.allowed_modules)) return false;
    return user.allowed_modules.includes("published_library_publish");
  }

  function syncPublisherUi() {
    const allowed = canPublish();
    elements["library-add-work"].hidden = !allowed;
    elements["library-empty-add"].hidden = !allowed;
    if (!allowed && elements["library-add-dialog"]?.open) closeAddDialog();
  }

  function canManageWork(work) {
    if (!work || !canPublish()) return false;
    if (work.managedExample || work.shared) return false;
    if (work.canEdit) return true;
    const user = currentUser();
    if (!user) return false;
    return Boolean(work.ownerId && String(user.id) === String(work.ownerId));
  }

  function showNotice(message, options = {}) {
    elements["library-notice-text"].textContent = text(message, "Tuntematon ilmoitus.");
    state.noticeAction = typeof options.action === "function" ? options.action : null;
    elements["library-notice-action"].hidden = !state.noticeAction;
    elements["library-notice-action"].textContent = text(options.label, "Yritä uudelleen");
    elements["library-notice"].hidden = false;
  }

  function hideNotice() {
    elements["library-notice"].hidden = true;
    state.noticeAction = null;
  }

  function errorMessage(error, fallback) {
    if (error instanceof LibraryApiError && error.message) return error.message;
    if (error instanceof Error && error.message && !/failed to fetch/i.test(error.message)) return error.message;
    return fallback;
  }

  function renderCover(container, work, options = {}) {
    container.classList.toggle("is-audiobook-cover", work.hasAudio && !work.hasText);
    container.replaceChildren();
    const fallback = document.createElement("span");
    fallback.className = "cover-fallback";
    fallback.append(makeIcon("book-open-text"));

    if (!work?.coverUrl) {
      container.append(fallback);
      return;
    }

    const image = document.createElement("img");
    image.src = work.coverUrl;
    image.alt = options.alt === undefined ? "" : options.alt;
    image.loading = options.eager ? "eager" : "lazy";
    image.decoding = "async";
    image.addEventListener("error", () => container.replaceChildren(fallback), { once: true });
    container.append(image);
  }

  function appendMediaIcons(container, work) {
    container.replaceChildren();
    if (work.hasText) {
      const icon = makeIcon("book-open");
      icon.title = "Luettavissa";
      container.append(icon);
    }
    if (work.hasAudio) {
      const icon = makeIcon("headphones");
      icon.title = "Kuunneltavissa";
      container.append(icon);
    }
  }

  function progressLabel(work) {
    const progress = work.progress || normalizeProgress({});
    const chapter = progress.chapterTitle || (progress.chapterIndex >= 0 && work.chapterCount ? `Luku ${progress.chapterIndex + 1}` : "");
    const percent = Math.round(progress.percent);
    return chapter ? `${chapter} · ${percent} %` : `${percent} %`;
  }

  function firstThemeLabel(work) {
    return work.themes[0]?.label || work.themes[0]?.code || "";
  }

  function workMatchesContinue(work) {
    return !work.progress.finished && ((work.progress.percent > 0 && work.progress.percent < 100)
      || (work.progress.audioPosition > 0 && (!work.progress.audioDuration || work.progress.audioPosition < work.progress.audioDuration)));
  }

  function workPrimaryAction(work) {
    const progress = work.progress || {};
    const started = Boolean(progress.percent > 0 || progress.audioPosition > 0
      || progress.chapterId || progress.chapterIndex > 0 || progress.pdfPage > 1);
    if (work.status === "draft" || progress.finished || !started) return "detail";
    if (work.hasAudio && (progress.media === "audio" || !work.hasText)) return "audio";
    return work.hasText ? "read" : "detail";
  }

  function createWorkPrimaryAction(work) {
    const action = workPrimaryAction(work);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "work-primary-action";
    button.textContent = work.title;
    const label = action === "detail" ? "Avaa esittely" : action === "audio" ? "Jatka kuuntelua" : "Jatka lukemista";
    button.setAttribute("aria-label", `${label}: ${work.title}, ${work.author}`);
    button.addEventListener("click", () => {
      if (action === "audio") startAudio(work, true);
      else if (action === "read") openReader(work);
      else openDetail(work.id);
    });
    return button;
  }

  function appendDetailAction(article, work) {
    if (workPrimaryAction(work) === "detail") return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "work-detail-action";
    button.title = "Esittely";
    button.setAttribute("aria-label", `Avaa esittely: ${work.title}, ${work.author}`);
    button.append(makeIcon("info"));
    button.addEventListener("click", () => openDetail(work.id));
    article.classList.add("has-detail-action");
    article.append(button);
  }

  function createContinueCard(work) {
    const article = document.createElement("article");
    article.className = "continue-work";

    const cover = document.createElement("div");
    cover.className = "continue-cover";
    renderCover(cover, work);

    const info = document.createElement("div");
    info.className = "continue-info";
    const title = document.createElement("h3");
    title.append(createWorkPrimaryAction(work));
    const author = document.createElement("p");
    author.textContent = work.author;
    const progressCopy = document.createElement("p");
    progressCopy.className = "continue-progress-copy";
    progressCopy.textContent = work.progress.media === "audio" && work.progress.audioPosition > 0
      ? `Kuuntelukohta ${formatTime(work.progress.audioPosition)}` : progressLabel(work);
    const track = document.createElement("div");
    track.className = "progress-track";
    track.setAttribute("aria-label", `Edistyminen ${Math.round(work.progress.percent)} prosenttia`);
    track.setAttribute("role", "progressbar");
    track.setAttribute("aria-valuemin", "0");
    track.setAttribute("aria-valuemax", "100");
    track.setAttribute("aria-valuenow", String(Math.round(work.progress.percent)));
    const fill = document.createElement("span");
    fill.style.width = `${work.progress.percent}%`;
    track.append(fill);
    info.append(title, author, progressCopy, track);

    article.append(cover, info);
    appendDetailAction(article, work);
    return article;
  }

  function renderContinueCards(works) {
    elements["library-continue-card"].replaceChildren(...works.map(createContinueCard));
    elements["library-continue-section"].hidden = !works.length || state.catalogView === "compact";
  }

  function setCatalogView(view, persist = true) {
    state.catalogView = ["cards", "compact", "list"].includes(view) ? view : "cards";
    elements["library-work-grid"].dataset.view = state.catalogView;
    elements["library-continue-section"].hidden = state.catalogView === "compact" || !elements["library-continue-card"].children.length;
    elements["library-view-options"].querySelectorAll("[data-catalog-view]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.catalogView === state.catalogView));
    });
    if (persist) {
      try { localStorage.setItem(CATALOG_VIEW_KEY, state.catalogView); } catch (_error) { /* Storage is optional. */ }
    }
  }

  function focusWorkCard(card) {
    const selector = state.catalogView === "compact" ? ".work-cover-action" : ".work-card-copy .work-primary-action";
    card?.querySelector(selector)?.focus({ preventScroll: true });
  }

  function workStatusLabel(work) {
    if (work?.managedExample) return "SkriptLab-esimerkki";
    if (work?.shared) return "Jaettu";
    if (work?.status === "draft") return "Luonnos";
    return "";
  }

  function styleWorkStatus(element, work) {
    element.classList.toggle("is-managed-example", Boolean(work?.managedExample));
    element.classList.toggle("is-shared", Boolean(work?.shared && !work?.managedExample));
  }

  function createWorkCard(work) {
    const article = document.createElement("article");
    article.className = "work-card";
    article.dataset.workId = work.id;

    const cover = document.createElement("div");
    cover.className = "work-cover";
    renderCover(cover, work);

    const statusLabel = workStatusLabel(work);
    if (statusLabel) {
      const status = document.createElement("span");
      status.className = "work-status";
      status.textContent = statusLabel;
      styleWorkStatus(status, work);
      cover.append(status);
    }

    const copy = document.createElement("div");
    copy.className = "work-card-copy";
    const title = document.createElement("h3");
    title.append(createWorkPrimaryAction(work));
    const author = document.createElement("p");
    author.className = "work-author";
    author.textContent = work.author;
    const icons = document.createElement("div");
    icons.className = "media-icons";
    icons.setAttribute("aria-label", "Saatavilla olevat muodot");
    appendMediaIcons(icons, work);
    copy.append(title, author, icons);

    const description = document.createElement("p");
    description.className = "work-description";
    description.textContent = work.description || "Teoksen esittelyä ei ole vielä lisätty.";
    copy.append(description);
    const facts = document.createElement("p");
    facts.className = "work-facts";
    facts.textContent = [languageLabel(work.language), work.originalPublication ? `Alkuteos ${work.originalPublication.label}` : "", readingTimeLabel(work),
      work.hasAudio ? (work.hasText ? "Myös kuunneltavissa" : "Äänikirja") : ""].filter(Boolean).join(" · ");
    copy.append(facts);

    const theme = firstThemeLabel(work);
    if (theme) {
      const themeNode = document.createElement("p");
      themeNode.className = "work-theme";
      themeNode.textContent = theme;
      copy.append(themeNode);
    }

    const price = pricing?.forWork(work);
    if (price) {
      const badge = document.createElement('p');
      badge.className = 'work-premium';
      badge.textContent = `Lisämaksullinen · ${price.multiplier}× · hinnoitteludemo`;
      copy.append(badge);
    }
    const coverAction = createWorkPrimaryAction(work);
    coverAction.classList.add("work-cover-action");
    coverAction.textContent = "";
    coverAction.title = `${work.title} — ${work.author}${work.originalPublication ? ` · Alkuteos ${work.originalPublication.label}` : ""}`;
    article.append(cover, copy, coverAction);
    appendDetailAction(article, work);
    if (work.status === "published") {
      article.classList.add("has-shelf-actions");
      const heart = document.createElement("button");
      heart.type = "button";
      heart.className = "work-favorite";
      heart.disabled = shelfUpdates.has(work.id);
      heart.dataset.favoriteWork = work.id;
      heart.setAttribute("aria-pressed", String(work.progress.favorite));
      heart.setAttribute("aria-label", `${work.progress.favorite ? "Poista suosikeista" : "Lisää suosikkeihin"}: ${work.title}, ${work.author}`);
      heart.title = work.progress.favorite ? "Poista suosikeista" : "Lisää suosikkeihin";
      heart.append(makeIcon("heart"));
      heart.addEventListener("click", () => toggleShelf(work, "favorite"));
      article.append(heart);
    }
    if (work.progress.finished) {
      const finished = document.createElement("p");
      finished.className = "work-finished";
      finished.append(makeIcon("check-circle"), document.createTextNode("Valmis"));
      copy.append(finished);
    }

    if (work.progress.percent > 0) {
      const progress = document.createElement("div");
      progress.className = "work-card-progress";
      progress.setAttribute("aria-hidden", "true");
      const fill = document.createElement("span");
      fill.style.width = `${work.progress.percent}%`;
      progress.append(fill);
      article.append(progress);
    }
    return article;
  }

  function resultsHeading(scope) {
    if (scope === "paid") return "Lisämaksulliset kirjat";
    if (scope === "finished") return "Luetut";
    if (scope === "favorites") return "Suosikit";
    if (scope === "shared") return hasFilters() ? "Jaetut hakutulokset" : "Jaetut teokset";
    if (scope === "continue") return "Jatka lukemista ja kuuntelua";
    if (scope === "mine") return "Omat teokset";
    if (hasFilters()) return "Hakutulokset";
    return "Tutustu teoksiin";
  }

  function resultsDescription(scope) {
    if (scope === "paid") return "Kirjat, joilla on oma kuuntelukerroin ja kertaostohinta. Hinnoitteludemo: oikeita krediittejä ei vielä veloiteta.";
    if (scope === "finished") return "Loppuun luetut, kuunnellut ja valmiiksi merkityt teokset.";
    if (scope === "favorites") return "Sydämellä tallettamasi teokset.";
    if (scope === "shared") return "Muiden kirjaston käyttäjille julkaisemat teokset ja SkriptLabin esimerkit.";
    return "";
  }

  function renderEmptyState(visibleWorks, continuation) {
    const empty = elements["library-empty"];
    const filtered = hasFilters();
    const isEmpty = visibleWorks.length === 0 && !continuation;
    empty.hidden = !isEmpty;
    if (!isEmpty) return;

    if (filtered) {
      elements["library-empty-title"].textContent = "Hakusi ei löytänyt teoksia";
      elements["library-empty-copy"].textContent = "Kokeile toista hakusanaa tai poista yksi rajauksista.";
      elements["library-empty-add"].hidden = true;
      elements["library-clear-filters"].hidden = false;
      return;
    }
    if (["finished", "favorites"].includes(state.scope)) {
      const favorites = state.scope === "favorites";
      elements["library-empty-title"].textContent = favorites ? "Ei vielä suosikkeja" : "Ei vielä valmiita teoksia";
      elements["library-empty-copy"].textContent = favorites
        ? "Lisää teos suosikkeihin painamalla sen sydäntä."
        : "Loppuun luetut ja kuunnellut teokset löytyvät täältä. Voit myös merkitä teoksen valmiiksi sen esittelyssä.";
      elements["library-empty-add"].hidden = true;
      elements["library-clear-filters"].hidden = true;
      return;
    }
    if (state.scope === "continue") {
      elements["library-empty-title"].textContent = "Ei vielä kesken olevia teoksia";
      elements["library-empty-copy"].textContent = "Kun aloitat lukemisen tai kuuntelun, voit jatkaa tästä samasta kohdasta.";
      elements["library-empty-add"].hidden = true;
      elements["library-clear-filters"].hidden = true;
      return;
    }
    if (state.scope === "shared") {
      elements["library-empty-title"].textContent = "Ei vielä jaettuja teoksia";
      elements["library-empty-copy"].textContent = "SkriptLabin esimerkkiteokset ilmestyvät tähän, kun ne ovat saatavilla.";
      elements["library-empty-add"].hidden = true;
      elements["library-clear-filters"].hidden = true;
      return;
    }
    if (state.scope === "paid") {
      elements["library-empty-title"].textContent = "Ei vielä lisämaksullisia kirjoja";
      elements["library-empty-copy"].textContent = "Saatavillasi ei ole tähän hinnoitteludemon osioon kuuluvia teoksia.";
      elements["library-empty-add"].hidden = true;
      elements["library-clear-filters"].hidden = true;
      return;
    }
    if (state.scope === "mine") {
      elements["library-empty-title"].textContent = "Et ole vielä lisännyt teoksia";
      elements["library-empty-copy"].textContent = "Tuo oma teksti tai julkaise valmis SkriptLab-projekti.";
    } else {
      elements["library-empty-title"].textContent = "Kirjasto odottaa ensimmäistä teosta";
      elements["library-empty-copy"].textContent = "Tuo oma teos tai julkaise valmis projekti luettavaksi ja kuunneltavaksi.";
    }
    elements["library-empty-add"].hidden = !canPublish();
    elements["library-clear-filters"].hidden = true;
  }

  function renderWorks() {
    const continuations = state.scope === "all" && !hasFilters() ? state.continuations : [];
    renderContinueCards(continuations);

    const visibleWorks = state.works;
    const list = discovery?.listFor(state.theme);
    const group = discovery?.groupFor(state.theme);
    const selectionLabel = list?.label || group?.label;
    elements["library-results-title"].textContent = selectionLabel
      ? (state.scope === "all" ? selectionLabel : `${resultsHeading(state.scope)} · ${selectionLabel}`)
      : resultsHeading(state.scope);
    const description = [list ? `Kirjaston valikoima. ${list.description}` : resultsDescription(state.scope),
      publication?.isChronologicalSort(state.sort) ? "Alkuteosten ilmestymisajan mukaan. Vuosisadat ovat arvioita; tuntemattomat ilmestymisajat ovat viimeisinä." : ""].filter(Boolean).join(" ");
    elements["library-results-description"].textContent = description;
    elements["library-results-description"].hidden = !description;
    elements["library-result-count"].textContent = `${state.total} ${state.total === 1 ? "teos" : "teosta"}`;
    if (list && state.topAvailabilityKnown) {
      const available = list.entries.length - state.topMissing.length;
      elements["library-result-count"].textContent = `${available} / ${list.entries.length} teosta kirjastossa`;
    }
    renderTopInfo(list);
    elements["library-work-grid"].replaceChildren(...visibleWorks.map(createWorkCard));
    renderEmptyState(visibleWorks, continuations.length > 0);
    elements["library-results"].hidden = visibleWorks.length === 0 && continuations.length > 0;
    elements["library-pagination"].hidden = !state.works.length;
    elements["library-page-summary"].textContent = `Näytetään ${state.works.length} / ${state.total} teosta`;
    elements["library-load-more"].hidden = !state.nextCursor;
    elements["library-filter-summary"].hidden = !hasFilters();
    const mediaLabel = { read: "Luettavat", audio: "Kuunneltavat", dynamic: "Dynaamiset" }[state.media];
    elements["library-active-filters"].textContent = [state.query ? `Haku: ${state.query}` : "",
      mediaLabel,
      state.availableThemes.get(state.theme) || state.theme,
      state.originalLanguage ? `Alkukieli: ${originalLanguage.label(state.originalLanguage === "unknown" ? "" : state.originalLanguage)}` : "",
      state.audience === "children_youth" ? "Lapset ja nuoret" : (state.audience === "adults" ? "Aikuiset" : "")].filter(Boolean).join(" · ");
  }

  function renderTopInfo(list) {
    elements["library-top-info"].hidden = !list;
    if (!list) return;
    const missing = state.topMissing;
    elements["library-top-info-summary"].textContent = missing.length
      ? `Valikoiman muut teokset (${missing.length}) ja lähteet` : "Valikoiman lähteet";
    elements["library-top-info-copy"].textContent = missing.length
      ? "Nämä valikoiman teokset eivät vielä ole kirjastossa. Ne tulevat listan hakutuloksiin, kun ne lisätään kirjastoon."
      : "Kirjaston oma valikoima hyödyntää klassikkolukulistoja. Järjestys on toimituksellinen.";
    elements["library-top-missing"].replaceChildren(...missing.map(item => {
      const node = document.createElement("li");
      node.textContent = `${item.title} — ${item.author}`;
      return node;
    }));
    elements["library-top-missing"].hidden = !missing.length;
    const links = list.sources.map(source => {
      const node = document.createElement("a");
      node.href = source.url;
      node.textContent = source.label;
      node.target = "_blank";
      node.rel = "noopener noreferrer";
      return node;
    });
    elements["library-top-sources"].replaceChildren(...links.flatMap((link, i) => i ? [document.createTextNode(" · "), link] : [link]));
  }

  function syncDiscoverySort() {
    const list = discovery?.listFor(state.theme);
    elements["library-ranked-sort"].hidden = !list;
    if (!list && state.sort === "curated") state.sort = "newest";
    elements["library-sort"].value = state.sort;
    elements["library-browser"].dataset.sort = state.sort;
  }

  function hasFilters() {
    return Boolean(state.query || state.media || state.theme || state.audience || state.originalLanguage);
  }

  function updateOriginalLanguageOptions(works = []) {
    const select = elements["library-original-language-filter"];
    const choices = originalLanguage?.options(works) || [];
    if (state.originalLanguage && state.originalLanguage !== "unknown" && !choices.some(choice => choice.value === state.originalLanguage)) {
      choices.push({ value: state.originalLanguage, label: originalLanguage.label(state.originalLanguage) });
    }
    const options = [{ value: "", label: "Alkukieli: kaikki" }, ...choices, { value: "unknown", label: "Ei tiedossa" }].map(choice => {
      const option = document.createElement("option");
      option.value = choice.value;
      option.textContent = choice.label;
      return option;
    });
    select.replaceChildren(...options);
    select.value = state.originalLanguage;
  }

  function updateThemeOptions() {
    const select = elements["library-theme-filter"];
    const current = state.theme;
    const options = [document.createElement("option")];
    options[0].value = "";
    options[0].textContent = "Teemat ja TOP-listat";
    state.availableThemes = new Map();
    for (const [label, values, prefix] of [["TOP 20 -valikoimat", discovery?.lists || [], "top"], ["Teemat", discovery?.groups || [], "group"]]) {
      const section = document.createElement("optgroup");
      section.label = label;
      values.forEach(item => {
        const option = document.createElement("option");
        option.value = `${prefix}:${item.id}`;
        option.textContent = item.label;
        state.availableThemes.set(option.value, item.label);
        section.append(option);
      });
      options.push(section);
    }
    select.replaceChildren(...options);
    select.value = current;
  }

  function syncScopeControls() {
    document.querySelectorAll("[data-scope]").forEach((button) => {
      const selected = button.dataset.scope === state.scope;
      if (selected) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    document.querySelectorAll("[data-mobile-action]").forEach((button) => {
      const action = button.dataset.mobileAction;
      const selected = action !== "search" && action === state.scope;
      button.classList.toggle("is-active", selected);
      if (selected) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
  }

  async function loadWorks(options = {}) {
    window.clearTimeout(state.searchTimer);
    const queryList = discovery?.searchFilter(state.query);
    if (queryList) {
      state.theme = `top:${queryList}`;
      state.query = "";
      if (!publication?.isChronologicalSort(state.sort)) state.sort = "curated";
      elements["library-search-input"].value = "";
      elements["library-search-clear"].hidden = true;
    }
    syncDiscoverySort();
    const append = Boolean(options.append && state.nextCursor);
    const previousCount = state.works.length;
    const discoveryFilter = Boolean(discovery?.isDiscoveryFilter(state.theme));
    const paidFilter = state.scope === "paid";
    const chronologicalSort = Boolean(publication?.isChronologicalSort(state.sort));
    const clientFilter = discoveryFilter || paidFilter || chronologicalSort || Boolean(state.originalLanguage);
    if (append && clientFilter && state.discoveryWorks) {
      state.works = state.discoveryWorks.slice(0, previousCount + 24);
      state.nextCursor = state.works.length < state.discoveryWorks.length ? String(state.works.length) : null;
      renderWorks();
      focusWorkCard(elements["library-work-grid"].children[previousCount]);
      return;
    }
    const sequence = ++state.listSequence;
    state.listController?.abort();
    state.listController = new AbortController();
    const params = new URLSearchParams({ scope: paidFilter ? "all" : state.scope });
    if (state.query) params.set("q", state.query);
    if (state.media) params.set("media", state.media);
    if (state.theme && !discoveryFilter) params.set("theme", state.theme);
    if (state.audience) params.set("audience", state.audience);
    params.set("sort", state.sort === "curated" || chronologicalSort ? "newest" : state.sort);
    params.set("catalog", "true");
    params.set("limit", clientFilter ? "100" : "24");
    if (append) params.set("after", state.nextCursor);

    elements["library-loading-text"].textContent = state.scope === "shared" ? "Ladataan jaettuja teoksia…" : "Ladataan kirjastoa…";
    elements["library-loading"].hidden = false;
    elements["library-work-grid"].setAttribute("aria-busy", "true");
    elements["library-empty"].hidden = true;
    elements["library-load-more"].disabled = true;
    elements["library-load-more"].textContent = "Ladataan…";
    if (!append) {
      state.works = [];
      state.continuations = [];
      state.nextCursor = null;
      state.discoveryWorks = null;
      state.topMissing = [];
      state.topAvailabilityKnown = false;
      elements["library-top-info"].hidden = true;
      elements["library-work-grid"].replaceChildren();
      elements["library-continue-section"].hidden = true;
      elements["library-pagination"].hidden = true;
      elements["library-result-count"].textContent = "";
    }
    if (!options.silent) hideNotice();

    try {
      const signal = state.listController.signal;
      await flushProgress();
      if (sequence !== state.listSequence) return;
      const [payload, continued] = await Promise.all([
        requestJson(`${API_ROOT}/works?${params.toString()}`, { signal }),
        !append && state.scope === "all" && !hasFilters()
          ? requestJson(`${API_ROOT}/works?scope=continue&limit=6`, { signal }).catch(() => [])
          : Promise.resolve(null),
      ]);
      if (sequence !== state.listSequence) return;
      const works = unwrapWorks(payload).map(normalizeWork).filter((work) => work.id);
      if (clientFilter) {
        // Read every authorised metadata page before filtering or ordering.
        // The first page alone cannot establish an order for the whole catalogue.
        let cursor = payload?.next_cursor;
        const cursors = new Set();
        while (cursor) {
          if (cursors.has(cursor)) throw new Error("Kirjaston sivutus muuttui. Yritä uudelleen.");
          cursors.add(cursor);
          params.set("after", cursor);
          const page = await requestJson(`${API_ROOT}/works?${params.toString()}`, { signal });
          if (sequence !== state.listSequence) return;
          works.push(...unwrapWorks(page).map(normalizeWork).filter(work => work.id));
          cursor = page?.next_cursor;
        }
        const unique = [...new Map(works.map(work => [work.id, work])).values()];
        const selected = discoveryFilter ? discovery.selectWorks(unique, state.theme, state.sort === "curated") : unique;
        const priced = paidFilter ? selected.filter(work => pricing?.forWork(work)) : selected;
        const filtered = originalLanguage.selectWorks(priced, state.originalLanguage);
        state.discoveryWorks = chronologicalSort ? publication.sortWorks(filtered, state.sort) : filtered;
        state.topAvailabilityKnown = state.scope === "all" && !state.query && !state.media && !state.audience && !state.originalLanguage;
        state.topMissing = state.topAvailabilityKnown ? discovery.missingEntries(unique, state.theme) : [];
        state.works = state.discoveryWorks.slice(0, 24);
        state.total = state.discoveryWorks.length;
        state.nextCursor = state.total > 24 ? "24" : null;
      } else {
        state.works = append ? [...state.works, ...works.filter((work) => !state.works.some((old) => old.id === work.id))] : works;
        state.total = finiteNumber(payload?.total, state.works.length);
        state.nextCursor = payload?.next_cursor || null;
      }
      if (continued) state.continuations = unwrapWorks(continued).map(normalizeWork).filter(workMatchesContinue);
      if (payload?.facets) {
        state.availableThemes = new Map(payload.facets.themes.map((theme) => [theme.value, theme.label]));

      }
      updateThemeOptions();
      updateOriginalLanguageOptions(works);
      renderWorks();
      if (append) focusWorkCard(elements["library-work-grid"].children[previousCount]);
    } catch (error) {
      if (error?.name === "AbortError") return;
      if (sequence !== state.listSequence) return;
      if (append) {
        showNotice(errorMessage(error, "Lisää teoksia ei voitu ladata. Aiemmat tulokset ovat yhä näkyvissä."), {
          action: () => loadWorks({ append: error.status !== 422 }),
          label: error.status === 422 ? "Päivitä tulokset" : "Yritä uudelleen",
        });
        return;
      }
      state.works = [];
      state.total = 0;
      renderWorks();
      elements["library-empty"].hidden = false;
      const sharedError = state.scope === "shared";
      elements["library-empty-title"].textContent = sharedError ? "Jaettuja teoksia ei voitu ladata" : "Kirjastoa ei voitu ladata";
      elements["library-empty-copy"].textContent = "Tarkista yhteys ja yritä uudelleen.";
      elements["library-empty-add"].hidden = true;
      elements["library-clear-filters"].hidden = true;
      showNotice(errorMessage(error, sharedError ? "Jaettujen teosten lataaminen epäonnistui." : "Kirjaston lataaminen epäonnistui."), {
        action: () => loadWorks(),
      });
    } finally {
      if (sequence === state.listSequence) {
        elements["library-loading"].hidden = true;
        elements["library-work-grid"].setAttribute("aria-busy", "false");
        elements["library-load-more"].disabled = false;
        elements["library-load-more"].textContent = "Näytä lisää teoksia";
      }
    }
  }

  function setScope(scope) {
    if (!["all", "paid", "shared", "continue", "mine", "finished", "favorites"].includes(scope)) return;
    state.scope = scope;
    syncScopeControls();
    closeDetail(false);
    loadWorks();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function searchCatalog(query) {
    clearTimeout(state.searchTimer);
    closeReader();
    closeDetail(false);
    state.scope = "all";
    state.query = text(query).slice(0, 200);
    state.media = state.theme = state.audience = state.originalLanguage = "";
    syncAudienceControl();
    state.sort = "newest";
    elements["library-search-input"].value = state.query;
    elements["library-search-clear"].hidden = !state.query;
    ["theme", "original-language"].forEach(key => {
      elements[`library-${key}-filter`].value = "";
    });
    elements["library-sort"].value = "newest";
    document.querySelectorAll("[data-media]").forEach(button => {
      const selected = button.dataset.media === "";
      button.classList.toggle("is-active", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    syncScopeControls();
    window.scrollTo({ top: 0, behavior: "auto" });
    return loadWorks();
  }

  function clearFilters() {
    state.query = "";
    state.media = "";
    state.theme = "";
    state.audience = "";
    state.originalLanguage = "";
    syncAudienceControl();
    elements["library-search-input"].value = "";
    elements["library-search-clear"].hidden = true;
    elements["library-theme-filter"].value = "";
    elements["library-original-language-filter"].value = "";
    document.querySelectorAll("[data-media]").forEach((button) => {
      const selected = button.dataset.media === "";
      button.classList.toggle("is-active", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    loadWorks();
  }

  function mergeWork(partial, full) {
    const normalized = normalizeWork(full?.raw ? full.raw : full);
    if (!partial) return normalized;
    const mergedRaw = { ...partial.raw, ...normalized.raw };
    return normalizeWork(mergedRaw);
  }

  function syncAudienceControl() {
    document.querySelectorAll("[data-audience]").forEach((button) => {
      const selected = button.dataset.audience === state.audience;
      button.setAttribute("aria-pressed", String(selected));
      button.classList.toggle("is-active", selected);
    });
  }

  function setShelfBusy(workId, busy) {
    document.querySelectorAll("[data-favorite-work]").forEach((button) => {
      if (button.dataset.favoriteWork === workId) button.disabled = busy;
    });
    if (state.selectedWork?.id === workId) {
      elements["detail-favorite"].disabled = busy;
      elements["detail-finished"].disabled = busy;
    }
  }

  async function toggleShelf(work, field) {
    if (!work?.id || shelfUpdates.has(work.id)) return;
    const workId = work.id;
    const focusedCard = document.activeElement?.dataset.favoriteWork === workId;
    shelfUpdates.add(workId);
    setShelfBusy(workId, true);
    hideNotice();
    try {
      await flushProgress();
      const current = state.selectedWork?.id === workId ? state.selectedProgress || work.progress : work.progress;
      const response = await requestJson(`${API_ROOT}/works/${encodeURIComponent(workId)}/progress`, {
        method: "PATCH", body: JSON.stringify({ [field]: !current[field] }),
      });
      const saved = normalizeProgress(response);
      const flags = { favorite: saved.favorite, finished: saved.finished };
      writeLocalProgress(workId, flags);
      [work, ...state.works, ...state.continuations, state.selectedWork, state.audioWork].forEach((item) => {
        if (item?.id === workId) item.progress = { ...item.progress, ...flags };
      });
      if (state.selectedWork?.id === workId) {
        state.selectedProgress = { ...state.selectedProgress, ...flags };
        renderDetail(state.selectedWork);
      }
      await loadWorks({ silent: true });
      showNotice(field === "favorite"
        ? (saved.favorite ? "Teos lisätty suosikkeihin." : "Teos poistettu suosikeista.")
        : (saved.finished ? "Teos merkitty valmiiksi. Löydät sen Luetut-osiosta." : "Teos merkitty keskeneräiseksi."));
    } catch (error) {
      showNotice(errorMessage(error, "Merkintää ei voitu tallentaa. Yritä uudelleen."));
    } finally {
      shelfUpdates.delete(workId);
      setShelfBusy(workId, false);
      if (focusedCard) {
        const button = [...document.querySelectorAll("[data-favorite-work]")].find((item) => item.dataset.favoriteWork === workId);
        (button || elements["library-results-title"]).focus({ preventScroll: true });
      }
    }
  }

  function languageLabel(code) {
    return ({ fi: "Suomi", sv: "Ruotsi", en: "Englanti", de: "Saksa", fr: "Ranska", es: "Espanja" })[text(code).toLowerCase()] || text(code);
  }

  function durationLabel(seconds) {
    const total = Math.max(0, Math.round(finiteNumber(seconds)));
    if (!total) return "";
    const totalMinutes = Math.max(1, Math.round(total / 60));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return hours ? `${hours} h ${minutes} min` : `${minutes} min`;
  }

  function readingTimeLabel(work) {
    return work.hasText && work.wordCount ? `Lukuaika noin ${durationLabel(work.wordCount / 200 * 60)}` : "";
  }

  function dateLabel(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("fi-FI", { dateStyle: "medium" }).format(date);
  }

  function renderDetailMeta(work) {
    const rows = [];
    const values = [
      ["Teostyyppi", work.managedExample ? "SkriptLab-esimerkki" : (work.shared ? "Jaettu teos" : "")],
      ["Kieli", languageLabel(work.language)],
      ["Alkukieli", work.originalLanguages.map(originalLanguage.label).join(", ") || "Ei tiedossa"],
      ["Alkuteoksen ilmestymisaika", work.originalPublication?.label || ""],
      ["Lukuja", work.chapterCount ? String(work.chapterCount) : ""],
      ["Arvioitu lukuaika", readingTimeLabel(work).replace("Lukuaika noin ", "")],
      ["Sanoja", work.wordCount ? work.wordCount.toLocaleString("fi-FI") : ""],
      ["Julkaistu kirjastossa", dateLabel(work.publishedAt)],
    ];
    values.forEach(([label, value]) => {
      if (!value) return;
      const wrapper = document.createElement("div");
      const term = document.createElement("dt");
      const description = document.createElement("dd");
      term.textContent = label;
      description.textContent = value;
      if (label === "Alkuteoksen ilmestymisaika" && (work.originalPublication.note || work.originalPublication.sources.length)) {
        const info = document.createElement("details");
        info.className = "publication-source-info";
        const summary = document.createElement("summary");
        summary.textContent = "Ilmestymisajan tiedot";
        info.append(summary);
        if (work.originalPublication.note) {
          const note = document.createElement("p");
          note.textContent = work.originalPublication.note;
          info.append(note);
        }
        work.originalPublication.sources.forEach((url, index) => {
          const link = document.createElement("a");
          link.href = url;
          link.textContent = `Lähde ${index + 1}`;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          info.append(link, document.createTextNode(" "));
        });
        description.append(info);
      }
      wrapper.append(term, description);
      rows.push(wrapper);
    });
    elements["detail-meta"].replaceChildren(...rows);
    elements["detail-meta"].hidden = rows.length === 0;
  }

  function renderAudioInfo(work) {
    const values = work.hasAudio ? [
      ["Kesto", work.audioInfo?.duration || durationLabel(work.durationSeconds)],
      ["Sisältö", work.audioInfo?.contents],
      ["Tekoälyäänet", work.audioInfo?.voices],
    ] : [];
    const rows = values.filter(([, value]) => value).map(([label, value]) => {
      const row = document.createElement("div");
      const term = document.createElement("dt");
      const detail = document.createElement("dd");
      term.textContent = label;
      detail.textContent = value;
      row.append(term, detail);
      return row;
    });
    elements["detail-audio-meta"].replaceChildren(...rows);
    elements["detail-audio-info"].hidden = rows.length === 0;
    elements["detail-audio-info"].open = false;
  }

  function renderDetail(work) {
    renderCover(elements["detail-cover"], work, { eager: true });
    elements["detail-title"].textContent = work.title;
    elements["detail-author"].textContent = work.author;
    elements["detail-description"].textContent = work.description || "Teokselle ei ole vielä lisätty kuvausta.";
    document.getElementById('detail-pricing')?.remove();
    const price = pricing?.forWork(work);
    if (price) {
      const box = document.createElement('aside');
      box.id = 'detail-pricing';
      box.className = 'detail-pricing';
      const copy = document.createElement('p');
      copy.textContent = `Lisämaksullinen kirja · hinnoitteludemo. Kuuntelu ${price.multiplier}× (${price.multiplier} kr/min), koko kirja ${price.listeningCredits} krediittiä. Kertaosto ${price.purchaseCredits} krediittiä. Kesto ${Math.floor(price.durationMs / 60000)} min ${((price.durationMs % 60000) / 1000).toLocaleString("fi-FI")} s.`;
      const note = document.createElement('p');
      note.textContent = 'Kertaosto antaa lukuoikeuden heti, kuuntelu vasta koko teoksen valmistuttua. Oikeita krediittejä ei vielä veloiteta.';
      const link = document.createElement('a');
      link.href = 'tilaukset.html#book-title';
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = 'Kokeile kirjan hintaa laskurissa (uusi välilehti)';
      box.append(copy, note, link);
      elements['detail-description'].after(box);
    }
    renderAudioInfo(work);

    const statusLabel = workStatusLabel(work);
    elements["detail-status"].hidden = !statusLabel;
    elements["detail-status"].textContent = statusLabel;
    styleWorkStatus(elements["detail-status"], work);

    const mediaLabels = [];
    if (work.hasText) {
      const item = document.createElement("span");
      item.append(makeIcon("book-open"), document.createTextNode("Luettavissa"));
      mediaLabels.push(item);
    }
    if (work.hasAudio) {
      const item = document.createElement("span");
      item.append(makeIcon("headphones"), document.createTextNode("Kuunneltavissa"));
      mediaLabels.push(item);
    }
    elements["detail-media-labels"].replaceChildren(...mediaLabels);

    elements["detail-themes"].replaceChildren(...work.themes.map((theme) => {
      const item = document.createElement("span");
      item.textContent = theme.code ? `${theme.code} · ${theme.label}` : theme.label;
      return item;
    }));
    elements["detail-themes"].hidden = work.themes.length === 0;

    const progress = state.selectedProgress || work.progress;
    const favoriteButton = elements["detail-favorite"];
    const finishedButton = elements["detail-finished"];
    favoriteButton.disabled = finishedButton.disabled = shelfUpdates.has(work.id);
    favoriteButton.hidden = finishedButton.hidden = work.status !== "published";
    favoriteButton.setAttribute("aria-pressed", String(progress.favorite));
    favoriteButton.querySelector("span").textContent = progress.favorite ? "Poista suosikeista" : "Lisää suosikkeihin";
    favoriteButton.querySelector("i").className = "ph ph-heart";
    finishedButton.setAttribute("aria-pressed", String(progress.finished));
    finishedButton.querySelector("span").textContent = progress.finished ? "Merkitse keskeneräiseksi" : "Merkitse valmiiksi";
    const hasProgress = progress.percent > 0 || progress.audioPosition > 0;
    elements["detail-progress"].hidden = !hasProgress;
    if (hasProgress) {
      elements["detail-progress-label"].textContent = progress.finished ? "Valmis" : progress.chapterTitle || "Jatka teosta";
      elements["detail-progress-value"].textContent = `${Math.round(progress.percent)} %`;
      elements["detail-progress-bar"].style.width = `${progress.percent}%`;
    }

    elements["detail-read"].hidden = !work.hasText || work.status === "draft";
    elements["detail-listen"].hidden = !work.hasAudio || work.status === "draft";
    elements["detail-read"].querySelector("span").textContent = hasProgress ? "Jatka lukemista" : "Aloita lukeminen";
    elements["detail-listen"].querySelector("span").textContent = progress.audioPosition > 0 ? "Jatka kuuntelua" : "Kuuntele";

    const manageable = canManageWork(work);
    const exampleManager = work.canManageExample && canPublish();
    elements["detail-owner-actions"].hidden = !(manageable || exampleManager);
    elements["detail-edition"].hidden = !manageable;
    elements["detail-example-visibility"].hidden = !exampleManager;
    elements["detail-example-visibility"].textContent = work.status === "published" ? "Piilota esimerkkiteos" : "Palauta esimerkki kirjastoon";
    elements["detail-review"].hidden = !(manageable && work.status === "draft");
    elements["detail-unpublish"].hidden = !(manageable && work.status === "published");
    elements["detail-delete"].hidden = !(manageable && work.status === "draft");
    renderDetailMeta(work);
  }

  async function openDetail(workId) {
    const id = text(workId);
    if (!id) return;
    state.browserScroll = window.scrollY;
    hideNotice();
    const partial = state.works.find((work) => work.id === id) || null;
    state.selectedWork = partial;
    state.selectedProgress = partial?.progress || null;
    if (partial) renderDetail(partial);
    elements["library-browser"].hidden = true;
    elements["library-detail"].hidden = false;
    document.body.classList.add("is-detail");
    elements["detail-title"].focus?.({ preventScroll: true });
    window.scrollTo(0, 0);

    try {
      const [workPayload, progress] = await Promise.all([
        requestJson(`${API_ROOT}/works/${encodeURIComponent(id)}`),
        loadProgress(id),
      ]);
      if (state.selectedWork?.id && state.selectedWork.id !== id) return;
      state.selectedWork = mergeWork(partial, unwrapWork(workPayload));
      state.selectedProgress = progress;
      state.selectedWork.progress = progress;
      renderDetail(state.selectedWork);
    } catch (error) {
      showNotice(errorMessage(error, "Teoksen tietojen lataaminen epäonnistui."), {
        action: () => openDetail(id),
      });
    }
  }

  function closeDetail(restoreFocus = true) {
    if (elements["library-detail"].hidden) return;
    const workId = state.selectedWork?.id;
    elements["library-detail"].hidden = true;
    elements["library-browser"].hidden = false;
    document.body.classList.remove("is-detail");
    window.scrollTo(0, state.browserScroll);
    if (restoreFocus && workId) {
      focusWorkCard(document.querySelector(`[data-work-id="${CSS.escape(workId)}"]`));
    }
  }

  async function deleteSelectedDraft() {
    const work = state.selectedWork;
    if (!work || work.status !== "draft" || !canManageWork(work)) return;
    if (!window.confirm(`Poistetaanko luonnos “${work.title}”? Toimintoa ei voi perua.`)) return;
    elements["detail-delete"].disabled = true;
    try {
      await requestJson(`${API_ROOT}/works/${encodeURIComponent(work.id)}`, { method: "DELETE" });
      closeDetail(false);
      state.selectedWork = null;
      showNotice("Luonnos poistettiin kirjastosta.");
      await loadWorks({ silent: true });
    } catch (error) {
      showNotice(errorMessage(error, "Luonnoksen poistaminen epäonnistui."));
    } finally {
      elements["detail-delete"].disabled = false;
    }
  }

  function openEditionDialog() {
    if (!canManageWork(state.selectedWork)) return;
    elements["library-edition-form"].reset();
    elements["edition-notice"].textContent = "";
    elements["library-edition-dialog"].showModal();
  }

  async function saveEdition(event) {
    event.preventDefault();
    const work = state.selectedWork;
    const file = elements["edition-file"].files[0];
    if (!canManageWork(work) || !file || elements["edition-save"].disabled) return;
    const form = new FormData();
    form.append("file", file);
    form.append("expected_checksum", work.raw.content_checksum || "");
    const cover = elements["edition-cover"].files[0];
    if (cover) form.append("cover", cover);
    elements["edition-save"].disabled = true;
    elements["edition-cancel"].disabled = true;
    elements["edition-notice"].textContent = "Tallennetaan uutta versiota…";
    try {
      const payload = await requestJson(`${API_ROOT}/works/${encodeURIComponent(work.id)}/edition`, { method: "POST", body: form });
      state.selectedWork = mergeWork(work, unwrapWork(payload));
      elements["library-edition-dialog"].close();
      renderDetail(state.selectedWork);
      await loadWorks({ silent: true });
      showNotice(`“${work.title}” päivitettiin. Teoksen kirjastotunnus säilyi samana.`);
    } catch (error) {
      elements["edition-notice"].textContent = errorMessage(error, "Version päivitys epäonnistui. Aiempi versio säilyy käytössä.");
    } finally {
      elements["edition-save"].disabled = false;
      elements["edition-cancel"].disabled = false;
    }
  }

  async function toggleExampleVisibility() {
    const work = state.selectedWork;
    if (!work?.canManageExample || !canPublish()) return;
    const visible = work.status !== "published";
    elements["detail-example-visibility"].disabled = true;
    try {
      await requestJson(`${API_ROOT}/works/${encodeURIComponent(work.id)}/example-visibility`, { method: "POST", body: JSON.stringify({ visible }) });
      closeDetail(false);
      state.selectedWork = null;
      await loadWorks({ silent: true });
      showNotice(visible ? "Esimerkkiteos palautettiin kirjastoon." : "Esimerkkiteos piilotettiin. Ylläpitäjä voi palauttaa sen Omat teokset -näkymästä.");
    } catch (error) {
      showNotice(errorMessage(error, "Esimerkkiteoksen näkyvyyden muuttaminen epäonnistui."));
    } finally {
      elements["detail-example-visibility"].disabled = false;
    }
  }

  async function unpublishSelectedWork() {
    const work = state.selectedWork;
    if (!work || work.status !== "published" || !canManageWork(work)) return;
    const confirmed = window.confirm(
      `Poistetaanko “${work.title}” julkaistusta kirjastosta? Teos säilyy luonnoksena eikä ole enää lukijoiden nähtävissä.`,
    );
    if (!confirmed) return;
    elements["detail-unpublish"].disabled = true;
    try {
      const payload = await requestJson(`${API_ROOT}/works/${encodeURIComponent(work.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "draft" }),
      });
      state.selectedWork = mergeWork(work, unwrapWork(payload));
      renderDetail(state.selectedWork);
      await loadWorks({ silent: true });
      showNotice(`“${work.title}” poistettiin julkaistusta kirjastosta ja säilytettiin luonnoksena.`);
    } catch (error) {
      showNotice(errorMessage(error, "Teoksen poistaminen julkaisusta epäonnistui."));
    } finally {
      elements["detail-unpublish"].disabled = false;
    }
  }

  function progressStorageKey(workId) {
    const userId = text(currentUser()?.id, "anonymous");
    return `${PROGRESS_KEY_PREFIX}:${userId}:${workId}`;
  }

  function purgeLocalProgress(exceptUserId = null) {
    try {
      const prefix = `${PROGRESS_KEY_PREFIX}:`;
      const keepPrefix = exceptUserId === null || exceptUserId === undefined
        ? ""
        : `${prefix}${text(exceptUserId)}:`;
      for (let index = localStorage.length - 1; index >= 0; index -= 1) {
        const key = localStorage.key(index);
        if (!key?.startsWith(prefix) || (keepPrefix && key.startsWith(keepPrefix))) continue;
        localStorage.removeItem(key);
      }
    } catch (_error) {
      // Server-side progress remains isolated by the authenticated user.
    }
  }

  function installProgressPrivacyCleanup() {
    const auth = window.SkriptLabAuth;
    if (!auth || auth.__libraryProgressCleanupInstalled) return;
    const original = auth.clearWorkspaceData;
    if (typeof original === "function") {
      auth.clearWorkspaceData = function (...args) {
        try {
          return original.apply(this, args);
        } finally {
          purgeLocalProgress();
        }
      };
    }
    try {
      Object.defineProperty(auth, "__libraryProgressCleanupInstalled", { value: true });
    } catch (_error) {
      auth.__libraryProgressCleanupInstalled = true;
    }
  }

  function handleAuthStorageChange(event) {
    if (event.storageArea !== localStorage) return;
    if (![AUTH_TOKEN_KEY, AUTH_USER_KEY].includes(event.key)) return;
    purgeLocalProgress();
  }

  function readLocalProgress(workId) {
    try {
      const raw = localStorage.getItem(progressStorageKey(workId));
      return raw ? normalizeProgress(JSON.parse(raw)) : normalizeProgress({});
    } catch (_error) {
      return normalizeProgress({});
    }
  }

  function writeLocalProgress(workId, payload) {
    try {
      const storageKey = progressStorageKey(workId);
      let existing = {};
      try {
        existing = JSON.parse(localStorage.getItem(storageKey) || "{}") || {};
      } catch (_error) {
        existing = {};
      }
      localStorage.setItem(storageKey, JSON.stringify({ ...existing, ...payload, updated_at: new Date().toISOString() }));
    } catch (_error) {
      // Server persistence remains the source of truth when storage is unavailable.
    }
  }

  function hasProgressValue(progress) {
    return progress.percent > 0 || progress.audioPosition > 0 || progress.chapterId || progress.bookmarks.length > 0;
  }

  function progressUpdatedTime(progress) {
    const value = text(progress.updatedAt);
    const timestamp = Date.parse(value && !/(?:Z|[+-]\d\d:\d\d)$/i.test(value) ? `${value}Z` : value);
    return Number.isFinite(timestamp) ? timestamp : 0;
  }

  async function loadProgress(workId) {
    const local = readLocalProgress(workId);
    try {
      const payload = await requestJson(`${API_ROOT}/works/${encodeURIComponent(workId)}/progress`);
      const normalized = normalizeProgress(payload?.progress || payload?.data || payload || {});
      const position = hasProgressValue(local) && progressUpdatedTime(local) > progressUpdatedTime(normalized)
        ? local : hasProgressValue(normalized) ? normalized : local;
      // Personal shelves always use account state, even when a newer offline position exists.
      return { ...position, favorite: normalized.favorite, finished: normalized.finished };
    } catch (error) {
      if (error instanceof LibraryApiError && error.status === 404) return local;
      return local;
    }
  }

  function queueProgress(workId, patch) {
    if (!workId) return;
    if (state.progressWorkId && state.progressWorkId !== workId) flushProgress();
    const current = state.progressWorkId === workId && state.progressPayload ? state.progressPayload : {};
    state.progressWorkId = workId;
    state.progressPayload = { ...current, ...patch };
    const work = state.works.find((item) => item.id === workId)
      || (state.selectedWork?.id === workId ? state.selectedWork : null)
      || (state.audioWork?.id === workId ? state.audioWork : null);
    const previous = (state.selectedWork?.id === workId ? state.selectedProgress : null) || work?.progress || readLocalProgress(workId);
    writeLocalProgress(workId, {
      media: previous.media, chapter_id: previous.chapterId, chapter_index: previous.chapterIndex,
      chapter_progress: previous.chapterProgress, paragraph_index: previous.paragraphIndex,
      progress_percent: previous.percent, audio_position_seconds: previous.audioPosition,
      audio_duration_seconds: previous.audioDuration, bookmarks: previous.bookmarks,
      audio_track_id: previous.audioTrackId, pdf_page: previous.pdfPage,
      favorite: previous.favorite,
      finished: previous.finished || (previous.percent < 100 && patch.progress_percent >= 100),
      ...state.progressPayload,
    });
    const localProgress = readLocalProgress(workId);
    if (work) {
      work.progress = localProgress;
      state.continuations = state.continuations.filter((item) => item.id !== workId);
      if (workMatchesContinue(work)) state.continuations = [work, ...state.continuations].slice(0, 6);
    }
    if (state.selectedWork?.id === workId) state.selectedProgress = localProgress;
    window.clearTimeout(state.progressTimer);
    state.progressTimer = window.setTimeout(() => flushProgress(), 850);
  }

  async function flushProgress() {
    window.clearTimeout(state.progressTimer);
    state.progressTimer = null;
    const workId = state.progressWorkId;
    const payload = state.progressPayload;
    if (!workId || !payload) return;
    state.progressWorkId = null;
    state.progressPayload = null;
    const requestPayload = {};
    ["media", "chapter_id", "chapter_index", "chapter_progress", "paragraph_index", "progress_percent", "audio_position_seconds", "audio_duration_seconds", "audio_track_id", "pdf_page"].forEach((key) => {
      if (payload[key] !== undefined && payload[key] !== null) requestPayload[key] = payload[key];
    });
    if (Array.isArray(payload.bookmarks)) requestPayload.bookmarks = payload.bookmarks;
    try {
      await requestJson(`${API_ROOT}/works/${encodeURIComponent(workId)}/progress`, {
        method: "PATCH",
        body: JSON.stringify(requestPayload),
        keepalive: true,
      });
    } catch (_error) {
      // Do not mix a failed save with a different book's newly queued position.
      // The per-user local copy remains available when that book is reopened.
      if (!state.progressWorkId || state.progressWorkId === workId) {
        state.progressWorkId = workId;
        state.progressPayload = { ...payload, ...(state.progressPayload || {}) };
      }
    }
  }

  function stripMarkup(value) {
    const raw = text(value);
    if (!raw) return "";
    if (!/<[a-z][\s\S]*>/i.test(raw)) return raw;
    try {
      return new DOMParser().parseFromString(raw, "text/html").body.textContent || "";
    } catch (_error) {
      return raw.replace(/<[^>]+>/g, " ");
    }
  }

  function chapterText(chapter) {
    if (!chapter || typeof chapter !== "object") return text(chapter);
    const paragraphs = firstValue(chapter, ["paragraphs", "blocks"], null);
    if (Array.isArray(paragraphs)) {
      return paragraphs.map((item) => text(typeof item === "object" ? firstValue(item, ["text", "content"], "") : item)).filter(Boolean).join("\n\n");
    }
    return text(firstValue(chapter, ["text", "content", "body", "plain_text", "html"], ""));
  }

  function normalizeContent(payload, work) {
    const source = payload?.data && typeof payload.data === "object" ? payload.data : payload;
    const contentObject = source?.content && typeof source.content === "object" && !Array.isArray(source.content) ? source.content : null;
    const chapterSource = firstValue(source || {}, ["chapters", "sections"], contentObject?.chapters || contentObject?.sections || []);
    const chapters = asArray(chapterSource).map((chapter, index) => {
      const object = chapter && typeof chapter === "object" ? chapter : { text: chapter };
      return {
        id: text(firstValue(object, ["id", "chapter_id", "slug"], index + 1)),
        title: text(firstValue(object, ["title", "name", "heading"], ""), `Luku ${index + 1}`),
        text: stripMarkup(chapterText(object)),
        blocks: Array.isArray(object.blocks) ? object.blocks : null,
        paragraphs: Array.isArray(object.paragraphs) ? object.paragraphs.map(value => text(value)) : null,
        audioStart: Math.max(0, finiteNumber(firstValue(object, ["audio_start_seconds", "audio_start"], 0))),
        audioEnd: Math.max(0, finiteNumber(firstValue(object, ["audio_end_seconds", "audio_end"], 0))),
      };
    }).filter((chapter) => chapter.text || chapter.title);

    if (chapters.length) return chapters;
    const rawContent = typeof source?.content === "string"
      ? source.content
      : firstValue(source || {}, ["text", "plain_text", "body", "html"], contentObject?.text || contentObject?.body || "");
    const content = stripMarkup(rawContent);
    if (!content) return [];
    return [{ id: "1", title: work?.title || "Teos", text: content, audioStart: 0, audioEnd: 0 }];
  }

  function paragraphsFromText(value) {
    const normalized = text(value).replace(/\r\n?/g, "\n").trim();
    if (!normalized) return [];
    const blocks = normalized.split(/\n\s*\n+/).map((part) => part.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean);
    return blocks.length ? blocks : [normalized];
  }

  const READING_TAGS = new Set("p div section article aside span em strong b i u s sub sup br hr blockquote pre code h1 h2 h3 h4 h5 h6 ul ol li dl dt dd figure figcaption table thead tbody tfoot tr th td a img".split(" "));
  function renderReadingBlock(block, depth = 0) {
    if (typeof block === "string") return document.createTextNode(block);
    if (!block || depth > 60) return document.createTextNode("");
    const tag = READING_TAGS.has(block.tag) ? block.tag : "span";
    const node = document.createElement(tag);
    if (/^anchor-[a-f0-9]{24}$/.test(block.id || "")) node.id = `reader-${block.id}`;
    if (/^[A-Za-z0-9-]{1,35}$/.test(block.lang || "")) node.lang = block.lang;
    if (["ltr", "rtl", "auto"].includes(block.dir)) node.dir = block.dir;
    if (tag === "img") {
      const resource = state.readerContent?.resources?.find(item => item.id === block.resource_id && item.kind === "image");
      node.alt = text(block.alt);
      if (resource) { node.src = mediaUrl(resource.url); node.loading = "lazy"; node.decoding = "async"; }
    } else {
      for (const child of asArray(block.children)) node.append(renderReadingBlock(child, depth + 1));
    }
    if (tag === "a" && block.target) {
      node.href = "#reader-text";
      node.addEventListener("click", event => {
        event.preventDefault();
        const index = state.chapters.findIndex(chapter => chapter.id === block.target.chapter_id);
        if (index < 0) return;
        renderChapter(index);
        requestAnimationFrame(() => {
          const anchor = document.getElementById(`reader-${block.target.anchor}`);
          if (anchor) { anchor.scrollIntoView({ block: "center" }); anchor.tabIndex = -1; anchor.focus({ preventScroll: true }); }
        });
      });
    }
    return node;
  }

  function selectEdition(id) {
    const edition = state.editionMap.editions.get(id);
    state.editionId = id;
    state.chapters = edition.chapters;
    elements["reader-edition"].value = id;
    elements["reader-search-input"].value = "";
    elements["reader-search-results"].replaceChildren();
    elements["reader-search-status"].textContent = "";
  }

  function goToEdition(id, rowIndex) {
    const row = state.editionMap.rows[rowIndex];
    const [chapterId, paragraphIndex] = row.locations[id];
    selectEdition(id);
    const index = state.chapters.findIndex(chapter => chapter.id === chapterId);
    renderChapter(index, { paragraphIndex, rowIndex });
    elements["reader-edition-status"].textContent = state.editionMap.editions.get(id).label + " · " + row.label;
    elements["reader-edition"].focus({ preventScroll: true });
  }

  function changeEdition(id) {
    const map = state.editionMap;
    if (!map || !map.editions.has(id)) return;
    const landing = state.editionLanding;
    const index = landing && Math.abs(elements["reader-scroll"].scrollTop - landing.top) < 2
      ? landing.rowIndex : map.at(state.chapters[state.chapterIndex].id, currentParagraphIndex());
    const targets = map.targets(index, id);
    if (index === 0 && targets.exact === undefined && targets.next !== null) {
      goToEdition(id, targets.next);
      return;
    }
    if (targets.exact !== undefined) {
      goToEdition(id, targets.exact);
      return;
    }
    elements["reader-edition"].value = state.editionId;
    const choices = elements["reader-edition-choices"];
    const message = document.createElement("p");
    message.textContent = map.editions.get(id).label + " ohittaa kohdan ”" + map.rows[index].label + "”.";
    choices.replaceChildren(message);
    for (const [direction, label] of [["previous", "Edellinen kohta"], ["next", "Seuraava kohta"]]) {
      const target = targets[direction];
      if (target === null) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label + " · " + map.rows[target].label;
      button.addEventListener("click", () => goToEdition(id, target));
      choices.append(button);
    }
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent = "Jatka nykyistä versiota";
    cancel.addEventListener("click", () => {
      choices.hidden = true;
      elements["reader-edition"].focus();
    });
    choices.append(cancel);
    choices.hidden = false;
    elements["reader-edition-status"].textContent = message.textContent;
    choices.querySelector("button").focus({ preventScroll: true });
  }

  async function setReaderFormat(mode) {
    const content = state.readerContent;
    if (!content) return;
    const work = state.selectedWork;
    const sequence = ++state.readerSequence;
    state.pdfController?.abort(); state.pdfController = null;
    state.pdfViewer?.destroy(); state.pdfViewer = null;
    state.readerMode = mode;
    elements["reader-editions"].hidden = mode !== "text" || !state.editionMap;
    elements["reader-edition-choices"].hidden = true;
    syncReaderPageControls();
    elements["reader-format"].value = mode;
    elements["library-reader"].dataset.format = mode;
    elements["reader-page"].hidden = mode === "pdf";
    elements["reader-pdf"].hidden = mode !== "pdf";
    elements["reader-settings-toggle"].hidden = mode === "pdf";
    elements["reader-bookmark"].hidden = mode === "pdf";
    elements["reader-search-status"].textContent = "";
    elements["reader-search-results"].replaceChildren();
    elements["reader-chapter-list"].replaceChildren();
    closeReaderPanels();
    const progress = state.selectedProgress || work.progress;
    if (mode === "pdf") {
      const resource = content.resources?.find(item => item.kind === "pdf");
      if (!resource) return;
      elements["reader-pdf"].textContent = "Ladataan PDF-lukijaa…";
      try {
        const { openPdf } = await import("./library-pdf.mjs?v=2");
        if (sequence !== state.readerSequence) return;
        state.pdfController = new AbortController();
        const viewer = await openPdf({ container: elements["reader-pdf"], outline: elements["reader-chapter-list"],
          signal: state.pdfController.signal,
          url: mediaUrl(resource.url), pageNumber: progress.pdfPage,
          onPage: (page, count) => {
            if (sequence === state.readerSequence) {
              queueProgress(work.id, { media: "pdf", pdf_page: page, progress_percent: page / count * 100 });
              syncReaderPageControls({ page, count });
            }
          },
          onError: () => { if (sequence === state.readerSequence) showNotice("PDF:n lataus ei onnistunut. Avaa teos tarvittaessa uudelleen."); },
          onNavigate: closeReaderPanels });
        if (sequence !== state.readerSequence) viewer.destroy();
        else { state.pdfViewer = viewer; syncReaderPageControls(); }
      } catch (error) {
        if (sequence === state.readerSequence) elements["reader-pdf"].textContent = "PDF-lukijan lataaminen epäonnistui. Tarkista yhteys, päivitä selain ja avaa teos uudelleen.";
      }
      return;
    }
    const byIdIndex = progress.chapterId ? state.chapters.findIndex(chapter => chapter.id === progress.chapterId) : -1;
    const startIndex = byIdIndex >= 0 ? byIdIndex : clamp(progress.chapterIndex, 0, state.chapters.length - 1);
    const rowIndex = state.editionMap && byIdIndex >= 0 && progress.paragraphIndex > 0
      ? state.editionMap.at(progress.chapterId, progress.paragraphIndex) : undefined;
    renderChapter(startIndex, { scrollFraction: progress.chapterProgress, paragraphIndex: progress.paragraphIndex, rowIndex });
  }

  function renderChapterList() {
    const items = state.chapters.map((chapter, index) => {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "reader-chapter-action";
      button.classList.toggle("is-current", index === state.chapterIndex);
      button.setAttribute("aria-current", index === state.chapterIndex ? "true" : "false");
      button.append(makeIcon("book-open"));
      const label = document.createElement("span");
      label.textContent = chapter.title;
      button.append(label);
      button.addEventListener("click", () => {
        renderChapter(index, { focus: true });
        closeReaderPanels();
      });
      item.append(button);
      return item;
    });
    elements["reader-chapter-list"].replaceChildren(...items);
  }

  function currentReaderProgress(chapterProgress = 0) {
    if (!state.chapters.length) return 0;
    return clamp(((state.chapterIndex + clamp(chapterProgress, 0, 1)) / state.chapters.length) * 100, 0, 100);
  }

  function renderChapter(index, options = {}) {
    if (!state.chapters.length) return;
    const render = ++state.chapterRender;
    state.editionLanding = null;
    elements["reader-edition-choices"].hidden = true;
    state.chapterIndex = clamp(Math.floor(index), 0, state.chapters.length - 1);
    const chapter = state.chapters[state.chapterIndex];
    elements["reader-page"].classList.toggle("rich-publication", Boolean(chapter.blocks));
    elements["reader-chapter-title"].textContent = chapter.title;
    elements["reader-previous-chapter"].disabled = state.chapterIndex === 0;
    elements["reader-next-chapter"].disabled = state.chapterIndex === state.chapters.length - 1;
    elements["reader-chapter-position"].textContent = `${state.chapterIndex + 1} / ${state.chapters.length}`;
    if (hasAudioTimingManifest(state.audioWork)) elements["audio-chapter"].textContent = chapter.title;
    const paragraphs = (chapter.blocks || paragraphsFromText(chapter.text)).map((block, paragraphIndex) => {
      const paragraph = document.createElement(chapter.blocks ? "div" : "p");
      if (chapter.blocks) paragraph.append(renderReadingBlock(block));
      else paragraph.textContent = block;
      paragraph.dataset.paragraphIndex = String(paragraphIndex);
      return paragraph;
    });
    if (!paragraphs.length) {
      const paragraph = document.createElement("p");
      paragraph.textContent = "Tämän luvun tekstiä ei ole saatavilla.";
      paragraphs.push(paragraph);
    }
    elements["reader-text"].replaceChildren(...paragraphs);
    renderChapterList();
    const initialFraction = clamp(finiteNumber(options.scrollFraction, 0), 0, 1);
    const initialParagraph = Math.max(0, Math.floor(finiteNumber(options.paragraphIndex, 0)));
    const percent = currentReaderProgress(initialFraction);
    elements["reader-progress-percent"].textContent = `${Math.round(percent)} %`;
    syncReaderBookmark(initialParagraph);

    state.restoreReaderScroll = true;
    requestAnimationFrame(() => {
      if (render !== state.chapterRender) return;
      const paragraph = elements["reader-text"].querySelector(`[data-paragraph-index="${initialParagraph}"]`);
      if (initialParagraph > 0 && paragraph) {
        const scroller = elements["reader-scroll"];
        const top = scroller.scrollTop + paragraph.getBoundingClientRect().top - scroller.getBoundingClientRect().top - scroller.clientHeight * 0.18;
        scroller.scrollTo({ top, behavior: "instant" });
      } else {
        const maximum = Math.max(0, elements["reader-scroll"].scrollHeight - elements["reader-scroll"].clientHeight);
        elements["reader-scroll"].scrollTo({ top: maximum * initialFraction, behavior: "instant" });
      }
      if (options.rowIndex !== undefined) {
        state.editionLanding = { rowIndex: options.rowIndex, top: elements["reader-scroll"].scrollTop, paragraph: initialParagraph };
        paragraph?.classList.add("edition-passage");
      }
      state.restoreReaderScroll = false;
      syncReaderPageControls();
      if (options.focus) elements["reader-chapter-title"].focus?.({ preventScroll: true });
    });

    const progress = {
      media: "read",
      chapter_id: chapter.id,
      chapter_index: state.chapterIndex,
      chapter_progress: initialFraction,
      paragraph_index: initialParagraph,
      progress_percent: percent,
    };
    queueProgress(state.selectedWork?.id, progress);
  }

  function searchReader(event) {
    if (state.readerMode === "pdf") {
      event?.preventDefault();
      void state.pdfViewer?.search(elements["reader-search-input"].value, elements["reader-search-results"], elements["reader-search-status"]);
      return;
    }
    event.preventDefault();
    const query = text(elements["reader-search-input"].value).toLocaleLowerCase("fi");
    const results = [];
    let count = 0;
    if (query.length >= 2) state.chapters.forEach((chapter, chapterIndex) => {
      (chapter.blocks ? chapter.paragraphs : paragraphsFromText(chapter.text)).forEach((paragraph, paragraphIndex) => {
        const position = paragraph.toLocaleLowerCase("fi").indexOf(query);
        if (position < 0) return;
        count += 1;
        if (results.length >= 40) return;
        const item = document.createElement("li");
        const button = document.createElement("button");
        button.type = "button";
        const start = Math.max(0, position - 45);
        button.textContent = `${chapter.title}: ${start ? "…" : ""}${paragraph.slice(start, position + query.length + 90)}…`;
        button.addEventListener("click", () => {
          renderChapter(chapterIndex, { paragraphIndex, focus: true });
          closeReaderPanels();
          const match = elements["reader-text"].querySelector(`[data-paragraph-index="${paragraphIndex}"]`);
          if (match) match.classList.add("reader-search-match");
        });
        item.append(button);
        results.push(item);
      });
    });
    elements["reader-search-results"].replaceChildren(...results);
    elements["reader-search-status"].textContent = query.length < 2 ? "Kirjoita vähintään kaksi merkkiä."
      : count ? `${count} osuvaa kappaletta.${count > 40 ? " Näytetään ensimmäiset 40. Tarkenna hakua tarvittaessa." : ""}` : "Ei osumia tässä teoksessa.";
  }

  function applyReaderSettings() {
    const reader = elements["library-reader"];
    reader.dataset.fontSize = state.readerSettings.fontSize;
    reader.dataset.fontFamily = state.readerSettings.fontFamily;
    reader.dataset.textAlign = state.readerSettings.textAlign;
    elements["reader-font-family"].value = state.readerSettings.fontFamily;
    const sizeIndex = FONT_SIZES.indexOf(state.readerSettings.fontSize);
    elements["reader-font-decrease"].disabled = sizeIndex === 0;
    elements["reader-font-increase"].disabled = sizeIndex === FONT_SIZES.length - 1;
    reader.dataset.lineHeight = state.readerSettings.lineHeight;
    reader.dataset.columnWidth = state.readerSettings.columnWidth;
    reader.dataset.readerTheme = state.readerSettings.theme;
    syncAudioTimingControls();
    elements["reader-follow-audio"].checked = Boolean(state.readerSettings.followAudio);

    document.querySelectorAll("button[data-text-align]").forEach((button) => {
      const selected = button.dataset.textAlign === state.readerSettings.textAlign;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    document.querySelectorAll("button[data-line-height]").forEach((button) => {
      const selected = button.dataset.lineHeight === state.readerSettings.lineHeight;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    document.querySelectorAll("button[data-column-width]").forEach((button) => {
      const selected = button.dataset.columnWidth === state.readerSettings.columnWidth;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    document.querySelectorAll("button[data-reader-theme]").forEach((button) => {
      const selected = button.dataset.readerTheme === state.readerSettings.theme;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    persistReaderSettings();
    requestAnimationFrame(() => {
      syncReaderFontSizeLabel();
      syncReaderPageControls();
    });
  }

  function syncReaderFontSizeLabel() {
    const sizes = window.matchMedia("(max-width: 600px)").matches ? [15, 16, 18, 21, 24] : [15, 17, 20, 23, 27];
    elements["reader-font-size-label"].textContent = `${sizes[FONT_SIZES.indexOf(state.readerSettings.fontSize)]} px`;
  }

  function loadReaderSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(READER_SETTINGS_KEY) || "null");
      if (!saved || typeof saved !== "object") return;
      if (FONT_SIZES.includes(saved.fontSize)) state.readerSettings.fontSize = saved.fontSize;
      if (["serif", "georgia", "inter", "arial"].includes(saved.fontFamily)) state.readerSettings.fontFamily = saved.fontFamily;
      if (["left", "justify"].includes(saved.textAlign)) state.readerSettings.textAlign = saved.textAlign;
      if (["compact", "comfortable", "relaxed"].includes(saved.lineHeight)) state.readerSettings.lineHeight = saved.lineHeight;
      if (["narrow", "medium", "wide"].includes(saved.columnWidth)) state.readerSettings.columnWidth = saved.columnWidth;
      if (["light", "sepia", "dark"].includes(saved.theme)) state.readerSettings.theme = saved.theme;
      state.readerSettings.followAudio = AUDIO_TIMING_FEATURE_ENABLED && Boolean(saved.followAudio);
    } catch (_error) {
      // Keep accessible defaults.
    }
  }

  function persistReaderSettings() {
    try {
      localStorage.setItem(READER_SETTINGS_KEY, JSON.stringify(state.readerSettings));
    } catch (_error) {
      // Reader remains functional without local storage.
    }
  }

  function changeFontSize(delta) {
    const current = FONT_SIZES.indexOf(state.readerSettings.fontSize);
    state.readerSettings.fontSize = FONT_SIZES[clamp(current + delta, 0, FONT_SIZES.length - 1)];
    applyReaderSettings();
  }

  function isMobileReader() {
    return window.matchMedia("(max-width: 860px)").matches;
  }

  function syncReaderBackdrop() {
    const open = isMobileReader() && (
      elements["reader-contents"].classList.contains("is-open") ||
      elements["reader-settings"].classList.contains("is-open")
    );
    elements["reader-backdrop"].hidden = !open;
  }

  function toggleReaderPanel(panelName) {
    const target = panelName === "contents" ? elements["reader-contents"] : elements["reader-settings"];
    const other = panelName === "contents" ? elements["reader-settings"] : elements["reader-contents"];
    if (isMobileReader()) {
      const willOpen = !target.classList.contains("is-open");
      other.classList.remove("is-open");
      target.classList.toggle("is-open", willOpen);
      elements["reader-contents-toggle"].setAttribute("aria-expanded", String(elements["reader-contents"].classList.contains("is-open")));
      elements["reader-settings-toggle"].setAttribute("aria-expanded", String(elements["reader-settings"].classList.contains("is-open")));
    } else {
      const className = panelName === "contents" ? "contents-closed" : "settings-closed";
      const closed = elements["library-reader"].classList.toggle(className);
      const button = panelName === "contents" ? elements["reader-contents-toggle"] : elements["reader-settings-toggle"];
      button.setAttribute("aria-expanded", String(!closed));
      button.classList.toggle("is-active", !closed);
    }
    syncReaderBackdrop();
  }

  function closeReaderPanels() {
    elements["reader-contents"].classList.remove("is-open");
    elements["reader-settings"].classList.remove("is-open");
    if (isMobileReader()) {
      elements["reader-contents-toggle"].setAttribute("aria-expanded", "false");
      elements["reader-settings-toggle"].setAttribute("aria-expanded", "false");
    }
    syncReaderBackdrop();
  }

  async function openReader(work = state.selectedWork) {
    if (!work?.id || !work.hasText || work.status === "draft") return;
    const sequence = ++state.readerSequence;
    state.pdfController?.abort(); state.pdfController = null;
    state.pdfViewer?.destroy(); state.pdfViewer = null;
    state.readerContent = null;
    state.chapterRender++;
    state.restoreReaderScroll = false;
    state.editionMap = null;
    state.editionId = null;
    state.editionLanding = null;
    elements["reader-editions"].hidden = true;
    elements["reader-edition-status"].textContent = "";
    state.readerMode = "text";
    elements["reader-page"].hidden = false;
    elements["reader-pdf"].hidden = true;
    elements["library-reader"].dataset.format = "text";
    elements["reader-format"].closest("label").hidden = true;
    state.chapters = [];
    elements["reader-search-input"].value = "";
    elements["reader-search-status"].textContent = "";
    elements["reader-search-results"].replaceChildren();
    elements["reader-chapter-list"].replaceChildren();
    elements["reader-previous-chapter"].disabled = true;
    elements["reader-next-chapter"].disabled = true;
    elements["reader-chapter-position"].textContent = "";
    state.selectedWork = work;
    elements["reader-work-title"].textContent = work.title;
    elements["reader-work-author"].textContent = work.author;
    elements["reader-chapter-title"].textContent = "Ladataan…";
    const loading = document.createElement("p");
    loading.textContent = "Teoksen sisältöä ladataan…";
    elements["reader-text"].replaceChildren(loading);
    elements["library-reader"].hidden = false;
    syncReaderPageControls();
    document.body.classList.add("is-reading");
    closeReaderPanels();
    applyReaderSettings();
    elements["reader-back"].focus({ preventScroll: true });

    try {
      const [contentPayload, progress] = await Promise.all([
        requestJson(`${API_ROOT}/works/${encodeURIComponent(work.id)}/content`),
        loadProgress(work.id),
      ]);
      if (sequence !== state.readerSequence || state.selectedWork?.id !== work.id) return;
      state.selectedProgress = progress;
      state.readerContent = contentPayload;
      state.chapters = normalizeContent(contentPayload, work);
      const editionsResource = contentPayload.resources?.find(item => item.kind === "reading-editions");
      if (editionsResource) {
        try {
          const bundle = await requestJson(editionsResource.url);
          if (sequence !== state.readerSequence) return;
          state.editionMap = window.SkriptLabReadingEditions.create(bundle, state.chapters, normalizeContent);
          const editions = [...state.editionMap.editions.values()];
          elements["reader-edition"].replaceChildren(...editions.map(e => new Option(e.label, e.id)));
          selectEdition(state.editionMap.owner.get(progress.chapterId) || editions[0].id);
        } catch (error) {
          if (sequence !== state.readerSequence) return;
          state.editionMap = null;
          if (progress.chapterId && !state.chapters.some(chapter => chapter.id === progress.chapterId)) throw error;
          showNotice("Lyhyempien versioiden lataus epäonnistui. Voit avata teoksen uudelleen ja yrittää uudestaan.");
        }
      }
      const hasPdf = contentPayload.resources?.some(item => item.kind === "pdf");
      if (!state.chapters.length && !hasPdf) {
        throw new LibraryApiError("Teoksen luettavaa sisältöä ei löytynyt.", 404, contentPayload);
      }
      elements["reader-format"].closest("label").hidden = !hasPdf || !state.chapters.length;
      const pdfPrimary = hasPdf && (!contentPayload.resources?.some(item => item.mime_type === "application/epub+zip"));
      await setReaderFormat(hasPdf && (progress.media === "pdf" || !state.chapters.length || (pdfPrimary && !progress.chapterId)) ? "pdf" : "text");
    } catch (error) {
      if (sequence !== state.readerSequence) return;
      elements["reader-chapter-title"].textContent = "Sisältöä ei voitu avata";
      const message = document.createElement("p");
      message.textContent = errorMessage(error, "Teoksen sisällön lataaminen epäonnistui.");
      elements["reader-text"].replaceChildren(message);
      showNotice(message.textContent);
    }
  }

  function closeReader() {
    if (elements["library-reader"].hidden) return;
    void exitReaderFullscreen();
    state.readerSwipe = null;
    state.readerSequence += 1;
    state.chapterRender++;
    state.restoreReaderScroll = false;
    state.pdfController?.abort(); state.pdfController = null;
    state.pdfViewer?.destroy(); state.pdfViewer = null;
    flushProgress();
    closeReaderPanels();
    elements["library-reader"].hidden = true;
    document.body.classList.remove("is-reading");
    if (!elements["library-detail"].hidden) elements["detail-read"].focus();
    else elements["library-results"].focus({ preventScroll: true });
    renderWorks();
  }

  function toggleBookmark() {
    const work = state.selectedWork;
    const chapter = state.chapters[state.chapterIndex];
    if (!work || !chapter) return;
    const paragraphIndex = currentParagraphIndex();
    const existingBookmarks = state.selectedProgress?.bookmarks || [];
    const isCurrentBookmark = existingBookmarks.some((bookmark) => bookmarkMatches(bookmark, chapter.id, paragraphIndex));
    const next = !isCurrentBookmark;
    const bookmarks = next
      ? [...existingBookmarks.slice(-99), {
        chapter_id: chapter.id,
        paragraph_index: paragraphIndex,
        audio_position_seconds: elements["library-audio"].src ? elements["library-audio"].currentTime : 0,
        label: chapter.title,
        note: "",
      }]
      : existingBookmarks.filter((bookmark) => !bookmarkMatches(bookmark, chapter.id, paragraphIndex));
    if (!state.selectedProgress) state.selectedProgress = normalizeProgress({});
    state.selectedProgress.bookmarks = bookmarks;
    syncReaderBookmark(paragraphIndex);
    queueProgress(work.id, { bookmarks });
    showNotice(next ? "Kirjanmerkki lisättiin." : "Kirjanmerkki poistettiin.");
  }

  function bookmarkMatches(bookmark, chapterId, paragraphIndex) {
    return text(bookmark?.chapter_id) === text(chapterId)
      && Math.max(0, Math.floor(finiteNumber(bookmark?.paragraph_index, 0))) === paragraphIndex;
  }

  function syncReaderBookmark(paragraphIndex = currentParagraphIndex()) {
    const chapter = state.chapters[state.chapterIndex];
    const bookmarks = state.selectedProgress?.bookmarks || [];
    const bookmarked = Boolean(chapter && bookmarks.some((bookmark) => bookmarkMatches(bookmark, chapter.id, paragraphIndex)));
    elements["reader-bookmark"].setAttribute("aria-pressed", String(bookmarked));
    elements["reader-bookmark"].classList.toggle("is-active", bookmarked);
  }

  function currentParagraphIndex() {
    const landing = state.editionLanding;
    if (landing && Math.abs(elements["reader-scroll"].scrollTop - landing.top) < 2) return landing.paragraph;
    const scrollerRect = elements["reader-scroll"].getBoundingClientRect();
    const readingLine = scrollerRect.top + scrollerRect.height * 0.28;
    const paragraphs = [...elements["reader-text"].querySelectorAll("[data-paragraph-index]")];
    let index = 0;
    for (const paragraph of paragraphs) {
      if (paragraph.getBoundingClientRect().top > readingLine) break;
      index = Math.max(0, Math.floor(finiteNumber(paragraph.dataset.paragraphIndex, index)));
    }
    return index;
  }

  // A text page is one viewport with two lines of overlap, so no line is lost.
  function readerPageMetrics(height, contentHeight, top, lineHeight = 34) {
    const maximum = Math.max(0, contentHeight - height);
    const step = Math.max(1, height - Math.min(height * 0.2, lineHeight * 2));
    const position = clamp(top, 0, maximum);
    const count = Math.ceil(maximum / step) + 1;
    const atStart = position <= 2;
    const atEnd = maximum - position <= 2;
    return {
      maximum, step, atStart, atEnd, count,
      page: atEnd ? count : Math.floor((position + 2) / step) + 1,
      next: Math.min(maximum, (Math.floor((position + 2) / step) + 1) * step),
      previous: Math.max(0, (Math.ceil((position - 2) / step) - 1) * step),
    };
  }

  function textPageMetrics() {
    const scroller = elements["reader-scroll"];
    const line = parseFloat(getComputedStyle(elements["reader-text"]).lineHeight) || 34;
    return readerPageMetrics(scroller.clientHeight, scroller.scrollHeight, scroller.scrollTop, line);
  }

  function syncReaderPageControls(pdfPosition) {
    if (elements["library-reader"].hidden) return;
    const previous = elements["reader-previous-page"];
    const next = elements["reader-next-page"];
    const label = elements["reader-page-position"];
    if (state.readerMode === "pdf") {
      const position = pdfPosition?.page ? pdfPosition : state.pdfViewer?.getPosition();
      previous.disabled = !position || position.page <= 1;
      next.disabled = !position || position.page >= position.count;
      label.textContent = position ? `Sivu ${position.page} / ${position.count}` : "Ladataan…";
      return;
    }
    if (!state.chapters.length || state.restoreReaderScroll) {
      previous.disabled = next.disabled = true;
      label.textContent = "Ladataan…";
      return;
    }
    const page = textPageMetrics();
    previous.disabled = page.atStart && state.chapterIndex === 0;
    next.disabled = page.atEnd && state.chapterIndex === state.chapters.length - 1;
    const value = `Luku ${state.chapterIndex + 1} / ${state.chapters.length} · Sivu ${page.page} / ${page.count}`;
    if (label.textContent !== value) label.textContent = value;
  }

  function turnReaderPage(direction) {
    if (elements["library-reader"].hidden || state.restoreReaderScroll) return;
    if (state.readerMode === "pdf") { void state.pdfViewer?.turnPage(direction); return; }
    if (!state.chapters.length) return;
    const page = textPageMetrics();
    if (direction > 0 && page.atEnd) {
      if (state.chapterIndex < state.chapters.length - 1) renderChapter(state.chapterIndex + 1);
    } else if (direction < 0 && page.atStart) {
      if (state.chapterIndex > 0) renderChapter(state.chapterIndex - 1, { scrollFraction: 1 });
    } else {
      elements["reader-scroll"].scrollTo({ top: direction > 0 ? page.next : page.previous, behavior: "instant" });
      handleReaderScroll();
    }
  }

  function swipePageDirection(start, end) {
    if (!start || end.time - start.time > 900) return 0;
    const dx = end.x - start.x, dy = end.y - start.y;
    return Math.abs(dx) >= 60 && Math.abs(dx) > Math.abs(dy) * 2 ? (dx < 0 ? 1 : -1) : 0;
  }

  function startReaderSwipe(event) {
    state.readerSwipe = null;
    if (event.pointerType !== "touch" || !event.isPrimary ||
        event.target.closest("a, button, input, select, textarea, table, [contenteditable]") ||
        !window.getSelection()?.isCollapsed) return;
    state.readerSwipe = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
  }

  function finishReaderSwipe(event) {
    const start = state.readerSwipe;
    state.readerSwipe = null;
    if (!start || start.id !== event.pointerId || !window.getSelection()?.isCollapsed) return;
    const direction = swipePageDirection(start, { x: event.clientX, y: event.clientY, time: event.timeStamp });
    if (direction) turnReaderPage(direction);
  }

  function syncReaderFullscreen() {
    const native = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    if (state.readerNativeFullscreen && !native) setReaderExpanded(false);
    state.readerNativeFullscreen = native;
    const active = native || state.readerExpanded;
    const button = elements["reader-fullscreen"];
    const label = active ? "Poistu koko näytöstä" : "Koko näyttö";
    button.setAttribute("aria-pressed", String(active));
    button.setAttribute("aria-label", label);
    button.title = label;
    button.querySelector("span").textContent = label;
    button.querySelector("i").className = active ? "ph ph-arrows-in" : "ph ph-arrows-out";
    syncReaderPageControls();
  }

  async function exitReaderFullscreen() {
    setReaderExpanded(false);
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.webkitFullscreenElement) await document.webkitExitFullscreen();
    } catch (_) { /* Browser may already have exited through Escape. */ }
    syncReaderFullscreen();
  }

  function setReaderExpanded(expanded) {
    state.readerExpanded = expanded;
    // The app iframe is same-origin. Also offer a full-window reader on mobile
    // browsers that do not support, or decline, native fullscreen requests.
    try {
      const frame = window.frameElement;
      if (frame?.id === "kirjasto-frame") frame.ownerDocument.documentElement.classList.toggle("library-reader-expanded", expanded);
    } catch (_) { /* A separately embedded reader cannot modify its host. */ }
  }

  async function toggleReaderFullscreen() {
    if (state.readerExpanded || document.fullscreenElement || document.webkitFullscreenElement) {
      await exitReaderFullscreen();
    } else {
      setReaderExpanded(true);
      syncReaderFullscreen();
      const root = document.documentElement;
      const request = root.requestFullscreen || root.webkitRequestFullscreen;
      if (!request) return;
      try { await request.call(root); }
      catch (_) { /* Full-window mode remains usable when native mode is denied. */ }
    }
  }

  function handleReaderScroll() {
    syncReaderPageControls();
    if (state.readerMode === "pdf" || state.restoreReaderScroll || !state.selectedWork || !state.chapters.length) return;
    const scroller = elements["reader-scroll"];
    const maximum = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    const fraction = maximum ? clamp(scroller.scrollTop / maximum, 0, 1) : 1;
    const chapter = state.chapters[state.chapterIndex];
    const percent = currentReaderProgress(fraction);
    const paragraphIndex = currentParagraphIndex();
    elements["reader-progress-percent"].textContent = `${Math.round(percent)} %`;
    syncReaderBookmark(paragraphIndex);
    queueProgress(state.selectedWork.id, {
      media: "read",
      chapter_id: chapter.id,
      chapter_index: state.chapterIndex,
      chapter_progress: fraction,
      paragraph_index: paragraphIndex,
      progress_percent: percent,
    });
  }

  function formatTime(seconds) {
    const safe = Math.max(0, Math.floor(finiteNumber(seconds)));
    const hours = Math.floor(safe / 3600);
    const minutes = Math.floor((safe % 3600) / 60);
    const rest = safe % 60;
    return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}` : `${minutes}:${String(rest).padStart(2, "0")}`;
  }

  function setPlayIcon(isPlaying) {
    elements["audio-play"].replaceChildren(makeIcon(isPlaying ? "pause" : "play"));
    elements["audio-play"].setAttribute("aria-label", isPlaying ? "Keskeytä" : "Toista");
    if (navigator.mediaSession) navigator.mediaSession.playbackState = isPlaying ? "playing" : "paused";
  }

  function hasAudioTimingManifest(work) {
    if (!AUDIO_TIMING_FEATURE_ENABLED || !work?.raw) return false;
    return Boolean(work.raw.audio_timing_manifest || work.raw.timing_manifest);
  }

  function syncAudioTimingControls() {
    const audioTimingAvailable = hasAudioTimingManifest(state.audioWork);
    const readerTimingAvailable = audioTimingAvailable
      && state.audioWork?.id === state.selectedWork?.id
      && !elements["library-reader"].hidden;
    const trackCount = audioTracks(state.audioWork).length;
    elements["audio-previous"].hidden = trackCount < 2;
    elements["audio-previous"].disabled = state.audioTrackIndex <= 0;
    elements["audio-next"].hidden = trackCount < 2;
    elements["audio-next"].disabled = state.audioTrackIndex >= trackCount - 1;
    elements["audio-track-select"].closest("label").hidden = trackCount < 2;
    elements["reader-follow-audio-setting"].hidden = !readerTimingAvailable;
    elements["reader-follow-audio"].disabled = !readerTimingAvailable;
    if (!readerTimingAvailable) {
      state.readerSettings.followAudio = false;
      elements["reader-follow-audio"].checked = false;
    }
  }

  function renderAudioWork(work) {
    elements["audio-title"].textContent = work.title;
    const tracks = audioTracks(work);
    elements["audio-chapter"].textContent = tracks[state.audioTrackIndex]?.title || "Äänite";
    elements["audio-track-select"].replaceChildren(...tracks.map((track, index) => {
      const option = document.createElement("option"); option.value = String(index);
      option.textContent = track.title; return option;
    }));
    elements["audio-track-select"].value = String(state.audioTrackIndex);
    renderCover(elements["audio-cover"], work, { eager: true });
    syncAudioTimingControls();
    if (navigator.mediaSession && window.MediaMetadata) {
      navigator.mediaSession.metadata = new MediaMetadata({title: work.title, artist: work.author, album: "SkriptLab-kirjasto"});
      const audio = elements["library-audio"];
      const handlers = {
        play: () => { if (audio.paused) toggleAudio(); },
        pause: () => { if (!audio.paused) toggleAudio(); },
        seekbackward: (event) => seekAudio(-(event.seekOffset || 15)),
        seekforward: (event) => seekAudio(event.seekOffset || 15),
      };
      Object.entries(handlers).forEach(([action, handler]) => {
        try { navigator.mediaSession.setActionHandler(action, handler); } catch (_error) { /* Optional OS control. */ }
      });
    }
  }

  async function startAudio(work = state.selectedWork, autoplay = false) {
    if (!work?.id || !work.hasAudio || work.status === "draft") return;
    const sequence = ++state.audioSequence;
    if (state.audioWork?.id === work.id && elements["library-audio"].src) {
      if (autoplay && elements["library-audio"].paused) await toggleAudio();
      return;
    }
    saveAudioProgress();
    elements["library-audio"].pause();
    try {
      const freshPayload = await requestJson(`${API_ROOT}/works/${encodeURIComponent(work.id)}`);
      work = mergeWork(work, unwrapWork(freshPayload));
      if (state.selectedWork?.id === work.id) state.selectedWork = work;
    } catch (_error) {
      // A still-valid signed URL from the list response can remain usable.
    }
    if (sequence !== state.audioSequence) return;
    const progress = await loadProgress(work.id);
    if (sequence !== state.audioSequence) return;
    state.audioTrackIndex = Math.max(0, audioTracks(work).findIndex(track => track.id === progress.audioTrackId));
    const source = workAudioUrl(work);
    if (!source) {
      showNotice("Äänitteen turvallista toistolinkkiä ei saatu palvelimelta.");
      return;
    }

    const sameWork = state.audioWork?.id === work.id;
    if (!sameWork) {
      state.audioRefreshWorkId = null;
      state.audioRefreshAttemptedAt = 0;
    }
    state.audioWork = work;
    elements["library-audio-dock"].hidden = false;
    document.body.classList.add("has-audio");
    renderAudioWork(work);

    if (!sameWork || elements["library-audio"].src !== source) {
      state.pendingAudioPosition = progress.audioPosition;
      state.audioLastSavedAt = progress.audioPosition;
      elements["library-audio"].src = source;
      elements["library-audio"].load();
    }

    if (autoplay) {
      state.audioIntentPlaying = true;
      try {
        await elements["library-audio"].play();
      } catch (_error) {
        state.audioIntentPlaying = false;
        showNotice("Selain odottaa, että käynnistät äänitteen toistopainikkeesta.");
      }
    }
  }

  function closeAudio() {
    state.audioSequence += 1;
    state.audioIntentPlaying = false;
    state.audioResumeAfterLoad = false;
    saveAudioProgress();
    const audio = elements["library-audio"];
    audio.pause();
    flushProgress();
    state.audioWork = null;
    state.pendingAudioPosition = 0;
    audio.removeAttribute("src");
    audio.load();
    const dock = elements["library-audio-dock"];
    dock.hidden = true;
    dock.classList.remove("is-collapsed");
    elements["audio-collapse"].setAttribute("aria-expanded", "true");
    elements["audio-collapse"].setAttribute("aria-label", "Pienennä soitin");
    document.body.classList.remove("has-audio");
    setPlayIcon(false);
    if (navigator.mediaSession) {
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = "none";
      ["play", "pause", "seekbackward", "seekforward"].forEach((action) => {
        try { navigator.mediaSession.setActionHandler(action, null); } catch (_error) { /* Optional OS control. */ }
      });
    }
    const focusTarget = !elements["library-reader"].hidden ? elements["reader-back"]
      : !elements["library-detail"].hidden ? elements["detail-listen"] : elements["library-results-title"];
    focusTarget.focus({ preventScroll: true });
  }

  async function toggleAudio() {
    const audio = elements["library-audio"];
    if (!audio.src && state.selectedWork?.hasAudio) {
      await startAudio(state.selectedWork, true);
      return;
    }
    if (!audio.src) return;
    if (audio.paused) {
      state.audioIntentPlaying = true;
      try {
        await audio.play();
      } catch (_error) {
        state.audioIntentPlaying = false;
        showNotice("Äänitettä ei voitu käynnistää.");
      }
    } else {
      state.audioIntentPlaying = false;
      audio.pause();
    }
  }

  function seekAudio(delta) {
    const audio = elements["library-audio"];
    if (!audio.src) return;
    const maximum = Number.isFinite(audio.duration) ? audio.duration : Infinity;
    audio.currentTime = clamp(audio.currentTime + delta, 0, maximum);
  }

  function syncAudioParagraph() {
    if (!hasAudioTimingManifest(state.audioWork) || !state.readerSettings.followAudio || elements["library-reader"].hidden) return;
    const paragraphs = [...elements["reader-text"].querySelectorAll("p")];
    if (!paragraphs.length || !Number.isFinite(elements["library-audio"].duration) || !elements["library-audio"].duration) return;
    const fraction = clamp(elements["library-audio"].currentTime / elements["library-audio"].duration, 0, 0.9999);
    const target = Math.floor(fraction * paragraphs.length);
    paragraphs.forEach((paragraph, index) => paragraph.classList.toggle("is-audio-current", index === target));
  }

  function handleAudioTimeUpdate() {
    const audio = elements["library-audio"];
    elements["audio-time-current"].textContent = formatTime(audio.currentTime);
    elements["audio-time-duration"].textContent = formatTime(audio.duration);
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      elements["audio-seek"].max = String(audio.duration);
      if (document.activeElement !== elements["audio-seek"]) elements["audio-seek"].value = String(audio.currentTime);
      elements["audio-seek"].style.setProperty("--seek-progress", `${(audio.currentTime / audio.duration) * 100}%`);
    }
    syncAudioParagraph();

    if (state.audioWork && Math.abs(audio.currentTime - state.audioLastSavedAt) >= 5) {
      state.audioLastSavedAt = audio.currentTime;
      saveAudioProgress();
    }
  }

  function handleAudioLoaded() {
    const audio = elements["library-audio"];
    audio.playbackRate = finiteNumber(elements["audio-speed"].value, 1);
    elements["audio-seek"].max = String(Number.isFinite(audio.duration) ? audio.duration : 100);
    elements["audio-time-duration"].textContent = formatTime(audio.duration);
    if (state.pendingAudioPosition > 0 && state.pendingAudioPosition < audio.duration) {
      audio.currentTime = state.pendingAudioPosition;
    }
    state.pendingAudioPosition = 0;
    handleAudioTimeUpdate();
    if (state.audioResumeAfterLoad) {
      state.audioResumeAfterLoad = false;
      state.audioIntentPlaying = true;
      audio.play().catch(() => {
        state.audioIntentPlaying = false;
        showNotice("Äänitteen toisto odottaa toistopainikkeen painamista.");
      });
    }
  }

  async function handleAudioError() {
    const work = state.audioWork;
    if (!work?.id || state.audioRefreshInFlight) return;
    const sequence = state.audioSequence;
    const now = Date.now();
    const throttled = state.audioRefreshWorkId === work.id && now - state.audioRefreshAttemptedAt < 60_000;
    if (throttled) {
      showNotice("Äänitettä ei voitu ladata. Tarkista yhteys ja yritä hetken kuluttua uudelleen.");
      return;
    }

    const audio = elements["library-audio"];
    const position = Math.max(0, finiteNumber(audio.currentTime, state.selectedProgress?.audioPosition || 0));
    const shouldResume = state.audioIntentPlaying;
    state.audioRefreshInFlight = true;
    state.audioRefreshWorkId = work.id;
    state.audioRefreshAttemptedAt = now;
    try {
      const payload = await requestJson(`${API_ROOT}/works/${encodeURIComponent(work.id)}`);
      if (sequence !== state.audioSequence || state.audioWork?.id !== work.id) return;
      const freshWork = mergeWork(work, unwrapWork(payload));
      const freshSource = workAudioUrl(freshWork);
      if (!freshSource) throw new LibraryApiError("Uutta toistolinkkiä ei saatu.", 404, payload);
      state.audioWork = freshWork;
      if (state.selectedWork?.id === freshWork.id) state.selectedWork = freshWork;
      state.pendingAudioPosition = position;
      state.audioResumeAfterLoad = shouldResume;
      renderAudioWork(freshWork);
      audio.src = freshSource;
      audio.load();
    } catch (error) {
      if (sequence !== state.audioSequence || state.audioWork?.id !== work.id) return;
      state.audioResumeAfterLoad = false;
      state.audioIntentPlaying = false;
      showNotice(errorMessage(error, "Äänitteen turvallisen toistolinkin uusiminen epäonnistui."));
    } finally {
      state.audioRefreshInFlight = false;
    }
  }

  function changeAudioChapter(delta) {
    selectAudioTrack(state.audioTrackIndex + delta);
  }

  function saveAudioProgress() {
    const audio = elements["library-audio"];
    if (!state.audioWork || !audio.src || !Number.isFinite(audio.duration)) return;
    const tracks = audioTracks(state.audioWork);
    const fraction = audio.duration > 0 ? audio.currentTime / audio.duration : 0;
    queueProgress(state.audioWork.id, { media: "audio", audio_track_id: tracks[state.audioTrackIndex]?.id || "",
      audio_position_seconds: audio.currentTime, audio_duration_seconds: audio.duration,
      progress_percent: (state.audioTrackIndex + fraction) / Math.max(1, tracks.length) * 100 });
  }

  function selectAudioTrack(index, autoplay = state.audioIntentPlaying) {
    const tracks = audioTracks(state.audioWork);
    if (!tracks[index]) return;
    saveAudioProgress();
    elements["library-audio"].pause();
    state.audioTrackIndex = index;
    state.pendingAudioPosition = 0;
    state.audioLastSavedAt = 0;
    state.audioResumeAfterLoad = autoplay;
    elements["library-audio"].src = workAudioUrl(state.audioWork);
    elements["library-audio"].load();
    renderAudioWork(state.audioWork);
    queueProgress(state.audioWork.id, { media: "audio", audio_track_id: tracks[index].id,
      audio_position_seconds: 0, audio_duration_seconds: 0, progress_percent: index / tracks.length * 100 });
  }

  function toggleMute() {
    const audio = elements["library-audio"];
    audio.muted = !audio.muted;
    elements["audio-mute"].replaceChildren(makeIcon(audio.muted || audio.volume === 0 ? "speaker-slash" : "speaker-high"));
    elements["audio-mute"].setAttribute("aria-label", audio.muted ? "Poista mykistys" : "Mykistä");
  }

  function resetAddForm() {
    elements["library-add-form"].reset();
    elements["add-work-title"].textContent = "Lisää teos";
    elements["add-work-description"].textContent = "Tuo valmis teksti tai julkaise SkriptLab-projekti kirjastoon.";
    state.draftWork = null;
    state.reviewThemes = [];
    state.addBusy = false;
    state.importTracks = [];
    renderImportTracks();
    elements["add-work-notice"].hidden = true;
    elements["add-work-source-step"].hidden = false;
    elements["add-work-classification-step"].hidden = true;
    elements["add-work-text"].closest("label").hidden = false;
    elements["add-work-file"].closest("label").hidden = true;
    elements["add-work-file-name"].textContent = "Ei valittua tiedostoa";
    elements["add-work-rights"].checked = false;
    elements["thema-custom-input"].value = "";
    setAddSource("import");
    updateProjectCard();
  }

  function renderImportTracks() {
    elements["add-audio-order"].hidden = !state.importTracks.length || state.addSource === "project";
    elements["add-audio-tracks"].replaceChildren(...state.importTracks.map((track, index) => {
      const li = document.createElement("li");
      const input = document.createElement("input");
      input.type = "text"; input.maxLength = 500; input.value = track.title;
      input.setAttribute("aria-label", `Ääniluvun ${index + 1} nimi`);
      input.addEventListener("input", () => { track.title = input.value; });
      const filename = document.createElement("small"); filename.textContent = track.file.name;
      li.append(input, filename);
      for (const [delta, label] of [[-1, "Siirrä ylemmäs"], [1, "Siirrä alemmas"]]) {
        const button = document.createElement("button"); button.type = "button";
        button.textContent = delta < 0 ? "↑" : "↓";
        button.setAttribute("aria-label", `${label}: ${track.title}`);
        button.disabled = index + delta < 0 || index + delta >= state.importTracks.length;
        button.addEventListener("click", () => {
          [state.importTracks[index], state.importTracks[index + delta]] = [state.importTracks[index + delta], state.importTracks[index]];
          renderImportTracks();
          elements["add-audio-tracks"].children[index + delta]?.querySelector("input")?.focus();
        });
        li.append(button);
      }
      return li;
    }));
  }

  function showDialogNotice(message) {
    elements["add-work-notice"].textContent = message;
    elements["add-work-notice"].hidden = false;
  }

  function setAddBusy(busy) {
    state.addBusy = busy;
    elements["library-add-form"].setAttribute("aria-busy", String(busy));
    elements["library-add-form"].querySelectorAll("button, input, select, textarea").forEach((control) => {
      if (control.id === "add-work-close") return;
      control.disabled = busy;
    });
    if (!busy) setAddSource(state.addSource);
  }

  function setAddSource(source) {
    state.addSource = source === "project" ? "project" : "import";
    const importSelected = state.addSource === "import";
    elements["add-tab-import"].setAttribute("aria-selected", String(importSelected));
    elements["add-tab-import"].tabIndex = importSelected ? 0 : -1;
    elements["add-tab-project"].setAttribute("aria-selected", String(!importSelected));
    elements["add-tab-project"].tabIndex = importSelected ? -1 : 0;
    elements["add-panel-import"].hidden = !importSelected;
    elements["add-panel-project"].hidden = importSelected;
    [elements["add-work-cover"], elements["add-work-audio"], elements["add-work-pdf"]].forEach((input) => {
      input.disabled = !importSelected;
      input.closest("label").hidden = !importSelected;
    });
    const presentationInput = elements["add-work-presentation"];
    presentationInput.disabled = Boolean(state.draftWork?.id);
    presentationInput.closest("label").hidden = presentationInput.disabled;
    elements["add-audio-order"].hidden = !importSelected || !state.importTracks.length;
  }

  function setContentSource(source) {
    const textSource = source !== "file";
    elements["add-work-text"].closest("label").hidden = !textSource;
    elements["add-work-file"].closest("label").hidden = textSource;
  }

  function updateProjectCard() {
    const context = state.projectContext;
    elements["add-project-id-value"].value = context.projectId || "";
    elements["add-project-name"].textContent = context.projectTitle || (context.projectId ? "Valittu SkriptLab-projekti" : "Projektia ei ole valittu");
    elements["add-project-id"].textContent = context.projectId
      ? `Projektitunnus ${context.projectId}`
      : "Avaa projekti työtilassa ennen julkaisemista.";
  }

  function openAddDialog(options = {}) {
    if (!canPublish()) {
      showNotice("Käyttäjäryhmälläsi on luku- ja kuunteluoikeus, mutta ei teosten julkaisuoikeutta.");
      return;
    }
    state.lastModalTrigger = document.activeElement;
    resetAddForm();
    if (options.projectId !== undefined) {
      setProjectContext({
        projectId: options.projectId,
        projectTitle: options.projectTitle,
        projectAuthor: options.projectAuthor,
        source: options.source,
        publicationId: options.publicationId,
        packageId: options.packageId,
        editionId: options.editionId,
      });
    }
    setAddSource(options.sourceTab === "project" || options.projectId ? "project" : "import");
    updateProjectCard();
    if (!elements["library-add-dialog"].open) elements["library-add-dialog"].showModal();
    requestAnimationFrame(() => {
      const target = state.addSource === "project" ? elements["add-tab-project"] : elements["add-tab-import"];
      target.focus();
    });
  }

  function closeAddDialog() {
    if (elements["library-add-dialog"].open) elements["library-add-dialog"].close();
    const restore = state.lastModalTrigger;
    resetAddForm();
    restore?.focus?.();
  }

  function metadataFromForm() {
    return {
      title: text(elements["add-work-title-input"].value),
      author: text(elements["add-work-author-input"].value),
      description: text(elements["add-work-description-input"].value),
      language: text(elements["add-work-language"].value),
    };
  }

  function appendOptional(form, key, value) {
    if (value !== null && value !== undefined && value !== "") form.append(key, String(value));
  }

  function validateImportSource() {
    const source = document.querySelector('input[name="content_source"]:checked')?.value || "text";
    elements["add-work-text"].setCustomValidity("");
    elements["add-work-file"].setCustomValidity("");
    const alternative = state.importTracks.length || elements["add-work-pdf"].files?.[0];
    if (source === "text" && !text(elements["add-work-text"].value) && !alternative) {
      elements["add-work-text"].setCustomValidity("Liitä teoksen teksti.");
      elements["add-work-text"].reportValidity();
      return null;
    }
    if (source === "file" && !elements["add-work-file"].files?.[0] && !alternative) {
      elements["add-work-file"].setCustomValidity("Valitse teostiedosto.");
      elements["add-work-file"].reportValidity();
      return null;
    }
    return source;
  }

  function draftFileName(title) {
    const base = text(title, "teos")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase()
      .slice(0, 80) || "teos";
    return `${base}.txt`;
  }

  async function createImportDraft(metadata, presentation) {
    const contentSource = validateImportSource();
    if (!contentSource) return null;
    if (state.importTracks.length > 200 || state.importTracks.reduce((size, track) => size + track.file.size, 0) > 1536 * 1024 * 1024) {
      showDialogNotice("Äänikirjan raja on 200 tiedostoa ja yhteensä 1536 MB."); return null;
    }
    const form = new FormData();
    if (contentSource === "text" && text(elements["add-work-text"].value)) {
      const blob = new Blob([elements["add-work-text"].value], { type: "text/plain;charset=utf-8" });
      form.append("file", blob, draftFileName(metadata.title));
    } else if (contentSource === "file" && elements["add-work-file"].files?.[0]) {
      form.append("file", elements["add-work-file"].files[0]);
    }
    appendOptional(form, "title", metadata.title);
    appendOptional(form, "author", metadata.author);
    appendOptional(form, "description", metadata.description);
    appendOptional(form, "language", metadata.language);
    if (elements["add-work-cover"].files?.[0]) form.append("cover", elements["add-work-cover"].files[0]);
    for (const track of state.importTracks) form.append("audio_files", track.file);
    form.append("audio_titles", JSON.stringify(state.importTracks.map(track => track.title)));
    if (elements["add-work-pdf"].files?.[0]) form.append("pdf", elements["add-work-pdf"].files[0]);
    if (presentation) form.append("presentation", presentation);
    form.append("status", "draft");
    form.append("rights_confirmed", "false");
    return requestJson(`${API_ROOT}/works/import`, { method: "POST", body: form });
  }

  async function createProjectDraft(metadata, presentation) {
    const projectId = text(state.projectContext.projectId);
    if (!projectId) {
      showDialogNotice("Valitse SkriptLab-projekti ennen jatkamista.");
      elements["add-tab-project"].focus();
      return null;
    }
    const payload = {
      project_id: projectId,
      status: "draft",
      rights_confirmed: false,
      ...metadata,
    };
    ["publicationId", "packageId", "editionId"].forEach((key) => {
      if (!state.projectContext[key]) return;
      const snakeKey = key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
      payload[snakeKey] = state.projectContext[key];
    });
    if (state.projectContext.source) payload.source = state.projectContext.source;
    Object.keys(payload).forEach((key) => {
      if (payload[key] === "") delete payload[key];
    });
    if (presentation) {
      const form = new FormData();
      form.append("metadata", JSON.stringify(payload));
      form.append("presentation", presentation);
      return requestJson(`${API_ROOT}/works/from-project-with-presentation`, { method: "POST", body: form });
    }
    return requestJson(`${API_ROOT}/works/from-project`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async function refreshDraftWork(work) {
    try {
      const payload = await requestJson(`${API_ROOT}/works/${encodeURIComponent(work.id)}`);
      return mergeWork(work, unwrapWork(payload));
    } catch (_error) {
      return work;
    }
  }

  async function updateExistingDraft(metadata) {
    const update = {
      description: metadata.description,
      status: "draft",
      rights_confirmed: false,
    };
    if (metadata.title) update.title = metadata.title;
    if (metadata.author) update.author = metadata.author;
    if (metadata.language) update.language = metadata.language;
    const payload = await requestJson(`${API_ROOT}/works/${encodeURIComponent(state.draftWork.id)}`, {
      method: "PATCH",
      body: JSON.stringify(update),
    });
    return normalizeWork(unwrapWork(payload));
  }

  async function handleAddSubmit(event) {
    event.preventDefault();
    if (state.addBusy || !canPublish()) return;
    const intent = event.submitter?.dataset.addIntent || "review";
    state.addIntent = intent;
    elements["add-work-notice"].hidden = true;
    const presentationInput = elements["add-work-presentation"];
    const presentation = presentationInput.files[0];
    if (presentation && (!/\.html?$/i.test(presentation.name) || !presentation.size)) {
      showDialogNotice("Valitse kirjaesittelyksi HTML-tiedosto, jossa on sisältöä.");
      presentationInput.focus();
      return;
    }
    if (presentation?.size > MAX_PRESENTATION_BYTES) {
      showDialogNotice("Kirjaesittelyn tiedosto saa olla enintään 25 MiB.");
      presentationInput.focus();
      return;
    }
    const metadata = metadataFromForm();
    setAddBusy(true);

    try {
      let payload;
      if (state.draftWork?.id) {
        payload = await updateExistingDraft(metadata);
      } else {
        payload = state.addSource === "project"
          ? await createProjectDraft(metadata, presentation)
          : await createImportDraft(metadata, presentation);
      }
      if (!payload) return;
      let work = payload.raw ? payload : normalizeWork(unwrapWork(payload));
      if (!work.id) throw new LibraryApiError("Palvelin ei palauttanut luonnoksen tunnistetta.", 500, payload);
      work = await refreshDraftWork(work);
      state.draftWork = work;
      presentationInput.value = "";

      if (intent === "draft") {
        closeAddDialog();
        showNotice("Teos tallennettiin luonnokseksi. Löydät sen Lisää teos -ikkunan omista tallennetuista teoksista.");
        await loadWorks({ silent: true });
        return;
      }
      showClassificationStep(work);
    } catch (error) {
      showDialogNotice(errorMessage(error, "Teoksen luonnoksen tallentaminen epäonnistui."));
    } finally {
      setAddBusy(false);
    }
  }

  function reviewThemeSource(work) {
    const reviewItems = mergeThemes(work.suggestions, work.themes);
    return reviewItems.map((item, index) => ({ ...item, selected: true, key: `${item.code}|${item.label}|${index}` }));
  }

  function renderReviewThemes() {
    const nodes = state.reviewThemes.map((theme, index) => {
      const label = document.createElement("label");
      label.className = "thema-choice";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = theme.selected;
      input.dataset.themeIndex = String(index);
      input.addEventListener("change", () => {
        state.reviewThemes[index].selected = input.checked;
      });
      const card = document.createElement("span");
      card.append(makeIcon("check"));
      const strong = document.createElement("strong");
      strong.textContent = theme.code || "Automaattinen ehdotus";
      const small = document.createElement("small");
      small.textContent = theme.label || theme.code;
      card.append(strong, small);
      label.append(input, card);
      return label;
    });
    elements["thema-review-list"].replaceChildren(...nodes);
    elements["thema-review-empty"].hidden = nodes.length > 0;
  }

  function showClassificationStep(work) {
    state.draftWork = work;
    state.reviewThemes = reviewThemeSource(work);
    elements["add-work-source-step"].hidden = true;
    elements["add-work-classification-step"].hidden = false;
    elements["add-work-title"].textContent = "Julkaise teos";
    elements["add-work-description"].textContent = `${work.title} on tallennettu luonnokseksi.`;
    elements["add-work-rights"].checked = false;
    renderReviewThemes();
    requestAnimationFrame(() => elements["classification-title"].focus?.({ preventScroll: true }));
  }

  function addCustomTheme() {
    const raw = text(elements["thema-custom-input"].value);
    if (!raw) {
      elements["thema-custom-input"].focus();
      return;
    }
    const normalized = normalizeThema(raw)[0] || { code: "", label: raw };
    state.reviewThemes.push({ ...normalized, selected: true, key: `custom-${Date.now()}` });
    elements["thema-custom-input"].value = "";
    renderReviewThemes();
    elements["thema-review-list"].lastElementChild?.querySelector("input")?.focus();
  }

  function selectedReviewThemes() {
    return state.reviewThemes
      .filter((theme) => theme.selected)
      .map((theme) => ({
        code: text(theme.code).toUpperCase(),
        label: theme.label || theme.code,
        primary: Boolean(theme.primary),
      }));
  }

  async function publishDraft() {
    const work = state.draftWork;
    if (!work?.id || state.addBusy || !canPublish()) return;
    elements["add-work-rights"].setCustomValidity("");
    if (!elements["add-work-rights"].checked) {
      elements["add-work-rights"].setCustomValidity("Vahvista, että sinulla on oikeus jakaa teos.");
      elements["add-work-rights"].reportValidity();
      elements["add-work-rights"].focus();
      return;
    }

    setAddBusy(true);
    try {
      const reviewed = selectedReviewThemes();
      const subjects = reviewed.filter((theme) => /^[A-Z][A-Z0-9]{2,6}$/.test(theme.code));
      if (subjects.length && !subjects.some((theme) => !theme.code.startsWith("FX"))) {
        showDialogNotice("Valitse vähintään yksi varsinainen Thema-aiheluokka. FX-teemakoodi ei voi olla ainoa luokka.");
        return;
      }
      let primaryAssigned = false;
      const themaSubjects = subjects.map((theme) => {
        const primary = !primaryAssigned && !theme.code.startsWith("FX") && (theme.primary || !subjects.some((item) => item.primary && !item.code.startsWith("FX")));
        if (primary) primaryAssigned = true;
        return { code: theme.code, label: theme.label, primary };
      });
      const themeLabels = [...new Set(reviewed
        .filter((theme) => !/^[A-Z][A-Z0-9]{2,6}$/.test(theme.code))
        .map((theme) => text(theme.label))
        .filter(Boolean))];
      const payload = await requestJson(`${API_ROOT}/works/${encodeURIComponent(work.id)}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: "published",
          rights_confirmed: true,
          thema_subjects: themaSubjects,
          theme_labels: themeLabels,
        }),
      });
      const published = normalizeWork(unwrapWork(payload));
      if (state.selectedWork?.id === published.id) {
        state.selectedWork = mergeWork(state.selectedWork, published);
        renderDetail(state.selectedWork);
      }
      closeAddDialog();
      showNotice(`“${published.title || work.title}” julkaistiin kirjastoon.`);
      await loadWorks({ silent: true });
    } catch (error) {
      showDialogNotice(errorMessage(error, "Teoksen julkaiseminen epäonnistui."));
    } finally {
      setAddBusy(false);
    }
  }

  function keepDraft() {
    const title = state.draftWork?.title || "Teos";
    closeAddDialog();
    showNotice(`“${title}” säilytettiin luonnoksena.`);
    loadWorks({ silent: true });
  }

  async function openDraftReview(work) {
    if (!canPublish()) return;
    state.lastModalTrigger = document.activeElement;
    resetAddForm();
    if (!elements["library-add-dialog"].open) elements["library-add-dialog"].showModal();
    elements["add-work-title"].textContent = "Ladataan luonnosta…";
    try {
      const payload = await requestJson(`${API_ROOT}/works/${encodeURIComponent(work.id)}`);
      const full = mergeWork(work, unwrapWork(payload));
      showClassificationStep(full);
    } catch (error) {
      showDialogNotice(errorMessage(error, "Luonnoksen tietojen lataaminen epäonnistui."));
    }
  }

  function setProjectContext(context = {}) {
    if (Object.prototype.hasOwnProperty.call(context, "projectId")) {
      state.projectContext.projectId = safePrimitive(context.projectId, 120) || null;
    }
    if (Object.prototype.hasOwnProperty.call(context, "projectTitle")) {
      state.projectContext.projectTitle = safePrimitive(context.projectTitle, 300);
    }
    if (Object.prototype.hasOwnProperty.call(context, "projectAuthor")) {
      state.projectContext.projectAuthor = safePrimitive(context.projectAuthor, 300);
    }
    if (Array.isArray(context.themaClasses)) {
      state.projectContext.themaClasses = normalizeThema(context.themaClasses);
    }
    if (["production", "correction-reprints", "shell"].includes(context.source)) {
      state.projectContext.source = context.source;
    }
    ["publicationId", "packageId", "editionId"].forEach((key) => {
      if (Object.prototype.hasOwnProperty.call(context, key)) {
        state.projectContext[key] = safePrimitive(context[key], 160) || null;
      }
    });
    updateProjectCard();
  }

  function handleShellMessage(event) {
    if (event.origin !== window.location.origin || event.source !== window.parent) return;
    const data = event.data;
    if (!data || typeof data !== "object" || !SHELL_MESSAGE_TYPES.has(data.type)) return;

    if (data.type === "skriptlab:library-context-changed") {
      setProjectContext({
        projectId: data.projectId,
        projectTitle: data.projectTitle,
        projectAuthor: data.projectAuthor,
        themaClasses: data.themaClasses,
      });
      if (["light", "dark"].includes(data.theme)) document.body.dataset.shellTheme = data.theme;
      return;
    }

    setProjectContext({
      projectId: data.projectId,
      projectTitle: data.projectTitle,
      projectAuthor: data.projectAuthor,
      source: data.source,
      publicationId: data.publicationId,
      packageId: data.packageId,
      editionId: data.editionId,
    });
    openAddDialog({
      sourceTab: "project",
      projectId: data.projectId,
      projectTitle: data.projectTitle,
      projectAuthor: data.projectAuthor,
      source: data.source,
      publicationId: data.publicationId,
      packageId: data.packageId,
      editionId: data.editionId,
    });
  }

  function handleKeyboard(event) {
    const target = event.target;
    const typing = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || target?.isContentEditable;

    if (event.key === "Escape") {
      if (state.readerExpanded || document.fullscreenElement || document.webkitFullscreenElement) {
        event.preventDefault();
        void exitReaderFullscreen();
        return;
      }
      if (elements["library-add-dialog"].open) {
        event.preventDefault();
        closeAddDialog();
        return;
      }
      if (!elements["library-reader"].hidden) {
        if (elements["reader-contents"].classList.contains("is-open") || elements["reader-settings"].classList.contains("is-open")) {
          closeReaderPanels();
        } else {
          closeReader();
        }
        return;
      }
      if (!elements["library-detail"].hidden) closeDetail();
      return;
    }

    if (typing || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (!elements["library-reader"].hidden && !document.querySelector("dialog[open]")
        && ["ArrowLeft", "ArrowRight", "PageUp", "PageDown"].includes(event.key)
        && !target?.closest?.('[role="slider"], [role="menu"], [role="tablist"]')) {
      event.preventDefault();
      turnReaderPage(["ArrowRight", "PageDown"].includes(event.key) ? 1 : -1);
      return;
    }
    if (event.key === "/") {
      event.preventDefault();
      closeDetail(false);
      elements["library-search-input"].focus();
      return;
    }
    if (event.key.toLowerCase() === "k" && elements["library-audio"].src) {
      event.preventDefault();
      toggleAudio();
    } else if (event.key.toLowerCase() === "j" && elements["library-audio"].src) {
      event.preventDefault();
      seekAudio(-15);
    } else if (event.key.toLowerCase() === "l" && elements["library-audio"].src) {
      event.preventDefault();
      seekAudio(15);
    } else if (event.key.toLowerCase() === "m" && elements["library-audio"].src) {
      event.preventDefault();
      toggleMute();
    }
  }

  function bindEvents() {
    elements["library-view-options"].addEventListener("click", (event) => {
      const button = event.target.closest("[data-catalog-view]");
      if (button) setCatalogView(button.dataset.catalogView);
    });
    elements["library-notice-action"].addEventListener("click", () => state.noticeAction?.());
    elements["library-notice-close"].addEventListener("click", hideNotice);
    elements["library-add-work"].addEventListener("click", () => openAddDialog());
    elements["library-empty-add"].addEventListener("click", () => openAddDialog());
    elements["library-clear-filters"].addEventListener("click", clearFilters);
    elements["library-reset-filters"].addEventListener("click", clearFilters);
    elements["library-load-more"].addEventListener("click", () => loadWorks({ append: true }));
    [["library-sort", "sort"]].forEach(([id, key]) => {
      elements[id].addEventListener("change", () => {
        state[key] = elements[id].value;
        loadWorks();
      });
    });

    elements["library-scope-tabs"].addEventListener("click", (event) => {
      const button = event.target.closest("[data-scope]");
      if (button) setScope(button.dataset.scope);
    });

    elements["library-search-form"].addEventListener("submit", (event) => {
      event.preventDefault();
      window.clearTimeout(state.searchTimer);
      state.query = text(elements["library-search-input"].value);
      elements["library-search-clear"].hidden = !state.query;
      loadWorks();
    });
    elements["library-search-input"].addEventListener("input", () => {
      state.query = text(elements["library-search-input"].value);
      elements["library-search-clear"].hidden = !state.query;
      window.clearTimeout(state.searchTimer);
      state.searchTimer = window.setTimeout(() => loadWorks({ silent: true }), 320);
    });
    elements["library-search-clear"].addEventListener("click", () => {
      elements["library-search-input"].value = "";
      state.query = "";
      elements["library-search-clear"].hidden = true;
      elements["library-search-input"].focus();
      loadWorks();
    });
    elements["library-media-filters"].addEventListener("click", (event) => {
      const button = event.target.closest("[data-media]");
      if (!button) return;
      state.media = button.dataset.media || "";
      document.querySelectorAll("[data-media]").forEach((item) => {
        const selected = item === button;
        item.classList.toggle("is-active", selected);
        item.setAttribute("aria-pressed", String(selected));
      });
      loadWorks();
    });
    elements["library-theme-filter"].addEventListener("change", () => {
      state.theme = elements["library-theme-filter"].value;
      if (discovery?.listFor(state.theme) && !publication?.isChronologicalSort(state.sort)) state.sort = "curated";
      loadWorks();
    });
    elements["library-original-language-filter"].addEventListener("change", () => {
      state.originalLanguage = elements["library-original-language-filter"].value;
      loadWorks();
    });
    document.querySelectorAll("[data-audience]").forEach((button) => {
      button.addEventListener("click", () => {
        state.audience = state.audience === button.dataset.audience ? "" : button.dataset.audience;
        syncAudienceControl();
        loadWorks();
      });
    });

    elements["detail-back"].addEventListener("click", () => closeDetail());
    elements["detail-edition"].addEventListener("click", openEditionDialog);
    elements["detail-example-visibility"].addEventListener("click", toggleExampleVisibility);
    elements["library-edition-form"].addEventListener("submit", saveEdition);
    elements["edition-cancel"].addEventListener("click", () => elements["library-edition-dialog"].close());
    elements["library-edition-dialog"].addEventListener("cancel", (event) => { if (elements["edition-save"].disabled) event.preventDefault(); });
    elements["detail-read"].addEventListener("click", () => openReader());
    elements["reader-edition"].addEventListener("change", event => changeEdition(event.target.value));
    elements["reader-format"].addEventListener("change", () => void setReaderFormat(elements["reader-format"].value));
    elements["audio-track-select"].addEventListener("change", () => selectAudioTrack(Number(elements["audio-track-select"].value)));
    elements["add-work-audio"].addEventListener("change", () => {
      state.importTracks = [...elements["add-work-audio"].files].sort((a, b) => a.name.localeCompare(b.name, "fi", { numeric: true }))
        .map(file => ({ file, title: file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ") }));
      renderImportTracks();
    });
    if (window.ResizeObserver) new ResizeObserver(() => {
      document.body.style.setProperty("--library-audio-height", `${elements["library-audio-dock"].getBoundingClientRect().height + 16}px`);
    }).observe(elements["library-audio-dock"]);
    elements["detail-listen"].addEventListener("click", () => startAudio(state.selectedWork, true));
    elements["detail-favorite"].addEventListener("click", () => toggleShelf(state.selectedWork, "favorite"));
    elements["detail-finished"].addEventListener("click", () => toggleShelf(state.selectedWork, "finished"));
    elements["detail-delete"].addEventListener("click", deleteSelectedDraft);
    elements["detail-unpublish"].addEventListener("click", unpublishSelectedWork);
    elements["detail-review"].addEventListener("click", () => state.selectedWork && openDraftReview(state.selectedWork));

    elements["reader-back"].addEventListener("click", closeReader);
    elements["reader-close"].addEventListener("click", closeReader);
    elements["reader-search-form"].addEventListener("submit", searchReader);
    elements["reader-previous-chapter"].addEventListener("click", () => renderChapter(state.chapterIndex - 1, { focus: true }));
    elements["reader-next-chapter"].addEventListener("click", () => renderChapter(state.chapterIndex + 1, { focus: true }));
    elements["reader-contents-toggle"].addEventListener("click", () => toggleReaderPanel("contents"));
    elements["reader-settings-toggle"].addEventListener("click", () => toggleReaderPanel("settings"));
    elements["reader-backdrop"].addEventListener("click", closeReaderPanels);
    document.querySelectorAll("[data-close-reader-panel]").forEach((button) => {
      button.addEventListener("click", closeReaderPanels);
    });
    elements["reader-bookmark"].addEventListener("click", toggleBookmark);
    elements["reader-font-family"].addEventListener("change", () => {
      state.readerSettings.fontFamily = elements["reader-font-family"].value;
      applyReaderSettings();
    });
    elements["reader-alignment-options"].addEventListener("click", (event) => {
      const button = event.target.closest("[data-text-align]");
      if (!button) return;
      state.readerSettings.textAlign = button.dataset.textAlign;
      applyReaderSettings();
    });
    elements["reader-font-decrease"].addEventListener("click", () => changeFontSize(-1));
    elements["reader-font-increase"].addEventListener("click", () => changeFontSize(1));
    elements["reader-line-height-options"].addEventListener("click", (event) => {
      const button = event.target.closest("[data-line-height]");
      if (!button) return;
      state.readerSettings.lineHeight = button.dataset.lineHeight;
      applyReaderSettings();
    });
    elements["reader-width-options"].addEventListener("click", (event) => {
      const button = event.target.closest("[data-column-width]");
      if (!button) return;
      state.readerSettings.columnWidth = button.dataset.columnWidth;
      applyReaderSettings();
    });
    elements["reader-theme-options"].addEventListener("click", (event) => {
      const button = event.target.closest("[data-reader-theme]");
      if (!button) return;
      state.readerSettings.theme = button.dataset.readerTheme;
      applyReaderSettings();
    });
    elements["reader-follow-audio"].addEventListener("change", () => {
      state.readerSettings.followAudio = elements["reader-follow-audio"].checked;
      if (!state.readerSettings.followAudio) elements["reader-text"].querySelectorAll(".is-audio-current").forEach((node) => node.classList.remove("is-audio-current"));
      applyReaderSettings();
      syncAudioParagraph();
    });
    elements["reader-scroll"].addEventListener("scroll", handleReaderScroll, { passive: true });
    elements["reader-previous-page"].addEventListener("click", () => turnReaderPage(-1));
    elements["reader-next-page"].addEventListener("click", () => turnReaderPage(1));
    elements["reader-fullscreen"].addEventListener("click", toggleReaderFullscreen);
    document.addEventListener("fullscreenchange", syncReaderFullscreen);
    document.addEventListener("webkitfullscreenchange", syncReaderFullscreen);
    new ResizeObserver(syncReaderPageControls).observe(elements["reader-scroll"]);
    new ResizeObserver(syncReaderPageControls).observe(elements["reader-page"]);
    elements["reader-scroll"].addEventListener("pointerdown", startReaderSwipe, { passive: true });
    elements["reader-scroll"].addEventListener("pointerup", finishReaderSwipe, { passive: true });
    elements["reader-scroll"].addEventListener("pointercancel", () => { state.readerSwipe = null; }, { passive: true });

    document.querySelectorAll("[data-add-source]").forEach((button) => {
      button.addEventListener("click", () => setAddSource(button.dataset.addSource));
      button.addEventListener("keydown", (event) => {
        if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        const source = button.dataset.addSource === "import" ? "project" : "import";
        setAddSource(source);
        (source === "project" ? elements["add-tab-project"] : elements["add-tab-import"]).focus();
      });
    });
    document.querySelectorAll('input[name="content_source"]').forEach((input) => {
      input.addEventListener("change", () => setContentSource(input.value));
    });
    elements["add-work-file"].addEventListener("change", () => {
      elements["add-work-file"].setCustomValidity("");
      elements["add-work-file-name"].textContent = elements["add-work-file"].files?.[0]?.name || "Ei valittua tiedostoa";
    });
    elements["add-work-text"].addEventListener("input", () => elements["add-work-text"].setCustomValidity(""));
    elements["library-add-form"].addEventListener("submit", handleAddSubmit);
    elements["add-work-close"].addEventListener("click", closeAddDialog);
    elements["add-cancel"].addEventListener("click", closeAddDialog);
    elements["add-open-saved"].addEventListener("click", () => {
      if (state.addBusy || !canPublish()) return;
      closeAddDialog();
      state.scope = "mine";
      syncScopeControls();
      clearFilters();
    });
    elements["library-add-dialog"].addEventListener("cancel", (event) => {
      event.preventDefault();
      closeAddDialog();
    });
    elements["classification-back"].addEventListener("click", () => {
      setAddSource(state.addSource);
      elements["add-work-classification-step"].hidden = true;
      elements["add-work-source-step"].hidden = false;
      elements["add-work-title"].textContent = "Muokkaa luonnoksen tietoja";
      elements["add-work-description"].textContent = "Luonnos on jo tallennettu. Tietojen muutokset päivitetään samaan luonnokseen.";
      showDialogNotice("Sisältö on jo tallennettu. Tässä vaiheessa voit päivittää metatietoja ennen luokituksen tarkistusta.");
    });
    elements["classification-keep-draft"].addEventListener("click", keepDraft);
    elements["classification-publish"].addEventListener("click", publishDraft);
    elements["thema-custom-add"].addEventListener("click", addCustomTheme);
    elements["thema-custom-input"].addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      addCustomTheme();
    });
    elements["add-work-rights"].addEventListener("change", () => elements["add-work-rights"].setCustomValidity(""));

    elements["audio-play"].addEventListener("click", toggleAudio);
    elements["audio-back-15"].addEventListener("click", () => seekAudio(-15));
    elements["audio-forward-15"].addEventListener("click", () => seekAudio(15));
    elements["audio-previous"].addEventListener("click", () => changeAudioChapter(-1));
    elements["audio-next"].addEventListener("click", () => changeAudioChapter(1));
    elements["audio-seek"].addEventListener("input", () => {
      if (elements["library-audio"].src) elements["library-audio"].currentTime = finiteNumber(elements["audio-seek"].value);
    });
    elements["audio-speed"].addEventListener("change", () => {
      elements["library-audio"].playbackRate = finiteNumber(elements["audio-speed"].value, 1);
    });
    elements["audio-volume"].addEventListener("input", () => {
      elements["library-audio"].volume = clamp(finiteNumber(elements["audio-volume"].value, 1), 0, 1);
      elements["library-audio"].muted = false;
      elements["audio-mute"].replaceChildren(makeIcon(elements["library-audio"].volume === 0 ? "speaker-slash" : "speaker-high"));
    });
    elements["audio-mute"].addEventListener("click", toggleMute);
    elements["audio-close"].addEventListener("click", closeAudio);
    elements["audio-collapse"].addEventListener("click", () => {
      const collapsed = elements["library-audio-dock"].classList.toggle("is-collapsed");
      elements["audio-collapse"].setAttribute("aria-expanded", String(!collapsed));
      elements["audio-collapse"].setAttribute("aria-label", collapsed ? "Laajenna soitin" : "Pienennä soitin");
    });
    elements["audio-open-work"].addEventListener("click", () => state.audioWork && openDetail(state.audioWork.id));
    elements["library-audio"].addEventListener("play", () => {
      state.audioIntentPlaying = true;
      setPlayIcon(true);
    });
    elements["library-audio"].addEventListener("pause", () => { setPlayIcon(false); saveAudioProgress(); });
    elements["library-audio"].addEventListener("loadedmetadata", handleAudioLoaded);
    elements["library-audio"].addEventListener("timeupdate", handleAudioTimeUpdate);
    elements["library-audio"].addEventListener("ended", () => {
      saveAudioProgress();
      if (state.audioTrackIndex + 1 < audioTracks(state.audioWork).length) {
        selectAudioTrack(state.audioTrackIndex + 1, true); return;
      }
      state.audioIntentPlaying = false;
      setPlayIcon(false);
      if (state.audioWork) {
        const duration = Number.isFinite(elements["library-audio"].duration) ? elements["library-audio"].duration : 0;
        queueProgress(state.audioWork.id, {
          media: "audio",
          progress_percent: 100,
          audio_position_seconds: duration,
          audio_duration_seconds: duration,
        });
      }
    });
    elements["library-audio"].addEventListener("error", handleAudioError);

    elements["mobile-library-nav"].addEventListener("click", (event) => {
      const button = event.target.closest("[data-mobile-action]");
      if (!button) return;
      const action = button.dataset.mobileAction;
      if (action === "search") {
        closeDetail(false);
        elements["library-search-input"].focus();
        elements["library-search-input"].scrollIntoView({ block: "center", behavior: "smooth" });
      } else {
        setScope(action);
      }
    });

    window.addEventListener("message", handleShellMessage);
    window.addEventListener("storage", handleAuthStorageChange);
    window.addEventListener("keydown", handleKeyboard);
    window.addEventListener("resize", syncReaderBackdrop);
    window.addEventListener("resize", syncReaderFontSizeLabel);
    window.addEventListener("pagehide", () => { saveAudioProgress(); flushProgress(); });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") { saveAudioProgress(); flushProgress(); }
    });
  }

  function initialProjectContext() {
    const params = new URLSearchParams(window.location.search);
    const projectId = params.get("project") || params.get("project_id") || localStorage.getItem("skriptlab_active_project_id");
    setProjectContext({ projectId, source: "shell" });
  }

  function notifyReady() {
    if (window.parent === window || window.location.origin === "null") return;
    window.parent.postMessage({
      type: "skriptlab:library-ready",
      capabilities: ["browse", "read", "audio", "import", "publish", "thema-review"],
    }, window.location.origin);
  }

  async function loadViewer() {
    state.viewer = window.SkriptLabAuth?.getUser?.() || null;
    try {
      const payload = await requestJson("/api/auth/me");
      const viewer = payload?.user || payload?.data?.user || payload?.data || payload;
      if (viewer && typeof viewer === "object") state.viewer = viewer;
    } catch (_error) {
      // Keep the cached session user if the refresh is temporarily unavailable.
    }
    const viewerId = currentUser()?.id;
    if (viewerId === null || viewerId === undefined) purgeLocalProgress();
    else purgeLocalProgress(viewerId);
    syncPublisherUi();
  }

  async function boot() {
    collectElements();
    updateThemeOptions();
    updateOriginalLanguageOptions();
    let catalogView = "cards";
    try { catalogView = localStorage.getItem(CATALOG_VIEW_KEY); } catch (_error) { /* Use the default view. */ }
    setCatalogView(catalogView, false);
    installProgressPrivacyCleanup();
    loadReaderSettings();
    applyReaderSettings();
    initialProjectContext();
    bindEvents();
    syncScopeControls();
    setPlayIcon(false);
    notifyReady();

    if (!window.SkriptLabAuth?.getToken?.()) {
      purgeLocalProgress();
      window.SkriptLabAuth?.requireLogin?.();
      return;
    }
    const initialQuery = new URLSearchParams(window.location.search).get("q");
    if (initialQuery) {
      state.query = text(initialQuery).slice(0, 200);
      elements["library-search-input"].value = state.query;
      elements["library-search-clear"].hidden = false;
    }
    await loadViewer();
    await loadWorks();
  }

  window.SkriptLabLibrary = {
    refresh: () => loadWorks(),
    search: searchCatalog,
    openAdd: (options) => openAddDialog(options || {}),
    openWork: (workId) => openDetail(workId),
    workPrimaryAction,
    workMatchesContinue,
    normalizeWork,
    normalizeThema,
    normalizeProgress,
    readerPageMetrics,
    swipePageDirection,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
