/* Artistry Site Plan — geometry (pure math, no DOM). World units = PDF points (1/72 in), y down. */
(function (root) {
  "use strict";
  var TAU = Math.PI * 2;
  function dist(a, b) { return Math.hypot(b.x - a.x, b.y - a.y); }
  function normAng(a) { a = a % TAU; return a < 0 ? a + TAU : a; }

  // A ring: { pts:[{x,y}], arcs:[null | {b}], closed:bool, lo:[null|{dx,dy}] }
  // arcs[i].b = signed bulge = sagitta / chord length for segment i (pts[i] -> pts[i+1]).
  function segCount(r) { var n = r.pts.length; return r.closed ? (n >= 3 || (n === 2 && r.arcs && r.arcs.some(function (a) { return a && a.b; })) ? n : 0) : Math.max(0, n - 1); }
  function segEnds(r, i) { var n = r.pts.length; return [r.pts[i], r.pts[(i + 1) % n]]; }
  function bulgeMid(a, b, bulge) {
    var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, L = dist(a, b);
    if (!L) return { x: mx, y: my };
    // normal = rotate chord direction +90deg (screen: to the right-hand side when y is down)
    var nx = -(b.y - a.y) / L, ny = (b.x - a.x) / L;
    return { x: mx + nx * bulge * L, y: my + ny * bulge * L };
  }
  function bulgeFromMid(a, b, m) {
    var L = dist(a, b); if (!L) return 0;
    var nx = -(b.y - a.y) / L, ny = (b.x - a.x) / L;
    return ((m.x - (a.x + b.x) / 2) * nx + (m.y - (a.y + b.y) / 2) * ny) / L;
  }
  // Circle arc through three points. Returns null if (nearly) collinear.
  function arc3(p0, pm, p1) {
    var ax = p0.x, ay = p0.y, bx = pm.x, by = pm.y, cx = p1.x, cy = p1.y;
    var d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
    var chord = Math.hypot(cx - ax, cy - ay) || 1;
    if (Math.abs(d) < 1e-9 * chord * chord) return null;
    var a2 = ax * ax + ay * ay, b2 = bx * bx + by * by, c2 = cx * cx + cy * cy;
    var ux = (a2 * (by - cy) + b2 * (cy - ay) + c2 * (ay - by)) / d;
    var uy = (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / d;
    var r = Math.hypot(ax - ux, ay - uy);
    if (r > 1e6 * chord) return null;
    var a0 = Math.atan2(ay - uy, ax - ux), am = Math.atan2(by - uy, bx - ux), a1 = Math.atan2(cy - uy, cx - ux);
    var d1 = normAng(a1 - a0), dm = normAng(am - a0), sweep;
    if (dm < d1) sweep = d1; else sweep = -(TAU - d1);
    return { cx: ux, cy: uy, r: r, a0: a0, a1: a0 + sweep, sweep: sweep, ccw: sweep < 0, len: r * Math.abs(sweep), p0: p0, p1: p1, mid: pm };
  }
  function segArc(r, i) {
    var a = r.arcs && r.arcs[i];
    if (!a || !a.b || Math.abs(a.b) < 1e-6) return null;
    var e = segEnds(r, i);
    return arc3(e[0], bulgeMid(e[0], e[1], a.b), e[1]);
  }
  function segLen(r, i) { var A = segArc(r, i); if (A) return A.len; var e = segEnds(r, i); return dist(e[0], e[1]); }
  function ringLen(r) { var s = 0, n = segCount(r); for (var i = 0; i < n; i++) s += segLen(r, i); return s; }
  // Signed area by Green's theorem; exact for circular arcs.
  function ringSignedArea(r) {
    if (!r.closed || r.pts.length < 2) return 0;
    var s = 0, n = segCount(r);
    for (var i = 0; i < n; i++) {
      var A = segArc(r, i), e = segEnds(r, i);
      if (A) {
        var R = A.r;
        s += 0.5 * (R * R * A.sweep + R * A.cx * (Math.sin(A.a1) - Math.sin(A.a0)) - R * A.cy * (Math.cos(A.a1) - Math.cos(A.a0)));
      } else s += 0.5 * (e[0].x * e[1].y - e[1].x * e[0].y);
    }
    return s;
  }
  function ringArea(r) { return Math.abs(ringSignedArea(r)); }
  function shapeArea(sh) {
    if (!sh.ring.closed) return 0;
    var a = ringArea(sh.ring);
    (sh.holes || []).forEach(function (h) { a -= ringArea(h); });
    return Math.max(0, a);
  }
  // Point along segment at parameter t (0..1), tangent angle and outward normal
  function segPoint(r, i, t) {
    var A = segArc(r, i), e = segEnds(r, i);
    if (A) {
      var ang = A.a0 + A.sweep * t;
      var p = { x: A.cx + A.r * Math.cos(ang), y: A.cy + A.r * Math.sin(ang) };
      var tan = ang + (A.sweep > 0 ? Math.PI / 2 : -Math.PI / 2);
      return { x: p.x, y: p.y, ang: tan };
    }
    return { x: e[0].x + (e[1].x - e[0].x) * t, y: e[0].y + (e[1].y - e[0].y) * t, ang: Math.atan2(e[1].y - e[0].y, e[1].x - e[0].x) };
  }
  // Flatten a ring to a polyline (arcs subdivided) for drawing hit tests / point-in-polygon
  function flatten(r, perArc) {
    var out = [], n = segCount(r);
    if (!r.pts.length) return out;
    out.push({ x: r.pts[0].x, y: r.pts[0].y });
    for (var i = 0; i < n; i++) {
      var A = segArc(r, i), e = segEnds(r, i);
      if (A) {
        var k = perArc || Math.max(8, Math.ceil(Math.abs(A.sweep) / 0.05));
        for (var j = 1; j <= k; j++) { var ang = A.a0 + A.sweep * j / k; out.push({ x: A.cx + A.r * Math.cos(ang), y: A.cy + A.r * Math.sin(ang) }); }
      } else out.push({ x: e[1].x, y: e[1].y });
    }
    return out;
  }
  function pointInPoly(p, poly) {
    var inside = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var a = poly[i], b = poly[j];
      if (((a.y > p.y) !== (b.y > p.y)) && (p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x)) inside = !inside;
    }
    return inside;
  }
  function pointInShape(p, sh) {
    if (!sh.ring.closed) return false;
    if (!pointInPoly(p, flatten(sh.ring))) return false;
    for (var i = 0; i < (sh.holes || []).length; i++) if (pointInPoly(p, flatten(sh.holes[i]))) return false;
    return true;
  }
  function closestOnLine(p, a, b) {
    var dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
    var t = L2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2 : 0;
    t = Math.max(0, Math.min(1, t));
    var q = { x: a.x + dx * t, y: a.y + dy * t };
    return { p: q, t: t, d: dist(p, q) };
  }
  function closestOnSeg(r, i, p) {
    var A = segArc(r, i), e = segEnds(r, i);
    if (!A) return closestOnLine(p, e[0], e[1]);
    var ang = Math.atan2(p.y - A.cy, p.x - A.cx);
    var rel = A.sweep > 0 ? normAng(ang - A.a0) : normAng(A.a0 - ang);
    var sw = Math.abs(A.sweep), t;
    if (rel <= sw) t = rel / sw;
    else t = (rel - sw < TAU - rel) ? 1 : 0;
    var q = segPoint(r, i, t);
    return { p: { x: q.x, y: q.y }, t: t, d: dist(p, q) };
  }
  // Perpendicular distance from p to the infinite line through a-b, and the foot point
  function perpFoot(p, a, b) {
    var dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
    var t = L2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2 : 0;
    var q = { x: a.x + dx * t, y: a.y + dy * t };
    return { p: q, d: dist(p, q), t: t };
  }
  // Angle-lock: snap direction from origin o to p to multiples of step (radians) relative to base angle
  function angleLock(o, p, base, step) {
    var a = Math.atan2(p.y - o.y, p.x - o.x), L = dist(o, p);
    var k = Math.round((a - base) / step), na = base + k * step;
    var proj = (p.x - o.x) * Math.cos(na) + (p.y - o.y) * Math.sin(na);
    if (proj < 0) proj = L;
    return { x: o.x + Math.cos(na) * proj, y: o.y + Math.sin(na) * proj };
  }
  // ----- length formatting -----
  function fmtFtIn(ft) {
    if (!isFinite(ft)) return "";
    var neg = ft < 0; ft = Math.abs(ft);
    var tot = Math.round(ft * 12), f = Math.floor(tot / 12), i = tot - f * 12;
    return (neg ? "-" : "") + f + "' " + i + '"';
  }
  function fmtDec(ft) { return isFinite(ft) ? (Math.round(ft * 10) / 10).toFixed(1) + " ft" : ""; }
  function fmtLen(ft, units) { return units === "dec" ? fmtDec(ft) : fmtFtIn(ft); }
  function fmtArea(sf) { return Math.round(sf).toLocaleString("en-US") + " sq ft"; }
  // Parse "100", "100.5", "52' 6\"", "52'6", "52 ft 6 in", "52-6" -> feet
  function parseFeet(s) {
    s = String(s || "").trim().toLowerCase().replace(/,/g, ".").replace(/[’′]/g, "'").replace(/[”″]/g, '"');
    if (!s) return NaN;
    var m = s.match(/^(\d+(?:\.\d+)?)\s*(?:'|ft|feet|foot)\s*(?:(\d+(?:\.\d+)?)\s*(?:"|in|inch|inches)?)?$/);
    if (m) return parseFloat(m[1]) + (m[2] ? parseFloat(m[2]) / 12 : 0);
    m = s.match(/^(\d+(?:\.\d+)?)\s*(?:"|in|inch|inches)$/);
    if (m) return parseFloat(m[1]) / 12;
    m = s.match(/^(\d+)\s*-\s*(\d+(?:\.\d+)?)$/);
    if (m) return parseInt(m[1], 10) + parseFloat(m[2]) / 12;
    m = s.match(/^(\d+(?:\.\d+)?)$/);
    if (m) return parseFloat(m[1]);
    return NaN;
  }
  function reverseRing(r) {
    var n = r.pts.length, segs = segCount(r), pts = r.pts.slice().reverse(), arcs = [], lo = [], i, a, o;
    if (!r.closed) {
      for (i = 0; i < segs; i++) { a = r.arcs && r.arcs[segs - 1 - i]; arcs[i] = a && a.b ? { b: -a.b } : null; lo[i] = (r.lo && r.lo[segs - 1 - i]) || null; }
    } else {
      for (i = 0; i < n; i++) { o = ((n - 2 - i) % n + n) % n; a = r.arcs && r.arcs[o]; arcs[i] = a && a.b ? { b: -a.b } : null; lo[i] = (r.lo && r.lo[o]) || null; }
    }
    return { pts: pts, arcs: arcs, closed: r.closed, lo: lo };
  }
  var api = { reverseRing: reverseRing, dist: dist, segCount: segCount, segEnds: segEnds, bulgeMid: bulgeMid, bulgeFromMid: bulgeFromMid, arc3: arc3, segArc: segArc,
    segLen: segLen, ringLen: ringLen, ringSignedArea: ringSignedArea, ringArea: ringArea, shapeArea: shapeArea, segPoint: segPoint,
    flatten: flatten, pointInPoly: pointInPoly, pointInShape: pointInShape, closestOnLine: closestOnLine, closestOnSeg: closestOnSeg,
    perpFoot: perpFoot, angleLock: angleLock, fmtFtIn: fmtFtIn, fmtDec: fmtDec, fmtLen: fmtLen, fmtArea: fmtArea, parseFeet: parseFeet, normAng: normAng };
  root.SPGeom = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof self !== "undefined" ? self : this);
