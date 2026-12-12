/* Artistry Site Plan — local storage on this device only (IndexedDB). Plans and their survey files never leave the device. */
(function (root) {
  "use strict";
  var DB_NAME = "artistry-site-plan", VER = 1, dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      var rq = indexedDB.open(DB_NAME, VER);
      rq.onupgradeneeded = function () {
        var db = rq.result;
        if (!db.objectStoreNames.contains("plans")) db.createObjectStore("plans", { keyPath: "id" });
        if (!db.objectStoreNames.contains("files")) db.createObjectStore("files", { keyPath: "id" });
      };
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = function () { dbp = null; rej(rq.error); };
    });
    return dbp;
  }
  function tx(storeName, mode, fn) {
    return open().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(storeName, mode), st = t.objectStore(storeName), out;
        var r = fn(st);
        if (r) r.onsuccess = function () { out = r.result; };
        t.oncomplete = function () { res(out); };
        t.onerror = function () { rej(t.error); };
        t.onabort = function () { rej(t.error || new Error("aborted")); };
      });
    });
  }
  var api = {
    listPlans: function () { return tx("plans", "readonly", function (s) { return s.getAll(); }).then(function (l) { return l || []; }); },
    getPlan: function (id) { return tx("plans", "readonly", function (s) { return s.get(id); }); },
    putPlan: function (p) { return tx("plans", "readwrite", function (s) { return s.put(p); }); },
    deletePlan: function (id) {
      return tx("plans", "readwrite", function (s) { return s.delete(id); }).then(function () { return tx("files", "readwrite", function (s) { return s.delete(id); }); });
    },
    getFile: function (id) { return tx("files", "readonly", function (s) { return s.get(id); }); },
    putFile: function (id, rec) { rec.id = id; return tx("files", "readwrite", function (s) { return s.put(rec); }); },
    estimate: function () { return navigator.storage && navigator.storage.estimate ? navigator.storage.estimate() : Promise.resolve(null); },
    persist: function () { try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {} }
  };
  root.SPStore = api;
})(self);
