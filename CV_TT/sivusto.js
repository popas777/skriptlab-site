"use strict";

// Suomenkielinen sisältö on HTML:ssä. Käännöksiä vaihdettaessa säilytetään
// samat lomakekentät, karuselli, avatut osiot ja painikkeiden valinnat.
const languageButton = document.querySelector(".language");
const copy = [...document.querySelectorAll("[data-en]")].map(node => ({
  node, fi:node.textContent, en:node.dataset.en
}));
const attributes = [];
for (const [source, attribute] of Object.entries({
  label:"aria-label", roledescription:"aria-roledescription", alt:"alt", content:"content", href:"href", lang:"lang"
})) {
  const name = "data-en-" + source;
  for (const node of document.querySelectorAll("[" + name + "]")) {
    attributes.push({node, attribute, fi:node.getAttribute(attribute), en:node.getAttribute(name)});
  }
}

const messages = {
  draftAction: {fi:"Tallenna luonnos", en:"Save draft"},
  draftNote: {fi:"Tässä versiossa voit tallentaa viestin tiedostoksi. Viestiä ei lähetetä.",
    en:"You can save a draft on this device. This version does not send messages."},
  localNote: {fi:"Esikatselussa viesti tallentuu vain tälle tietokoneelle.",
    en:"In this preview, messages are saved only on this computer."},
  sender: {fi:"Kirjoita nimesi.", en:"Enter your name."},
  reply: {fi:"Anna sähköpostiosoite vastausta varten.", en:"Enter an email address so I can reply."},
  message: {fi:"Kirjoita viestisi.", en:"Enter your message."},
  emailFormat: {fi:"Tarkista sähköpostiosoitteen muoto.", en:"Check the format of your email address."},
  draftSaved: {fi:"Viestiluonnos on ladattavissa omalle laitteellesi. Viestiä ei ole lähetetty.",
    en:"Your draft is ready to download. No message has been sent."},
  sending: {fi:"Lähetetään…", en:"Sending…"},
  send: {fi:"Lähetä viesti", en:"Send message"},
  received: {fi:"Kiitos viestistäsi! Viesti on vastaanotettu.", en:"Thank you! I’ve received your message."},
  savedLocally: {fi:"Viesti tallentui esikatselun yksityiseen kansioon tällä tietokoneella.",
    en:"Your message was saved in a private preview folder on this computer."},
  failed: {fi:"Viestin vastaanottoa ei voitu vahvistaa. Teksti on yhä lomakkeella. Yritä hetken kuluttua uudelleen.",
    en:"I couldn’t confirm delivery. Your message is still in the form. Please try again in a moment."}
};

function currentLanguage() {
  const choice = new URLSearchParams(location.search).get("lang");
  if (choice === "en" || choice === "fi") return choice;
  if (location.protocol === "file:") {
    try {
      if (sessionStorage.getItem("portfolio-language") === "en") return "en";
    } catch { /* Selaimen tallennustila ei ole välttämätön. */ }
  }
  return "fi";
}

let language = currentLanguage();
function showMessage(node, key) {
  if (key) node.dataset.message = key;
  else delete node.dataset.message;
  node.textContent = key ? messages[key][language] : "";
}

function renderLanguage() {
  document.documentElement.lang = language;
  for (const item of copy) item.node.textContent = item[language];
  for (const item of attributes) item.node.setAttribute(item.attribute, item[language]);
  for (const link of document.querySelectorAll(".download")) link.hreflang = language;
  for (const node of document.querySelectorAll("[data-message]")) showMessage(node, node.dataset.message);
  languageButton.lang = language === "en" ? "fi" : "en";
  languageButton.querySelector("span").textContent = languageButton.lang.toUpperCase();
  languageButton.title = language === "en" ? "Vaihda suomeksi" : "Switch to English";
  languageButton.setAttribute("aria-label", languageButton.title);
  renderRotation();
  updateCards();
}

