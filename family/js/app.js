(function () {
  "use strict";

  var LINES = ["Much", "Sack", "Kateley", "Myers", "Malo"];
  var LINE_BLURBS = {
    Much: "From the Vistula villages near Płock to Minnesota workshops, Navy service, and Rochester.",
    Sack: "Volga German pioneers who carried the Sack name from Semenovka to Kansas and Minnesota.",
    Kateley: "New England weavers and hill farmers whose line runs from Massachusetts to Winona County.",
    Myers: "German and English strands, including the Tuppers, Witters, and Halls, gathered in southern Minnesota.",
    Malo: "Mecklenburg, Pomerania, and French Iowa branches meeting in Martin County and beyond."
  };
  var EVENT_ORDER = {
    Birth: 1,
    Baptism: 2,
    Immigration: 3,
    Naturalization: 4,
    Marriage: 5,
    Census: 6,
    Residence: 7,
    Occupation: 8,
    Death: 9,
    Burial: 10
  };
  var FONT_STEPS = ["font-sm", "", "font-lg", "font-xl"];

  var state = {
    data: null,
    chapters: null,
    peopleIndex: [],
    surnameMap: {},
    chapterCache: {},
    fontIndex: 1
  };

  var app = document.getElementById("app");
  var nav = document.getElementById("site-nav");
  var navToggle = document.getElementById("nav-toggle");

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fold(value) {
    return String(value == null ? "" : value)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  function lifespan(person) {
    var birth = person.birth_year || "";
    var death = person.death_year || "";
    if (birth && death) return birth + "–" + death;
    if (birth) return "b. " + birth;
    if (death) return "d. " + death;
    return "dates unknown";
  }

  function personById(id) {
    return state.data && state.data.people[id] ? state.data.people[id] : null;
  }

  function familyById(id) {
    return state.data && state.data.families[id] ? state.data.families[id] : null;
  }

  function parentsOf(person) {
    var fam = person && person.parents_fam_id ? familyById(person.parents_fam_id) : null;
    if (!fam) return { father: null, mother: null, family: null };
    return {
      father: fam.husb_id ? personById(fam.husb_id) : null,
      mother: fam.wife_id ? personById(fam.wife_id) : null,
      family: fam
    };
  }

  function familiesOf(person) {
    var seen = {};
    var list = [];
    (person.spouse_fam_ids || []).forEach(function (fid) {
      if (!seen[fid] && familyById(fid)) {
        seen[fid] = true;
        list.push(familyById(fid));
      }
    });
    Object.keys(state.data.families).forEach(function (fid) {
      var fam = state.data.families[fid];
      if ((fam.husb_id === person.id || fam.wife_id === person.id) && !seen[fid]) {
        seen[fid] = true;
        list.push(fam);
      }
    });
    return list;
  }

  function spousesOf(person) {
    return familiesOf(person).map(function (fam) {
      var otherId = fam.husb_id === person.id ? fam.wife_id : fam.husb_id;
      return { family: fam, person: otherId ? personById(otherId) : null };
    });
  }

  function childrenOf(person) {
    var seen = {};
    var kids = [];
    familiesOf(person).forEach(function (fam) {
      (fam.children_ids || []).forEach(function (cid) {
        if (!seen[cid] && personById(cid)) {
          seen[cid] = true;
          kids.push(personById(cid));
        }
      });
    });
    kids.sort(function (a, b) {
      return (a.birth_year || 9999) - (b.birth_year || 9999) || a.name.localeCompare(b.name);
    });
    return kids;
  }

  function slugFromFilename(filename) {
    return String(filename || "").replace(/\.md$/, "");
  }

  function chapterBySlug(slug) {
    var chapters = (state.chapters && state.chapters.chapters) || [];
    for (var i = 0; i < chapters.length; i++) {
      if (slugFromFilename(chapters[i].filename) === slug) return chapters[i];
    }
    return null;
  }

  function parseRoute() {
    var raw = (location.hash || "#home").replace(/^#/, "");
    if (!raw) raw = "home";
    var qIndex = raw.indexOf("?");
    var path = qIndex >= 0 ? raw.slice(0, qIndex) : raw;
    var query = qIndex >= 0 ? raw.slice(qIndex + 1) : "";
    var parts = path.split("/").filter(Boolean);
    return {
      name: parts[0] || "home",
      id: parts[1] || "",
      params: new URLSearchParams(query)
    };
  }

  function setNav(routeName) {
    var key = routeName;
    if (routeName === "person" || routeName === "tree") key = "people";
    if (routeName === "story") key = "stories";
    Array.prototype.forEach.call(nav.querySelectorAll("a"), function (link) {
      if (link.getAttribute("data-nav") === key) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
  }

  function closeNav() {
    nav.classList.remove("open");
    navToggle.setAttribute("aria-expanded", "false");
  }

  function applyFont(index) {
    state.fontIndex = Math.max(0, Math.min(FONT_STEPS.length - 1, index));
    FONT_STEPS.forEach(function (cls) {
      if (cls) document.documentElement.classList.remove(cls);
    });
    if (FONT_STEPS[state.fontIndex]) {
      document.documentElement.classList.add(FONT_STEPS[state.fontIndex]);
    }
    try { localStorage.setItem("family-font-index", String(state.fontIndex)); } catch (err) {}
  }

  function restoreFont() {
    var saved = 1;
    try {
      var raw = localStorage.getItem("family-font-index");
      if (raw != null && raw !== "") saved = parseInt(raw, 10);
    } catch (err) {}
    if (isNaN(saved)) saved = 1;
    applyFont(saved);
  }

  function buildIndexes() {
    state.peopleIndex = Object.keys(state.data.people).map(function (id) {
      var p = state.data.people[id];
      var hay = fold([
        p.name, p.given, p.surname, p.birth_year, p.death_year,
        p.birth_date, p.death_date, p.birth_place, p.death_place,
        p.burial_place, p.line
      ].join(" "));
      return { person: p, hay: hay };
    });
    state.peopleIndex.sort(function (a, b) {
      return (a.person.surname || "").localeCompare(b.person.surname || "") ||
        a.person.name.localeCompare(b.person.name);
    });
    state.surnameMap = {};
    state.peopleIndex.forEach(function (row) {
      var surname = row.person.surname || "Unknown surname";
      if (!state.surnameMap[surname]) state.surnameMap[surname] = [];
      state.surnameMap[surname].push(row.person);
    });
  }

  function searchPeople(query, line) {
    var q = fold(query).trim();
    var tokens = q ? q.split(/\s+/) : [];
    return state.peopleIndex.filter(function (row) {
      if (line && line !== "all" && row.person.line !== line) return false;
      if (!tokens.length) return true;
      return tokens.every(function (token) { return row.hay.indexOf(token) !== -1; });
    }).map(function (row) { return row.person; });
  }

  function lineCounts() {
    var counts = { Much: 0, Sack: 0, Kateley: 0, Myers: 0, Malo: 0, Extended: 0 };
    Object.keys(state.data.people).forEach(function (id) {
      var line = state.data.people[id].line;
      counts[line] = (counts[line] || 0) + 1;
    });
    return counts;
  }

  function personHref(id) { return "#person/" + encodeURIComponent(id); }
  function treeHref(id) { return "#tree/" + encodeURIComponent(id); }
  function storyHref(slug) { return "#story/" + encodeURIComponent(slug); }

  function badge(line) {
    return '<span class="badge line-' + escapeHtml(line) + '">' + escapeHtml(line) + "</span>";
  }

  function renderSearchHits(people, limit) {
    var slice = people.slice(0, limit || 12);
    if (!slice.length) return '<div class="empty">No ancestors match that search.</div>';
    return slice.map(function (p) {
      return '<a class="search-hit" href="' + personHref(p.id) + '">' +
        "<strong>" + escapeHtml(p.name) + "</strong>" +
        '<div class="meta">' + escapeHtml(lifespan(p)) +
        (p.birth_place ? " · " + escapeHtml(p.birth_place) : "") +
        " · " + escapeHtml(p.line) + "</div></a>";
    }).join("") + (people.length > slice.length
      ? '<a class="search-hit" href="#people?q=' + encodeURIComponent(document.getElementById("home-search") ? document.getElementById("home-search").value : "") + '">See all ' + people.length + " matches in the directory</a>"
      : "");
  }

  function bindHomeSearch() {
    var input = document.getElementById("home-search");
    var box = document.getElementById("home-search-results");
    if (!input || !box) return;
    function update() {
      var q = input.value.trim();
      if (!q) {
        box.hidden = true;
        box.innerHTML = "";
        return;
      }
      var hits = searchPeople(q);
      box.hidden = false;
      box.innerHTML = renderSearchHits(hits, 10);
    }
    input.addEventListener("input", update);
    input.addEventListener("focus", update);
    input.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") {
        box.hidden = true;
      }
      if (ev.key === "Enter") {
        ev.preventDefault();
        location.hash = "#people?q=" + encodeURIComponent(input.value.trim());
      }
    });
    document.addEventListener("click", function (ev) {
      if (!box.contains(ev.target) && ev.target !== input) box.hidden = true;
    });
  }

  function renderHome() {
    var counts = lineCounts();
    var chapterCounts = state.chapters.counts_by_line || {};
    var featured = state.data.featured || [];
    var html = "";
    html += '<section class="hero">';
    html += "<h1>The Much &amp; Malo Family History</h1>";
    html += '<p class="lede">Welcome, family. This is a quiet place to meet the people who came before us — 927 deceased ancestors across the Much, Sack, Kateley, Myers, and Malo lines — and to read the stories gathered from records, newspapers, and memory.</p>';
    html += '<div class="search-wrap">';
    html += '<label class="search-label" for="home-search">Find an ancestor</label>';
    html += '<input class="search-input" id="home-search" type="search" enterkeyhint="search" autocomplete="off" placeholder="Name, year, or place">';
    html += '<div class="search-results" id="home-search-results" hidden></div>';
    html += "</div>";
    html += '<p class="privacy-note">Living relatives are kept private on this site. Only family members who have passed away are named here, so these pages are safe to share freely with cousins, children, and friends of the family.</p>';
    html += "</section>";

    html += '<section class="section"><h2>Five family lines</h2>';
    html += '<p class="section-lead">Start with a line, then follow the chapters or browse the ancestors who belong to it.</p>';
    html += '<div class="line-grid">';
    LINES.forEach(function (line) {
      html += '<article class="line-card">';
      html += badge(line);
      html += "<h3>" + escapeHtml(line) + "</h3>";
      html += '<p class="meta">' + (counts[line] || 0) + " ancestors · " + (chapterCounts[line] || 0) + " chapters</p>";
      html += "<p>" + escapeHtml(LINE_BLURBS[line]) + "</p>";
      html += '<div class="btn-row">';
      html += '<a class="btn btn-primary" href="#stories?line=' + encodeURIComponent(line) + '">Read stories</a>';
      html += '<a class="btn" href="#people?line=' + encodeURIComponent(line) + '">Browse</a>';
      html += "</div></article>";
    });
    html += "</div></section>";

    html += '<section class="section"><h2>Featured ancestors</h2>';
    html += '<p class="section-lead">Fourteen starting places, one from each branch of the family story. Open a profile or step into the pedigree tree.</p>';
    html += '<div class="feature-grid">';
    featured.forEach(function (item) {
      html += '<article class="feature-card">';
      html += badge(item.line);
      html += "<h3>" + escapeHtml(item.name) + "</h3>";
      html += '<p class="years">' + escapeHtml(lifespan(item)) + "</p>";
      html += '<p class="tagline">' + escapeHtml(item.tagline || "") + "</p>";
      html += '<div class="btn-row">';
      html += '<a class="btn btn-primary" href="' + personHref(item.id) + '">Profile</a>';
      html += '<a class="btn" href="' + treeHref(item.id) + '">Ancestor tree</a>';
      html += "</div></article>";
    });
    html += "</div></section>";

    html += '<section class="section"><article class="pdf-card">';
    html += "<h2>1979 Much Family Interview Transcript</h2>";
    html += "<p>A typed transcript of the 1979 Much family interview, kept here as a primary family document. Open it in a new tab, or download a copy to keep.</p>";
    html += '<div class="btn-row">';
    html += '<a class="btn btn-primary" href="./assets/Much-1979-Interview-Transcript.pdf" target="_blank" rel="noopener">Open transcript</a>';
    html += '<a class="btn" href="./assets/Much-1979-Interview-Transcript.pdf" download="Much-1979-Interview-Transcript.pdf">Download PDF</a>';
    html += "</div></article></section>";

    app.innerHTML = html;
    bindHomeSearch();
  }

  function timelineEvents(person) {
    var events = (person.events || []).map(function (ev) {
      return {
        type: ev.type,
        date: ev.date || "",
        year: ev.year || null,
        place: ev.place || "",
        detail: ev.detail || ""
      };
    });
    spousesOf(person).forEach(function (pair) {
      var fam = pair.family;
      var spouseName = pair.person ? pair.person.name : "spouse unnamed in the public record";
      events.push({
        type: "Marriage",
        date: fam.marriage_date || "",
        year: fam.marriage_year || null,
        place: fam.marriage_place || "",
        detail: "Married " + spouseName
      });
    });
    events.sort(function (a, b) {
      var ay = a.year == null ? 9999 : a.year;
      var by = b.year == null ? 9999 : b.year;
      if (ay !== by) return ay - by;
      return (EVENT_ORDER[a.type] || 50) - (EVENT_ORDER[b.type] || 50);
    });
    return events;
  }

  function relBlock(title, items) {
    var html = '<div class="panel"><h2>' + escapeHtml(title) + "</h2>";
    if (!items.length) {
      html += '<p class="empty">None recorded in this public family book.</p></div>';
      return html;
    }
    html += '<div class="rel-list">';
    items.forEach(function (item) {
      if (!item.person) {
        html += '<div class="rel-link"><span class="rel-role">' + escapeHtml(item.role) + "</span>Unknown</div>";
        return;
      }
      html += '<a class="rel-link" href="' + personHref(item.person.id) + '">';
      html += '<span class="rel-role">' + escapeHtml(item.role) + "</span>";
      html += "<strong>" + escapeHtml(item.person.name) + "</strong>";
      html += '<div class="meta">' + escapeHtml(lifespan(item.person)) + "</div></a>";
    });
    html += "</div></div>";
    return html;
  }

  function renderPerson(id) {
    var person = personById(id);
    if (!person) {
      app.innerHTML = '<div class="error-box"><h1>Ancestor not found</h1><p>That person is not in the public family book.</p><p><a href="#people">Return to the directory</a></p></div>';
      return;
    }
    var parents = parentsOf(person);
    var spouses = spousesOf(person);
    var children = childrenOf(person);
    var events = timelineEvents(person);
    var html = "";
    html += '<nav class="crumb"><a href="#home">Home</a><span>/</span><a href="#people">Ancestors</a><span>/</span><span>' + escapeHtml(person.name) + "</span></nav>";
    html += '<section class="profile-hero">';
    html += badge(person.line);
    html += "<h1>" + escapeHtml(person.name) + "</h1>";
    html += '<p class="years">' + escapeHtml(lifespan(person)) + "</p>";
    if (person.birth_place) html += '<p class="place">Born ' + escapeHtml(person.birth_place) + "</p>";
    if (person.death_place) html += '<p class="place">Died ' + escapeHtml(person.death_place) + "</p>";
    html += '<div class="btn-row" style="margin-top:14px">';
    html += '<a class="btn btn-primary" href="' + treeHref(person.id) + '">View Ancestor Tree</a>';
    html += '<a class="btn" href="#people?line=' + encodeURIComponent(person.line) + '">More of this line</a>';
    html += "</div></section>";

    html += '<div class="two-col">';
    html += '<div class="panel"><h2>Life timeline</h2>';
    if (!events.length) html += '<p class="empty">No dated events are recorded for this person.</p>';
    else {
      html += '<ol class="timeline">';
      events.forEach(function (ev) {
        html += "<li><div class=\"event-type\">" + escapeHtml(ev.type) + "</div>";
        if (ev.date) html += "<div>" + escapeHtml(ev.date) + "</div>";
        if (ev.place) html += '<div class="place">' + escapeHtml(ev.place) + "</div>";
        if (ev.detail) html += '<div class="event-detail">' + escapeHtml(ev.detail) + "</div>";
        html += "</li>";
      });
      html += "</ol>";
    }
    html += "</div>";

    html += "<div>";
    html += relBlock("Parents", [
      { role: "Father", person: parents.father },
      { role: "Mother", person: parents.mother }
    ].filter(function (item) { return item.person; }));
    html += relBlock("Spouses", spouses.map(function (pair) {
      return { role: "Spouse", person: pair.person };
    }));
    html += relBlock("Children", children.map(function (child) {
      return { role: "Child", person: child };
    }));
    html += "</div></div>";

    if (person.notes && person.notes.length) {
      html += '<section class="panel notes" style="margin-top:16px"><h2>Biographical notes</h2>';
      person.notes.forEach(function (note) {
        html += "<p>" + escapeHtml(note) + "</p>";
      });
      html += "</section>";
    }

    if (person.sources && person.sources.length) {
      html += '<section class="panel" style="margin-top:16px"><h2>Sources</h2><ul class="sources">';
      person.sources.forEach(function (src) {
        html += "<li>" + escapeHtml(src) + "</li>";
      });
      html += "</ul></section>";
    }

    app.innerHTML = html;
  }

  function renderPedigreeNode(person, generation, maxGen, isRoot) {
    if (!person) {
      return '<div class="ped-node"><div class="ped-unknown">Unknown</div>' +
        (generation < maxGen ? '<div class="ped-parents">' +
          renderPedigreeNode(null, generation + 1, maxGen, false) +
          renderPedigreeNode(null, generation + 1, maxGen, false) +
          "</div>" : "") +
        "</div>";
    }
    var html = '<div class="ped-node">';
    html += '<div class="ped-card' + (isRoot ? " is-root" : "") + '" data-tree-id="' + escapeHtml(person.id) + '" role="button" tabindex="0">';
    html += '<span class="ped-name">' + escapeHtml(person.name) + "</span>";
    html += '<span class="ped-years">' + escapeHtml(lifespan(person)) + "</span>";
    html += '<div class="ped-actions">';
    html += '<a href="' + personHref(person.id) + '">Profile</a>';
    if (!isRoot) html += '<button type="button" data-recenter="' + escapeHtml(person.id) + '">Center</button>';
    html += "</div></div>";
    if (generation < maxGen) {
      var parents = parentsOf(person);
      html += '<div class="ped-parents">';
      html += renderPedigreeNode(parents.father, generation + 1, maxGen, false);
      html += renderPedigreeNode(parents.mother, generation + 1, maxGen, false);
      html += "</div>";
    }
    html += "</div>";
    return html;
  }

  function renderTree(id) {
    var person = personById(id);
    if (!person) {
      app.innerHTML = '<div class="error-box"><h1>Tree not found</h1><p>That ancestor is not in the public family book.</p><p><a href="#people">Return to the directory</a></p></div>';
      return;
    }
    var html = "";
    html += '<nav class="crumb"><a href="#home">Home</a><span>/</span><a href="' + personHref(person.id) + '">' + escapeHtml(person.name) + '</a><span>/</span><span>Ancestor tree</span></nav>';
    html += '<section class="tree-hero">';
    html += badge(person.line);
    html += "<h1>Ancestor tree</h1>";
    html += "<p>Four generations beginning with <strong>" + escapeHtml(person.name) + "</strong>. Tap a name to open the profile, or use Center to rebuild the tree around that ancestor.</p>";
    html += '<div class="btn-row"><a class="btn btn-primary" href="' + personHref(person.id) + '">Open profile</a></div>';
    html += "</section>";
    html += '<p class="tree-hint">Swipe or scroll sideways to see every branch of the tree.</p>';
    html += '<div class="tree-scroll" id="tree-scroll">';
    html += renderPedigreeNode(person, 1, 4, true);
    html += "</div>";
    app.innerHTML = html;

    var scroll = document.getElementById("tree-scroll");
    scroll.addEventListener("click", function (ev) {
      var recenter = ev.target.closest("[data-recenter]");
      if (recenter) {
        ev.preventDefault();
        location.hash = treeHref(recenter.getAttribute("data-recenter"));
        return;
      }
      if (ev.target.closest("a")) return;
      var card = ev.target.closest("[data-tree-id]");
      if (card) location.hash = treeHref(card.getAttribute("data-tree-id"));
    });
    scroll.addEventListener("keydown", function (ev) {
      if (ev.key !== "Enter" && ev.key !== " ") return;
      var card = ev.target.closest("[data-tree-id]");
      if (!card) return;
      ev.preventDefault();
      location.hash = treeHref(card.getAttribute("data-tree-id"));
    });
    var root = scroll.querySelector(".ped-card.is-root");
    if (root) {
      var rootRect = root.getBoundingClientRect();
      var scrollRect = scroll.getBoundingClientRect();
      scroll.scrollLeft += (rootRect.left + rootRect.width / 2) - (scrollRect.left + scrollRect.width / 2);
    }
  }

  function peopleQueryFromRoute(route) {
    return {
      q: route.params.get("q") || "",
      line: route.params.get("line") || "all",
      surname: route.params.get("surname") || ""
    };
  }

  function peopleHash(opts) {
    var params = new URLSearchParams();
    if (opts.q) params.set("q", opts.q);
    if (opts.line && opts.line !== "all") params.set("line", opts.line);
    if (opts.surname) params.set("surname", opts.surname);
    var qs = params.toString();
    return "#people" + (qs ? "?" + qs : "");
  }

  function renderPeople(route) {
    var opts = peopleQueryFromRoute(route);
    var html = "";
    html += '<nav class="crumb"><a href="#home">Home</a><span>/</span><span>Ancestors</span></nav>';
    html += '<section class="profile-hero"><h1>Ancestor directory</h1>';
    html += "<p>Browse by surname, filter by family line, or search by name, year, or place. Every person listed here has passed away.</p></section>";
    html += '<div class="toolbar">';
    html += '<label class="search-label" for="people-search">Search the directory</label>';
    html += '<input class="search-input" id="people-search" type="search" value="' + escapeHtml(opts.q) + '" placeholder="Name, year, or place">';
    html += '<div class="chip-row" id="line-filters">';
    ["all"].concat(LINES).concat(["Extended"]).forEach(function (line) {
      var label = line === "all" ? "All lines" : line;
      html += '<button type="button" class="chip" data-line="' + escapeHtml(line) + '" aria-pressed="' + (opts.line === line ? "true" : "false") + '">' + escapeHtml(label) + "</button>";
    });
    html += "</div></div>";

    var showIndex = !opts.q && !opts.surname;
    if (showIndex) {
      var surnames = Object.keys(state.surnameMap).sort(function (a, b) { return a.localeCompare(b); });
      if (opts.line !== "all") {
        surnames = surnames.filter(function (surname) {
          return state.surnameMap[surname].some(function (p) { return p.line === opts.line; });
        });
      }
      var letters = {};
      surnames.forEach(function (surname) {
        var letter = (surname.charAt(0) || "#").toUpperCase();
        if (!/[A-Z]/.test(letter)) letter = "#";
        if (!letters[letter]) letters[letter] = [];
        var count = state.surnameMap[surname].filter(function (p) {
          return opts.line === "all" || p.line === opts.line;
        }).length;
        letters[letter].push({ surname: surname, count: count });
      });
      html += '<div class="letter-row" style="margin-bottom:14px">';
      Object.keys(letters).sort().forEach(function (letter) {
        html += '<button type="button" class="letter-btn" data-jump="surname-' + letter + '">' + letter + "</button>";
      });
      html += "</div>";
      html += '<div class="surname-index">';
      Object.keys(letters).sort().forEach(function (letter) {
        html += '<section class="surname-group" id="surname-' + letter + '"><h3>' + letter + "</h3><div class=\"surname-list\">";
        letters[letter].forEach(function (item) {
          html += '<a class="surname-btn" href="' + peopleHash({ q: "", line: opts.line, surname: item.surname }) + '"><span>' + escapeHtml(item.surname) + "</span><span>" + item.count + "</span></a>";
        });
        html += "</div></section>";
      });
      html += "</div>";
    } else {
      var matches = searchPeople(opts.q, opts.line).filter(function (p) {
        if (!opts.surname) return true;
        return (p.surname || "Unknown surname") === opts.surname;
      });
      html += '<p class="section-lead">' + matches.length + " ancestor" + (matches.length === 1 ? "" : "s");
      if (opts.surname) html += " named " + escapeHtml(opts.surname);
      html += '. <a href="' + peopleHash({ q: "", line: opts.line, surname: "" }) + '">Back to surname index</a></p>';
      html += '<div class="people-list">';
      if (!matches.length) html += '<div class="empty">No ancestors match these filters.</div>';
      matches.forEach(function (p) {
        html += '<a class="person-row" href="' + personHref(p.id) + '"><strong>' + escapeHtml(p.name) + "</strong>";
        html += '<div class="meta">' + escapeHtml(lifespan(p)) + " · " + escapeHtml(p.line);
        if (p.birth_place) html += " · " + escapeHtml(p.birth_place);
        html += "</div></a>";
      });
      html += "</div>";
    }

    app.innerHTML = html;

    var input = document.getElementById("people-search");
    var timer = null;
    if (opts.q) {
      input.focus();
      var len = input.value.length;
      input.setSelectionRange(len, len);
    }
    input.addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        location.hash = peopleHash({ q: input.value.trim(), line: opts.line, surname: "" });
      }, 120);
    });
    document.getElementById("line-filters").addEventListener("click", function (ev) {
      var btn = ev.target.closest("[data-line]");
      if (!btn) return;
      location.hash = peopleHash({ q: opts.q, line: btn.getAttribute("data-line"), surname: opts.surname });
    });
    app.querySelectorAll("[data-jump]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var target = document.getElementById(btn.getAttribute("data-jump"));
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }

  function routeLineFromStories() {
    var route = parseRoute();
    var line = route.params.get("line") || "";
    return LINES.indexOf(line) >= 0 ? line : "";
  }

  function renderStories() {
    var onlyLine = routeLineFromStories();
    var html = "";
    html += '<nav class="crumb"><a href="#home">Home</a><span>/</span><span>Stories</span></nav>';
    html += '<section class="reader-hero"><h1>Family stories</h1>';
    html += "<p>Thirty-three narrative chapters follow the five family lines. Open a chapter and read at your own pace.</p>";
    html += '<div class="chip-row" style="margin-top:12px">';
    html += '<a class="chip" href="#stories" aria-pressed="' + (!onlyLine ? "true" : "false") + '">All lines</a>';
    LINES.forEach(function (line) {
      html += '<a class="chip" href="#stories?line=' + encodeURIComponent(line) + '" aria-pressed="' + (onlyLine === line ? "true" : "false") + '">' + escapeHtml(line) + "</a>";
    });
    html += "</div></section>";
    html += '<div class="story-groups">';
    LINES.forEach(function (line) {
      if (onlyLine && onlyLine !== line) return;
      var chapters = state.chapters.chapters.filter(function (ch) { return ch.line === line; });
      html += '<section class="section" id="line-' + escapeHtml(line) + '"><h2>' + escapeHtml(line) + " line</h2><div class=\"story-list\">";
      chapters.forEach(function (ch) {
        var slug = slugFromFilename(ch.filename);
        html += '<article class="story-card">';
        html += badge(line);
        html += "<h3>Chapter " + ch.chapter_number + ": " + escapeHtml(ch.title.replace(/^Chapter \d+:\s*/, "")) + "</h3>";
        if (ch.subtitle) html += '<p class="meta">' + escapeHtml(ch.subtitle) + "</p>";
        html += "<p>" + escapeHtml(ch.summary) + "</p>";
        html += '<a class="btn btn-primary" href="' + storyHref(slug) + '">Read chapter</a>';
        html += "</article>";
      });
      html += "</div></section>";
    });
    html += "</div>";
    app.innerHTML = html;
  }

  function loadChapter(slug) {
    if (state.chapterCache[slug]) return Promise.resolve(state.chapterCache[slug]);
    return fetch("./chapters/" + encodeURIComponent(slug) + ".html").then(function (res) {
      if (!res.ok) throw new Error("Chapter missing");
      return res.text();
    }).then(function (html) {
      state.chapterCache[slug] = html;
      return html;
    });
  }

  function renderStory(slug) {
    var chapter = chapterBySlug(slug);
    if (!chapter) {
      app.innerHTML = '<div class="error-box"><h1>Chapter not found</h1><p><a href="#stories">Return to the story list</a></p></div>';
      return;
    }
    var chapters = state.chapters.chapters;
    var index = chapters.indexOf(chapter);
    var prev = index > 0 ? chapters[index - 1] : null;
    var next = index < chapters.length - 1 ? chapters[index + 1] : null;
    app.innerHTML = '<div class="reader"><p class="loading">Opening the chapter…</p></div>';
    loadChapter(slug).then(function (body) {
      var html = '<div class="reader">';
      html += '<nav class="crumb"><a href="#home">Home</a><span>/</span><a href="#stories">Stories</a><span>/</span><span>' + escapeHtml(chapter.line) + "</span></nav>";
      html += '<section class="reader-hero">';
      html += badge(chapter.line);
      html += "<h1>" + escapeHtml(chapter.title) + "</h1>";
      if (chapter.subtitle) html += "<p>" + escapeHtml(chapter.subtitle) + "</p>";
      html += '<p class="meta">Chapter ' + chapter.chapter_number + " of the " + escapeHtml(chapter.line) + " line · " + chapter.word_count + " words</p>";
      html += "</section>";
      html += '<div class="reader-nav">';
      html += prev ? '<a class="btn" href="' + storyHref(slugFromFilename(prev.filename)) + '">← Previous</a>' : "<span></span>";
      html += next ? '<a class="btn" href="' + storyHref(slugFromFilename(next.filename)) + '">Next →</a>' : "<span></span>";
      html += "</div>";
      html += body;
      html += '<div class="reader-nav">';
      html += prev ? '<a class="btn" href="' + storyHref(slugFromFilename(prev.filename)) + '">← Previous</a>' : "<span></span>";
      html += next ? '<a class="btn" href="' + storyHref(slugFromFilename(next.filename)) + '">Next →</a>' : "<span></span>";
      html += "</div></div>";
      app.innerHTML = html;
      var body = app.querySelector(".chapter-body");
      if (body) {
        var chapterTitle = body.querySelector("h1");
        if (chapterTitle) chapterTitle.hidden = true;
        var firstPara = body.querySelector("p");
        if (firstPara && firstPara.children.length === 1 && firstPara.firstElementChild && firstPara.firstElementChild.tagName === "EM") {
          firstPara.hidden = true;
        }
      }
      document.title = chapter.title + " · The Much & Malo Family History";
    }).catch(function () {
      app.innerHTML = '<div class="error-box"><h1>Chapter could not be opened</h1><p><a href="#stories">Return to the story list</a></p></div>';
    });
  }

  function renderRoute() {
    var route = parseRoute();
    setNav(route.name);
    closeNav();
    document.title = "The Much & Malo Family History";
    if (route.name === "home") renderHome();
    else if (route.name === "people") renderPeople(route);
    else if (route.name === "person") renderPerson(decodeURIComponent(route.id));
    else if (route.name === "tree") renderTree(decodeURIComponent(route.id));
    else if (route.name === "stories") renderStories();
    else if (route.name === "story") renderStory(decodeURIComponent(route.id));
    else {
      app.innerHTML = '<div class="error-box"><h1>Page not found</h1><p><a href="#home">Return home</a></p></div>';
    }
    window.scrollTo(0, 0);
    var main = document.getElementById("main");
    if (main) main.focus({ preventScroll: true });
  }

  function boot() {
    restoreFont();
    document.getElementById("font-down").addEventListener("click", function () {
      applyFont(state.fontIndex - 1);
    });
    document.getElementById("font-up").addEventListener("click", function () {
      applyFont(state.fontIndex + 1);
    });
    navToggle.addEventListener("click", function () {
      var open = !nav.classList.contains("open");
      nav.classList.toggle("open", open);
      navToggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    nav.addEventListener("click", function (ev) {
      if (ev.target.closest("a")) closeNav();
    });

    Promise.all([
      fetch("./data/family-data.json").then(function (res) {
        if (!res.ok) throw new Error("family data");
        return res.json();
      }),
      fetch("./data/chapters-index.json").then(function (res) {
        if (!res.ok) throw new Error("chapters");
        return res.json();
      })
    ]).then(function (pair) {
      state.data = pair[0];
      state.chapters = pair[1];
      buildIndexes();
      if (!location.hash) history.replaceState(null, "", "#home");
      renderRoute();
      window.addEventListener("hashchange", renderRoute);
    }).catch(function () {
      app.innerHTML = '<div class="error-box"><h1>The family book could not be opened</h1><p>Please refresh the page. If you are viewing files directly, open this site through a web server so the family data can load.</p></div>';
    });
  }

  boot();
})();
