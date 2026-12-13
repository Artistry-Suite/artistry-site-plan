/* Artistry Site Plan — scene builder. Turns a plan into drawing primitives (world units = PDF points, y down).
   The same primitives are drawn on screen (canvas) and into the exported PDF, so positions always match. */
(function (root) {
  "use strict";
  var G = root.SPGeom;
  var AGG_COLOR = "#7b1fa2", INK = "#111111", BRAND = "#355e3b";
  var SIZE_MULT = { s: 0.8, m: 1, l: 1.3 };

  function unit(plan, labelSize) { var w = plan.source.w, h = plan.source.h; return Math.max(w, h) / 110 * (SIZE_MULT[labelSize] || 1); }
  function ftPer(plan) { return plan.scale && plan.scale.ftPerUnit > 0 ? plan.scale.ftPerUnit : 0; }

  function ringCmds(r) {
    var c = [], n = G.segCount(r);
    if (!r.pts.length) return c;
    c.push({ c: "M", x: r.pts[0].x, y: r.pts[0].y });
    for (var i = 0; i < n; i++) {
      var A = G.segArc(r, i), e = G.segEnds(r, i);
      if (A) c.push({ c: "A", cx: A.cx, cy: A.cy, r: A.r, a0: A.a0, a1: A.a1, ccw: A.ccw, x: e[1].x, y: e[1].y, large: Math.abs(A.sweep) > Math.PI ? 1 : 0, sweep: A.sweep > 0 ? 1 : 0 });
      else c.push({ c: "L", x: e[1].x, y: e[1].y });
    }
    if (r.closed && n) c.push({ c: "Z" });
    return c;
  }
  function hexToRgb(h) { h = String(h || "#000").replace("#", ""); if (h.length === 3) h = h.replace(/(.)/g, "$1$1"); var n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function readableAngle(a) { while (a > Math.PI / 2) a -= Math.PI; while (a <= -Math.PI / 2) a += Math.PI; return a; }
  function outwardSign(r) { return G.ringSignedArea(r) >= 0 ? 1 : -1; }
  // unit normal for a segment point: side = +1 outward of a positive (clockwise on screen) ring
  function normalAt(ang, sign) { var tx = Math.cos(ang), ty = Math.sin(ang); return sign > 0 ? { x: ty, y: -tx } : { x: -ty, y: tx }; }

  function wrap(text, maxW, size, bold, measure) {
    var out = [];
    String(text || "").split(/\n/).forEach(function (para) {
      var words = para.split(/\s+/).filter(Boolean), line = "";
      if (!words.length) { out.push(""); return; }
      words.forEach(function (w) {
        var tryLine = line ? line + " " + w : w;
        if (!line || measure(tryLine, size, bold) <= maxW) line = tryLine;
        else { out.push(line); line = w; }
      });
      if (line) out.push(line);
    });
    return out;
  }
  function boxEdgePoint(cx, cy, hw, hh, tx, ty) {
    var dx = tx - cx, dy = ty - cy;
    if (!dx && !dy) return { x: cx, y: cy };
    var sx = dx ? hw / Math.abs(dx) : Infinity, sy = dy ? hh / Math.abs(dy) : Infinity, s = Math.min(sx, sy);
    if (s >= 1) return { x: cx, y: cy };
    return { x: cx + dx * s, y: cy + dy * s };
  }
  function arrowHead(tip, from, size, color) {
    var a = Math.atan2(tip.y - from.y, tip.x - from.x), w = size * 0.45;
    var bx = tip.x - Math.cos(a) * size, by = tip.y - Math.sin(a) * size;
    return { t: "path", subs: [[{ c: "M", x: tip.x, y: tip.y }, { c: "L", x: bx + Math.sin(a) * w, y: by - Math.cos(a) * w }, { c: "L", x: bx - Math.sin(a) * w, y: by + Math.cos(a) * w }, { c: "Z" }]], fill: color, fo: 1 };
  }

  function shapeName(sh, idx) { return sh.name || ("Shape " + (idx + 1)); }

  function totals(plan) {
    var k = ftPer(plan), area = 0, per = 0, rows = [];
    plan.shapes.forEach(function (sh, idx) {
      var len = G.ringLen(sh.ring) * k;
      if (sh.ring.closed) {
        var a = G.shapeArea(sh) * k * k;
        area += a; per += len;
        rows.push({ id: sh.id, name: shapeName(sh, idx), color: sh.color, area: a, per: len, closed: true });
      } else if (sh.ring.pts.length >= 2) {
        rows.push({ id: sh.id, name: shapeName(sh, idx), color: sh.color, area: 0, per: len, closed: false });
      }
    });
    return { area: area, per: per, rows: rows };
  }
  function aggTotal(plan, agg) {
    var k = ftPer(plan), s = 0;
    agg.refs.forEach(function (ref) {
      var sh = plan.shapes.filter(function (x) { return x.id === ref.s; })[0]; if (!sh) return;
      var r = ref.h >= 0 ? (sh.holes || [])[ref.h] : sh.ring; if (!r || ref.i >= G.segCount(r)) return;
      s += G.segLen(r, ref.i);
    });
    return s * k;
  }
  function setbackFeet(plan, sb) { return G.dist(sb.a, sb.b) * ftPer(plan); }
  function setbackText(plan, sb, units) {
    var o = String(sb.override || "").trim();
    if (o) {
      var f = G.parseFeet(o);
      if (isFinite(f)) return G.fmtLen(f, units) + " setback";
      return /setback/i.test(o) ? o : o + " setback";
    }
    return G.fmtLen(setbackFeet(plan, sb), units) + " setback";
  }

  // callout look: older plans have none of these fields and get the defaults (same look as v1.0)
  var CALLOUT_COLORS = ["#111111", "#ffffff", "#d62828", "#1e6fd9", "#2e7d32"];
  var CALLOUT_DEFAULT = { ts: 1, tc: INK, bg: "white", al: "center", w: 0 };
  function calloutStyle(co) {
    var ts = Number(co && co.ts), w = Number(co && co.w);
    var tc = co && /^#[0-9a-f]{6}$/i.test(co.tc || "") ? co.tc : INK;
    return {
      ts: isFinite(ts) && ts > 0 ? Math.max(0.5, Math.min(4, ts)) : 1,
      tc: tc,
      bg: co && (co.bg === "dark" || co.bg === "clear") ? co.bg : "white",
      al: co && co.al === "left" ? "left" : "center",
      w: isFinite(w) && w > 0 ? Math.max(8, Math.min(110, w)) : 0
    };
  }

  // setback label look: older plans have none of these fields and get the defaults (same look as v1.1)
  var SETBACK_DEFAULT = { ts: 1, tc: INK, bg: "white", oc: "", rot: 0 };
  function setbackStyle(sb) {
    var ts = Number(sb && sb.ts), rot = Number(sb && sb.rot);
    return {
      ts: isFinite(ts) && ts > 0 ? Math.max(0.5, Math.min(4, ts)) : 1,
      tc: sb && /^#[0-9a-f]{6}$/i.test(sb.tc || "") ? sb.tc : INK,
      bg: sb && (sb.bg === "dark" || sb.bg === "clear") ? sb.bg : "white",
      oc: sb && /^#[0-9a-f]{6}$/i.test(sb.oc || "") ? sb.oc : "",
      rot: isFinite(rot) ? Math.max(-180, Math.min(180, rot)) : 0
    };
  }

  function build(plan, opts) {
    var measure = opts.measure, units = opts.units || "ftin";
    var U = unit(plan, opts.labelSize), k = ftPer(plan);
    var P = [], hits = [];
    var W = plan.source.w, H = plan.source.h;

    // ---- shapes (fills + strokes) ----
    plan.shapes.forEach(function (sh) {
      var col = sh.color || "#d62828", w = U * 0.32;
      var subs = [ringCmds(sh.ring)];
      var outerSign = G.ringSignedArea(sh.ring) >= 0 ? 1 : -1;
      if (sh.ring.closed) (sh.holes || []).forEach(function (h) { if (!h.closed) return; var hs = G.ringSignedArea(h) >= 0 ? 1 : -1; subs.push(ringCmds(hs === outerSign ? G.reverseRing(h) : h)); });
      if (sh.ring.closed) P.push({ t: "path", subs: subs, fill: col, fo: sh.fillOpacity != null ? sh.fillOpacity : 0.18, evenodd: true });
      P.push({ t: "path", subs: [subs[0]], stroke: col, w: w, join: "round", cap: "round" });
      for (var i = 1; i < subs.length; i++) P.push({ t: "path", subs: [subs[i]], stroke: col, w: w * 0.8, dash: [U * 0.7, U * 0.45], join: "round" });
    });

    // ---- segment labels ----
    if (k && !plan.totalsOnly) {
      plan.shapes.forEach(function (sh) {
        var rings = [{ r: sh.ring, h: -1 }].concat((sh.holes || []).map(function (r, j) { return { r: r, h: j }; }));
        rings.forEach(function (rr) {
          var r = rr.r, n = G.segCount(r); if (!n) return;
          var sign = r.closed ? outwardSign(r) * (rr.h >= 0 ? -1 : 1) : 0;
          for (var i = 0; i < n; i++) {
            var ft = G.segLen(r, i) * k; if (ft < 0.05) continue;
            var m = G.segPoint(r, i, 0.5), nrm;
            if (sign) nrm = normalAt(m.ang, sign);
            else { nrm = normalAt(m.ang, 1); if (nrm.y > 0 || (nrm.y === 0 && nrm.x < 0)) nrm = { x: -nrm.x, y: -nrm.y }; }
            var size = U * 0.95, off = U * 1.05;
            var lo = (r.lo && r.lo[i]) || null;
            var x = m.x + nrm.x * off + (lo ? lo.dx : 0), y = m.y + nrm.y * off + (lo ? lo.dy : 0);
            var txt = G.fmtLen(ft, units), rot = readableAngle(m.ang);
            var tw = measure(txt, size, true);
            // too short to label cleanly (e.g. a small cutout): skip unless the label was moved by hand
            if (!lo && G.segLen(r, i) < tw * 1.15) continue;
            P.push({ t: "text", x: x, y: y, s: txt, size: size, color: sh.color || INK, bold: true, rot: rot, align: "center", bg: { fill: "#ffffff", fo: 0.82, pad: U * 0.18 } });
            hits.push({ type: "seglabel", s: sh.id, h: rr.h, i: i, cx: x, cy: y, w: tw + U * 0.5, hh: size * 1.3, rot: rot, z: 1 });
          }
        });
      });
    }

    // ---- aggregate totals ----
    if (k) (plan.aggs || []).forEach(function (ag) {
      var tot = aggTotal(plan, ag);
      ag.refs.forEach(function (ref) {
        var sh = plan.shapes.filter(function (x) { return x.id === ref.s; })[0]; if (!sh) return;
        var r = ref.h >= 0 ? (sh.holes || [])[ref.h] : sh.ring; if (!r || ref.i >= G.segCount(r)) return;
        var sign = r.closed ? outwardSign(r) * (ref.h >= 0 ? -1 : 1) : 1;
        var steps = 24, cmds = [], off = U * 2.3;
        for (var j = 0; j <= steps; j++) {
          var q = G.segPoint(r, ref.i, j / steps), nm = normalAt(q.ang, sign);
          if (!r.closed) { nm = normalAt(q.ang, 1); if (nm.y > 0) nm = { x: -nm.x, y: -nm.y }; nm = { x: -nm.x, y: -nm.y }; }
          cmds.push({ c: j ? "L" : "M", x: q.x + nm.x * off, y: q.y + nm.y * off });
          if (j === 0 || j === steps) {
            P.push({ t: "line", x1: q.x + nm.x * (off - U * 0.6), y1: q.y + nm.y * (off - U * 0.6), x2: q.x + nm.x * (off + U * 0.6), y2: q.y + nm.y * (off + U * 0.6), stroke: AGG_COLOR, w: U * 0.16 });
          }
        }
        P.push({ t: "path", subs: [cmds], stroke: AGG_COLOR, w: U * 0.16 });
      });
      var txt = G.fmtLen(tot, units) + (ag.name ? "  " + ag.name : "");
      var size = U * 1.55, tw = measure(txt, size, true);
      P.push({ t: "text", x: ag.pos.x, y: ag.pos.y, s: txt, size: size, color: AGG_COLOR, bold: true, rot: 0, align: "center", bg: { fill: "#ffffff", fo: 0.95, pad: U * 0.3, stroke: AGG_COLOR, sw: U * 0.14 } });
      hits.push({ type: "agg", id: ag.id, cx: ag.pos.x, cy: ag.pos.y, w: tw + U * 0.8, hh: size * 1.5, rot: 0, z: 3 });
    });

    // ---- setbacks ----
    if (k) (plan.setbacks || []).forEach(function (sb) {
      var a = sb.a, b = sb.b, L = G.dist(a, b); if (!L) return;
      var ah = U * 0.85;
      P.push({ t: "line", x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: INK, w: U * 0.13 });
      P.push(arrowHead(a, b, ah, INK)); P.push(arrowHead(b, a, ah, INK));
      var ang = Math.atan2(b.y - a.y, b.x - a.x), base = readableAngle(ang), nm = normalAt(ang, 1);
      var ss = setbackStyle(sb), rot = base + ss.rot * Math.PI / 180;
      if (nm.y > 0) nm = { x: -nm.x, y: -nm.y };
      var lo = sb.lo || { dx: 0, dy: 0 };
      var size = U * 0.9 * ss.ts, off = U * 0.95 + (size - U * 0.9) * 0.6, pd = ss.oc ? U * 0.22 : U * 0.15;
      var x = (a.x + b.x) / 2 + nm.x * off + lo.dx, y = (a.y + b.y) / 2 + nm.y * off + lo.dy;
      var txt = setbackText(plan, sb, units), tw = measure(txt, size, true);
      // label moved away from its default spot: thin leader line from the label back to the middle of the dimension arrows
      if (Math.hypot(lo.dx, lo.dy) > U * 1.6) {
        var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, cr = Math.cos(-rot), sr = Math.sin(-rot);
        var lx = (mx - x) * cr - (my - y) * sr, ly = (mx - x) * sr + (my - y) * cr;
        var ep = boxEdgePoint(0, 0, tw / 2 + pd, size * 0.62, lx, ly);
        var er = Math.cos(rot), es = Math.sin(rot), ex = x + ep.x * er - ep.y * es, ey = y + ep.x * es + ep.y * er;
        P.push({ t: "line", x1: ex, y1: ey, x2: mx, y2: my, stroke: INK, w: U * 0.07 });
        var dd = U * 0.34;
        P.push({ t: "rect", x: mx - dd / 2, y: my - dd / 2, w: dd, h: dd, fill: INK, fo: 1, rad: dd / 2 });
      }
      var sbg = ss.bg === "dark" ? { fill: "#111111", fo: 0.94, pad: pd } : ss.bg === "clear" ? { fill: "#ffffff", fo: 0, pad: pd } : { fill: "#ffffff", fo: 0.85, pad: pd };
      if (ss.oc) { sbg.stroke = ss.oc; sbg.sw = U * 0.1; }
      P.push({ t: "text", x: x, y: y, s: txt, size: size, color: ss.tc, bold: true, rot: rot, align: "center", bg: sbg });
      hits.push({ type: "setback", id: sb.id, cx: x, cy: y, w: tw + pd * 2 + U * 0.1, hh: size * 1.4, rot: rot, base: base, z: 2 });
    });

    // ---- callouts ----
    (plan.callouts || []).forEach(function (co) {
      var st = calloutStyle(co);
      var size = U * 1.12 * st.ts, lh = size * 1.3, pad = size * (0.6 / 1.12);
      var custom = st.w > 0, reqW = custom ? st.w * U : 0;
      var lines = wrap(co.text, custom ? Math.max(reqW - pad * 2, size) : U * 34, size, true, measure);
      var tw = 0; lines.forEach(function (l) { tw = Math.max(tw, measure(l, size, true)); });
      var bw = custom ? Math.max(reqW, tw + pad * 2) : tw + pad * 2, bh = lines.length * lh + pad * 1.4;
      var cx = co.pos.x, cy = co.pos.y;
      var e = boxEdgePoint(cx, cy, bw / 2, bh / 2, co.anchor.x, co.anchor.y);
      if (G.dist(e, co.anchor) > U * 1.2) {
        P.push({ t: "line", x1: e.x, y1: e.y, x2: co.anchor.x, y2: co.anchor.y, stroke: INK, w: U * 0.16 });
        P.push(arrowHead(co.anchor, e, U * 1.1, INK));
      }
      var box = { t: "rect", x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh, stroke: st.tc, sw: U * 0.16, rad: U * 0.4 };
      if (st.bg === "dark") { box.fill = "#111111"; box.fo = 0.94; } else if (st.bg === "white") { box.fill = "#ffffff"; box.fo = 0.96; }
      P.push(box);
      lines.forEach(function (l, j) {
        var left = st.al === "left";
        P.push({ t: "text", x: left ? cx - bw / 2 + pad : cx, y: cy - bh / 2 + pad * 0.7 + lh * (j + 0.5), s: l, size: size, color: st.tc, bold: true, rot: 0, align: left ? "left" : "center" });
      });
      hits.push({ type: "callout", id: co.id, cx: cx, cy: cy, w: bw, hh: bh, rot: 0, z: 4, U: U });
    });

    // ---- summary box ----
    if (plan.summary && plan.summary.show) {
      var T = totals(plan), size = U * 0.95, rh = size * 1.55, pad = U * 0.8, sw = size * 0.8, gap = U * 1.2;
      var title = "SITE PLAN SUMMARY";
      var rows = [];
      if (!k) rows.push({ name: "Scale not set", a: "", p: "" });
      else T.rows.forEach(function (r) { rows.push({ name: r.name, color: r.color, a: r.closed ? G.fmtArea(r.area) : "", p: (r.closed ? "" : "") + (Math.round(r.per * 10) / 10).toFixed(1) + " lin ft" + (r.closed ? "" : " (line)") }); });
      var nw = measure(title, size * 1.05, true), aw = 0, pw = 0;
      rows.forEach(function (r) { nw = Math.max(nw, measure(r.name, size, false) + (r.color ? sw + U * 0.5 : 0)); aw = Math.max(aw, measure(r.a, size, false)); pw = Math.max(pw, measure(r.p, size, false)); });
      var totA = k ? "Total area: " + G.fmtArea(T.area) : "", totP = k ? "Total perimeter: " + (Math.round(T.per * 10) / 10).toFixed(1) + " ft (linear ft)" : "";
      var tw2 = Math.max(measure(totA, size * 1.05, true), measure(totP, size * 1.05, true));
      var bw = Math.max(nw + gap + aw + gap + pw, tw2) + pad * 2;
      var bh = pad * 2 + rh * 1.2 + rows.length * rh + (k ? rh * 0.5 + rh * 2.1 : 0);
      var pos = plan.summary.x != null ? { x: plan.summary.x, y: plan.summary.y } : { x: U * 2.5, y: H - bh - U * 2.5 };
      var x0 = pos.x, y0 = pos.y;
      P.push({ t: "rect", x: x0, y: y0, w: bw, h: bh, fill: "#ffffff", fo: 0.96, stroke: BRAND, sw: U * 0.2, rad: U * 0.35 });
      var yy = y0 + pad + rh * 0.5;
      P.push({ t: "text", x: x0 + pad, y: yy, s: title, size: size * 1.05, color: BRAND, bold: true, rot: 0, align: "left" });
      yy += rh * 1.2;
      rows.forEach(function (r) {
        var nx = x0 + pad;
        if (r.color) { P.push({ t: "rect", x: nx, y: yy - sw / 2, w: sw, h: sw, fill: r.color, fo: 0.35, stroke: r.color, sw: U * 0.12, rad: U * 0.1 }); nx += sw + U * 0.5; }
        P.push({ t: "text", x: nx, y: yy, s: r.name, size: size, color: INK, bold: false, rot: 0, align: "left" });
        if (r.a) P.push({ t: "text", x: x0 + pad + nw + gap + aw, y: yy, s: r.a, size: size, color: INK, bold: false, rot: 0, align: "right" });
        if (r.p) P.push({ t: "text", x: x0 + bw - pad, y: yy, s: r.p, size: size, color: INK, bold: false, rot: 0, align: "right" });
        yy += rh;
      });
      if (k) {
        P.push({ t: "line", x1: x0 + pad, y1: yy - rh * 0.25, x2: x0 + bw - pad, y2: yy - rh * 0.25, stroke: BRAND, w: U * 0.1 });
        yy += rh * 0.4;
        P.push({ t: "text", x: x0 + pad, y: yy, s: totA, size: size * 1.05, color: INK, bold: true, rot: 0, align: "left" });
        yy += rh;
        P.push({ t: "text", x: x0 + pad, y: yy, s: totP, size: size * 1.05, color: INK, bold: true, rot: 0, align: "left" });
      }
      hits.push({ type: "summary", cx: x0 + bw / 2, cy: y0 + bh / 2, w: bw, hh: bh, rot: 0, z: 5, x0: x0, y0: y0 });
    }

    // ---- brand badge (rectangular brand plate — deliberately NOT a round seal) ----
    if (plan.badge && plan.badge.show) {
      var c = plan.client || {}, s1 = U * 1.05, s2 = U * 0.9, s3 = U * 0.78, s4 = U * 0.66, pad2 = U * 0.75;
      var l1 = "PREPARED BY ARTISTRY SITE PLAN", l2 = "for Artistry Pavers";
      var addr = [c.street, [c.city, [c.state, c.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ")].filter(Boolean).join(", ");
      var l3 = [c.name, addr].filter(Boolean).join(" · ");
      var l4 = opts.dateText || "";
      var l5 = "Measurements are approximate. This is not a survey.";
      var lines2 = [[l1, s1, true, BRAND], [l2, s2, false, INK]];
      if (l3) lines2.push([l3, s3, false, INK]);
      if (l4) lines2.push([l4, s3, false, INK]);
      lines2.push([l5, s4, false, "#555555"]);
      var textW = 0; lines2.forEach(function (L) { textW = Math.max(textW, measure(L[0], L[1], L[2])); });
      var lineH = 0; lines2.forEach(function (L) { lineH += L[1] * 1.45; });
      var bh2 = lineH + pad2 * 2, markW = bh2 * 0.82;
      var bw2 = markW + pad2 + textW + pad2 * 1.4;
      var pos2 = plan.badge.x != null ? { x: plan.badge.x, y: plan.badge.y } : { x: W - bw2 - U * 2.5, y: H - bh2 - U * 2.5 };
      var bx = pos2.x, by = pos2.y;
      P.push({ t: "rect", x: bx, y: by, w: bw2, h: bh2, fill: "#ffffff", fo: 0.97, stroke: BRAND, sw: U * 0.28, rad: 0 });
      P.push({ t: "rect", x: bx + U * 0.35, y: by + U * 0.35, w: bw2 - U * 0.7, h: bh2 - U * 0.7, stroke: BRAND, sw: U * 0.07, rad: 0 });
      P.push({ t: "rect", x: bx + U * 0.35, y: by + U * 0.35, w: markW - U * 0.35, h: bh2 - U * 0.7, fill: BRAND, fo: 1, rad: 0 });
      var mh = (bh2 - U * 0.7) * 0.72, mw = mh * (167 / 182);
      P.push({ t: "img", key: "mark", x: bx + U * 0.35 + (markW - U * 0.35 - mw) / 2, y: by + (bh2 - mh) / 2, w: mw, h: mh });
      var ty = by + pad2, tx = bx + markW + pad2;
      lines2.forEach(function (L) {
        ty += L[1] * 0.725;
        P.push({ t: "text", x: tx, y: ty, s: L[0], size: L[1], color: L[3], bold: L[2], rot: 0, align: "left" });
        ty += L[1] * 0.725;
      });
      hits.push({ type: "badge", cx: bx + bw2 / 2, cy: by + bh2 / 2, w: bw2, hh: bh2, rot: 0, z: 5, x0: bx, y0: by });
    }

    // ---- north arrow ----
    if (plan.north && plan.north.show) {
      var ns = U * 3.2, rot2 = (plan.north.rot || 0) * Math.PI / 180;
      var npos = plan.north.x != null ? { x: plan.north.x, y: plan.north.y } : { x: W - U * 6, y: U * 7 };
      var cs = Math.cos(rot2), sn = Math.sin(rot2);
      var tr = function (x, y) { return { x: npos.x + x * cs - y * sn, y: npos.y + x * sn + y * cs }; };
      var tip = tr(0, -ns), bl = tr(-ns * 0.55, ns * 0.75), br = tr(ns * 0.55, ns * 0.75), mid = tr(0, ns * 0.35);
      P.push({ t: "path", subs: [[{ c: "M", x: tip.x, y: tip.y }, { c: "L", x: bl.x, y: bl.y }, { c: "L", x: mid.x, y: mid.y }, { c: "Z" }]], fill: INK, fo: 1, stroke: INK, w: U * 0.12, join: "round" });
      P.push({ t: "path", subs: [[{ c: "M", x: tip.x, y: tip.y }, { c: "L", x: br.x, y: br.y }, { c: "L", x: mid.x, y: mid.y }, { c: "Z" }]], fill: "#ffffff", fo: 1, stroke: INK, w: U * 0.12, join: "round" });
      var np = tr(0, -ns - U * 1.3);
      P.push({ t: "text", x: np.x, y: np.y, s: "N", size: U * 1.5, color: INK, bold: true, rot: rot2, align: "center", bg: { fill: "#ffffff", fo: 0.8, pad: U * 0.1 } });
      hits.push({ type: "north", cx: npos.x, cy: npos.y - U * 0.6, w: ns * 1.6, hh: ns * 2.6, rot: 0, z: 5, x0: npos.x, y0: npos.y, R: ns + U * 2.2 });
    }
    return { prims: P, hits: hits, U: U };
  }

  // ----- auto sentence -----
  var ADJ = { pavers: "paver", travertine: "travertine", marble: "marble", porcelain: "porcelain", asphalt: "asphalt", concrete: "concrete", gravel: "gravel", shellrock: "shellrock", grass: "grass", dirt: "dirt" };
  var NOUN = { pavers: "pavers", travertine: "travertine", marble: "marble", porcelain: "porcelain", asphalt: "asphalt", concrete: "concrete", gravel: "gravel", shellrock: "shellrock", grass: "grass", dirt: "dirt" };
  var SOFT = { grass: 1, dirt: 1 };
  function clean(s) { return String(s || "").trim().replace(/\s+/g, " "); }
  function lc(s) { s = clean(s); return /^[A-Z]{2,}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1); }
  function sentence(setup, areaSf, jobOverride) {
    setup = setup || {};
    var job = jobOverride || setup.job || "driveway";
    var jobN = job === "other" ? lc(setup.jobOther) || "area" : job;
    var nm = setup.newmat || "pavers";
    var newAdj = nm === "other" ? lc(setup.newmatOther) || "new material" : ADJ[nm];
    var newNoun = nm === "other" ? lc(setup.newmatOther) || "new material" : NOUN[nm];
    var ex = setup.existing || "";
    var exOther = ex === "other";
    var exAdj = exOther ? lc(setup.existingOther) : (ADJ[ex] || "");
    var exNoun = exOther ? lc(setup.existingOther) : (NOUN[ex] || "");
    var soft = !!SOFT[ex];
    var s;
    switch (setup.action) {
      case "replace":
        if (!ex || (exOther && !exAdj)) s = "Replace existing " + jobN + " with " + newNoun;
        else if (soft) s = "Replace existing " + exNoun + " with new " + newAdj + " " + jobN;
        else s = "Replace existing " + exAdj + " " + jobN + " with " + newNoun;
        break;
      case "expand":
        s = "Expand existing " + newAdj + " " + jobN + " with " + newNoun + (exNoun ? " over existing " + exNoun : "");
        break;
      case "overlay":
        if (!ex || (exOther && !exAdj)) s = "Install " + newAdj + " overlay on existing " + jobN;
        else if (soft) s = "Install " + newAdj + " overlay on existing " + exNoun;
        else s = "Install " + newAdj + " overlay on existing " + exAdj + " " + jobN;
        break;
      default:
        s = "Install new " + newAdj + " " + jobN + (exNoun ? " over existing " + exNoun : "");
    }
    if (areaSf != null && isFinite(areaSf) && areaSf > 0) s += " (approx. " + Math.round(areaSf).toLocaleString("en-US") + " sq ft)";
    s = s.replace(/\s+/g, " ").trim();
    return s.charAt(0).toUpperCase() + s.slice(1) + ".";
  }

  var api = { setbackStyle: setbackStyle, SETBACK_DEFAULT: SETBACK_DEFAULT, calloutStyle: calloutStyle, CALLOUT_COLORS: CALLOUT_COLORS, CALLOUT_DEFAULT: CALLOUT_DEFAULT, build: build, unit: unit, ftPer: ftPer, totals: totals, aggTotal: aggTotal, setbackFeet: setbackFeet, setbackText: setbackText, sentence: sentence, ringCmds: ringCmds, hexToRgb: hexToRgb, AGG_COLOR: AGG_COLOR, BRAND: BRAND };
  root.SPScene = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof self !== "undefined" ? self : this);
