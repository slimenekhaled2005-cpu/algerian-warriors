const root = document.documentElement;
const menu = document.querySelector("#menu");
const nav = document.querySelector("#nav");
function closeMenu() {
  menu.setAttribute("aria-expanded", "false");
  nav.classList.remove("open");
}
menu?.addEventListener("click", () => {
  menu.setAttribute("aria-expanded", String(nav.classList.toggle("open")));
});
nav?.addEventListener("click", closeMenu);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && nav?.classList.contains("open")) {
    closeMenu();
    menu.focus();
  }
});
const ar = () => root.lang === "ar";
const translate = (en, arabic) => (ar() ? arabic : en);
const search = document.querySelector(".site-search");
const query = document.querySelector("#site-query");
const results = document.querySelector("#site-results");
const searchPages = search ? [
  ...Array.from(nav.querySelectorAll("a"), (link) => ({
    href: link.getAttribute("href"),
    title: link.querySelector('[lang="en"]').textContent,
    arabic: link.querySelector('[lang="ar"]').textContent,
  })),
  {href: "#club", title: "University Club", arabic: "النادي الجامعي", keywords: "student clubs نوادي طلبة"},
  {href: "/journal", title: "The Warrior’s Journal", arabic: "دفتر المحارب", keywords: "notebook دفتر"},
] : [];
const studyResult = searchPages.find((page) => page.href === "https://study.algerianwarriors.com/");
if (studyResult) {
  studyResult.keywords = "AW Study Algebra Education University دراسة تعليم جبر";
  studyResult.bilingual = true;
}

function searchWords(value) {
  return value.normalize("NFKC").toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا").match(/[\p{L}\p{N}]+/gu) ?? [];
}

function renderSearch() {
  const words = searchWords(query.value);
  const list = results.querySelector("ul");
  list.replaceChildren();
  results.hidden = !words.length;
  const matches = words.length ? searchPages.filter((page) => {
    const terms = searchWords(`${page.title} ${page.arabic} ${page.keywords ?? ""}`);
    return words.every((word) => terms.some((term) => term.startsWith(word)));
  }) : [];
  for (const page of matches) {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = page.href;
    if (page.bilingual) {
      const english = document.createElement("bdi");
      english.lang = "en";
      english.textContent = page.title;
      const arabic = document.createElement("bdi");
      arabic.lang = "ar";
      arabic.textContent = page.arabic;
      link.append(english, " — ", arabic);
    } else {
      link.textContent = translate(page.title, page.arabic);
    }
    item.append(link);
    list.append(item);
  }
  results.querySelector("p").hidden = Boolean(matches.length);
  document.querySelector("#site-search-status").textContent = words.length
    ? translate(`Search results: ${matches.length}`, `نتائج البحث: ${matches.length}`) : "";
}

if (search) {
  search.hidden = false;
  query.addEventListener("input", renderSearch);
  query.addEventListener("focus", renderSearch);
  search.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !results.hidden) {
      query.focus();
      results.hidden = true;
    }
    if (event.target === query && event.key === "Enter" && !results.hidden) {
      results.querySelector("a")?.click();
    }
  });
  search.addEventListener("focusout", (event) => {
    if (!search.contains(event.relatedTarget)) results.hidden = true;
  });
  results.addEventListener("click", (event) => {
    if (event.target.closest("a")) results.hidden = true;
  });
}