languageButton.addEventListener("click", () => {
  language = language === "en" ? "fi" : "en";
  renderLanguage();
  if (location.protocol === "file:") {
    try { sessionStorage.setItem("portfolio-language", language); } catch { /* Käytä nykyistä näkymää. */ }
  } else {
    const url = new URL(location.href);
    if (language === "en") url.searchParams.set("lang", language);
    else url.searchParams.delete("lang");
    history.replaceState(history.state, "", url);
  }
});
window.addEventListener("popstate", () => {
  const selected = currentLanguage();
  if (selected !== language) {
    language = selected;
    renderLanguage();
  }
});

const menu = document.querySelector(".menu");
const nav = document.querySelector("#nav");

function setMenu(open) {
  menu.setAttribute("aria-expanded", String(open));
  menu.querySelector("use").setAttribute("href", open ? "#close" : "#menu");
  nav.classList.toggle("open", open);
}

menu.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
document.addEventListener("click", event => {
  if (!menu.contains(event.target) && nav.classList.contains("open")) setMenu(false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && nav.classList.contains("open")) {
    setMenu(false);
    menu.focus();
  }
});
document.querySelector(".mast").addEventListener("focusout", event => {
  if (!event.currentTarget.contains(event.relatedTarget) && nav.classList.contains("open")) setMenu(false);
});

const row = document.querySelector(".project-row");
const works = row.querySelector(".works");
const preview = row.querySelector(".preview");
const nextButton = document.querySelector('[data-step="1"]');
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const narrow = matchMedia("(max-width: 700px)");
const rotationButton = document.querySelector(".autoplay");
const position = document.getElementById("position");
let rotationEnabled = !reduceMotion.matches;
let imagesVisible = false;
let hovering = false;
let start = null;
let rotationTimer;

function renderRotation() {
  const pause = language === "en" ? "Pause automatic rotation" : "Pysäytä automaattinen vaihto";
  const play = language === "en" ? "Start automatic rotation" : "Käynnistä automaattinen vaihto";
  rotationButton.title = rotationEnabled ? pause : play;
  rotationButton.setAttribute("aria-label", rotationButton.title);
  rotationButton.querySelector("use").setAttribute("href", rotationEnabled ? "#pause" : "#play");
}

// Anna jokaiselle hankkeelle neljä sekuntia myös tauon ja käsin selaamisen jälkeen.
function scheduleRotation() {
  clearTimeout(rotationTimer);
  const paused = !rotationEnabled || !imagesVisible || document.hidden || hovering || start ||
    row.querySelector(":focus-visible") || document.querySelector("dialog[open]");
  position.setAttribute("aria-live", paused ? "polite" : "off");
  if (!paused) rotationTimer = setTimeout(() => step(1), 4000);
}

rotationButton.addEventListener("click", () => {
  rotationEnabled = !rotationEnabled;
  renderRotation();
  scheduleRotation();
});
reduceMotion.addEventListener("change", () => {
  rotationEnabled = !reduceMotion.matches;
  renderRotation();
  scheduleRotation();
});
// Esikatselu pysyy paikallaan ja on aina yhtä korkea kuin näkyvät kuvat.
new IntersectionObserver(entries => {
  imagesVisible = entries.at(-1).isIntersecting;
  scheduleRotation();
}).observe(preview);
document.addEventListener("visibilitychange", scheduleRotation);
row.addEventListener("pointerenter", event => {
  if (event.pointerType === "touch") return;
  hovering = true;
  scheduleRotation();
});
row.addEventListener("pointerleave", event => {
  if (event.pointerType === "touch") return;
  hovering = false;
  scheduleRotation();
});
row.addEventListener("focusin", scheduleRotation);
row.addEventListener("focusout", () => queueMicrotask(scheduleRotation));

narrow.addEventListener("change", () => {
  setMenu(false);
  updateCards();
});

function updateCards() {
  row.querySelectorAll(".outgoing").forEach(image => image.remove());
  const count = narrow.matches ? 1 : 2;
  const next = works.children[count];
  const title = card => card.querySelector("strong").textContent;
  const image = preview.querySelector("img");
  const source = next.querySelector("img").getAttribute("src");
  if (image.getAttribute("src") !== source) image.setAttribute("src", source);
  preview.setAttribute("aria-label", nextButton.getAttribute("aria-label") + " – " + title(next));
  position.textContent = [...works.children].slice(0, count).map(title).join(", ");
  scheduleRotation();
}

