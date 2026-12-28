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
  {href: "/university-club", title: "AW University Club", arabic: "النادي الجامعي", keywords: "student clubs نوادي طلبة"},
  {href: "/journal", title: "The Warrior’s Journal", arabic: "دفتر المحارب", keywords: "notebook دفتر"},
] : [];
if (search) {
  const add = (entry) => { if (!searchPages.some(p=>p.href===entry.href)) searchPages.push(entry); };
  add({href:"/community",title:"AW Community",arabic:"مجتمع AW",keywords:"volunteer membership community تطوع مجتمع انضمام",bilingual:true});
  for(const [key,title,arabic] of [["mind","The Mind","العقل"],["body","The Body","الجسد"],["spirit","The Spirit","الروح"],["code","The Code","الميثاق"]])
    add({href:"/philosophy/"+key,title,arabic,keywords:"AW philosophy فلسفة ركائز",bilingual:true});
}
const studyResult = searchPages.find((page) => page.href === "https://study.algerianwarriors.com/study");
if (studyResult) {
  studyResult.keywords = "Study Education lessons exercises BAC BEM دراسة تعليم دروس تمارين بكالوريا";
  studyResult.bilingual = true;
  studyResult.title = "AW STUDY";
  studyResult.arabic = "الدراسة";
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
    if (!results.hidden && ["ArrowDown","ArrowUp"].includes(event.key)) {
      const links = [...results.querySelectorAll("a")];
      if (!links.length) return;
      event.preventDefault();
      const current = links.indexOf(document.activeElement);
      const next = event.key === "ArrowDown" ? (current+1)%links.length : current < 0 ? links.length-1 : current===0 ? -1 : current-1;
      (next < 0 ? query : links[next]).focus();
    }
    if (event.target === query && event.key === "Enter" && !results.hidden) {
      event.preventDefault();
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

/* AW-UX-003 RC02: preserve all existing content and links. */
if (root.dataset.page==="home" && !document.getElementById("aw-quick-title")) {
  const hero=document.querySelector(".hero");if(hero)hero.insertAdjacentHTML("afterend","<section class=\"wrap aw-quick\" aria-labelledby=\"aw-quick-title\"><div class=\"aw-quick-head\"><h2 id=\"aw-quick-title\"><span lang=\"en\">Explore AW</span><span lang=\"ar\">استكشف AW</span></h2><span><span lang=\"en\">QUICK ACCESS</span><span lang=\"ar\">وصول سريع</span></span></div><div class=\"aw-quick-grid\"><a class=\"aw-quick-link\" href=\"https://study.algerianwarriors.com/study\"><svg aria-hidden=\"true\" viewBox=\"0 0 24 24\"><path d=\"M3 8l9-4 9 4-9 4-9-4 M6 10v6q6 4 12 0v-6 M21 8v7\"/></svg><div><strong><span lang=\"en\">AW STUDY</span><span lang=\"ar\">AW STUDY</span></strong><small><span lang=\"en\">Learn & grow</span><span lang=\"ar\">تعلّم وتطوّر</span></small></div></a><a class=\"aw-quick-link\" href=\"/community\"><svg aria-hidden=\"true\" viewBox=\"0 0 24 24\"><path d=\"M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6 M2 20v-2a6 6 0 0 1 12 0v2 M16 11a3 3 0 0 0 0-6 M16 14q6 0 6 6\"/></svg><div><strong><span lang=\"en\">Community</span><span lang=\"ar\">المجتمع</span></strong><small><span lang=\"en\">Connect & contribute</span><span lang=\"ar\">تواصل وساهم</span></small></div></a><a class=\"aw-quick-link\" href=\"/university-club\"><svg aria-hidden=\"true\" viewBox=\"0 0 24 24\"><path d=\"M3 9l9-6 9 6 M5 10v10h14V10 M9 20v-6h6v6 M3 20h18\"/></svg><div><strong><span lang=\"en\">University Club</span><span lang=\"ar\">النادي الجامعي</span></strong><small><span lang=\"en\">Student initiatives</span><span lang=\"ar\">مبادرات الطلبة</span></small></div></a><a class=\"aw-quick-link\" href=\"/journal\"><svg aria-hidden=\"true\" viewBox=\"0 0 24 24\"><path d=\"M5 3h14v18H5z M8 3v18 M11 8h5 M11 12h5\"/></svg><div><strong><span lang=\"en\">The Journal</span><span lang=\"ar\">دفتر المحارب</span></strong><small><span lang=\"en\">Build your discipline</span><span lang=\"ar\">ابنِ انضباطك</span></small></div></a></div></section>");
}
if (search && query && results) {
  const shell=document.createElement("div");shell.className="aw-search-shell";
  query.before(shell);shell.append(query);
  const icon=document.createElementNS("http://www.w3.org/2000/svg","svg");icon.setAttribute("viewBox","0 0 24 24");icon.setAttribute("aria-hidden","true");icon.setAttribute("class","aw-search-icon");
  const path=document.createElementNS("http://www.w3.org/2000/svg","path");path.setAttribute("d","M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14 M15 15l6 6");path.setAttribute("fill","none");path.setAttribute("stroke","currentColor");path.setAttribute("stroke-width","1.7");path.setAttribute("stroke-linecap","round");icon.append(path);shell.prepend(icon);
  const clear=document.createElement("button");clear.type="button";clear.className="aw-search-clear";clear.textContent="×";shell.append(clear);
  const sync=()=>{clear.hidden=!query.value;clear.setAttribute("aria-label",translate("Clear search","مسح البحث"));};
  clear.addEventListener("click",()=>{query.value="";renderSearch();query.focus();sync()});
  query.addEventListener("input",sync);new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:["lang"]});sync();
  document.addEventListener("keydown",e=>{if(e.key==="/"&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.shiftKey&&!e.target.closest?.("input,textarea,select,[contenteditable]")){e.preventDefault();query.focus()}});
}

function localize() {
  if (!activity) {
    document.title = translate("About Algerian Warriors", "عن مبادرة Algerian Warriors");
    return;
  }
  document.querySelector(".privacy").href = "/privacy-" + root.lang;
  document.title = translate(
    "Algerian Warriors | Education, community and projects",
    "Algerian Warriors | دفتر المحارب والتعليم والمجتمع",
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
  if (!shield || motion.matches || location.hash || document.hidden || !shield.animate) return;
  try {
    if (sessionStorage.getItem("awShieldEntrance")) return;
  } catch {}
  const started = performance.now();
  await shield.querySelector("img").decode().catch(() => {});
  if (performance.now() - started > 600 || scrollY > 4 || document.hidden || motion.matches ||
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
  const revealMs = 180;
  const sweepMs = 280;
  const pauseMs = 60;
  const travelMs = 320;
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
