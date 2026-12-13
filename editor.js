/* Artistry Site Plan — plan editor: viewer (pdf.js, crisp at any zoom), tools, snapping, loupe, undo/redo. */
(function (root) {
  "use strict";
  var G = root.SPGeom, S = root.SPScene, X = root.SPExport;
  var $ = function (id) { return document.getElementById(id); };
  var COLORS = [
    { key: "pavers", c: "#d62828" }, { key: "travertine", c: "#1e6fd9" }, { key: "remove", c: "#6b7280" },
    { key: "green", c: "#2e7d32" }, { key: "orange", c: "#ef6c00" }, { key: "marble", c: "#8d6e63" }
  ];
  var MEASURE_TOOLS = { line: 1, shape: 1, cutout: 1, aggregate: 1, setback: 1, check: 1 };
  var cv, ctx, loupe, lctx, stage, dpr = 1, cssW = 0, cssH = 0;
  var E = null; // editor state
  var cb = {};  // callbacks from app.js
  var markImg = null;
  var fontReady = null;

  function uid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }
  function t(k, v) { return cb.t ? cb.t(k, v) : k; }
  function settings() { return cb.settings ? cb.settings() : { units: "ftin", labelSize: "m" }; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ---------- fonts (same font as the PDF so the layout matches) ---------- */
  function loadFonts() {
    if (fontReady) return fontReady;
    if (!("FontFace" in window)) return (fontReady = Promise.resolve());
    var faces = [new FontFace("SPSans", "url(assets/fonts/LiberationSans-Regular.ttf)", { weight: "400" }), new FontFace("SPSans", "url(assets/fonts/LiberationSans-Bold.ttf)", { weight: "700" })];
    fontReady = Promise.all(faces.map(function (f) { return f.load().then(function (ff) { document.fonts.add(ff); }); })).catch(function () {});
    return fontReady;
  }
  var mcache = {};
  function measure(text, size, bold) {
    var key = (bold ? "b" : "r") + text;
    var w = mcache[key];
    if (w == null) {
      var m = document.createElement("canvas").getContext("2d");
      m.font = (bold ? "700 " : "400 ") + "100px SPSans, Arial, sans-serif";
      w = m.measureText(String(text || "")).width / 100;
      mcache[key] = w;
    }
    return w * size;
  }

  /* ---------- view ---------- */
  function s2w(sx, sy) { return { x: (sx - E.view.tx) / E.view.z, y: (sy - E.view.ty) / E.view.z }; }
  function w2s(p) { return { x: p.x * E.view.z + E.view.tx, y: p.y * E.view.z + E.view.ty }; }
  function fit() {
    if (!E) return;
    var W = E.plan.source.w, H = E.plan.source.h, pad = 16;
    var z = Math.min((cssW - pad * 2) / W, (cssH - pad * 2) / H);
    E.view = { z: z, tx: (cssW - W * z) / 2, ty: (cssH - H * z) / 2 };
    E.fitZ = z; viewChanged();
  }
  function zoomAt(sx, sy, factor) {
    var minZ = (E.fitZ || 0.1) * 0.25, maxZ = 60;
    var z = Math.max(minZ, Math.min(maxZ, E.view.z * factor)), f = z / E.view.z;
    E.view.tx = sx - (sx - E.view.tx) * f; E.view.ty = sy - (sy - E.view.ty) * f; E.view.z = z;
    viewChanged(); showZoom();
  }
  var zoomTimer = null;
  function showZoom() {
    var el = $("zoomtag"); el.textContent = Math.round(E.view.z * 100) + "%"; el.classList.add("show");
    clearTimeout(zoomTimer); zoomTimer = setTimeout(function () { el.classList.remove("show"); }, 900);
  }
  function viewChanged() { requestDraw(); schedulePatch(); }

  /* ---------- background: pdf.js page or image ---------- */
  var patchTimer = null, patchTask = null;
  function schedulePatch() {
    clearTimeout(patchTimer);
    if (!E || !E.page) return;
    patchTimer = setTimeout(renderPatch, 140);
  }
  function renderPatch() {
    if (!E || !E.page) return;
    var need = E.view.z * dpr;
    if (need <= E.baseScale * 1.05) { E.patch = null; requestDraw(); return; }
    if (patchTask) { try { patchTask.cancel(); } catch (e) {} patchTask = null; }
    var c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(cssW * dpr)); c.height = Math.max(1, Math.round(cssH * dpr));
    var pctx = c.getContext("2d");
    pctx.fillStyle = "#fff"; pctx.fillRect(0, 0, c.width, c.height);
    var v = { z: E.view.z, tx: E.view.tx, ty: E.view.ty };
    var vp = E.page.getViewport({ scale: v.z * dpr });
    var task = E.page.render({ canvasContext: pctx, viewport: vp, transform: [1, 0, 0, 1, v.tx * dpr, v.ty * dpr] });
    patchTask = task;
    task.promise.then(function () {
      if (patchTask !== task) return;
      patchTask = null;
      E.patch = { canvas: c, x: -v.tx / v.z, y: -v.ty / v.z, w: c.width / dpr / v.z, h: c.height / dpr / v.z };
      requestDraw();
    }, function () {});
  }

  /* ---------- drawing ---------- */
  var raf = 0;
  function requestDraw() { if (!raf) raf = requestAnimationFrame(function () { raf = 0; draw(); }); }
  function pathOnCtx(c, subs) {
    c.beginPath();
    subs.forEach(function (cmds) {
      cmds.forEach(function (k) {
        if (k.c === "M") c.moveTo(k.x, k.y);
        else if (k.c === "L") c.lineTo(k.x, k.y);
        else if (k.c === "A") c.arc(k.cx, k.cy, k.r, k.a0, k.a1, k.ccw);
        else if (k.c === "Z") c.closePath();
      });
    });
  }
  function roundRectPath(c, x, y, w, h, r) {
    r = Math.max(0, Math.min(r || 0, w / 2, h / 2));
    c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.arcTo(x + w, y, x + w, y + r, r); c.lineTo(x + w, y + h - r);
    c.arcTo(x + w, y + h, x + w - r, y + h, r); c.lineTo(x + r, y + h); c.arcTo(x, y + h, x, y + h - r, r); c.lineTo(x, y + r); c.arcTo(x, y, x + r, y, r); c.closePath();
  }
  function drawPrims(c, prims) {
    prims.forEach(function (p) {
      c.save();
      if (p.t === "path") {
        pathOnCtx(c, p.subs);
        if (p.fill) { c.globalAlpha = p.fo != null ? p.fo : 1; c.fillStyle = p.fill; c.fill(p.evenodd ? "evenodd" : "nonzero"); c.globalAlpha = 1; }
        if (p.stroke) { c.strokeStyle = p.stroke; c.lineWidth = p.w; c.lineJoin = p.join || "miter"; c.lineCap = p.cap || "butt"; c.setLineDash(p.dash || []); c.stroke(); }
      } else if (p.t === "line") {
        c.beginPath(); c.moveTo(p.x1, p.y1); c.lineTo(p.x2, p.y2); c.strokeStyle = p.stroke; c.lineWidth = p.w; c.lineCap = "round"; c.setLineDash(p.dash || []); c.stroke();
      } else if (p.t === "rect") {
        roundRectPath(c, p.x, p.y, p.w, p.h, p.rad);
        if (p.fill) { c.globalAlpha = p.fo != null ? p.fo : 1; c.fillStyle = p.fill; c.fill(); c.globalAlpha = 1; }
        if (p.stroke) { c.strokeStyle = p.stroke; c.lineWidth = p.sw || 1; c.stroke(); }
      } else if (p.t === "text") {
        var tw = measure(p.s, p.size, p.bold);
        if (p.bg) {
          var cs = X.bgCorners(p, tw);
          c.beginPath(); c.moveTo(cs[0].x, cs[0].y); for (var i = 1; i < 4; i++) c.lineTo(cs[i].x, cs[i].y); c.closePath();
          c.globalAlpha = p.bg.fo != null ? p.bg.fo : 1; c.fillStyle = p.bg.fill; c.fill(); c.globalAlpha = 1;
          if (p.bg.stroke) { c.strokeStyle = p.bg.stroke; c.lineWidth = p.bg.sw || 1; c.stroke(); }
        }
        var L = X.textLayout(p, tw);
        c.translate(L.x, L.y); c.rotate(p.rot || 0);
        c.font = (p.bold ? "700 " : "400 ") + p.size + "px SPSans, Arial, sans-serif";
        c.textBaseline = "alphabetic"; c.textAlign = "left"; c.fillStyle = p.color;
        c.fillText(p.s, 0, 0);
      } else if (p.t === "img" && p.key === "mark" && markImg && markImg.complete) {
        c.drawImage(markImg, p.x, p.y, p.w, p.h);
      }
      c.restore();
    });
  }
  function sceneNow() {
    var s = settings();
    E.scene = S.build(E.plan, { measure: measure, units: s.units, labelSize: s.labelSize, dateText: X.dateText() });
    return E.scene;
  }
  function draw() {
    if (!E || !ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = document.body.classList.contains("light") ? "#c9d1cb" : "#1a201c";
    ctx.fillRect(0, 0, cssW, cssH);
    var W = E.plan.source.w, H = E.plan.source.h, v = E.view;
    ctx.save();
    ctx.translate(v.tx, v.ty); ctx.scale(v.z, v.z);
    ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = 14; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H); ctx.shadowBlur = 0; ctx.shadowColor = "transparent";
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    if (E.base) ctx.drawImage(E.base, 0, 0, W, H);
    if (E.patch) {
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
      ctx.drawImage(E.patch.canvas, E.patch.x, E.patch.y, E.patch.w, E.patch.h); ctx.restore();
    }
    drawPrims(ctx, sceneNow().prims);
    ctx.restore();
    drawOverlay();
    if (E.loupe) drawLoupe();
  }
  function dot(p, r, fill, stroke, lw) {
    var s = w2s(p); ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); }
  }
  function screenLine(a, b, color, w, dash) {
    var A = w2s(a), B = w2s(b); ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y);
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.setLineDash(dash || []); ctx.stroke(); ctx.setLineDash([]);
  }
  function screenText(s, p, color) {
    var q = w2s(p); ctx.font = "700 14px SPSans, Arial, sans-serif"; var w = ctx.measureText(s).width;
    ctx.fillStyle = "rgba(0,0,0,.75)"; roundRectPath(ctx, q.x + 10, q.y - 30, w + 14, 24, 6); ctx.fill();
    ctx.fillStyle = color || "#fff"; ctx.textBaseline = "middle"; ctx.fillText(s, q.x + 17, q.y - 18);
  }
  function tempRingPath(pts, arcs, closed, color, w, dash) {
    if (!pts.length) return;
    var r = { pts: pts, arcs: arcs, closed: closed };
    var cmds = S.ringCmds(r);
    ctx.save(); ctx.translate(E.view.tx, E.view.ty); ctx.scale(E.view.z, E.view.z);
    pathOnCtx(ctx, [cmds]); ctx.strokeStyle = color; ctx.lineWidth = w / E.view.z; ctx.setLineDash((dash || []).map(function (d) { return d / E.view.z; })); ctx.lineJoin = "round"; ctx.stroke();
    ctx.restore();
  }
  function drawOverlay() {
    var sel = E.sel, k = S.ftPer(E.plan), units = settings().units;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // vertex dots: all shapes faintly while a drawing tool is active, the selected shape strongly
    var showAll = E.tool !== "select" || !!E.dragging;
    E.plan.shapes.forEach(function (sh) {
      var selected = sel && sel.shapeId === sh.id;
      if (!showAll && !selected) return;
      [sh.ring].concat(sh.holes || []).forEach(function (r) {
        r.pts.forEach(function (p, i) {
          var isSelV = selected && sel.v && sel.v.ring === (r === sh.ring ? -1 : sh.holes.indexOf(r)) && sel.v.i === i;
          dot(p, selected ? (isSelV ? 8 : 6) : 3.5, isSelV ? "#ffd54f" : "#fff", sh.color || "#d62828", selected ? 2.5 : 1.5);
        });
        if (selected && E.tool === "select") {
          for (var i = 0; i < G.segCount(r); i++) {
            var m = G.segPoint(r, i, 0.5), s = w2s(m);
            ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.PI / 4);
            ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.strokeStyle = sh.color || "#d62828"; ctx.lineWidth = 2;
            ctx.fillRect(-4.5, -4.5, 9, 9); ctx.strokeRect(-4.5, -4.5, 9, 9); ctx.restore();
          }
        }
      });
    });
    // selected segment highlight (aggregate picking)
    if (E.tool === "aggregate") {
      E.aggSel.forEach(function (ref) {
        var r = refRing(ref); if (!r) return;
        var a = G.segPoint(r, ref.i, 0), cmds = [];
        for (var j = 0; j <= 24; j++) { var q = G.segPoint(r, ref.i, j / 24); cmds.push(q); }
        ctx.beginPath(); cmds.forEach(function (q, j) { var s = w2s(q); if (j) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y); });
        ctx.strokeStyle = "rgba(123,31,162,.85)"; ctx.lineWidth = 7; ctx.lineCap = "round"; ctx.stroke();
      });
      if (E.aggSel.length && k) {
        var sum = 0; E.aggSel.forEach(function (ref) { var r = refRing(ref); if (r) sum += G.segLen(r, ref.i); });
        var last = E.aggSel[E.aggSel.length - 1], lr = refRing(last);
        if (lr) screenText("Σ " + G.fmtLen(sum * k, units) + "  (" + E.aggSel.length + ")", G.segPoint(lr, last.i, 0.5), "#e1bee7");
      }
    }
    // selected label / box outline
    if (sel && sel.hit) {
      var h = findHit(sel.hit);
      if (h) {
        ctx.save(); var c = w2s({ x: h.cx, y: h.cy }); ctx.translate(c.x, c.y); ctx.rotate(h.rot || 0);
        ctx.strokeStyle = "#ffb300"; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
        var hw = h.w * E.view.z / 2 + 4, hh = h.hh * E.view.z / 2 + 4; ctx.strokeRect(-hw, -hh, hw * 2, hh * 2); ctx.restore();
        if (h.type === "setback" && E.tool === "select") {
          var g = labelRotGrip(h);
          ctx.beginPath(); ctx.moveTo(g.e.x, g.e.y); ctx.lineTo(g.p.x, g.p.y); ctx.strokeStyle = "#ffb300"; ctx.lineWidth = 2; ctx.setLineDash([]); ctx.stroke();
          ctx.beginPath(); ctx.arc(g.p.x, g.p.y, 12, 0, Math.PI * 2); ctx.fillStyle = "#ffb300"; ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.5; ctx.stroke();
          ctx.strokeStyle = "#3b2a00"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(g.p.x, g.p.y, 5.5, -2.6, 1.6); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(g.p.x + 0.5, g.p.y + 8.2); ctx.lineTo(g.p.x + 4.2, g.p.y + 5); ctx.lineTo(g.p.x + 0.8, g.p.y + 2.2); ctx.stroke();
          var se = setbackEnd();
          if (se) { dot(se.a, 5, "#111", "#fff", 2.5); dot(se.b, 9, "#ffb300", "#fff", 2.5); }
        }
        if (h.type === "callout") {
          var chs = calloutHandles();
          if (chs) [chs.L, chs.R].forEach(function (g) {
            var q = w2s(g); ctx.beginPath(); ctx.arc(q.x, q.y, 11, 0, Math.PI * 2); ctx.fillStyle = "#ffb300"; ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.5; ctx.stroke();
            ctx.strokeStyle = "#3b2a00"; ctx.lineWidth = 2; ctx.beginPath();
            ctx.moveTo(q.x - 3, q.y - 4.5); ctx.lineTo(q.x - 3, q.y + 4.5); ctx.moveTo(q.x + 3, q.y - 4.5); ctx.lineTo(q.x + 3, q.y + 4.5); ctx.stroke();
          });
        }
        if (h.type === "north") { var rh = northHandle(); if (rh) { screenLine({ x: h.x0, y: h.y0 }, rh, "#ffb300", 2, [4, 3]); dot(rh, 9, "#ffb300", "#fff", 2); } }
      }
    }
    // in-progress drawing
    var d = E.draw, cur = E.cursor;
    if (d && (d.mode === "shape" || d.mode === "cutout" || d.mode === "line")) {
      var col = d.mode === "cutout" ? "#00897b" : defaultColor();
      tempRingPath(d.pts, d.arcs, false, col, 3);
      if (cur && d.pts.length) {
        var last = d.pts[d.pts.length - 1];
        if (d.pendingMid) {
          var A = G.arc3(last, d.pendingMid, cur.p);
          if (A) tempRingPath([last, cur.p], [{ b: G.bulgeFromMid(last, cur.p, d.pendingMid) }], false, col, 2, [8, 6]);
          else screenLine(last, cur.p, col, 2, [8, 6]);
          dot(d.pendingMid, 5, "#fff", col, 2);
        } else screenLine(last, cur.p, col, 2, [8, 6]);
        if (k) {
          var len = d.pendingMid ? (function () { var A2 = G.arc3(last, d.pendingMid, cur.p); return A2 ? A2.len : G.dist(last, cur.p); })() : G.dist(last, cur.p);
          screenText(G.fmtLen(len * k, units), cur.p);
        }
      }
      d.pts.forEach(function (p, i) { dot(p, i === 0 ? 7 : 5, i === 0 ? "#fff" : col, i === 0 ? col : "#fff", 2); });
    }
    if (d && (d.mode === "calibrate" || d.mode === "check" || d.mode === "setback" || d.mode === "callout")) {
      var c2 = d.mode === "calibrate" ? "#ffb300" : d.mode === "check" ? "#00e5ff" : "#111";
      d.pts.forEach(function (p) { dot(p, 6, c2, "#fff", 2); });
      if (cur && d.pts.length === 1) {
        var from = d.pts[0];
        screenLine(from, cur.p, c2, 2.5, [8, 5]);
        if (k && d.mode !== "callout") screenText(G.fmtLen(G.dist(from, cur.p) * k, units) + (d.mode === "setback" ? " setback" : ""), cur.p, d.mode === "check" ? "#80deea" : "#fff");
        else if (d.mode === "calibrate") screenText(t("calTapSecond"), cur.p);
      }
    }
    if (E.checkResult) {
      screenLine(E.checkResult.a, E.checkResult.b, "#00e5ff", 3);
      dot(E.checkResult.a, 5, "#00e5ff", "#fff", 2); dot(E.checkResult.b, 5, "#00e5ff", "#fff", 2);
      screenText(t("checkMeasures", { len: G.fmtLen(E.checkResult.ft, units) }), E.checkResult.b, "#80deea");
    }
    if (E.plan.scale && E.plan.scale.p1 && E.tool === "calibrate" && !d.pts.length) {
      screenLine(E.plan.scale.p1, E.plan.scale.p2, "#ffb300", 2, [6, 4]);
    }
    // snap indicator & cursor crosshair
    if (cur && E.tool !== "select") {
      var s = w2s(cur.p);
      if (cur.snap) { ctx.beginPath(); ctx.arc(s.x, s.y, 11, 0, Math.PI * 2); ctx.strokeStyle = "#00e676"; ctx.lineWidth = 2.5; ctx.stroke(); }
      if (E.pointerKind === "mouse" || E.loupe) {
        ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(s.x - 12, s.y); ctx.lineTo(s.x + 12, s.y); ctx.moveTo(s.x, s.y - 12); ctx.lineTo(s.x, s.y + 12); ctx.stroke();
        ctx.strokeStyle = "#000"; ctx.lineWidth = 1.2; ctx.stroke();
      }
    }
  }
  function drawLoupe() {
    var L = E.loupe, R = 75, mag = 2.6, src = R / mag;
    var lw = loupe.width = Math.round(150 * dpr), lh = loupe.height = Math.round(150 * dpr);
    lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.clearRect(0, 0, lw, lh);
    lctx.save(); lctx.beginPath(); lctx.arc(lw / 2, lh / 2, lw / 2 - 2 * dpr, 0, Math.PI * 2); lctx.clip();
    lctx.fillStyle = "#fff"; lctx.fillRect(0, 0, lw, lh);
    lctx.imageSmoothingEnabled = false;
    lctx.drawImage(cv, (L.sx - src) * dpr, (L.sy - src) * dpr, src * 2 * dpr, src * 2 * dpr, 0, 0, lw, lh);
    lctx.strokeStyle = "rgba(0,0,0,.85)"; lctx.lineWidth = 1.2 * dpr;
    lctx.beginPath(); lctx.moveTo(lw / 2, 8 * dpr); lctx.lineTo(lw / 2, lh / 2 - 6 * dpr); lctx.moveTo(lw / 2, lh / 2 + 6 * dpr); lctx.lineTo(lw / 2, lh - 8 * dpr);
    lctx.moveTo(8 * dpr, lh / 2); lctx.lineTo(lw / 2 - 6 * dpr, lh / 2); lctx.moveTo(lw / 2 + 6 * dpr, lh / 2); lctx.lineTo(lw - 8 * dpr, lh / 2); lctx.stroke();
    lctx.strokeStyle = "#ff1744"; lctx.lineWidth = 1.5 * dpr; lctx.beginPath(); lctx.arc(lw / 2, lh / 2, 3 * dpr, 0, Math.PI * 2); lctx.stroke();
    lctx.restore();
    lctx.strokeStyle = "#355e3b"; lctx.lineWidth = 3 * dpr; lctx.beginPath(); lctx.arc(lw / 2, lh / 2, lw / 2 - 2 * dpr, 0, Math.PI * 2); lctx.stroke();
    var x = L.sx - R, y = L.sy - R - 95;
    if (y < 4) { y = L.sy + 50; }
    x = Math.max(4, Math.min(cssW - 154, x));
    loupe.style.transform = "translate(" + x + "px," + y + "px)";
    loupe.classList.remove("hidden");
  }

  /* ---------- model helpers ---------- */
  function shapeById(id) { return E.plan.shapes.filter(function (s) { return s.id === id; })[0] || null; }
  function refRing(ref) { var sh = shapeById(ref.s); if (!sh) return null; var r = ref.h >= 0 ? (sh.holes || [])[ref.h] : sh.ring; return r && ref.i < G.segCount(r) ? r : null; }
  function findHit(h) {
    var hs = E.scene ? E.scene.hits : [];
    for (var i = 0; i < hs.length; i++) {
      var x = hs[i];
      if (x.type !== h.type) continue;
      if (x.type === "seglabel") { if (x.s === h.s && x.h === h.h && x.i === h.i) return x; }
      else if (x.id === h.id) return x;
    }
    return null;
  }
  /* ---------- callout look (width / text size / color) ---------- */
  var CSTYLE_KEY = "asp-callout-style";
  function lastCalloutStyle() {
    try {
      var o = JSON.parse(localStorage.getItem(CSTYLE_KEY) || "null"); if (!o || typeof o !== "object") return {};
      var st = S.calloutStyle(o), out = {};
      if (o.ts != null) out.ts = st.ts; if (o.tc) out.tc = st.tc; if (o.bg) out.bg = st.bg; if (o.al) out.al = st.al; if (o.w) out.w = st.w;
      return out;
    } catch (e) { return {}; }
  }
  function rememberCalloutStyle(co) {
    var st = S.calloutStyle(co);
    try { localStorage.setItem(CSTYLE_KEY, JSON.stringify({ ts: st.ts, tc: st.tc, bg: st.bg, al: st.al, w: st.w || 0 })); } catch (e) {}
  }
  var SBSTYLE_KEY = "asp-setback-style";
  function lastSetbackStyle() {
    try {
      var o = JSON.parse(localStorage.getItem(SBSTYLE_KEY) || "null"); if (!o || typeof o !== "object") return {};
      var st = S.setbackStyle(o), out = {};
      if (o.ts != null) out.ts = st.ts; if (o.tc) out.tc = st.tc; if (o.bg) out.bg = st.bg; if ("oc" in o) out.oc = st.oc;
      return out;
    } catch (e) { return {}; }
  }
  function rememberSetbackStyle(sb) {
    var st = S.setbackStyle(sb);
    try { localStorage.setItem(SBSTYLE_KEY, JSON.stringify({ ts: st.ts, tc: st.tc, bg: st.bg, oc: st.oc })); } catch (e) {}
  }
  // the free end of a setback goes exactly where he points (no snapping, so it never gets pulled off his aim); Angle lock / Shift gives 45-degree steps
  function setbackEndPoint(w, anchor) {
    var pt = { x: w.x, y: w.y };
    if (E.angleLock || E.shiftDown) pt = G.angleLock(anchor, w, 0, Math.PI / 4);
    return { p: pt, snap: null };
  }
  function setbackById(id) { return E.plan.setbacks.filter(function (x) { return x.id === id; })[0] || null; }
  // selected setback: the end point (drag to aim) and the rotate grip above its label
  function setbackEnd() {
    if (!E || E.tool !== "select" || !E.sel || !E.sel.hit || E.sel.hit.type !== "setback") return null;
    var sb = setbackById(E.sel.hit.id); return sb ? { sb: sb, a: sb.a, b: sb.b } : null;
  }
  function labelRotGrip(h) {
    var c = w2s({ x: h.cx, y: h.cy }), a = h.rot || 0, d = h.hh * E.view.z / 2 + 4, R = d + 30;
    return { c: c, e: { x: c.x + Math.sin(a) * d, y: c.y - Math.cos(a) * d }, p: { x: c.x + Math.sin(a) * R, y: c.y - Math.cos(a) * R } };
  }
  function selectedSetbackHit() { return E && E.tool === "select" && E.sel && E.sel.hit && E.sel.hit.type === "setback" ? findHit(E.sel.hit) : null; }
  function calloutById(id) { return E.plan.callouts.filter(function (x) { return x.id === id; })[0] || null; }
  // the two round grips on the sides of the selected callout (world coordinates)
  function calloutHandles() {
    if (!E || E.tool !== "select" || !E.sel || !E.sel.hit || E.sel.hit.type !== "callout") return null;
    var h = findHit(E.sel.hit); if (!h) return null;
    return { h: h, L: { side: -1, x: h.cx - h.w / 2, y: h.cy }, R: { side: 1, x: h.cx + h.w / 2, y: h.cy } };
  }
  function hitCalloutHandle(w) {
    var hs = calloutHandles(); if (!hs) return null;
    var best = null, bd = (tol() + 6) / E.view.z;
    [hs.L, hs.R].forEach(function (g) { var d = G.dist(g, w); if (d < bd) { bd = d; best = { g: g, h: hs.h }; } });
    return best;
  }
  function northHandle() {
    var h = findHit({ type: "north" }); if (!h) return null;
    var a = (E.plan.north.rot || 0) * Math.PI / 180;
    return { x: h.x0 + Math.sin(a) * h.R, y: h.y0 - Math.cos(a) * h.R };
  }
  function jobKey() { return (E.plan.setup && E.plan.setup.job) || "driveway"; }
  function jobLabel(job) {
    var j = job || jobKey();
    if (j === "other") return (E.plan.setup.jobOther || "Area").trim() || "Area";
    return { driveway: "Driveway", patio: "Patio", "pool deck": "Pool Deck", walkway: "Walkway" }[j] || "Area";
  }
  function defaultColor() { var m = E.plan.setup && E.plan.setup.newmat; return m === "travertine" ? "#1e6fd9" : "#d62828"; }
  function nextName(base) {
    var used = E.plan.shapes.map(function (s) { return s.name; });
    if (used.indexOf(base) < 0) return base;
    for (var i = 2; i < 99; i++) if (used.indexOf(base + " " + i) < 0) return base + " " + i;
    return base;
  }
  function newShape(ring) {
    var closed = ring.closed;
    return { id: uid(), kind: closed ? "area" : (ring.pts.length === 2 ? "line" : "path"), ring: ring, holes: [], color: defaultColor(), fillOpacity: 0.18,
      name: closed ? nextName(jobLabel()) : nextName("Line"), job: "", callout: "" };
  }
  var reverseRing = G.reverseRing;
  function snapState() { var p = E.plan; return clone({ scale: p.scale, shapes: p.shapes, aggs: p.aggs, callouts: p.callouts, setbacks: p.setbacks, north: p.north, summary: p.summary, badge: p.badge, totalsOnly: p.totalsOnly }); }
  function restore(s) { var c = clone(s); for (var k in c) E.plan[k] = c[k]; }
  function refreshAutoCallouts() {
    (E.plan.callouts || []).forEach(function (c) { if (c.auto !== false) c.text = shapeCalloutText(c.shapeId ? shapeById(c.shapeId) : null); });
  }
  function commit(silent) {
    refreshAutoCallouts();
    E.hist = E.hist.slice(0, E.hi + 1); E.hist.push(snapState()); if (E.hist.length > 150) E.hist.shift(); E.hi = E.hist.length - 1;
    E.dirty = true; if (!silent) changed();
  }
  function changed() { requestDraw(); updateChrome(); if (cb.onChange) cb.onChange(E.plan); }
  function undo() {
    if (E.draw && E.draw.pts.length && (E.draw.mode === "shape" || E.draw.mode === "cutout" || E.draw.mode === "line")) { undoPoint(); return; }
    if (E.hi <= 0) return; E.hi--; restore(E.hist[E.hi]); E.dirty = true; validateSel(); changed(); renderPanel();
  }
  function redo() { if (E.hi >= E.hist.length - 1) return; E.hi++; restore(E.hist[E.hi]); E.dirty = true; validateSel(); changed(); renderPanel(); }
  function validateSel() {
    if (!E.sel) return;
    if (E.sel.shapeId && !shapeById(E.sel.shapeId)) E.sel = null;
    else if (E.sel.hit && !findHitInPlan(E.sel.hit)) E.sel = null;
  }
  function findHitInPlan(h) {
    if (h.type === "callout") return E.plan.callouts.some(function (x) { return x.id === h.id; });
    if (h.type === "setback") return E.plan.setbacks.some(function (x) { return x.id === h.id; });
    if (h.type === "agg") return E.plan.aggs.some(function (x) { return x.id === h.id; });
    if (h.type === "north") return E.plan.north.show;
    if (h.type === "summary") return E.plan.summary.show;
    if (h.type === "badge") return E.plan.badge.show;
    return true;
  }

  /* ---------- snapping & hit tests ---------- */
  function tol(kind) { return (kind || E.pointerKind) === "mouse" ? 10 : 22; }
  function snapPoint(w, opts) {
    opts = opts || {};
    var best = null, bd = tol() / E.view.z;
    function consider(p, info) { var d = G.dist(p, w); if (d < bd) { bd = d; best = { p: { x: p.x, y: p.y }, snap: info }; } }
    E.plan.shapes.forEach(function (sh) {
      [sh.ring].concat(sh.holes || []).forEach(function (r, ri) {
        r.pts.forEach(function (p, i) {
          if (opts.skip && opts.skip.s === sh.id && opts.skip.ring === ri - 1 && opts.skip.i === i) return;
          consider(p, { s: sh.id, ring: ri - 1, i: i });
        });
      });
    });
    if (E.draw && E.draw.pts) E.draw.pts.forEach(function (p, i) { consider(p, { draft: true, i: i }); });
    if (best) return best;
    var p = { x: w.x, y: w.y };
    if (opts.lockFrom && (E.angleLock || E.shiftDown)) {
      var base = opts.lockBase != null ? opts.lockBase : 0;
      p = G.angleLock(opts.lockFrom, w, base, Math.PI / 4);
    }
    return { p: p, snap: null };
  }
  function hitVertex(w) {
    var best = null, bd = tol() / E.view.z;
    var order = E.plan.shapes.slice();
    if (E.sel && E.sel.shapeId) order.sort(function (a, b) { return (b.id === E.sel.shapeId) - (a.id === E.sel.shapeId); });
    order.forEach(function (sh) {
      [sh.ring].concat(sh.holes || []).forEach(function (r, ri) {
        r.pts.forEach(function (p, i) { var d = G.dist(p, w); if (d < bd - 1e-9) { bd = d; best = { s: sh.id, ring: ri - 1, i: i }; } });
      });
    });
    return best;
  }
  function hitMidHandle(w) {
    if (!E.sel || !E.sel.shapeId) return null;
    var sh = shapeById(E.sel.shapeId); if (!sh) return null;
    var best = null, bd = tol() / E.view.z;
    [sh.ring].concat(sh.holes || []).forEach(function (r, ri) {
      for (var i = 0; i < G.segCount(r); i++) { var m = G.segPoint(r, i, 0.5), d = G.dist(m, w); if (d < bd) { bd = d; best = { s: sh.id, ring: ri - 1, i: i }; } }
    });
    return best;
  }
  function hitLabel(w) {
    var hs = (E.scene ? E.scene.hits : []).slice().sort(function (a, b) { return b.z - a.z; });
    for (var i = 0; i < hs.length; i++) {
      var h = hs[i], c = Math.cos(-(h.rot || 0)), s = Math.sin(-(h.rot || 0));
      var dx = w.x - h.cx, dy = w.y - h.cy, lx = dx * c - dy * s, ly = dx * s + dy * c;
      var padW = (E.pointerKind === "mouse" ? 4 : 12) / E.view.z;
      if (Math.abs(lx) <= h.w / 2 + padW && Math.abs(ly) <= h.hh / 2 + padW) return h;
    }
    return null;
  }
  function hitSegment(w) {
    var best = null, bd = tol() / E.view.z;
    E.plan.shapes.forEach(function (sh) {
      [sh.ring].concat(sh.holes || []).forEach(function (r, ri) {
        for (var i = 0; i < G.segCount(r); i++) { var q = G.closestOnSeg(r, i, w); if (q.d < bd) { bd = q.d; best = { s: sh.id, h: ri - 1, i: i, p: q.p, t: q.t }; } }
      });
    });
    return best;
  }
  function hitShape(w) {
    var seg = hitSegment(w); if (seg) return { s: seg.s, seg: seg };
    for (var i = E.plan.shapes.length - 1; i >= 0; i--) if (G.pointInShape(w, E.plan.shapes[i])) return { s: E.plan.shapes[i].id };
    return null;
  }

  /* ---------- tools ---------- */
  function setTool(name) {
    if (!E) return;
    if (MEASURE_TOOLS[name] && !E.plan.scale) {
      cb.toast && cb.toast(t("needScale"), true);
      name = "calibrate";
    }
    E.tool = name; E.draw = { mode: name, pts: [], arcs: [], pendingMid: null, edge: null };
    if (name !== "aggregate") E.aggSel = [];
    if (name !== "check") E.checkResult = null;
    if (name !== "select") { E.sel = null; renderPanel(); }
    document.querySelectorAll("#toolbar [data-tool]").forEach(function (b) { var on = b.dataset.tool === name; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false"); });
    updateChrome(); requestDraw();
    if (cb.onTool) cb.onTool(name);
  }
  function hintText() {
    var d = E.draw, tool = E.tool;
    if (!E.plan.scale && tool !== "calibrate") return t("hNoScale");
    switch (tool) {
      case "calibrate": return d.pts.length ? t("hCal2") : t("hCal1");
      case "check": return d.pts.length ? t("hCheck2") : t("hCheck1");
      case "line": return d.pts.length ? t("hLine2") : t("hLine1");
      case "shape": return d.pendingMid ? t("hArcEnd") : E.arcMode ? t("hArcMid") : d.pts.length >= 3 ? t("hShape3") : d.pts.length ? t("hShape2") : t("hShape1");
      case "cutout": return d.pendingMid ? t("hArcEnd") : E.arcMode ? t("hArcMid") : d.pts.length ? t("hCut2") : t("hCut1");
      case "aggregate": return t("hAgg");
      case "setback": return d.pts.length ? t("hSet2") : t("hSet1");
      case "callout": return d.pts.length ? t("hCall2") : t("hCall1");
      case "delete": return t("hDel");
      default: return E.pointerKind === "mouse" ? t("hSelectMouse") : t("hSelectTouch");
    }
  }
  function updateChrome() {
    if (!E) return;
    $("hintbar").textContent = hintText();
    var sc = E.plan.scale, k = S.ftPer(E.plan);
    $("ed-scale").textContent = sc ? (sc.method === "preset" ? '1" = ' + sc.presetFt + "'" : t("calibrated") + ' · 1" ≈ ' + (Math.round(sc.ftPerUnit * 72 * 10) / 10) + "'") : t("notCalibrated");
    $("ed-scale").classList.toggle("warn", !sc);
    $("ed-undo").disabled = !(E.hi > 0 || (E.draw && E.draw.pts.length));
    $("ed-redo").disabled = !(E.hi < E.hist.length - 1);
    var d = E.draw, drawing = d && (d.mode === "shape" || d.mode === "cutout") && d.pts.length > 0;
    var bar = $("drawbar"), agg = E.tool === "aggregate";
    bar.classList.toggle("hidden", !(drawing || (agg && E.aggSel.length)));
    $("db-undo-pt").classList.toggle("hidden", !drawing);
    $("db-finish").classList.toggle("hidden", !(drawing && d.mode === "shape" && d.pts.length >= 2));
    $("db-close").classList.toggle("hidden", !(drawing && d.pts.length >= 3 || (drawing && d.pts.length >= 2 && d.arcs.some(function (a) { return a && a.b; }))));
    $("db-agg-done").classList.toggle("hidden", !(agg && E.aggSel.length));
    $("tg-arc").classList.toggle("on", !!E.arcMode); $("tg-arc").setAttribute("aria-pressed", E.arcMode ? "true" : "false");
    $("tg-angle").classList.toggle("on", !!E.angleLock); $("tg-angle").setAttribute("aria-pressed", E.angleLock ? "true" : "false");
    var tg = { "tg-totals": !!E.plan.totalsOnly, "tg-north": !!E.plan.north.show, "tg-summary": !!E.plan.summary.show, "tg-badge": !!E.plan.badge.show };
    Object.keys(tg).forEach(function (id) { $(id).classList.toggle("on", tg[id]); $(id).setAttribute("aria-pressed", tg[id] ? "true" : "false"); });
    $("ed-name").textContent = (E.plan.client && E.plan.client.name) || E.plan.name || t("untitled");
  }
  function lastSegAngle(pts) { if (pts.length < 2) return 0; var a = pts[pts.length - 2], b = pts[pts.length - 1]; return Math.atan2(b.y - a.y, b.x - a.x); }
  function cursorFor(w) {
    var d = E.draw, opts = {};
    if (d && d.pts.length && (d.mode === "shape" || d.mode === "cutout" || d.mode === "line" || d.mode === "check" || d.mode === "calibrate")) {
      opts.lockFrom = d.pts[d.pts.length - 1]; opts.lockBase = d.pts.length >= 2 ? lastSegAngle(d.pts) : 0;
      if (d.pendingMid) opts.lockFrom = null;
    }
    if (d && d.mode === "setback" && d.pts.length) return setbackEndPoint(w, d.pts[0]);
    if (d && d.mode === "callout") return { p: { x: w.x, y: w.y }, snap: null };
    return snapPoint(w, opts);
  }
  function addDraftPoint(c) {
    var d = E.draw;
    if (d.pendingMid) {
      var last = d.pts[d.pts.length - 1];
      d.arcs[d.pts.length - 1] = { b: G.bulgeFromMid(last, c.p, d.pendingMid) };
      d.pendingMid = null;
    } else if (E.arcMode && d.pts.length && (d.mode === "shape" || d.mode === "cutout")) {
      if (c.snap && c.snap.draft && c.snap.i === 0 && d.pts.length >= 2) { closeDraft(); return; }
      d.pendingMid = c.p; requestDraw(); updateChrome(); return;
    }
    // closing by tapping the first point
    if (c.snap && c.snap.draft && c.snap.i === 0 && d.pts.length >= 2 && (d.mode === "shape" || d.mode === "cutout")) {
      if (d.arcs[d.pts.length - 1] && d.arcs[d.pts.length - 1].b) { closeDraft(true); return; }
      if (d.pts.length >= 3) { closeDraft(); return; }
    }
    d.pts.push(c.p); d.snaps = d.snaps || []; d.snaps.push(c.snap);
    if (d.arcs.length < d.pts.length - 1) d.arcs[d.pts.length - 2] = d.arcs[d.pts.length - 2] || null;
    requestDraw(); updateChrome();
  }
  function closeDraft(lastIsArcToStart) {
    var d = E.draw, pts = d.pts.slice(), arcs = d.arcs.slice();
    if (lastIsArcToStart) {
      // the last drawn segment ended on the start point: drop the duplicate
      var b = arcs[pts.length - 1];
      arcs.length = pts.length; arcs[pts.length - 1] = b;
    }
    var ring = { pts: pts, arcs: arcs.slice(0, pts.length), closed: true, lo: [] };
    if (d.pendingMid) d.pendingMid = null;
    if (d.mode === "cutout") {
      var c = centroid(ring), host = null;
      for (var i = E.plan.shapes.length - 1; i >= 0; i--) { var sh = E.plan.shapes[i]; if (sh.ring.closed && G.pointInPoly(c, G.flatten(sh.ring))) { host = sh; break; } }
      if (!host) { cb.toast && cb.toast(t("cutNoHost"), true); E.draw = { mode: d.mode, pts: [], arcs: [] }; requestDraw(); updateChrome(); return; }
      host.holes = host.holes || []; host.holes.push(ring);
      E.draw = { mode: d.mode, pts: [], arcs: [] }; commit(); cb.toast && cb.toast(t("cutAdded", { name: host.name })); return;
    }
    var shp = newShape(ring);
    E.plan.shapes.push(shp);
    E.draw = { mode: d.mode, pts: [], arcs: [] };
    commit(); selectShape(shp.id); setToolKeepSel("select");
  }
  function setToolKeepSel(name) { var keep = E.sel; setTool(name); E.sel = keep; renderPanel(); requestDraw(); }
  function centroid(r) { var f = G.flatten(r), x = 0, y = 0; f.forEach(function (p) { x += p.x; y += p.y; }); return { x: x / f.length, y: y / f.length }; }
  function finishOpen() {
    var d = E.draw; if (!d || d.pts.length < 2) return;
    var pts = d.pts.slice(), arcs = d.arcs.slice(0, pts.length - 1);
    var firstSnap = d.snaps && d.snaps[0], lastSnap = d.snaps && d.snaps[d.snaps.length - 1];
    E.draw = { mode: d.mode, pts: [], arcs: [] };
    var id = mergeOpen(pts, arcs, firstSnap, lastSnap);
    commit(); if (d.mode === "shape") { selectShape(id); setToolKeepSel("select"); }
  }
  function openEndpoint(snap) {
    if (!snap || snap.draft || snap.ring !== -1) return null;
    var sh = shapeById(snap.s); if (!sh || sh.ring.closed) return null;
    var n = sh.ring.pts.length;
    if (snap.i === n - 1) return { sh: sh, end: "last" };
    if (snap.i === 0) return { sh: sh, end: "first" };
    return null;
  }
  // Link new pieces to open lines they start/end on, so connected sides become one shape (and close into an area).
  function mergeOpen(pts, arcs, firstSnap, lastSnap) {
    var A = openEndpoint(firstSnap), B = openEndpoint(lastSnap);
    if (!A && B) { var rr = reverseRing({ pts: pts, arcs: arcs, closed: false }); pts = rr.pts; arcs = rr.arcs; var tmp = A; A = B; B = tmp; }
    if (!A) { var sh0 = newShape({ pts: pts, arcs: arcs, closed: false, lo: [] }); E.plan.shapes.push(sh0); return sh0.id; }
    var sh = A.sh;
    if (A.end === "first") { var rv = reverseRing(sh.ring); sh.ring = rv; dropAggsFor(sh.id); }
    var r = sh.ring, base = r.pts.length;
    r.arcs = r.arcs || []; r.lo = r.lo || [];
    for (var i = 1; i < pts.length; i++) { r.pts.push(pts[i]); r.arcs[base - 2 + i] = arcs[i - 1] || null; }
    if (B && B.sh === sh) {
      // ended on this same line's start -> close it into an area
      var lastArc = r.arcs[r.pts.length - 2];
      r.pts.pop(); r.arcs.length = r.pts.length; r.arcs[r.pts.length - 1] = lastArc || null;
      r.closed = true; sh.kind = "area";
      if (/^Line( \d+)?$/.test(sh.name)) sh.name = nextName(jobLabel());
    } else if (B && B.sh !== sh) {
      var other = B.sh, orr = B.end === "first" ? other.ring : reverseRing(other.ring);
      var b2 = r.pts.length;
      for (var j = 1; j < orr.pts.length; j++) { r.pts.push(orr.pts[j]); r.arcs[b2 - 2 + j] = (orr.arcs && orr.arcs[j - 1]) || null; }
      dropAggsFor(other.id);
      E.plan.shapes = E.plan.shapes.filter(function (s) { return s.id !== other.id; });
      sh.kind = "path";
    } else sh.kind = r.pts.length === 2 ? "line" : "path";
    return sh.id;
  }
  function dropAggsFor(shapeId) { E.plan.aggs = E.plan.aggs.filter(function (a) { return !a.refs.some(function (r) { return r.s === shapeId; }); }); }
  function undoPoint() {
    var d = E.draw; if (!d) return;
    if (d.pendingMid) d.pendingMid = null;
    else if (d.pts.length) { d.pts.pop(); if (d.snaps) d.snaps.pop(); d.arcs.length = Math.max(0, d.pts.length - 1); }
    requestDraw(); updateChrome();
  }
  function shapeCalloutText(sh) {
    if (sh && sh.callout) return sh.callout;
    var setup = E.plan.setup || {}, area = sh && sh.ring.closed && S.ftPer(E.plan) ? G.shapeArea(sh) * Math.pow(S.ftPer(E.plan), 2) : null;
    if (sh && sh.job) return S.sentence(setup, setup.addArea ? area : null, sh.job);
    if (setup.sentenceEdited && (setup.sentence || "").trim()) return setup.sentence.trim();
    if (!sh) { var tot = S.ftPer(E.plan) ? S.totals(E.plan).area : 0; return S.sentence(setup, setup.addArea && tot > 0 ? tot : null); }
    return S.sentence(setup, setup.addArea ? area : null);
  }
  function tap(c, raw) {
    var d = E.draw, tool = E.tool;
    E.checkResult = tool === "check" ? E.checkResult : null;
    if (tool === "calibrate") {
      d.pts.push(c.p);
      if (d.pts.length === 2) { if (G.dist(d.pts[0], d.pts[1]) * E.view.z < 8) { d.pts.pop(); return; } cb.openCalibration && cb.openCalibration("two"); }
    } else if (tool === "check") {
      if (d.pts.length === 0) { E.checkResult = null; d.pts.push(c.p); }
      else { var a = d.pts[0]; E.checkResult = { a: a, b: c.p, ft: G.dist(a, c.p) * S.ftPer(E.plan) }; d.pts = []; }
    } else if (tool === "line") {
      d.pts.push(c.p); d.snaps = d.snaps || []; d.snaps.push(c.snap);
      if (d.pts.length === 2) {
        if (G.dist(d.pts[0], d.pts[1]) * E.view.z < 4) { d.pts.pop(); d.snaps.pop(); return; }
        var pts = d.pts.slice(), snaps = d.snaps.slice();
        E.draw = { mode: "line", pts: [], arcs: [] };
        var id = mergeOpen(pts, [null], snaps[0], snaps[1]);
        commit();
        var sh = shapeById(id); if (sh && sh.ring.closed) { cb.toast && cb.toast(t("closedArea", { name: sh.name })); selectShape(id); setToolKeepSel("select"); }
      }
    } else if (tool === "shape" || tool === "cutout") {
      addDraftPoint(c);
    } else if (tool === "aggregate") {
      var seg = hitSegment(raw);
      if (!seg) { cb.toast && cb.toast(t("aggMiss"), true); return; }
      var ref = { s: seg.s, h: seg.h, i: seg.i }, ix = -1;
      E.aggSel.forEach(function (r2, j) { if (r2.s === ref.s && r2.h === ref.h && r2.i === ref.i) ix = j; });
      if (ix >= 0) E.aggSel.splice(ix, 1); else E.aggSel.push(ref);
    } else if (tool === "setback") {
      if (!d.pts.length) {
        var sg = hitSegment(raw);
        if (sg) {
          // pin to the exact point he tapped; a tap close to a corner snaps onto that corner
          var r3 = refRing({ s: sg.s, h: sg.h, i: sg.i }), ends = G.segEnds(r3, sg.i), anchor0 = sg.p, near = tol() / E.view.z;
          ends.forEach(function (q) { if (G.dist(q, raw) < near && G.dist(q, raw) <= G.dist(anchor0, raw) + near) anchor0 = { x: q.x, y: q.y }; });
          d.pts.push({ x: anchor0.x, y: anchor0.y });
        } else { cb.toast && cb.toast(t("setNeedEdge"), true); return; }
      } else {
        var anchor = d.pts[0];
        if (G.dist(anchor, c.p) * E.view.z < 4) return;
        var sb = Object.assign({ id: uid(), a: { x: anchor.x, y: anchor.y }, b: { x: c.p.x, y: c.p.y }, override: "", lo: null }, lastSetbackStyle());
        E.plan.setbacks.push(sb); E.draw = { mode: "setback", pts: [], arcs: [] }; commit();
        selectHit({ type: "setback", id: sb.id });
      }
    } else if (tool === "callout") {
      if (!d.pts.length) d.pts.push(c.p);
      else {
        var anchor = d.pts[0], host = null;
        for (var i = E.plan.shapes.length - 1; i >= 0; i--) if (G.pointInShape(anchor, E.plan.shapes[i]) || (hitSegment(anchor) && hitSegment(anchor).s === E.plan.shapes[i].id)) { host = E.plan.shapes[i]; break; }
        if (!host && E.calloutFor) host = shapeById(E.calloutFor);
        var co = Object.assign({ id: uid(), text: shapeCalloutText(host), anchor: anchor, pos: c.p, shapeId: host ? host.id : null }, lastCalloutStyle());
        E.plan.callouts.push(co); E.draw = { mode: "callout", pts: [], arcs: [] }; E.calloutFor = null; commit();
        setToolKeepSel("select"); selectHit({ type: "callout", id: co.id });
      }
    } else if (tool === "delete") {
      deleteAt(raw);
    }
    requestDraw(); updateChrome();
  }
  function deleteAt(w) {
    var lab = hitLabel(w);
    if (lab && (lab.type === "callout" || lab.type === "setback" || lab.type === "agg")) { removeHit(lab); commit(); return; }
    if (lab && (lab.type === "north" || lab.type === "summary" || lab.type === "badge")) { E.plan[lab.type].show = false; commit(); return; }
    var v = hitVertex(w);
    if (v) { deleteVertex(v); commit(); return; }
    var hs = hitShape(w);
    if (hs) {
      var sh = shapeById(hs.s);
      if (hs.seg && hs.seg.h >= 0) { sh.holes.splice(hs.seg.h, 1); dropAggsFor(sh.id); }
      else { E.plan.shapes = E.plan.shapes.filter(function (s) { return s.id !== hs.s; }); dropAggsFor(hs.s); E.plan.callouts.forEach(function (c) { if (c.shapeId === hs.s) c.shapeId = null; }); }
      commit(); return;
    }
    cb.toast && cb.toast(t("delMiss"));
  }
  function removeHit(h) {
    if (h.type === "callout") E.plan.callouts = E.plan.callouts.filter(function (x) { return x.id !== h.id; });
    if (h.type === "setback") E.plan.setbacks = E.plan.setbacks.filter(function (x) { return x.id !== h.id; });
    if (h.type === "agg") E.plan.aggs = E.plan.aggs.filter(function (x) { return x.id !== h.id; });
    if (E.sel && E.sel.hit && E.sel.hit.id === h.id) { E.sel = null; renderPanel(); }
  }
  function deleteVertex(v) {
    var sh = shapeById(v.s); if (!sh) return;
    var r = v.ring >= 0 ? sh.holes[v.ring] : sh.ring, n = r.pts.length;
    var minPts = r.closed ? 3 : 2;
    dropAggsFor(sh.id);
    if (n - 1 < minPts) {
      if (v.ring >= 0) sh.holes.splice(v.ring, 1);
      else if (r.closed && n - 1 === 2) { r.pts.splice(v.i, 1); r.closed = false; r.arcs = [null]; sh.kind = "line"; }
      else E.plan.shapes = E.plan.shapes.filter(function (s) { return s.id !== sh.id; });
    } else {
      r.pts.splice(v.i, 1);
      r.arcs = r.arcs || []; r.arcs.splice(v.i, 1); if (v.i > 0) r.arcs[v.i - 1] = null; else if (r.closed) r.arcs[r.pts.length - 1] = null;
      r.lo = [];
    }
    if (E.sel && E.sel.v) E.sel.v = null;
    renderPanel();
  }
  function insertVertex(m) {
    var sh = shapeById(m.s), r = m.ring >= 0 ? sh.holes[m.ring] : sh.ring;
    var mid = G.segPoint(r, m.i, 0.5), e = G.segEnds(r, m.i), a = G.segArc(r, m.i);
    r.arcs = r.arcs || [];
    var b1 = null, b2 = null;
    if (a) { var q1 = G.segPoint(r, m.i, 0.25), q3 = G.segPoint(r, m.i, 0.75); b1 = { b: G.bulgeFromMid(e[0], mid, q1) }; b2 = { b: G.bulgeFromMid(mid, e[1], q3) }; }
    r.pts.splice(m.i + 1, 0, { x: mid.x, y: mid.y });
    r.arcs.splice(m.i, 1, b1, b2); r.lo = [];
    dropAggsFor(sh.id);
    E.sel = { shapeId: sh.id, v: { ring: m.ring, i: m.i + 1 } };
  }

  /* ---------- selection & panel ---------- */
  function selectShape(id, v) { E.sel = { shapeId: id, v: v || null }; renderPanel(); requestDraw(); }
  function selectHit(h) { E.sel = { hit: { type: h.type, id: h.id, s: h.s, h: h.h, i: h.i } }; renderPanel(); requestDraw(); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function renderPanel() {
    var panel = $("panel"), body = $("panel-body"), title = $("panel-title");
    if (!E || !E.sel) { panel.classList.add("hidden"); document.getElementById("editor").classList.remove("has-panel"); return; }
    var s = E.sel, k = S.ftPer(E.plan), units = settings().units, html = "";
    if (s.shapeId) {
      var sh = shapeById(s.shapeId); if (!sh) { E.sel = null; return renderPanel(); }
      title.textContent = sh.name;
      var area = sh.ring.closed ? G.shapeArea(sh) * k * k : 0, per = G.ringLen(sh.ring) * k;
      html += '<label class="lbl">' + esc(t("pName")) + '</label><input class="field" data-p="name" value="' + esc(sh.name) + '">';
      html += '<p class="pm">' + (sh.ring.closed ? esc(G.fmtArea(area)) + " · " : "") + esc((Math.round(per * 10) / 10).toFixed(1)) + " " + esc(t("linft")) + "</p>";
      if ((sh.holes || []).length) html += '<p class="hint">' + esc(t("pCutouts", { n: sh.holes.length })) + "</p>";
      html += '<label class="lbl second">' + esc(t("pColor")) + '</label><div class="swatches">' + COLORS.map(function (c) {
        return '<button type="button" class="sw' + (sh.color === c.c ? " on" : "") + '" data-color="' + c.c + '" style="--c:' + c.c + '"><span></span>' + esc(t("c_" + c.key)) + "</button>";
      }).join("") + '<label class="sw custom"><input type="color" data-p="color" value="' + esc(sh.color) + '"><span>' + esc(t("custom")) + "</span></label></div>";
      if (sh.ring.closed) html += '<label class="lbl second">' + esc(t("pFill")) + '</label><input type="range" min="0" max="0.6" step="0.02" data-p="fill" value="' + (sh.fillOpacity != null ? sh.fillOpacity : 0.18) + '">';
      if (sh.ring.closed) {
        html += '<label class="lbl second">' + esc(t("pJob")) + '</label><select class="field" data-p="job"><option value="">' + esc(t("useSetup")) + "</option>" +
          ["driveway", "patio", "pool deck", "walkway"].map(function (j) { return '<option value="' + j + '"' + (sh.job === j ? " selected" : "") + ">" + esc(jobLabel(j)) + "</option>"; }).join("") + "</select>";
        html += '<label class="lbl second">' + esc(t("pCallout")) + '</label><textarea class="field" rows="3" data-p="callout" placeholder="' + esc(shapeCalloutText(Object.assign({}, sh, { callout: "" }))) + '">' + esc(sh.callout || "") + "</textarea>";
        html += '<div class="row tight"><button type="button" class="ghost small" data-a="place-callout">' + esc(t("placeCallout")) + "</button></div>";
      }
      if (s.v) html += '<div class="row tight"><button type="button" class="ghost small danger" data-a="del-point">' + esc(t("delPoint")) + "</button></div>";
      var hasArc = [sh.ring].concat(sh.holes || []).some(function (r) { return (r.arcs || []).some(function (a) { return a && a.b; }); });
      if (hasArc) html += '<div class="row tight"><button type="button" class="ghost small" data-a="straighten">' + esc(t("straighten")) + "</button></div>";
      html += '<p class="hint">' + esc(t("pShapeHint")) + "</p>";
      html += '<button type="button" class="ghost small danger" data-a="del-shape">' + esc(t("delShape")) + "</button>";
    } else if (s.hit) {
      var h = s.hit;
      if (h.type === "callout") {
        var co = E.plan.callouts.filter(function (x) { return x.id === h.id; })[0]; if (!co) { E.sel = null; return renderPanel(); }
        title.textContent = t("tCallout");
        html += '<textarea class="field" rows="4" data-p="ctext">' + esc(co.text) + "</textarea>";
        var cst = S.calloutStyle(co), chit = findHit(h), curU = chit && chit.U ? chit.U : 1, curW = cst.w || (chit ? chit.w / curU : 34);
        html += '<label class="lbl second">' + esc(t("pcWidth")) + '</label><div class="row tight stepper"><input type="range" min="8" max="100" step="1" data-p="cw" value="' + Math.round(Math.max(8, Math.min(100, curW))) + '" aria-label="' + esc(t("pcWidth")) + '"><button type="button" class="ghost small" data-a="cw-auto">' + esc(t("pcAuto")) + "</button></div>";
        html += '<p class="hint">' + esc(t("pcWidthHint")) + "</p>";
        html += '<label class="lbl second">' + esc(t("pcSize")) + ' <span id="cts-val">' + Math.round(cst.ts * 100) + '%</span></label><div class="row tight stepper"><button type="button" class="ghost small step" data-a="cts-dec" aria-label="' + esc(t("pcSmaller")) + '">A−</button><input type="range" min="0.5" max="3" step="0.1" data-p="cts" value="' + cst.ts + '" aria-label="' + esc(t("pcSize")) + '"><button type="button" class="ghost small step" data-a="cts-inc" aria-label="' + esc(t("pcBigger")) + '">A+</button></div>';
        html += '<label class="lbl second">' + esc(t("pcColor")) + '</label><div class="chips">' + [["#111111", "cc_black"], ["#ffffff", "cc_white"], ["#d62828", "cc_red"], ["#1e6fd9", "cc_blue"], ["#2e7d32", "cc_green"]].map(function (c) {
          return '<button type="button" class="chip' + (cst.tc.toLowerCase() === c[0] ? " on" : "") + '" data-tc="' + c[0] + '" style="--c:' + c[0] + '" aria-label="' + esc(t(c[1])) + '" title="' + esc(t(c[1])) + '"></button>';
        }).join("") + "</div>";
        html += '<label class="lbl second">' + esc(t("pcBox")) + '</label><div class="seg">' + [["white", "pcWhite"], ["dark", "pcDark"], ["clear", "pcClear"]].map(function (o) {
          return '<button type="button" class="segb' + (cst.bg === o[0] ? " on" : "") + '" data-bg="' + o[0] + '">' + esc(t(o[1])) + "</button>";
        }).join("") + "</div>";
        html += '<label class="lbl second">' + esc(t("pcAlign")) + '</label><div class="seg">' + [["center", "pcCenter"], ["left", "pcLeft"]].map(function (o) {
          return '<button type="button" class="segb' + (cst.al === o[0] ? " on" : "") + '" data-al="' + o[0] + '">' + esc(t(o[1])) + "</button>";
        }).join("") + "</div>";
        html += '<div class="row tight"><button type="button" class="ghost small" data-a="callout-reset">' + esc(t("rebuild")) + '</button><button type="button" class="ghost small danger" data-a="del-hit">' + esc(t("delete")) + "</button></div>";
      } else if (h.type === "setback") {
        var sb = E.plan.setbacks.filter(function (x) { return x.id === h.id; })[0]; if (!sb) { E.sel = null; return renderPanel(); }
        title.textContent = t("tSetback");
        var sst = S.setbackStyle(sb), HEXC = [["#111111", "cc_black"], ["#ffffff", "cc_white"], ["#d62828", "cc_red"], ["#1e6fd9", "cc_blue"], ["#2e7d32", "cc_green"]];
        html += '<p class="pm">' + esc(t("measured")) + ": " + esc(G.fmtLen(S.setbackFeet(E.plan, sb), units)) + "</p>";
        html += '<p class="hint">' + esc(t("sbEndHint")) + "</p>";
        html += '<label class="lbl second">' + esc(t("typeValue")) + '</label><input class="field" data-p="override" placeholder="' + esc(t("typeValuePh")) + '" value="' + esc(sb.override || "") + '">';
        html += '<label class="lbl second">' + esc(t("sbRotate")) + ' <span id="srot-val">' + Math.round(sst.rot) + '°</span></label><div class="row tight stepper"><input type="range" min="-180" max="180" step="1" data-p="srot" value="' + Math.round(sst.rot) + '" aria-label="' + esc(t("sbRotate")) + '"><button type="button" class="ghost small" data-a="sb-rot-reset"' + (sst.rot ? "" : " disabled") + ">" + esc(t("sbResetAngle")) + "</button></div>";
        html += '<p class="hint">' + esc(t("sbRotHint")) + "</p>";
        html += '<label class="lbl second">' + esc(t("pcSize")) + ' <span id="sts-val">' + Math.round(sst.ts * 100) + '%</span></label><div class="row tight stepper"><button type="button" class="ghost small step" data-a="sts-dec" aria-label="' + esc(t("pcSmaller")) + '">A−</button><input type="range" min="0.5" max="3" step="0.1" data-p="sts" value="' + sst.ts + '" aria-label="' + esc(t("pcSize")) + '"><button type="button" class="ghost small step" data-a="sts-inc" aria-label="' + esc(t("pcBigger")) + '">A+</button></div>';
        html += '<label class="lbl second">' + esc(t("pcColor")) + '</label><div class="chips">' + HEXC.map(function (c) {
          return '<button type="button" class="chip' + (sst.tc.toLowerCase() === c[0] ? " on" : "") + '" data-tc="' + c[0] + '" style="--c:' + c[0] + '" aria-label="' + esc(t(c[1])) + '" title="' + esc(t(c[1])) + '"></button>';
        }).join("") + "</div>";
        html += '<label class="lbl second">' + esc(t("pcBox")) + '</label><div class="seg">' + [["white", "pcWhite"], ["dark", "pcDark"], ["clear", "pcClear"]].map(function (o) {
          return '<button type="button" class="segb' + (sst.bg === o[0] ? " on" : "") + '" data-bg="' + o[0] + '">' + esc(t(o[1])) + "</button>";
        }).join("") + "</div>";
        html += '<label class="lbl second">' + esc(t("sbOutline")) + '</label><div class="chips"><button type="button" class="chip none' + (!sst.oc ? " on" : "") + '" data-oc="" aria-label="' + esc(t("sbNoOutline")) + '" title="' + esc(t("sbNoOutline")) + '"></button>' + HEXC.map(function (c) {
          return '<button type="button" class="chip' + (sst.oc.toLowerCase() === c[0] ? " on" : "") + '" data-oc="' + c[0] + '" style="--c:' + c[0] + '" aria-label="' + esc(t(c[1])) + '" title="' + esc(t(c[1])) + '"></button>';
        }).join("") + "</div>";
        html += '<p class="hint">' + esc(t("setbackHint")) + '</p><p class="hint">' + esc(t("sbLabelHint")) + '</p><div class="row tight"><button type="button" class="ghost small" data-a="reset-sblabel"' + (sb.lo && (sb.lo.dx || sb.lo.dy) ? "" : " disabled") + ">" + esc(t("sbResetLabel")) + '</button><button type="button" class="ghost small danger" data-a="del-hit">' + esc(t("delete")) + "</button></div>";
      } else if (h.type === "agg") {
        var ag = E.plan.aggs.filter(function (x) { return x.id === h.id; })[0]; if (!ag) { E.sel = null; return renderPanel(); }
        title.textContent = t("tAggregate");
        html += '<p class="pm">' + esc(G.fmtLen(S.aggTotal(E.plan, ag), units)) + " · " + esc(t("segN", { n: ag.refs.length })) + "</p>";
        html += '<label class="lbl second">' + esc(t("aggName")) + '</label><input class="field" data-p="aggname" placeholder="' + esc(t("aggNamePh")) + '" value="' + esc(ag.name || "") + '">';
        html += '<button type="button" class="ghost small danger" data-a="del-hit">' + esc(t("delete")) + "</button>";
      } else if (h.type === "north") {
        title.textContent = t("tNorth");
        html += '<label class="lbl">' + esc(t("rotate")) + ' <span id="rot-val">' + Math.round(E.plan.north.rot || 0) + '°</span></label><input type="range" min="0" max="359" step="1" data-p="rot" value="' + Math.round(E.plan.north.rot || 0) + '">';
        html += '<p class="hint">' + esc(t("northHint")) + '</p><button type="button" class="ghost small" data-a="hide-north">' + esc(t("hide")) + "</button>";
      } else if (h.type === "summary" || h.type === "badge") {
        title.textContent = h.type === "summary" ? t("tSummary") : t("tBadge");
        html += '<p class="hint">' + esc(t(h.type === "summary" ? "summaryHint" : "badgeHint")) + "</p>";
        html += '<div class="row tight"><button type="button" class="ghost small" data-a="reset-pos">' + esc(t("resetPos")) + '</button><button type="button" class="ghost small" data-a="hide-box">' + esc(t("hide")) + "</button></div>";
      } else if (h.type === "seglabel") {
        title.textContent = t("sideLabel");
        html += '<p class="hint">' + esc(t("segLabelHint")) + '</p><button type="button" class="ghost small" data-a="reset-label">' + esc(t("resetPos")) + "</button>";
      }
    }
    body.innerHTML = html;
    panel.classList.remove("hidden"); document.getElementById("editor").classList.add("has-panel");
  }
  function onPanelInput(e) {
    var el = e.target, p = el.getAttribute("data-p"); if (!p || !E || !E.sel) return;
    var s = E.sel, sh = s.shapeId ? shapeById(s.shapeId) : null;
    if (sh && p === "name") { sh.name = el.value; $("panel-title").textContent = el.value; }
    else if (sh && p === "color") { sh.color = el.value; }
    else if (sh && p === "fill") { sh.fillOpacity = parseFloat(el.value); }
    else if (sh && p === "job") { sh.job = el.value; }
    else if (sh && p === "callout") { sh.callout = el.value; E.plan.callouts.forEach(function (c) { if (c.shapeId === sh.id && c.auto !== false) c.text = shapeCalloutText(sh); }); }
    else if (s.hit && p === "ctext") { var co = E.plan.callouts.filter(function (x) { return x.id === s.hit.id; })[0]; if (co) { co.text = el.value; co.auto = false; } }
    else if (s.hit && p === "cw") { var cow = calloutById(s.hit.id); if (cow) { cow.w = parseFloat(el.value); rememberCalloutStyle(cow); } }
    else if (s.hit && p === "cts") { var cots = calloutById(s.hit.id); if (cots) { cots.ts = parseFloat(el.value); rememberCalloutStyle(cots); var cv2 = $("cts-val"); if (cv2) cv2.textContent = Math.round(cots.ts * 100) + "%"; } }
    else if (s.hit && p === "srot") { var sbr = setbackById(s.hit.id); if (sbr) { sbr.rot = parseFloat(el.value); var sv = $("srot-val"); if (sv) sv.textContent = Math.round(sbr.rot) + "°"; } }
    else if (s.hit && p === "sts") { var sbt = setbackById(s.hit.id); if (sbt) { sbt.ts = parseFloat(el.value); rememberSetbackStyle(sbt); var tv = $("sts-val"); if (tv) tv.textContent = Math.round(sbt.ts * 100) + "%"; } }
    else if (s.hit && p === "override") { var sb = E.plan.setbacks.filter(function (x) { return x.id === s.hit.id; })[0]; if (sb) sb.override = el.value; }
    else if (s.hit && p === "aggname") { var ag = E.plan.aggs.filter(function (x) { return x.id === s.hit.id; })[0]; if (ag) ag.name = el.value; }
    else if (p === "rot") { E.plan.north.rot = parseFloat(el.value); var rv = $("rot-val"); if (rv) rv.textContent = el.value + "°"; }
    requestDraw();
    clearTimeout(E.inputTimer); E.inputTimer = setTimeout(function () { commit(); }, 500);
  }
  function onPanelClick(e) {
    var b = e.target.closest("[data-a],[data-color],[data-tc],[data-bg],[data-al],[data-oc]"); if (!b || !E || !E.sel) return;
    if (E.sel.hit && E.sel.hit.type === "setback" && (b.hasAttribute("data-tc") || b.hasAttribute("data-bg") || b.hasAttribute("data-oc"))) {
      var sbx = setbackById(E.sel.hit.id); if (!sbx) return;
      var sc0 = S.setbackStyle(sbx);
      if (b.hasAttribute("data-tc")) {
        sbx.tc = b.getAttribute("data-tc");
        if (sbx.tc === "#ffffff" && sc0.bg === "white") sbx.bg = "dark"; else if (sbx.tc === "#111111" && sc0.bg === "dark") sbx.bg = "white";
      }
      if (b.hasAttribute("data-bg")) {
        sbx.bg = b.getAttribute("data-bg");
        if (sbx.bg === "dark" && sc0.tc === "#111111") sbx.tc = "#ffffff"; else if (sbx.bg === "white" && sc0.tc === "#ffffff") sbx.tc = "#111111";
      }
      if (b.hasAttribute("data-oc")) sbx.oc = b.getAttribute("data-oc");
      rememberSetbackStyle(sbx); commit(); renderPanel(); requestDraw(); return;
    }
    if (E.sel.hit && E.sel.hit.type === "callout" && (b.hasAttribute("data-tc") || b.hasAttribute("data-bg") || b.hasAttribute("data-al"))) {
      var cc = calloutById(E.sel.hit.id); if (!cc) return;
      var cur = S.calloutStyle(cc);
      if (b.hasAttribute("data-tc")) {
        cc.tc = b.getAttribute("data-tc");
        if (cc.tc === "#ffffff" && cur.bg === "white") cc.bg = "dark"; else if (cc.tc === "#111111" && cur.bg === "dark") cc.bg = "white";
      }
      if (b.hasAttribute("data-bg")) {
        cc.bg = b.getAttribute("data-bg");
        if (cc.bg === "dark" && cur.tc === "#111111") cc.tc = "#ffffff"; else if (cc.bg === "white" && cur.tc === "#ffffff") cc.tc = "#111111";
      }
      if (b.hasAttribute("data-al")) cc.al = b.getAttribute("data-al");
      rememberCalloutStyle(cc); commit(); renderPanel(); requestDraw(); return;
    }
    var s = E.sel, sh = s.shapeId ? shapeById(s.shapeId) : null, a = b.getAttribute("data-a");
    if (b.hasAttribute("data-color") && sh) { sh.color = b.getAttribute("data-color"); commit(); renderPanel(); return; }
    if (a === "del-shape" && sh) { E.plan.shapes = E.plan.shapes.filter(function (x) { return x.id !== sh.id; }); dropAggsFor(sh.id); E.sel = null; commit(); renderPanel(); }
    else if (a === "del-point" && sh && s.v) { deleteVertex({ s: sh.id, ring: s.v.ring, i: s.v.i }); commit(); renderPanel(); }
    else if (a === "straighten" && sh) { [sh.ring].concat(sh.holes || []).forEach(function (r) { r.arcs = []; }); commit(); renderPanel(); }
    else if (a === "place-callout" && sh) { E.calloutFor = sh.id; setTool("callout"); }
    else if (a === "del-hit") { removeHit(s.hit); commit(); }
    else if (a === "callout-reset") { var co = E.plan.callouts.filter(function (x) { return x.id === s.hit.id; })[0]; if (co) { co.text = shapeCalloutText(shapeById(co.shapeId)); co.auto = true; commit(); renderPanel(); } }
    else if (a === "cw-auto") { var cw0 = calloutById(s.hit.id); if (cw0) { cw0.w = 0; rememberCalloutStyle(cw0); commit(); renderPanel(); } }
    else if (a === "cts-dec" || a === "cts-inc") { var cs0 = calloutById(s.hit.id); if (cs0) { var v0 = S.calloutStyle(cs0).ts + (a === "cts-inc" ? 0.1 : -0.1); cs0.ts = Math.max(0.5, Math.min(3, Math.round(v0 * 10) / 10)); rememberCalloutStyle(cs0); commit(); renderPanel(); } }
    else if (a === "sb-rot-reset") { var sbq = setbackById(s.hit.id); if (sbq) { sbq.rot = 0; commit(); renderPanel(); } }
    else if (a === "sts-dec" || a === "sts-inc") { var sbz = setbackById(s.hit.id); if (sbz) { var vz = S.setbackStyle(sbz).ts + (a === "sts-inc" ? 0.1 : -0.1); sbz.ts = Math.max(0.5, Math.min(3, Math.round(vz * 10) / 10)); rememberSetbackStyle(sbz); commit(); renderPanel(); } }
    else if (a === "reset-sblabel") { var sb0 = E.plan.setbacks.filter(function (x) { return x.id === s.hit.id; })[0]; if (sb0) { sb0.lo = null; commit(); renderPanel(); } }
    else if (a === "hide-north") { E.plan.north.show = false; E.sel = null; commit(); renderPanel(); }
    else if (a === "hide-box") { E.plan[s.hit.type].show = false; E.sel = null; commit(); renderPanel(); }
    else if (a === "reset-pos") { E.plan[s.hit.type].x = null; E.plan[s.hit.type].y = null; commit(); }
    else if (a === "reset-label") { var r = refRing({ s: s.hit.s, h: s.hit.h, i: s.hit.i }); if (r && r.lo) r.lo[s.hit.i] = null; commit(); }
    requestDraw();
  }

  /* ---------- pointer handling ---------- */
  var ptrs = new Map(), gesture = null, press = null;
  function evPos(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function onDown(e) {
    if (!E) return;
    cv.setPointerCapture && cv.setPointerCapture(e.pointerId);
    E.pointerKind = e.pointerType || "mouse";
    var p = evPos(e);
    ptrs.set(e.pointerId, p);
    if (ptrs.size === 2) {
      // two fingers: pinch / pan; cancel any single-pointer action
      cancelPress();
      var a = Array.from(ptrs.values());
      gesture = { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), cx: (a[0].x + a[1].x) / 2, cy: (a[0].y + a[1].y) / 2 };
      return;
    }
    if (ptrs.size > 2) return;
    var w = s2w(p.x, p.y);
    var panBtn = e.button === 1 || e.button === 2 || (E.spaceDown && E.pointerKind === "mouse");
    press = { id: e.pointerId, sx: p.x, sy: p.y, lx: p.x, ly: p.y, moved: false, kind: E.pointerKind, w0: w, mode: null };
    if (panBtn) { press.mode = "pan"; return; }
    if (E.tool === "select") {
      var rh = E.sel && E.sel.hit && E.sel.hit.type === "north" ? northHandle() : null;
      if (rh && G.dist(rh, w) * E.view.z < tol() + 4) { press.mode = "rotate"; return; }
      var sbh = selectedSetbackHit();
      if (sbh) {
        var gg = labelRotGrip(sbh);
        if (Math.hypot(gg.p.x - p.x, gg.p.y - p.y) < tol() + 6) { press.mode = "lrot"; press.sb = setbackById(sbh.id); E.dragging = true; return; }
        var se2 = setbackEnd();
        if (se2 && G.dist(se2.b, w) * E.view.z < tol() + 4) { press.mode = "sbend"; press.sb = se2.sb; press.orig = { x: se2.sb.b.x, y: se2.sb.b.y }; E.dragging = true; if (press.kind !== "mouse") showLoupe(p); return; }
      }
      var ch = hitCalloutHandle(w);
      if (ch) { press.mode = "cwidth"; press.co = calloutById(ch.h.id); press.side = ch.g.side; press.fixedX = ch.h.cx - ch.g.side * ch.h.w / 2; press.U = ch.h.U; E.dragging = true; if (press.kind !== "mouse") showLoupe(p); return; }
      var v = hitVertex(w);
      if (v) { press.mode = "vertex"; press.v = v; press.orig = clone(getPt(v)); selectShape(v.s, { ring: v.ring, i: v.i }); if (press.kind !== "mouse") showLoupe(p); E.dragging = true; return; }
      var m = hitMidHandle(w);
      if (m) { press.mode = "mid"; press.m = m; return; }
      var lab = hitLabel(w);
      if (lab) { press.mode = "label"; press.hit = lab; press.start = labelPos(lab); selectHit(lab); return; }
      var hs = hitShape(w);
      if (hs) { press.mode = "shape"; press.s = hs.s; return; }
      press.mode = "empty";
      return;
    }
    // drawing tools: place on release (touch/pen show the loupe while adjusting)
    press.mode = "place";
    E.cursor = cursorFor(w);
    if (press.kind !== "mouse") showLoupe(p);
    requestDraw();
  }
  function onMove(e) {
    if (!E) return;
    var p = evPos(e);
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, p);
    if (gesture && ptrs.size >= 2) {
      var a = Array.from(ptrs.values()), d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), cx = (a[0].x + a[1].x) / 2, cy = (a[0].y + a[1].y) / 2;
      E.view.tx += cx - gesture.cx; E.view.ty += cy - gesture.cy;
      if (gesture.d > 10 && d > 10) zoomAt(cx, cy, d / gesture.d); else viewChanged();
      gesture.d = d; gesture.cx = cx; gesture.cy = cy;
      return;
    }
    var w = s2w(p.x, p.y);
    if (!press) {
      // hover (mouse / S Pen hover): live preview of the next point
      E.pointerKind = e.pointerType || "mouse";
      if (E.tool !== "select") { E.cursor = cursorFor(w); requestDraw(); }
      else cv.style.cursor = hitVertex(w) ? "move" : hitLabel(w) ? "grab" : "default";
      return;
    }
    if (e.pointerId !== press.id) return;
    var dx = p.x - press.lx, dy = p.y - press.ly;
    if (!press.moved && Math.hypot(p.x - press.sx, p.y - press.sy) > (press.kind === "mouse" ? 4 : 8)) press.moved = true;
    press.lx = p.x; press.ly = p.y;
    switch (press.mode) {
      case "pan": case "empty": case "shape":
        if (press.moved) { E.view.tx += dx; E.view.ty += dy; viewChanged(); }
        break;
      case "vertex":
        var sh = shapeById(press.v.s), r = press.v.ring >= 0 ? sh.holes[press.v.ring] : sh.ring;
        var c = snapPoint(w, { skip: press.v, lockFrom: neighbor(r, press.v.i), lockBase: 0 });
        r.pts[press.v.i] = c.p; E.cursor = c; dropAggsLabelsOnly();
        if (press.kind !== "mouse") showLoupe(p);
        requestDraw();
        break;
      case "mid":
        if (press.moved) {
          var sh2 = shapeById(press.m.s), r2 = press.m.ring >= 0 ? sh2.holes[press.m.ring] : sh2.ring, e2 = G.segEnds(r2, press.m.i);
          r2.arcs = r2.arcs || []; var b = G.bulgeFromMid(e2[0], e2[1], w); r2.arcs[press.m.i] = Math.abs(b) < 0.01 ? null : { b: Math.max(-1.5, Math.min(1.5, b)) };
          requestDraw();
        }
        break;
      case "label":
        if (press.moved) moveLabel(press.hit, press.start, (p.x - press.sx) / E.view.z, (p.y - press.sy) / E.view.z);
        break;
      case "lrot":
        if (press.sb) {
          var lh = findHit({ type: "setback", id: press.sb.id });
          if (lh) {
            var tot = Math.atan2(w.y - lh.cy, w.x - lh.cx) + Math.PI / 2, off = (tot - lh.base) * 180 / Math.PI;
            off = ((off % 360) + 540) % 360 - 180;
            if (E.shiftDown || E.angleLock) off = Math.round(off / 15) * 15; else if (Math.abs(off) < 3) off = 0;
            press.sb.rot = Math.round(off * 10) / 10; press.changed = true; requestDraw();
          }
        }
        break;
      case "sbend":
        if (press.sb) {
          var ce = setbackEndPoint(w, press.sb.a);
          if (G.dist(press.sb.a, ce.p) * E.view.z >= 4) { press.sb.b = { x: ce.p.x, y: ce.p.y }; press.changed = true; E.cursor = ce; }
          if (press.kind !== "mouse") showLoupe(p);
          requestDraw();
        }
        break;
      case "cwidth":
        if (press.co) {
          var nw = Math.max(press.U * 8, Math.min(press.U * 100, press.side * (w.x - press.fixedX)));
          press.co.w = nw / press.U; press.co.pos = { x: press.fixedX + press.side * nw / 2, y: press.co.pos.y }; press.changed = true;
          if (press.kind !== "mouse") showLoupe(p);
          requestDraw();
        }
        break;
      case "rotate":
        var nh = findHit({ type: "north" });
        if (nh) { var ang = Math.atan2(w.x - nh.x0, -(w.y - nh.y0)) * 180 / Math.PI; if (E.shiftDown || E.angleLock) ang = Math.round(ang / 15) * 15; E.plan.north.rot = (ang + 360) % 360; requestDraw(); }
        break;
      case "place":
        if (press.kind === "mouse" && press.moved) { press.mode = "pan"; E.view.tx += p.x - press.sx; E.view.ty += p.y - press.sy; viewChanged(); break; }
        E.cursor = cursorFor(w);
        if (press.kind !== "mouse") showLoupe(p);
        requestDraw();
        break;
    }
  }
  function onUp(e) {
    if (!E) return;
    ptrs.delete(e.pointerId);
    if (gesture) { if (ptrs.size < 2) gesture = null; press = null; return; }
    if (!press || e.pointerId !== press.id) return;
    var pr = press; press = null; hideLoupe(); E.dragging = false;
    var p = evPos(e), w = s2w(p.x, p.y);
    switch (pr.mode) {
      case "vertex": if (G.dist(pr.orig, getPt(pr.v)) > 1e-9) commit(); else requestDraw(); renderPanel(); break;
      case "mid":
        if (pr.moved) commit();
        else { insertVertex(pr.m); commit(); renderPanel(); }
        break;
      case "label": if (pr.moved) commit(); if (pr.hit && pr.hit.type === "setback") renderPanel(); break;
      case "lrot": if (pr.changed && pr.sb) { commit(); } renderPanel(); break;
      case "sbend": E.cursor = null; if (pr.changed && pr.sb) commit(); renderPanel(); break;
      case "cwidth": if (pr.changed && pr.co) { rememberCalloutStyle(pr.co); commit(); } renderPanel(); break;
      case "rotate": commit(); renderPanel(); break;
      case "shape": if (!pr.moved) selectShape(pr.s); break;
      case "empty": if (!pr.moved && E.sel) { E.sel = null; renderPanel(); requestDraw(); } break;
      case "place":
        if (pr.kind === "mouse" && pr.moved) break;
        var c = E.cursor || cursorFor(w);
        tap(c, c.p);
        if (pr.kind !== "mouse") E.cursor = null;
        break;
    }
    requestDraw();
  }
  function cancelPress() { if (press && press.mode === "sbend" && press.sb && press.orig) press.sb.b = press.orig; if (press && press.mode === "vertex") { var sh = shapeById(press.v.s); if (sh) { var r = press.v.ring >= 0 ? sh.holes[press.v.ring] : sh.ring; r.pts[press.v.i] = press.orig; } } press = null; hideLoupe(); E.cursor = null; E.dragging = false; requestDraw(); }
  function neighbor(r, i) { if (!(E.angleLock || E.shiftDown)) return null; var n = r.pts.length; if (i > 0) return r.pts[i - 1]; return r.closed ? r.pts[n - 1] : (n > 1 ? r.pts[1] : null); }
  function dropAggsLabelsOnly() {}
  function getPt(v) { var sh = shapeById(v.s); var r = v.ring >= 0 ? sh.holes[v.ring] : sh.ring; return r.pts[v.i]; }
  function labelPos(h) {
    if (h.type === "seglabel") { var r = refRing({ s: h.s, h: h.h, i: h.i }); var lo = (r.lo && r.lo[h.i]) || { dx: 0, dy: 0 }; return { x: lo.dx, y: lo.dy }; }
    if (h.type === "agg") { var ag = E.plan.aggs.filter(function (x) { return x.id === h.id; })[0]; return { x: ag.pos.x, y: ag.pos.y }; }
    if (h.type === "callout") { var co = E.plan.callouts.filter(function (x) { return x.id === h.id; })[0]; return { x: co.pos.x, y: co.pos.y }; }
    if (h.type === "setback") { var sb = E.plan.setbacks.filter(function (x) { return x.id === h.id; })[0]; var l = sb.lo || { dx: 0, dy: 0 }; return { x: l.dx, y: l.dy }; }
    if (h.type === "summary" || h.type === "badge") return { x: h.x0, y: h.y0 };
    if (h.type === "north") return { x: h.x0, y: h.y0 };
    return { x: 0, y: 0 };
  }
  function moveLabel(h, st, dx, dy) {
    if (h.type === "seglabel") { var r = refRing({ s: h.s, h: h.h, i: h.i }); r.lo = r.lo || []; r.lo[h.i] = { dx: st.x + dx, dy: st.y + dy }; }
    else if (h.type === "agg") { var ag = E.plan.aggs.filter(function (x) { return x.id === h.id; })[0]; ag.pos = { x: st.x + dx, y: st.y + dy }; }
    else if (h.type === "callout") { var co = E.plan.callouts.filter(function (x) { return x.id === h.id; })[0]; co.pos = { x: st.x + dx, y: st.y + dy }; }
    else if (h.type === "setback") { var sb = E.plan.setbacks.filter(function (x) { return x.id === h.id; })[0]; sb.lo = { dx: st.x + dx, dy: st.y + dy }; }
    else if (h.type === "summary" || h.type === "badge" || h.type === "north") { E.plan[h.type].x = st.x + dx; E.plan[h.type].y = st.y + dy; }
    requestDraw();
  }
  function showLoupe(p) { E.loupe = { sx: p.x, sy: p.y }; }
  function hideLoupe() { if (E) E.loupe = null; loupe.classList.add("hidden"); }
  function onWheel(e) {
    if (!E) return;
    e.preventDefault();
    var p = evPos(e), dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
    zoomAt(p.x, p.y, Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0018)));
  }
  function onKey(e) {
    if (!E || $("editor").classList.contains("hidden")) return;
    var tag = (e.target && e.target.tagName) || "";
    if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
    if (!document.querySelector(".modal.hidden") || document.querySelectorAll(".modal:not(.hidden)").length) return;
    var key = e.key, mod = e.ctrlKey || e.metaKey;
    if (key === "Shift") { E.shiftDown = true; requestDraw(); }
    if (key === " " ) { E.spaceDown = true; cv.style.cursor = "grab"; e.preventDefault(); return; }
    if (mod && (key === "z" || key === "Z")) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (mod && (key === "y" || key === "Y")) { e.preventDefault(); redo(); return; }
    if (key === "Escape") { if (E.draw && (E.draw.pts.length || E.draw.pendingMid)) { E.draw = { mode: E.tool, pts: [], arcs: [] }; E.aggSel = []; } else if (E.tool !== "select") setTool("select"); else { E.sel = null; renderPanel(); } updateChrome(); requestDraw(); return; }
    if (key === "Enter") { if (E.tool === "shape" && E.draw.pts.length >= 2) finishOpen(); else if (E.tool === "aggregate") addAggregate(); return; }
    if ((key === "Delete" || key === "Backspace") && E.sel) {
      e.preventDefault();
      if (E.sel.v) { deleteVertex({ s: E.sel.shapeId, ring: E.sel.v.ring, i: E.sel.v.i }); commit(); }
      else if (E.sel.shapeId) { var id = E.sel.shapeId; E.plan.shapes = E.plan.shapes.filter(function (x) { return x.id !== id; }); dropAggsFor(id); E.sel = null; commit(); renderPanel(); }
      else if (E.sel.hit && /callout|setback|agg/.test(E.sel.hit.type)) { removeHit(E.sel.hit); commit(); }
      return;
    }
    if (/^Arrow/.test(key) && E.sel && E.sel.v) {
      e.preventDefault();
      var step = (e.shiftKey ? 10 : 1) / E.view.z, pt = getPt({ s: E.sel.shapeId, ring: E.sel.v.ring, i: E.sel.v.i });
      if (key === "ArrowLeft") pt.x -= step; if (key === "ArrowRight") pt.x += step; if (key === "ArrowUp") pt.y -= step; if (key === "ArrowDown") pt.y += step;
      requestDraw(); clearTimeout(E.nudgeTimer); E.nudgeTimer = setTimeout(function () { commit(); renderPanel(); }, 400);
      return;
    }
    if (!mod && !e.altKey) {
      var map = { v: "select", c: "calibrate", l: "line", s: "shape", x: "cutout", t: "aggregate", b: "setback", o: "callout", k: "check" };
      if (map[key]) { setTool(map[key]); return; }
      if (key === "a") { toggleArc(); return; }
      if (key === "f") { fit(); return; }
      if (key === "+" || key === "=") { zoomAt(cssW / 2, cssH / 2, 1.25); return; }
      if (key === "-") { zoomAt(cssW / 2, cssH / 2, 0.8); return; }
    }
  }
  function onKeyUp(e) {
    if (!E) return;
    if (e.key === "Shift") { E.shiftDown = false; requestDraw(); }
    if (e.key === " ") { E.spaceDown = false; cv.style.cursor = "default"; }
  }
  function toggleArc() { E.arcMode = !E.arcMode; if (!E.arcMode && E.draw) E.draw.pendingMid = null; if (E.arcMode && E.tool !== "shape" && E.tool !== "cutout") setTool("shape"); updateChrome(); requestDraw(); }
  function addAggregate() {
    if (!E.aggSel.length) return;
    var refs = E.aggSel.slice(), mid = refs[Math.floor((refs.length - 1) / 2)], r = refRing(mid), U = S.unit(E.plan, settings().labelSize);
    var q = G.segPoint(r, mid.i, 0.5), sign = r.closed ? (G.ringSignedArea(r) >= 0 ? 1 : -1) * (mid.h >= 0 ? -1 : 1) : 1;
    var tx = Math.cos(q.ang), ty = Math.sin(q.ang), nx = sign > 0 ? ty : -ty, ny = sign > 0 ? -tx : tx;
    if (!r.closed && ny > 0) { nx = -nx; ny = -ny; }
    var ag = { id: uid(), refs: refs, name: "", pos: { x: q.x + nx * U * 4.6, y: q.y + ny * U * 4.6 } };
    E.plan.aggs.push(ag); E.aggSel = []; commit(); setToolKeepSel("select"); selectHit({ type: "agg", id: ag.id });
  }

  /* ---------- size ---------- */
  function resize() {
    if (!stage || !E) return;
    var r = stage.getBoundingClientRect();
    var oldW = cssW, oldH = cssH;
    cssW = Math.max(1, r.width); cssH = Math.max(1, r.height); dpr = Math.min(window.devicePixelRatio || 1, 3);
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
    cv.style.width = cssW + "px"; cv.style.height = cssH + "px";
    if (!E.view || !oldW) fit(); else { E.view.tx += (cssW - oldW) / 2; E.view.ty += (cssH - oldH) / 2; viewChanged(); }
  }

  /* ---------- open / close ---------- */
  var wired = false;
  function wire() {
    if (wired) return; wired = true;
    cv = $("cv"); ctx = cv.getContext("2d"); loupe = $("loupe"); lctx = loupe.getContext("2d"); stage = $("stage");
    markImg = new Image(); markImg.src = "assets/mark.png";
    cv.addEventListener("pointerdown", onDown);
    cv.addEventListener("pointermove", onMove);
    cv.addEventListener("pointerup", onUp);
    cv.addEventListener("pointercancel", function (e) { ptrs.delete(e.pointerId); gesture = null; if (press && press.id === e.pointerId) cancelPress(); });
    cv.addEventListener("pointerleave", function (e) { if (!press && E && e.pointerType === "mouse") { E.cursor = null; requestDraw(); } });
    cv.addEventListener("wheel", onWheel, { passive: false });
    cv.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    cv.addEventListener("dblclick", function () { if (E && E.tool === "shape" && E.draw.pts.length >= 2) finishOpen(); });
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", function () { if (E) { E.shiftDown = false; E.spaceDown = false; } });
    if ("ResizeObserver" in window) new ResizeObserver(function () { if (E) resize(); }).observe(stage);
    else window.addEventListener("resize", function () { if (E) resize(); });
    if (window.ResizeObserver) { var tbObs = new ResizeObserver(function () { var eb = document.querySelector(".ed-body"); if (eb) eb.style.setProperty("--tb-h", $("toolbar").offsetHeight + "px"); }); tbObs.observe($("toolbar")); }
    $("toolbar").addEventListener("click", function (e) {
      var b = e.target.closest("[data-tool]"); if (b) { cb.click && cb.click(); setTool(b.dataset.tool); return; }
      var tg = e.target.closest(".tool"); if (!tg) return;
      cb.click && cb.click();
      if (tg.id === "tg-arc") toggleArc();
      else if (tg.id === "tg-angle") { E.angleLock = !E.angleLock; updateChrome(); }
      else if (tg.id === "tg-totals") { E.plan.totalsOnly = !E.plan.totalsOnly; commit(); }
      else if (tg.id === "tg-north") { E.plan.north.show = !E.plan.north.show; commit(); if (E.plan.north.show) { setToolKeepSel("select"); selectHit({ type: "north" }); } }
      else if (tg.id === "tg-summary") { E.plan.summary.show = !E.plan.summary.show; commit(); }
      else if (tg.id === "tg-badge") { E.plan.badge.show = !E.plan.badge.show; commit(); }
      else if (tg.id === "tg-fit") fit();
    });
    $("ed-undo").addEventListener("click", undo);
    $("ed-redo").addEventListener("click", redo);
    $("db-undo-pt").addEventListener("click", undoPoint);
    $("db-finish").addEventListener("click", finishOpen);
    $("db-close").addEventListener("click", function () {
      var d = E.draw; if (!d) return;
      if (d.pendingMid) { var last = d.pts[d.pts.length - 1]; d.arcs[d.pts.length - 1] = { b: G.bulgeFromMid(last, d.pts[0], d.pendingMid) }; d.pendingMid = null; closeDraft(true); }
      else closeDraft();
    });
    $("db-agg-done").addEventListener("click", addAggregate);
    $("db-cancel").addEventListener("click", function () { E.draw = { mode: E.tool, pts: [], arcs: [] }; E.aggSel = []; updateChrome(); requestDraw(); });
    $("panel-body").addEventListener("input", onPanelInput);
    $("panel-body").addEventListener("change", onPanelInput);
    $("panel-body").addEventListener("click", onPanelClick);
    $("panel-x").addEventListener("click", function () { E.sel = null; renderPanel(); requestDraw(); });
  }
  async function loadBackground(plan, src) {
    E.base = null; E.page = null; E.patch = null; E.pdf = null;
    if (plan.source.kind === "pdf") {
      var lib = await X.loadPdfjs();
      var pdf = await lib.getDocument({ data: new Uint8Array(src.bytes).slice(0), isEvalSupported: false }).promise;
      var page = await pdf.getPage(plan.source.page || 1);
      if (!E) { pdf.destroy(); return; }
      E.pdf = pdf; E.page = page;
      var vp1 = page.getViewport({ scale: 1 });
      plan.source.w = vp1.width; plan.source.h = vp1.height;
      var longPx = Math.min(4096, Math.max(2000, Math.round(Math.max(screen.width, screen.height) * (window.devicePixelRatio || 1) * 1.25)));
      var s0 = Math.min(6, longPx / Math.max(vp1.width, vp1.height));
      var vp = page.getViewport({ scale: s0 }), c = document.createElement("canvas");
      c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      var cctx = c.getContext("2d"); cctx.fillStyle = "#fff"; cctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: cctx, viewport: vp }).promise;
      E.base = c; E.baseScale = s0;
    } else {
      var blob = new Blob([src.bytes], { type: src.type || plan.source.mime || "image/jpeg" });
      var img = await createImageBitmap(blob);
      E.base = img; E.baseScale = Infinity;
    }
    requestDraw(); schedulePatch();
  }
  function ensureDefaults(plan) {
    plan.shapes = plan.shapes || []; plan.aggs = plan.aggs || []; plan.callouts = plan.callouts || []; plan.setbacks = plan.setbacks || [];
    plan.north = plan.north || { show: false, x: null, y: null, rot: 0 };
    plan.summary = plan.summary || { show: true, x: null, y: null };
    plan.badge = plan.badge || { show: true, x: null, y: null };
    plan.shapes.forEach(function (s) { s.holes = s.holes || []; s.ring.arcs = s.ring.arcs || []; s.ring.lo = s.ring.lo || []; });
  }
  async function open(plan, src, callbacks) {
    cb = callbacks || {};
    wire();
    await loadFonts();
    ensureDefaults(plan);
    E = { plan: plan, src: src, view: null, tool: "select", draw: { mode: "select", pts: [], arcs: [] }, sel: null, aggSel: [], hist: [], hi: -1, arcMode: false, angleLock: false, pointerKind: "mouse", scene: null, dirty: false, cursor: null };
    E.hist = [snapState()]; E.hi = 0;
    mcache = {};
    $("editor").classList.remove("hidden"); $("editor").removeAttribute("aria-hidden");
    document.body.classList.add("editing-plan");
    await loadBackground(plan, src);
    resize(); fit();
    setTool(plan.scale ? "select" : "calibrate");
    if (!plan.scale) cb.toast && cb.toast(t("startCal"));
    renderPanel(); updateChrome();
  }
  function close() {
    if (patchTask) { try { patchTask.cancel(); } catch (e) {} patchTask = null; }
    if (E && E.pdf) { try { E.pdf.destroy(); } catch (e) {} }
    E = null; ptrs.clear(); press = null; gesture = null;
    $("editor").classList.add("hidden"); $("editor").setAttribute("aria-hidden", "true");
    document.body.classList.remove("editing-plan");
    $("panel").classList.add("hidden"); loupe.classList.add("hidden");
  }
  // Calibration results from the dialog
  function applyTwoPoint(feet) {
    var d = E.draw; if (!d || d.pts.length < 2) return false;
    var L = G.dist(d.pts[0], d.pts[1]); if (!(L > 0) || !(feet > 0)) return false;
    E.plan.scale = { ftPerUnit: feet / L, method: "two", p1: d.pts[0], p2: d.pts[1], feet: feet };
    E.draw = { mode: "calibrate", pts: [], arcs: [] };
    commit(); setTool("check");
    return true;
  }
  function applyPreset(ftPerInch) {
    if (!(ftPerInch > 0)) return false;
    E.plan.scale = { ftPerUnit: ftPerInch / 72, method: "preset", presetFt: ftPerInch };
    E.draw = { mode: "calibrate", pts: [], arcs: [] };
    commit(); setTool("check");
    return true;
  }
  function cancelCalibration() { if (E && E.draw) { E.draw.pts = []; requestDraw(); updateChrome(); } }
  function calPreviewLength() { var d = E && E.draw; return d && d.pts.length === 2 ? G.dist(d.pts[0], d.pts[1]) : 0; }
  function thumbnail(maxW) {
    if (!E) return null;
    var W = E.plan.source.w, H = E.plan.source.h, s = (maxW || 320) / Math.max(W, H);
    var c = document.createElement("canvas"); c.width = Math.round(W * s); c.height = Math.round(H * s);
    var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
    if (E.base) x.drawImage(E.base, 0, 0, c.width, c.height);
    x.save(); x.scale(s, s); drawPrims(x, sceneNow().prims); x.restore();
    try { return c.toDataURL("image/jpeg", 0.72); } catch (e) { return null; }
  }
  root.SPEditor = {
    open: open, close: close, fit: fit, setTool: setTool, undo: undo, redo: redo,
    applyTwoPoint: applyTwoPoint, applyPreset: applyPreset, cancelCalibration: cancelCalibration, calPreviewLength: calPreviewLength,
    getPlan: function () { return E && E.plan; }, isOpen: function () { return !!E; }, isDirty: function () { return !!(E && E.dirty); }, markClean: function () { if (E) E.dirty = false; },
    thumbnail: thumbnail, refresh: function () { if (E) { mcache = {}; changed(); renderPanel(); } }, measure: measure,
    // test hooks (used by automated tests; harmless otherwise)
    _state: function () { return E; }, _w2s: function (p) { return w2s(p); }, _s2w: function (x, y) { return s2w(x, y); }, _commit: function () { commit(); }, _addAggregate: addAggregate,
    _setView: function (z, cx, cy) { E.view.z = z; E.view.tx = cssW / 2 - cx * z; E.view.ty = cssH / 2 - cy * z; viewChanged(); }
  };
})(self);