function visibleFrames() {
  const cards = [...works.children].slice(0, narrow.matches ? 1 : 2);
  return [...cards.map(card => card.querySelector(".frame")), preview];
}

function step(by) {
  // Häivytä edellinen kuvitus samassa kehyksessä, jotta aurinko pysyy paikallaan.
  const previous = reduceMotion.matches ? [] : visibleFrames().map(frame => frame.querySelector("img").cloneNode());
  if (by > 0) works.append(works.firstElementChild);
  else works.prepend(works.lastElementChild);
  updateCards();
  if (!previous.length) return;
  const frames = visibleFrames();
  previous.forEach((image, i) => {
    image.className = "outgoing";
    frames[i].append(image);
    const fade = image.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, easing: "ease-in-out", fill: "forwards" });
    fade.onfinish = fade.oncancel = () => image.remove();
  });
}
for (const arrow of document.querySelectorAll("[data-step]")) {
  arrow.addEventListener("click", () => step(Number(arrow.dataset.step)));
}
preview.addEventListener("click", () => step(1));
row.addEventListener("touchstart", event => {
  start = event.touches.length === 1 ? event.touches[0] : null;
  scheduleRotation();
}, { passive:true });
row.addEventListener("touchend", event => {
  if (!start) return;
  const dx = event.changedTouches[0].clientX - start.clientX;
  const dy = event.changedTouches[0].clientY - start.clientY;
  if (Math.abs(dx) > Math.max(50, Math.abs(dy) * 1.6)) step(dx < 0 ? 1 : -1);
  start = null;
  scheduleRotation();
}, { passive:true });
row.addEventListener("touchcancel", () => {
  start = null;
  scheduleRotation();
}, { passive:true });

for (const trigger of works.querySelectorAll(".work")) {
  const panel = document.getElementById(trigger.getAttribute("aria-controls"));
  trigger.addEventListener("click", () => {
    panel.showModal();
    scheduleRotation();
    panel.scrollTop = 0;
  });
  panel.addEventListener("click", event => {
    if (event.target === panel) panel.close();
  });
  panel.querySelector(".pitch a").addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    panel.close();
  });
  panel.addEventListener("close", () => {
    scheduleRotation();
    if (location.hash === "#yhteys" || document.querySelector("dialog[open]")) return;
    if (location.hash === "#" + panel.id) history.replaceState(history.state, "", "#tyot");
    if (getComputedStyle(trigger).visibility === "hidden") {
      works.prepend(trigger);
      updateCards();
    }
    trigger.focus({ preventScroll:true });
  });
}

for (const group of document.querySelectorAll(".choices")) {
  const choices = group.querySelectorAll("button");
  for (const choice of choices) {
    choice.addEventListener("click", () => {
      for (const button of choices) {
        const current = button === choice;
        document.getElementById(button.getAttribute("aria-controls")).hidden = !current;
        button.setAttribute("aria-pressed", String(current));
      }
    });
  }
}

renderLanguage();

function openLinkedSection() {
  const target = document.getElementById(location.hash.slice(1));
  const open = document.querySelector("dialog[open]");
  if (open && open !== target) open.close();
  if (target?.matches(".jobs details")) target.open = true;
  if (!target?.matches("dialog") || target.open) return;
  const trigger = [...works.children].find(button => button.getAttribute("aria-controls") === target.id);
  if (!trigger) return;
  while (works.firstElementChild !== trigger) works.append(works.firstElementChild);
  updateCards();
  document.getElementById("tyot").scrollIntoView({behavior:"instant"});
  trigger.click();
}
openLinkedSection();
window.addEventListener("hashchange", openLinkedSection);

// Julkaistu lomake käyttää vain saman sivuston vastaanottoa.
// Netlify poistaa data-netlify-attribuutin käsitellessään lomakkeen.
const contact = document.querySelector(".contact-form");
const fields = [...contact.querySelectorAll("[required]")];
const send = contact.querySelector("[type=submit]");
const sendText = send.querySelector("span");
const delivery = document.getElementById("delivery");
const receipt = document.getElementById("receipt");
const again = contact.querySelector(".write-again");
let mode = "pending";
contact.noValidate = true;
send.disabled = true;