function localize() {
  if (!activity) {
    document.title = translate("About Algerian Warriors", "عن مبادرة Algerian Warriors");
    return;
  }
  document.querySelector(".privacy").href = "/privacy-" + root.lang;
  document.title = translate(
    "Algerian Warriors | Education, community and projects",
    "Algerian Warriors | التعليم والمجتمع والمشاريع",
  );
  document.querySelector(".photo").alt = translate("The Warrior’s Journal", "دفتر المحارب");
  renderActivities();
  if (search) {
    query.placeholder = translate("Search AW", "ابحث في AW");
    if (!results.hidden) renderSearch();
  }
}
document.querySelector("#language").addEventListener("click", () => {
  root.lang = ar() ? "en" : "ar";
  root.dir = ar() ? "rtl" : "ltr";
  try {
    localStorage.awLanguage = root.lang;
  } catch {}
  localize();
});
let directory;
const activity = document.querySelector("#activity");
function renderActivities() {
  activity.replaceChildren();
  activity.hidden = !directory?.allies?.length && !directory?.operations?.length;
  if (activity.hidden) return;
  if (directory.allies.length) {
    const count = document.createElement("p");
    count.textContent =
      translate("Confirmed clubs in the public directory", "النوادي المؤكّدة في الدليل العام") +
      " · " +
      new Intl.NumberFormat(root.lang).format(directory.allies.length);
    activity.append(count);
  }
  if (!directory.operations.length) return;
  const heading = document.createElement("h3");
  heading.textContent = translate("Documented club activities", "أنشطة النوادي الموثّقة");
  activity.append(heading);
  for (const event of directory.operations) {
    const card = document.createElement("article");
    const title = document.createElement("h4");
    title.textContent = event.name;
    const notes = document.createElement("p");
    const clubs = event.clubs.map((ref) => directory.allies.find((club) => club.ref === ref)?.name);
    const fields = [...clubs, event.category, event.location, event.date, event.description].filter(Boolean);
    // A date without an explicit event time and zone cannot support a precise countdown.
    if (/T\d\d:\d\d.*(?:Z|[+-]\d\d:\d\d)$/.test(event.date)) {
      const minutes = Math.ceil((Date.parse(event.date) - Date.now()) / 60000);
      if (minutes > 0)
        fields.push(
          new Intl.RelativeTimeFormat(root.lang).format(
            minutes < 60 ? minutes : Math.ceil(minutes / 60),
            minutes < 60 ? "minute" : "hour",
          ),
        );
    }
    notes.textContent = fields.join(" · ");
    card.append(title, notes);
    activity.append(card);
  }
}
localize();
if (activity)
  fetch("/api/alliance/directory")
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      directory = data;
      renderActivities();
      if (data?.operations?.length) setInterval(renderActivities, 60000);
    })
    .catch(() => {});

async function playEntrance() {
  const shield = document.querySelector(".animated-shield");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  if (!shield || motion.matches || location.hash || document.hidden) return;
  try {
    if (sessionStorage.getItem("awShieldEntrance")) return;
  } catch {}
  const started = performance.now();
  await shield.querySelector("img").decode().catch(() => {});
  if (performance.now() - started > 1600 || scrollY > 4 || document.hidden || motion.matches ||
      document.activeElement !== document.body) return;

  const box = shield.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const x = (innerWidth - box.width) / 2 - box.left;
  const y = (innerHeight - box.height) / 2 - box.top;
  const scale = Math.min(270, innerWidth * 0.40) / box.width;
  const centered = `translate(${x}px, ${y}px) scale(${scale})`;
  const backdrop = document.createElement("div");
  backdrop.className = "entrance-backdrop";
  backdrop.setAttribute("aria-hidden", "true");
  document.body.append(backdrop);
  shield.classList.add("entering");
  const revealMs = 600;
  const sweepMs = 2100;
  const pauseMs = 450;
  const travelMs = 1750;
  const travelStart = revealMs + sweepMs + pauseMs;
  const duration = travelStart + travelMs;
  const timing = {duration, fill: "both"};
  const beam = shield.querySelector(".red-beam").getAnimations()[0];
  if (beam) {
    beam.effect.updateTiming({delay: revealMs, duration: sweepMs});
    beam.currentTime = 0;
    beam.play();
  }
  const flight = shield.animate([
    {transform: centered, opacity: 0.15, offset: 0},
    {transform: centered, opacity: 1, offset: revealMs / duration},
    {transform: centered, opacity: 1, offset: travelStart / duration, easing: "cubic-bezier(.45,0,.15,1)"},
    {transform: "none", opacity: 1}
  ], timing);
  const fade = backdrop.animate([
    {opacity: .92}, {opacity: .92, offset: travelStart / duration}, {opacity: 0}
  ], timing);
  try { sessionStorage.setItem("awShieldEntrance", "1"); } catch {}
  const events = new AbortController();
  function finish() {
    events.abort();
    if (beam) beam.finish();
    flight.cancel();
    fade.cancel();
    backdrop.remove();
    shield.classList.remove("entering");
  }
  for (const event of ["pointerdown", "keydown", "scroll", "resize", "pagehide"]) {
    window.addEventListener(event, finish, {once: true, passive: true, signal: events.signal});
  }
  motion.addEventListener("change", finish, {once:true, signal: events.signal});
  flight.onfinish = finish;
}
playEntrance();
