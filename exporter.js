/* Artistry Site Plan — export (pdf-lib). The survey page is copied as-is (vectors stay vectors) and the plan is drawn on top as real PDF vectors and text. */
(function (root) {
  "use strict";
  var S = root.SPScene;
  var cache = {};
  function fetchBytes(url) {
    if (!cache[url]) cache[url] = fetch(url).then(function (r) { if (!r.ok) throw new Error("fetch " + url); return r.arrayBuffer(); }).catch(function (e) { delete cache[url]; throw e; });
    return cache[url];
  }
  var pdfjsPromise = null;
  function loadPdfjs() {
    if (!pdfjsPromise) {
      pdfjsPromise = import("./vendor/pdf.min.mjs").then(function (lib) {
        lib.GlobalWorkerOptions.workerSrc = new URL("./vendor/pdf.worker.min.mjs", document.baseURI).href;
        return lib;
      }).catch(function (e) { pdfjsPromise = null; throw e; });
    }
    return pdfjsPromise;
  }
  function clean(s) { return String(s || "").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim(); }
  function fileBase(client) {
    var parts = ["Artistry Pavers Site Plan"];
    if (clean(client && client.name)) parts.push(clean(client.name));
    if (clean(client && client.street)) parts.push(clean(client.street));
    return parts.join(" - ");
  }
  function dateText(d) {
    d = d || new Date();
    return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" });
  }
  function col(hex) { var c = S.hexToRgb(hex); return PDFLib.rgb(c[0] / 255, c[1] / 255, c[2] / 255); }
  function n(v) { return (Math.round(v * 1000) / 1000).toString(); }
  function subsToSvg(subs) {
    var d = [];
    subs.forEach(function (cmds) {
      cmds.forEach(function (c) {
        if (c.c === "M") d.push("M" + n(c.x) + " " + n(c.y));
        else if (c.c === "L") d.push("L" + n(c.x) + " " + n(c.y));
        else if (c.c === "A") {
          // Split big arcs in two so every SVG arc is < 180deg (more robust in converters)
          if (Math.abs(c.a1 - c.a0) > Math.PI * 0.9) {
            var am = (c.a0 + c.a1) / 2, mx = c.cx + c.r * Math.cos(am), my = c.cy + c.r * Math.sin(am);
            d.push("A" + n(c.r) + " " + n(c.r) + " 0 0 " + c.sweep + " " + n(mx) + " " + n(my));
          }
          d.push("A" + n(c.r) + " " + n(c.r) + " 0 0 " + c.sweep + " " + n(c.x) + " " + n(c.y));
        } else if (c.c === "Z") d.push("Z");
      });
    });
    return d.join(" ");
  }
  function roundRectSvg(x, y, w, h, r) {
    r = Math.max(0, Math.min(r || 0, w / 2, h / 2));
    if (!r) return "M" + n(x) + " " + n(y) + " H" + n(x + w) + " V" + n(y + h) + " H" + n(x) + " Z";
    return "M" + n(x + r) + " " + n(y) + " H" + n(x + w - r) + " A" + n(r) + " " + n(r) + " 0 0 1 " + n(x + w) + " " + n(y + r) +
      " V" + n(y + h - r) + " A" + n(r) + " " + n(r) + " 0 0 1 " + n(x + w - r) + " " + n(y + h) +
      " H" + n(x + r) + " A" + n(r) + " " + n(r) + " 0 0 1 " + n(x) + " " + n(y + h - r) +
      " V" + n(y + r) + " A" + n(r) + " " + n(r) + " 0 0 1 " + n(x + r) + " " + n(y) + " Z";
  }
  // text placement shared with the canvas renderer
  function textLayout(p, tw) {
    var dx = p.align === "left" ? 0 : p.align === "right" ? -tw : -tw / 2, dy = p.size * 0.35;
    var c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0);
    return { x: p.x + dx * c - dy * s, y: p.y + dx * s + dy * c, dx: dx, c: c, s: s };
  }
  function bgCorners(p, tw) {
    var L = textLayout(p, tw), pad = p.bg.pad || 0, x0 = L.dx - pad, x1 = L.dx + tw + pad, y0 = -p.size * 0.62, y1 = p.size * 0.62;
    return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(function (q) { return { x: p.x + q[0] * L.c - q[1] * L.s, y: p.y + q[0] * L.s + q[1] * L.c }; });
  }

  async function buildPdf(plan, src, options) {
    options = options || {};
    var L = PDFLib, doc = await L.PDFDocument.create();
    doc.registerFontkit(window.fontkit);
    var fb = await Promise.all([fetchBytes("./assets/fonts/LiberationSans-Regular.ttf"), fetchBytes("./assets/fonts/LiberationSans-Bold.ttf"), fetchBytes("./assets/mark.png")]);
    var reg = await doc.embedFont(fb[0], { subset: true }), bold = await doc.embedFont(fb[1], { subset: true });
    var mark = await doc.embedPng(fb[2]);
    var W = plan.source.w, H = plan.source.h;
    var page = doc.addPage([W, H]);
    if (plan.source.kind === "pdf") {
      var srcDoc = await L.PDFDocument.load(src.bytes, { ignoreEncryption: true, updateMetadata: false });
      var sp = srcDoc.getPage((plan.source.page || 1) - 1);
      var cb = sp.getCropBox(), mb = sp.getMediaBox();
      var left = Math.max(cb.x, mb.x), bottom = Math.max(cb.y, mb.y), right = Math.min(cb.x + cb.width, mb.x + mb.width), top = Math.min(cb.y + cb.height, mb.y + mb.height);
      var emb = await doc.embedPage(sp, { left: left, bottom: bottom, right: right, top: top });
      var bw = right - left, bh = top - bottom, rot = ((sp.getRotation().angle % 360) + 360) % 360;
      if (rot === 90) page.drawPage(emb, { x: 0, y: H, width: bw, height: bh, rotate: L.degrees(-90) });
      else if (rot === 180) page.drawPage(emb, { x: W, y: H, width: bw, height: bh, rotate: L.degrees(180) });
      else if (rot === 270) page.drawPage(emb, { x: W, y: 0, width: bw, height: bh, rotate: L.degrees(90) });
      else page.drawPage(emb, { x: 0, y: 0, width: bw, height: bh });
    } else {
      var img = /png/i.test(src.type || plan.source.mime || "") ? await doc.embedPng(src.bytes) : await doc.embedJpg(src.bytes);
      page.drawImage(img, { x: 0, y: 0, width: W, height: H });
    }
    var measure = function (t, size, b) { return (b ? bold : reg).widthOfTextAtSize(String(t || ""), size); };
    var sc = S.build(plan, { measure: measure, units: options.units, labelSize: options.labelSize, dateText: options.dateText || dateText() });
    sc.prims.forEach(function (p) {
      if (p.t === "path") {
        var d = subsToSvg(p.subs);
        if (p.fill) page.drawSvgPath(d, { x: 0, y: H, color: col(p.fill), opacity: p.fo != null ? p.fo : 1, borderWidth: 0 });
        if (p.stroke) page.drawSvgPath(d, { x: 0, y: H, borderColor: col(p.stroke), borderWidth: p.w, borderDashArray: p.dash || undefined, borderLineCap: p.cap === "round" ? L.LineCapStyle.Round : undefined });
      } else if (p.t === "line") {
        page.drawLine({ start: { x: p.x1, y: H - p.y1 }, end: { x: p.x2, y: H - p.y2 }, thickness: p.w, color: col(p.stroke), dashArray: p.dash || undefined, lineCap: L.LineCapStyle.Round });
      } else if (p.t === "rect") {
        var rd = roundRectSvg(p.x, p.y, p.w, p.h, p.rad);
        if (p.fill) page.drawSvgPath(rd, { x: 0, y: H, color: col(p.fill), opacity: p.fo != null ? p.fo : 1, borderWidth: 0 });
        if (p.stroke) page.drawSvgPath(rd, { x: 0, y: H, borderColor: col(p.stroke), borderWidth: p.sw || 1 });
      } else if (p.t === "text") {
        var f = p.bold ? bold : reg, tw = f.widthOfTextAtSize(p.s, p.size);
        if (p.bg) {
          var cs = bgCorners(p, tw), bd = "M" + cs.map(function (q) { return n(q.x) + " " + n(q.y); }).join(" L") + " Z";
          if (p.bg.fo !== 0) page.drawSvgPath(bd, { x: 0, y: H, color: col(p.bg.fill), opacity: p.bg.fo != null ? p.bg.fo : 1, borderWidth: 0 });
          if (p.bg.stroke) page.drawSvgPath(bd, { x: 0, y: H, borderColor: col(p.bg.stroke), borderWidth: p.bg.sw || 1 });
        }
        var tl = textLayout(p, tw);
        page.drawText(p.s, { x: tl.x, y: H - tl.y, size: p.size, font: f, color: col(p.color), rotate: L.degrees(-(p.rot || 0) * 180 / Math.PI) });
      } else if (p.t === "img" && p.key === "mark") {
        page.drawImage(mark, { x: p.x, y: H - p.y - p.h, width: p.w, height: p.h });
      }
    });
    var title = fileBase(plan.client);
    doc.setTitle(title);
    doc.setAuthor("Artistry Pavers LLC");
    doc.setSubject("Site plan" + (plan.client && plan.client.street ? " - " + plan.client.street : ""));
    doc.setCreator("Artistry Site Plan");
    doc.setProducer("Artistry Site Plan");
    var out = await doc.save({ useObjectStreams: true });
    return { bytes: out, name: title };
  }
  async function pdfToJpeg(bytes, maxPx) {
    var lib = await loadPdfjs();
    var pdf = await lib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
    var pg = await pdf.getPage(1), vp1 = pg.getViewport({ scale: 1 });
    var sc = Math.min((maxPx || 3600) / Math.max(vp1.width, vp1.height), 4);
    var vp = pg.getViewport({ scale: sc }), c = document.createElement("canvas");
    c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    var ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    await pg.render({ canvasContext: ctx, viewport: vp }).promise;
    pdf.destroy();
    return new Promise(function (res, rej) { c.toBlob(function (b) { b ? res(b) : rej(new Error("toBlob")); }, "image/jpeg", 0.92); });
  }
  root.SPExport = { buildPdf: buildPdf, pdfToJpeg: pdfToJpeg, fileBase: fileBase, loadPdfjs: loadPdfjs, fetchBytes: fetchBytes, textLayout: textLayout, bgCorners: bgCorners, dateText: dateText, clean: clean };
})(self);