async function configureDelivery() {
  let target = "draft";
  if (location.protocol === "https:" && !contact.hasAttribute("data-netlify")
      && contact.querySelector('input[name="form-name"]')?.value === contact.getAttribute("name")) {
    target = "netlify";
  } else if (location.protocol === "http:" && ["127.0.0.1", "localhost"].includes(location.hostname)) {
    try {
      const probe = await fetch("/_esikatselu.json", { signal: AbortSignal.timeout(3000), redirect:"error" });
      if (probe.ok && (await probe.json()).localInbox === true) target = "local";
    } catch { /* Tavallinen tiedostopalvelin ei vastaanota viestejä. */ }
  }
  mode = target;
  if (mode === "local") {
    showMessage(delivery, "localNote");
  } else if (mode === "draft") {
    showMessage(sendText, "draftAction");
    send.querySelector("use").setAttribute("href", "#download");
    showMessage(delivery, "draftNote");
  }
  send.disabled = false;
}
configureDelivery();

function fieldError(field, error) {
  showMessage(document.getElementById(field.id + "-error"), error);
  if (error) field.setAttribute("aria-invalid", "true");
  else field.removeAttribute("aria-invalid");
}

function validateContact() {
  for (const field of fields) {
    const value = field.value.trim();
    let error = "";
    if (!value) {
      error = field.id;
    } else if (field.type === "email") {
      const [local, domain] = value.split("@");
      if (field.validity.typeMismatch || !domain?.includes(".") || local.length > 64 ||
          local.startsWith(".") || local.endsWith(".") || value.includes("..")) {
        error = "emailFormat";
      }
    }
    fieldError(field, error);
  }
  const first = fields.find(field => field.hasAttribute("aria-invalid"));
  if (first) first.focus();
  return !first;
}

for (const field of fields) {
  field.addEventListener("input", () => {
    fieldError(field, "");
    showMessage(receipt);
  });
}

function downloadDraft(data) {
  const labels = language === "en" ? ["Name", "Email"] : ["Nimi", "Sähköposti"];
  const text = labels[0] + ": " + data.get("name") + "\n" + labels[1] + ": " + data.get("email") + "\n\n" + data.get("message");
  const file = URL.createObjectURL(new Blob([text], {type:"text/plain;charset=utf-8"}));
  const link = document.createElement("a");
  link.href = file;
  link.download = language === "en" ? "Message-draft.txt" : "Viestiluonnos.txt";
  link.click();
  setTimeout(() => URL.revokeObjectURL(file), 30000);
}

contact.addEventListener("submit", async event => {
  event.preventDefault();
  if (send.disabled || contact.classList.contains("done")) return;
  receipt.classList.remove("error");
  showMessage(receipt);
  if (!validateContact()) return;

  const data = new URLSearchParams(new FormData(contact));
  data.set("form-name", contact.getAttribute("name"));
  for (const field of fields) data.set(field.name, field.value.trim());
  if (data.get("bot-field")) return;
  if (mode === "draft") {
    downloadDraft(data);
    showMessage(receipt, "draftSaved");
    return;
  }
  send.disabled = true;
  showMessage(sendText, "sending");
  fields.forEach(field => { field.readOnly = true; });
  try {
    const response = await fetch("/", {
      method:"POST", headers:{"Content-Type":"application/x-www-form-urlencoded"},
      body:data.toString(), mode:"same-origin", signal:AbortSignal.timeout(15000)
    });
    if (!response.ok) throw new Error();
    if (mode === "local" && (response.status !== 201 || (await response.json()).saved !== true)) {
      throw new Error();
    }
    contact.reset();
    contact.classList.add("done");
    showMessage(receipt, mode === "local" ? "savedLocally" : "received");
    again.hidden = false;
    receipt.focus();
  } catch {
    receipt.classList.add("error");
    showMessage(receipt, "failed");
    receipt.focus();
  } finally {
    showMessage(sendText, "send");
    fields.forEach(field => { field.readOnly = false; });
    send.disabled = false;
  }
});

again.addEventListener("click", () => {
  contact.classList.remove("done");
  showMessage(receipt);
  again.hidden = true;
  fields[0].focus();
});
