/* ==========================================================================
   PAB cyfrowa – wersja Google Sites
   pnb.js – uzupełnianie i generowanie 34 wzorów PnB (PB-1 … PB-19).

   Wzory są opisane w wygenerowanym pliku js/pnb-data.js. Ich surowe pliki
   DOCX są kopiowane do katalogu pnb/ przez sites/build_site.py.
   ========================================================================== */
(function () {
  "use strict";

  const DATA = window.PAB_PNB || { version: "1.9.20", templates: [] };
  const TEMPLATES = DATA.templates || [];

  function esc(value) {
    return String(value === undefined || value === null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function templates() {
    return TEMPLATES;
  }

  function template(id) {
    return TEMPLATES.find(function (t) { return t.id === id; }) || null;
  }

  function isKind(id) {
    return !!template(id);
  }

  function storageKey(tpl, field) {
    return tpl.id + "__" + field.key;
  }

  function pathValue(project, path) {
    if (!project || !path) return "";
    return path.split(".").reduce(function (value, key) {
      return value && value[key] !== undefined && value[key] !== null ? value[key] : "";
    }, project);
  }

  function addressPart(address, part) {
    const raw = String(address || "").trim();
    if (!raw) return "";
    const pieces = raw.split(/[\n;,]+/).map(function (x) { return x.trim(); }).filter(Boolean);
    const lower = String(part || "").toLowerCase();
    if (lower === "kod pocztowy") {
      const found = raw.match(/\d{2}-\d{3}/);
      return found ? found[0] : "";
    }
    if (lower === "ulica") {
      const found = pieces.find(function (x) { return /^(ul\.|ulica\b)/i.test(x); }) || pieces[0] || "";
      return found.replace(/\s+\d+\s*[a-zA-Z]?(?:\s*\/\s*\d+[a-zA-Z]?)?$/, "").trim();
    }
    if (lower === "nr domu") {
      const street = pieces.find(function (x) { return /^(ul\.|ulica\b)/i.test(x); }) || pieces[0] || "";
      const found = street.match(/\d+\s*[a-zA-Z]?(?:\s*\/\s*\d+[a-zA-Z]?)?/);
      return found ? found[0] : "";
    }
    if (lower === "miejscowość") {
      const afterPostal = raw.match(/\d{2}-\d{3}\s+([A-ZĄĆĘŁŃÓŚŹŻ][^,;\n]+)/);
      if (afterPostal) return afterPostal[1].trim();
      return pieces.length > 1 ? pieces[pieces.length - 1] : pieces[0];
    }
    if (lower === "kraj") {
      const found = raw.match(/\b(Polska|Polsce|Poland)\b/i);
      return found ? found[1].replace(/Polsce/i, "Polska").replace(/Poland/i, "Polska") : "";
    }
    if (lower === "poczta") {
      const found = raw.match(/Poczta\s*:?\s*([^,;\n]+)/i);
      return found ? found[1].trim() : "";
    }
    const direct = {
      "województwo": /(woj\.|województwo)/i,
      "powiat": /powiat/i,
      "gmina": /gmina/i,
      "nr lokalu": /lokal/i,
    }[lower];
    if (direct) {
      const found = pieces.find(function (x) { return direct.test(x); });
      if (found) return found.replace(/^(woj\.|województwo|powiat|gmina|lokal)\s*:?\s*/i, "").trim();
    }
    return "";
  }

  function sourceValue(project, field) {
    const source = field.source;
    if (!source) return "";
    const value = pathValue(project, source.path);
    if (source.part) return addressPart(value, source.part);
    return value;
  }

  function stored(project, tpl, field) {
    const bag = (project && project.pnb) || {};
    return bag[storageKey(tpl, field)];
  }

  function value(project, tpl, field) {
    const saved = stored(project, tpl, field);
    if (field.kind === "checks") {
      return Array.isArray(saved) ? saved : [];
    }
    if (saved !== undefined && saved !== null && String(saved) !== "") return saved;
    return sourceValue(project, field);
  }

  /** Uzupełnia puste pola wzoru danymi z bieżącego projektu. */
  function fill(project, id) {
    const tpl = template(id);
    if (!tpl) return 0;
    if (!project.pnb) project.pnb = {};
    let count = 0;
    tpl.fields.forEach(function (field) {
      if (field.kind === "checks") return;
      const key = storageKey(tpl, field);
      const current = project.pnb[key];
      if (current === undefined || current === null || String(current) === "") {
        const found = sourceValue(project, field);
        if (String(found || "").trim()) {
          project.pnb[key] = found;
          count += 1;
        }
      }
    });
    return count;
  }

  function clear(project, id) {
    const tpl = template(id);
    if (!tpl || !project.pnb) return 0;
    let count = 0;
    tpl.fields.forEach(function (field) {
      const key = storageKey(tpl, field);
      if (project.pnb[key] !== undefined) {
        delete project.pnb[key];
        count += 1;
      }
    });
    return count;
  }

  function today() {
    const now = new Date();
    const pad = function (n) { return String(n).padStart(2, "0"); };
    return pad(now.getDate()) + "." + pad(now.getMonth() + 1) + "." + now.getFullYear();
  }

  function formatDate(value) {
    const text = String(value || "").trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text.split("-").reverse().join(".") : text;
  }

  function build(id, project) {
    const tpl = template(id);
    if (!tpl) throw new Error("Nie znaleziono wzoru PnB: " + id);
    const blocks = [{ t: "h1", x: tpl.title + (tpl.code ? " (" + tpl.code + ")" : "") }];
    if (tpl.basis) blocks.push({ t: "note", x: tpl.basis });
    const heading = { t: "h2", x: "Dane do uzupełnienia" };
    blocks.push(heading);
    let lastGroup = null;
    tpl.fields.forEach(function (field) {
      if (field.group && field.group !== lastGroup) {
        lastGroup = field.group;
        blocks.push({ t: "h2", x: field.group });
      }
      if (field.kind === "checks") {
        const selected = value(project, tpl, field);
        const marks = (field.options || []).map(function (option) {
          return (selected.indexOf(option) >= 0 ? "☒ " : "☐ ") + option;
        }).join("    ");
        blocks.push({ t: "p", x: field.label + ": " + marks });
        return;
      }
      const filled = String(value(project, tpl, field) || "").trim();
      blocks.push({ t: "p", x: field.label + ": " + (filled || "……………………………………………………") });
    });
    const meta = project && project.meta ? project.meta : {};
    const ogolne = (project && project.ogolne) || {};
    const place = ogolne.miejscowosc ||
      addressPart(ogolne.inwestor_adres, "miejscowość") ||
      addressPart(ogolne.adres, "miejscowość");
    blocks.push({ t: "sign", lines: [
      place,
      "Data: " + (formatDate(ogolne.data) || today()),
    ] });
    return {
      kind: tpl.id,
      title: tpl.title,
      element: tpl.code || "WZORY PNB",
      blocks: blocks,
      meta: {
        cover: false,
        toc: false,
        motyw: meta.motyw || "motyw-1",
        nazwa: (project && project.ogolne && project.ogolne.nazwa) || "",
      },
    };
  }

  function filename(id, project) {
    const tpl = template(id);
    const base = tpl ? (tpl.code || tpl.title) : "PnB";
    const safe = String(base)
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return "PnB-" + (safe || "wzor") + "-" + today().replace(/\./g, "-");
  }

  function rawHref(tpl) {
    return "pnb/" + encodeURIComponent(tpl.file);
  }

  window.PABPnb = {
    version: DATA.version,
    templates: templates,
    template: template,
    isKind: isKind,
    storageKey: storageKey,
    value: value,
    fill: fill,
    clear: clear,
    build: build,
    filename: filename,
    rawHref: rawHref,
    esc: esc,
  };
})();
