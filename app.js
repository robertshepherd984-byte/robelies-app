/* Robelie's Bakeshop – recipe app
   Phone-first. Data lives in Supabase (or on this phone only, in demo mode). */
(function () {
  "use strict";

  var CFG = window.ROBELIES_CONFIG || {};
  var DEMO = !CFG.SUPABASE_URL || !CFG.SUPABASE_ANON_KEY;
  var BUCKET = "recipe-photos";
  var app = document.getElementById("app");

  /* ---------- small helpers ---------- */
  var store = {
    get: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { window.localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del: function (k) { try { window.localStorage.removeItem(k); } catch (e) {} }
  };

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function lines(text) {
    return String(text || "").split(/\r?\n/)
      .map(function (l) { return l.replace(/^\s*(\d+\s*[.)]|[-•*])\s+/, "").trim(); })
      .filter(Boolean);
  }

  function byName(a, b) {
    return a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true });
  }

  var toastTimer;
  function toast(msg, ms) {
    var t = document.getElementById("toast");
    t.textContent = msg;
    t.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.add("hidden"); }, ms || 2600);
  }

  function confirmBox(title, message, okLabel, danger) {
    return new Promise(function (resolve) {
      var root = document.getElementById("modal-root");
      root.innerHTML =
        '<div class="modal-back" data-close="1"><div class="modal" role="dialog" aria-modal="true">' +
        "<h2>" + esc(title) + "</h2><p>" + esc(message) + "</p>" +
        '<div class="row"><button class="btn outline" data-v="0">Cancel</button>' +
        '<button class="btn ' + (danger ? "danger" : "primary") + '" data-v="1">' + esc(okLabel) + "</button></div>" +
        "</div></div>";
      root.onclick = function (e) {
        var b = e.target.closest("[data-v]");
        if (b) { root.innerHTML = ""; resolve(b.getAttribute("data-v") === "1"); }
        else if (e.target.getAttribute && e.target.getAttribute("data-close")) { root.innerHTML = ""; resolve(false); }
      };
    });
  }

  var LOGO = function (h) {
    var w = Math.round(h * 170 / 190);
    return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 170 190" aria-hidden="true">' +
      '<ellipse cx="85" cy="22" rx="46" ry="11" fill="none" stroke="#F2B43C" stroke-width="10"/>' +
      '<circle cx="85" cy="112" r="72" fill="#F2B43C"/>' +
      '<text x="85" y="138" text-anchor="middle" font-family="Fraunces, Georgia, serif" font-size="80" ' +
      'font-weight="700" font-style="italic" fill="#4A2C1A">R</text></svg>';
  };
  var ICON = {
    back: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
    chev: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
    search: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    plus: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    camera: '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    cake: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 21V12h16v9M4 16c2 1.5 4 1.5 5.3 0 1.4 1.5 4 1.5 5.4 0 1.3 1.5 3.3 1.5 5.3 0M12 12V8M12 5.5c.8-.8.8-1.7 0-2.5-.8.8-.8 1.7 0 2.5z"/><path d="M3 21h18"/></svg>',
    fb: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.9.3-1.5 1.5-1.5h1.5V4.4c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2.3H8.1v3h2.5V21h2.9z"/></svg>'
  };

  /* ---------- images: shrink before saving (saves mobile data) ---------- */
  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { resolve({ img: img, url: url }); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("That photo could not be opened. Try another one.")); };
      img.src = url;
    });
  }
  function toBlob(canvas, q) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (b) { b ? resolve(b) : reject(new Error("Could not prepare the photo.")); }, "image/jpeg", q);
    });
  }
  function makePhotos(file, maxFull) {
    return loadImage(file).then(function (r) {
      var img = r.img, W = img.naturalWidth, H = img.naturalHeight;
      var s = Math.min(1, maxFull / Math.max(W, H));
      var c1 = document.createElement("canvas");
      c1.width = Math.round(W * s); c1.height = Math.round(H * s);
      c1.getContext("2d").drawImage(img, 0, 0, c1.width, c1.height);
      var side = Math.min(W, H), T = 240;
      var c2 = document.createElement("canvas");
      c2.width = T; c2.height = T;
      c2.getContext("2d").drawImage(img, (W - side) / 2, (H - side) / 2, side, side, 0, 0, T, T);
      URL.revokeObjectURL(r.url);
      return Promise.all([toBlob(c1, 0.8), toBlob(c2, 0.75)]);
    }).then(function (b) { return { full: b[0], thumb: b[1] }; });
  }
  function blobToDataURL(blob) {
    return new Promise(function (resolve) {
      var fr = new FileReader();
      fr.onload = function () { resolve(fr.result); };
      fr.readAsDataURL(blob);
    });
  }

  /* ---------- data: demo (this phone only) ---------- */
  var DemoDB = {
    key: "robelies-demo-recipes",
    mem: null,
    all: function () {
      if (!this.mem) {
        try { this.mem = JSON.parse(store.get(this.key) || "[]"); } catch (e) { this.mem = []; }
      }
      return this.mem;
    },
    persist: function () {
      if (!store.set(this.key, JSON.stringify(this.mem))) toast("Phone storage is full – this recipe will be lost when the app closes.", 4500);
    },
    list: function () {
      return Promise.resolve(this.all().map(function (r) {
        return { id: r.id, name: r.name, thumbUrl: r.thumb || null };
      }).sort(byName));
    },
    get: function (id) {
      var r = this.all().filter(function (x) { return x.id === id; })[0];
      if (!r) return Promise.reject(new Error("Recipe not found."));
      return Promise.resolve({ id: r.id, name: r.name, ingredients: r.ingredients, directions: r.directions, photoUrl: r.photo || null, photoPath: r.photo ? "demo" : null });
    },
    save: function (rec, photo, removePhoto) {
      var self = this, list = this.all(), existing = null;
      if (rec.id) existing = list.filter(function (x) { return x.id === rec.id; })[0];
      var target = existing || { id: "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) };
      target.name = rec.name; target.ingredients = rec.ingredients; target.directions = rec.directions;
      var p = Promise.resolve();
      if (photo) {
        p = Promise.all([blobToDataURL(photo.full), blobToDataURL(photo.thumb)]).then(function (d) { target.photo = d[0]; target.thumb = d[1]; });
      } else if (removePhoto) { delete target.photo; delete target.thumb; }
      return p.then(function () {
        if (!existing) list.push(target);
        self.persist();
        return target.id;
      });
    },
    remove: function (id) {
      this.mem = this.all().filter(function (x) { return x.id !== id; });
      this.persist();
      return Promise.resolve();
    }
  };

  /* ---------- data: Supabase (shared between her phone and yours) ---------- */
  var sb = null;
  function loadSupabaseLib() {
    if (window.supabase && window.supabase.createClient) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
      s.onload = resolve;
      s.onerror = function () { reject(new Error("No internet connection. Check your data or Wi-Fi and try again.")); };
      document.head.appendChild(s);
    });
  }
  function check(res) { if (res.error) throw res.error; return res.data; }
  function thumbPathOf(p) { return p ? p.replace("/photo-", "/thumb-") : null; }

  var urlCache = {};
  function signedUrls(paths) {
    var now = Date.now(), need = [];
    paths.forEach(function (p) { if (p && !(urlCache[p] && urlCache[p].exp > now)) need.push(p); });
    var p = need.length ? sb.storage.from(BUCKET).createSignedUrls(need, 3600).then(check).then(function (rows) {
      rows.forEach(function (r) { if (r.signedUrl) urlCache[r.path] = { url: r.signedUrl, exp: now + 55 * 60 * 1000 }; });
    }) : Promise.resolve();
    return p.then(function () {
      var out = {};
      paths.forEach(function (x) { if (x && urlCache[x]) out[x] = urlCache[x].url; });
      return out;
    });
  }

  var CloudDB = {
    list: function () {
      return sb.from("recipes").select("id,name,photo_path").then(check).then(function (rows) {
        var thumbs = rows.map(function (r) { return thumbPathOf(r.photo_path); }).filter(Boolean);
        return signedUrls(thumbs).catch(function () { return {}; }).then(function (urls) {
          return rows.map(function (r) {
            return { id: r.id, name: r.name, thumbUrl: urls[thumbPathOf(r.photo_path)] || null };
          }).sort(byName);
        });
      });
    },
    get: function (id) {
      return sb.from("recipes").select("*").eq("id", id).single().then(check).then(function (r) {
        var base = { id: r.id, name: r.name, ingredients: r.ingredients, directions: r.directions, photoPath: r.photo_path, photoUrl: null };
        if (!r.photo_path) return base;
        return signedUrls([r.photo_path]).catch(function () { return {}; }).then(function (u) { base.photoUrl = u[r.photo_path] || null; return base; });
      });
    },
    save: function (rec, photo, removePhoto, oldPath) {
      var fields = { name: rec.name, ingredients: rec.ingredients, directions: rec.directions, updated_at: new Date().toISOString() };
      var idP = rec.id
        ? sb.from("recipes").update(fields).eq("id", rec.id).then(check).then(function () { return rec.id; })
        : sb.from("recipes").insert(fields).select("id").single().then(check).then(function (r) { return r.id; });
      return idP.then(function (id) {
        if (photo) {
          var ts = Date.now(), full = id + "/photo-" + ts + ".jpg", thumb = id + "/thumb-" + ts + ".jpg";
          var bucket = sb.storage.from(BUCKET);
          return Promise.all([
            bucket.upload(full, photo.full, { contentType: "image/jpeg", upsert: true }).then(check),
            bucket.upload(thumb, photo.thumb, { contentType: "image/jpeg", upsert: true }).then(check)
          ]).then(function () {
            return sb.from("recipes").update({ photo_path: full }).eq("id", id).then(check);
          }).then(function () {
            if (oldPath) bucket.remove([oldPath, thumbPathOf(oldPath)]).catch(function () {});
            return id;
          });
        }
        if (removePhoto && oldPath) {
          return sb.from("recipes").update({ photo_path: null }).eq("id", id).then(check).then(function () {
            sb.storage.from(BUCKET).remove([oldPath, thumbPathOf(oldPath)]).catch(function () {});
            return id;
          });
        }
        return id;
      });
    },
    remove: function (id, oldPath) {
      return sb.from("recipes").delete().eq("id", id).then(check).then(function () {
        if (oldPath) sb.storage.from(BUCKET).remove([oldPath, thumbPathOf(oldPath)]).catch(function () {});
      });
    }
  };

  var DB = DEMO ? DemoDB : CloudDB;

  function friendlyError(e) {
    var m = (e && (e.message || e.error_description)) || "";
    if (/fetch|network|internet|Failed to load/i.test(m)) return "No internet connection. Please try again.";
    if (/JWT|session|auth/i.test(m)) return "Please enter your PIN again.";
    return m || "Something went wrong. Please try again.";
  }

  /* ---------- navigation ---------- */
  var depth = 0;            // how many screens deep we went inside the app
  var dirtyForm = false;
  function go(hash) { depth++; location.hash = hash; }
  function back(fallback) {
    if (depth > 0) { depth--; history.back(); }
    else location.replace(fallback || "#/");
  }
  function route() {
    var h = location.hash.replace(/^#/, "") || "/";
    var m;
    if ((m = h.match(/^\/r\/(.+)$/))) return showDetail(decodeURIComponent(m[1]));
    if (h === "/new") return showForm(null);
    if ((m = h.match(/^\/edit\/(.+)$/))) return showForm(decodeURIComponent(m[1]));
    if (h === "/learn") return showLearn();
    if (h === "/learn/new") return showLearnForm(null);
    if ((m = h.match(/^\/learn\/edit\/(.+)$/))) return showLearnForm(decodeURIComponent(m[1]));
    return showList();
  }

  function topbar(opts) {
    opts = opts || {};
    return '<header class="topbar">' +
      (opts.back ? '<button class="icon-btn back-btn" id="back" aria-label="Back">' + ICON.back + "</button>" : "") +
      '<a class="brand" href="#/" aria-label="Home">' + LOGO(40) +
      '<span><span class="brand-name">Robelie\'s</span><br><span class="brand-sub">' + esc(opts.sub || "Recipes") + "</span></span></a>" +
      '<span class="spacer"></span>' + menuButton() + '</header>';
  }

  /* ---------- install prompt ---------- */
  var deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferredPrompt = e;
    var el = document.getElementById("install-slot");
    if (el) el.innerHTML = installBanner();
  });
  function isStandalone() {
    return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
  }
  function installBanner() {
    if (isStandalone() || store.get("robelies-install-hidden")) return "";
    var ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    var body, action = "";
    if (deferredPrompt) {
      body = "<strong>Install Robelie's</strong>Put the app on your home screen.";
      action = '<button class="pill-btn" id="install-btn">Install</button>';
    } else if (ios) {
      body = "<strong>Add to Home Screen</strong>Tap the Share button, then “Add to Home Screen”.";
    } else if (/android/i.test(navigator.userAgent)) {
      body = "<strong>Install Robelie's</strong>Tap the browser menu ⋮, then “Install app” or “Add to Home screen”.";
    } else return "";
    return '<div class="banner install">' + LOGO(34) + '<div class="txt">' + body + "</div>" + action +
      '<button class="close" id="install-close" aria-label="Hide">×</button></div>';
  }

  /* ---------- screens ---------- */
  var allRecipes = [];
  var searchText = "";

  function showList() {
    dirtyForm = false;
    app.innerHTML = topbar({}) +
      "<main>" +
      (DEMO ? '<div class="banner demo"><div><strong>Demo mode.</strong> Recipes save on this phone only. Add the Supabase settings in config.js to share them between phones.</div></div>' : "") +
      '<div id="install-slot">' + installBanner() + "</div>" +
      '<div class="search">' + ICON.search +
      '<input id="q" type="search" placeholder="Search recipes" autocomplete="off" enterkeyhint="search" value="' + esc(searchText) + '"></div>' +
      '<div id="list"><div class="loading">Loading recipes…</div></div>' +
      '<div class="links">' +
      (CFG.FACEBOOK_URL ? '<a href="' + esc(CFG.FACEBOOK_URL) + '" target="_blank" rel="noopener">' + ICON.fb + "Robelie's on Facebook</a><br>" : "") +
      (DEMO ? "" : '<button class="lock" id="lock">Lock app</button>') +
      "</div></main>" +
      '<div class="bottom-bar"><div class="inner"><button class="btn primary" id="add">' + ICON.plus + "Add Recipe</button></div></div>";

    document.getElementById("add").onclick = function () { go("#/new"); };
    document.getElementById("q").oninput = function (e) { searchText = e.target.value; drawList(); };
    var lock = document.getElementById("lock");
    if (lock) lock.onclick = function () { sb.auth.signOut().then(showLogin); };

    DB.list().then(function (rows) { allRecipes = rows; drawList(); })
      .catch(function (e) {
        document.getElementById("list").innerHTML = '<div class="empty"><p>' + esc(friendlyError(e)) + '</p><p><button class="pill-btn" id="retry">Try again</button></p></div>';
        document.getElementById("retry").onclick = showList;
      });
  }

  function drawList() {
    var el = document.getElementById("list");
    if (!el) return;
    if (!allRecipes.length) {
      el.innerHTML = '<div class="empty"><div class="hand">Lami kaayo!</div><h2>No recipes yet</h2>' +
        "<p>Tap <strong>Add Recipe</strong> below to save your first one. Your banana cake would be a great start!</p></div>";
      return;
    }
    var q = searchText.trim().toLowerCase();
    var rows = q ? allRecipes.filter(function (r) { return r.name.toLowerCase().indexOf(q) !== -1; }) : allRecipes;
    if (!rows.length) { el.innerHTML = '<div class="empty"><p>No recipe called “' + esc(searchText) + "”.</p></div>"; return; }
    var html = '<div class="count">' + rows.length + (rows.length === 1 ? " recipe" : " recipes") + "</div>", last = "";
    rows.forEach(function (r) {
      var L = r.name.charAt(0).toUpperCase();
      if (!/[A-Z]/.test(L)) L = "#";
      if (L !== last && rows.length > 6) { html += '<div class="letter">' + esc(L) + "</div>"; last = L; }
      html += '<button class="recipe-card" data-id="' + esc(r.id) + '">' +
        '<span class="thumb">' + (r.thumbUrl ? '<img src="' + esc(r.thumbUrl) + '" alt="" loading="lazy">' : ICON.cake) + "</span>" +
        '<span class="name">' + esc(r.name) + "</span>" +
        '<span class="chev">' + ICON.chev + "</span></button>";
    });
    el.innerHTML = html;
    el.onclick = function (e) {
      var b = e.target.closest(".recipe-card");
      if (b) go("#/r/" + encodeURIComponent(b.getAttribute("data-id")));
    };
  }

  function showDetail(id) {
    dirtyForm = false;
    app.innerHTML = topbar({ back: true }) + '<main><div class="loading">Loading…</div></main>';
    document.getElementById("back").onclick = function () { back("#/"); };
    DB.get(id).then(function (r) {
      var ing = lines(r.ingredients), steps = lines(r.directions);
      app.innerHTML = topbar({ back: true }) +
        '<main class="detail">' +
        (r.photoUrl ? '<div class="hero"><img src="' + esc(r.photoUrl) + '" alt="' + esc(r.name) + '"></div>' : "") +
        "<h1>" + esc(r.name) + "</h1>" +
        '<div class="section"><h2>Ingredients</h2>' +
        (ing.length ? '<ul class="ing">' + ing.map(function (l) { return "<li><span>" + esc(l) + "</span></li>"; }).join("") + "</ul>" : '<p class="none">No ingredients yet.</p>') +
        "</div>" +
        '<div class="section"><h2>Directions</h2>' +
        (steps.length ? '<ol class="steps">' + steps.map(function (l) { return "<li><span>" + esc(l) + "</span></li>"; }).join("") + "</ol>" : '<p class="none">No directions yet.</p>') +
        "</div></main>" +
        '<div class="bottom-bar"><div class="inner">' +
        '<button class="btn danger" id="del" style="flex:0 0 36%">Delete</button>' +
        '<button class="btn primary" id="edit">Edit</button></div></div>';
      document.getElementById("back").onclick = function () { back("#/"); };
      document.getElementById("edit").onclick = function () { go("#/edit/" + encodeURIComponent(r.id)); };
      document.getElementById("del").onclick = function () {
        confirmBox("Delete this recipe?", "“" + r.name + "” and its photo will be removed for good.", "Delete", true).then(function (ok) {
          if (!ok) return;
          DB.remove(r.id, r.photoPath).then(function () {
            toast("Recipe deleted");
            allRecipes = allRecipes.filter(function (x) { return x.id !== r.id; });
            back("#/");
          }).catch(function (e) { toast(friendlyError(e), 4000); });
        });
      };
      window.scrollTo(0, 0);
    }).catch(function (e) {
      app.innerHTML = topbar({ back: true }) + '<main><div class="empty"><p>' + esc(friendlyError(e)) + "</p></div></main>";
      document.getElementById("back").onclick = function () { back("#/"); };
    });
  }

  function showForm(id) {
    var editing = !!id;
    var state = { photo: null, preview: null, removePhoto: false, existingUrl: null, oldPath: null };
    dirtyForm = false;

    function render(r) {
      app.innerHTML = topbar({ back: true, sub: editing ? "Edit recipe" : "New recipe" }) +
        '<main class="form"><h1>' + (editing ? "Edit recipe" : "Add a recipe") + "</h1>" +
        '<div class="field"><label for="f-name">Recipe name <span class="req">*</span></label>' +
        '<input type="text" id="f-name" autocomplete="off" autocapitalize="words" placeholder="e.g. Banana Cake" value="' + esc(r.name) + '"></div>' +
        '<div class="field"><label>Photo</label>' +
        '<button type="button" class="photo-pick" id="pick" aria-label="Add photo"></button>' +
        '<input type="file" id="file" accept="image/*" class="hidden">' +
        '<div class="photo-actions hidden" id="photo-actions"><button type="button" id="change">Change photo</button><button type="button" id="remove">Remove</button></div></div>' +
        '<div class="field"><label for="f-ing">Ingredients</label><p class="hint">One ingredient per line, e.g. “2 cups flour”.</p>' +
        '<textarea id="f-ing" placeholder="2 cups flour&#10;1 cup sugar&#10;3 ripe bananas">' + esc(r.ingredients) + "</textarea></div>" +
        '<div class="field"><label for="f-dir">Directions</label><p class="hint">One step per line.</p>' +
        '<textarea id="f-dir" placeholder="Preheat oven to 175°C&#10;Mash the bananas&#10;Mix everything and bake 50 minutes">' + esc(r.directions) + "</textarea></div>" +
        "</main>" +
        '<div class="bottom-bar"><div class="inner">' +
        '<button class="btn outline" id="cancel" style="flex:0 0 36%">Cancel</button>' +
        '<button class="btn primary" id="save">Save</button></div></div>';
      drawPhoto();
      var fileIn = document.getElementById("file");
      function choose() { fileIn.value = ""; fileIn.click(); }
      document.getElementById("pick").onclick = choose;
      document.getElementById("change").onclick = choose;
      document.getElementById("remove").onclick = function () {
        if (state.preview) URL.revokeObjectURL(state.preview);
        state.photo = null; state.preview = null; state.removePhoto = !!state.existingUrl; state.existingUrl = null;
        dirtyForm = true; drawPhoto();
      };
      fileIn.onchange = function () {
        var f = fileIn.files && fileIn.files[0];
        if (!f) return;
        var pick = document.getElementById("pick");
        pick.innerHTML = '<span class="ph">Preparing photo…</span>';
        makePhotos(f, 1280).then(function (p) {
          if (state.preview) URL.revokeObjectURL(state.preview);
          state.photo = p; state.preview = URL.createObjectURL(p.full); state.removePhoto = false;
          dirtyForm = true; drawPhoto();
        }).catch(function (e) { toast(e.message, 4000); drawPhoto(); });
      };
      ["f-name", "f-ing", "f-dir"].forEach(function (k) { document.getElementById(k).oninput = function () { dirtyForm = true; }; });
      function leave() {
        if (!dirtyForm) return back(editing ? "#/r/" + encodeURIComponent(id) : "#/");
        confirmBox("Leave without saving?", "Your changes to this recipe will be lost.", "Leave", true).then(function (ok) {
          if (ok) { dirtyForm = false; back(editing ? "#/r/" + encodeURIComponent(id) : "#/"); }
        });
      }
      document.getElementById("back").onclick = leave;
      document.getElementById("cancel").onclick = leave;
      document.getElementById("save").onclick = save;
      if (!editing) setTimeout(function () { var n = document.getElementById("f-name"); if (n) n.focus(); }, 50);
    }

    function drawPhoto() {
      var pick = document.getElementById("pick"), acts = document.getElementById("photo-actions");
      if (!pick) return;
      var url = state.preview || state.existingUrl;
      pick.innerHTML = url ? '<img src="' + esc(url) + '" alt="Recipe photo">' : '<span class="ph">' + ICON.camera + "Tap to add a photo</span>";
      acts.classList.toggle("hidden", !url);
    }

    function save() {
      var name = document.getElementById("f-name").value.trim();
      if (!name) { toast("Please give the recipe a name."); document.getElementById("f-name").focus(); return; }
      var btn = document.getElementById("save");
      btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Saving…';
      var rec = { id: id, name: name, ingredients: document.getElementById("f-ing").value.trim(), directions: document.getElementById("f-dir").value.trim() };
      DB.save(rec, state.photo, state.removePhoto, state.oldPath).then(function (newId) {
        dirtyForm = false;
        toast(editing ? "Recipe updated" : "Recipe saved!");
        if (editing) back("#/r/" + encodeURIComponent(newId));
        else location.replace("#/r/" + encodeURIComponent(newId));
      }).catch(function (e) {
        btn.disabled = false; btn.textContent = "Save";
        toast(friendlyError(e), 4500);
      });
    }

    if (!editing) { render({ name: "", ingredients: "", directions: "" }); return; }
    app.innerHTML = topbar({ back: true, sub: "Edit recipe" }) + '<main><div class="loading">Loading…</div></main>';
    document.getElementById("back").onclick = function () { back("#/"); };
    DB.get(id).then(function (r) {
      state.existingUrl = r.photoUrl; state.oldPath = r.photoPath;
      render(r);
    }).catch(function (e) { toast(friendlyError(e), 4000); back("#/"); });
  }

  function showLogin(msg) {
    app.innerHTML = '<div class="login">' + LOGO(110) +
      '<div class="hand">Lami kaayo!</div><h1>Robelie\'s</h1><div class="sub">BAKESHOP · CEBU</div>' +
      '<input id="pin" class="pin" type="password" inputmode="numeric" autocomplete="current-password" placeholder="PIN" aria-label="PIN">' +
      '<div class="err" id="err">' + esc(msg || "") + "</div>" +
      '<button class="btn primary" id="go">Open</button></div>';
    var pin = document.getElementById("pin"), btn = document.getElementById("go");
    function submit() {
      var v = pin.value.trim();
      if (!v) { pin.focus(); return; }
      btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>';
      sb.auth.signInWithPassword({ email: CFG.LOGIN_EMAIL, password: v }).then(function (res) {
        if (res.error) throw res.error;
        start();
      }).catch(function (e) {
        btn.disabled = false; btn.textContent = "Open";
        var m = (e && e.message) || "";
        document.getElementById("err").textContent = /invalid|credentials/i.test(m) ? "Wrong PIN. Please try again." : friendlyError(e);
        pin.value = ""; pin.focus();
      });
    }
    btn.onclick = submit;
    pin.onkeydown = function (e) { if (e.key === "Enter") submit(); };
    setTimeout(function () { pin.focus(); }, 100);
  }

    /* ---------- menu (☰) ---------- */
  var MENU_ICON = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
  var PLAY_ICON = '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l6-3.5z" fill="currentColor"/></svg>';
  var PEN_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>';

  function menuButton() {
    return '<button class="icon-btn menu-btn" id="menu-btn" aria-label="Menu">' + MENU_ICON + "</button>";
  }

  function openMenu() {
    var here = location.hash.indexOf("#/learn") === 0 ? "learn" : "recipes";
    var root = document.getElementById("modal-root");
    root.innerHTML =
      '<div class="drawer-back" data-close="1"></div>' +
      '<nav class="drawer" aria-label="Menu">' +
      '<div class="head">' + LOGO(36) + '<span class="brand-name">Robelie\'s</span></div>' +
      '<a class="item' + (here === "recipes" ? " active" : "") + '" href="#/" data-nav="#/">📖 Recipes</a>' +
      '<a class="item' + (here === "learn" ? " active" : "") + '" href="#/learn" data-nav="#/learn">🎓 Learn</a>' +
      '<div class="item off">💰 Money tracker<span class="soon">SOON</span></div>' +
      '<div class="item off">🏷️ Pricing<span class="soon">SOON</span></div>' +
      '<div class="sep"></div>' +
      (CFG.WEBSITE_URL ? '<a class="item" href="' + esc(CFG.WEBSITE_URL) + '" target="_blank" rel="noopener">🌐 Robelie\'s website</a>' : "") +
      (CFG.FACEBOOK_URL ? '<a class="item" href="' + esc(CFG.FACEBOOK_URL) + '" target="_blank" rel="noopener">👍 Facebook page</a>' : "") +
      (DEMO ? "" : '<button class="item" id="menu-lock">🔒 Lock app</button>') +
      "</nav>";
    root.onclick = function (e) {
      var nav = e.target.closest("[data-nav]");
      if (nav) {
        e.preventDefault();
        root.innerHTML = "";
        if (location.hash !== nav.getAttribute("data-nav") && !(location.hash === "" && nav.getAttribute("data-nav") === "#/")) go(nav.getAttribute("data-nav"));
        return;
      }
      if (e.target.closest("#menu-lock")) { root.innerHTML = ""; sb.auth.signOut().then(function () { showLogin(); }); return; }
      if (e.target.getAttribute && e.target.getAttribute("data-close")) root.innerHTML = "";
      if (e.target.closest("a[target=_blank]")) root.innerHTML = "";
    };
  }
  document.addEventListener("click", function (e) { if (e.target.closest("#menu-btn")) openMenu(); });
  window.addEventListener("hashchange", function () {
    var r = document.getElementById("modal-root");
    if (r && r.querySelector(".drawer")) r.innerHTML = "";
  });

  /* ---------- Learn: data ---------- */
  var SECTIONS = ["Cakes & Frosting", "Decorating", "Breads", "Business Tips", "Courses & Schools"];

  function youtubeId(url) {
    var m = String(url).match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
    return m ? m[1] : null;
  }
  function siteName(url) {
    try { return new URL(url).hostname.replace(/^www\./, ""); } catch (e) { return ""; }
  }
  function cleanUrl(u) {
    u = String(u || "").trim();
    if (u && !/^https?:\/\//i.test(u)) u = "https://" + u;
    return u;
  }

  var LearnDemo = {
    key: "robelies-demo-learn",
    all: function () { try { return JSON.parse(store.get(this.key) || "[]"); } catch (e) { return []; } },
    list: function () { return Promise.resolve(this.all()); },
    get: function (id) {
      var r = this.all().filter(function (x) { return x.id === id; })[0];
      return r ? Promise.resolve(r) : Promise.reject(new Error("Link not found."));
    },
    save: function (rec) {
      var list = this.all();
      if (rec.id) list = list.map(function (x) { return x.id === rec.id ? rec : x; });
      else { rec.id = "l" + Date.now().toString(36); list.push(rec); }
      store.set(this.key, JSON.stringify(list));
      return Promise.resolve(rec.id);
    },
    remove: function (id) {
      store.set(this.key, JSON.stringify(this.all().filter(function (x) { return x.id !== id; })));
      return Promise.resolve();
    }
  };
  var LearnCloud = {
    list: function () { return sb.from("learn_links").select("*").order("created_at", { ascending: true }).then(check); },
    get: function (id) { return sb.from("learn_links").select("*").eq("id", id).single().then(check); },
    save: function (rec) {
      var f = { title: rec.title, url: rec.url, section: rec.section, note: rec.note };
      return rec.id
        ? sb.from("learn_links").update(f).eq("id", rec.id).then(check).then(function () { return rec.id; })
        : sb.from("learn_links").insert(f).select("id").single().then(check).then(function (r) { return r.id; });
    },
    remove: function (id) { return sb.from("learn_links").delete().eq("id", id).then(check); }
  };
  var LearnDB = DEMO ? LearnDemo : LearnCloud;

  /* ---------- Learn: screens ---------- */
  function showLearn() {
    dirtyForm = false;
    app.innerHTML = topbar({ sub: "Learn" }) +
      '<main><p class="learn-intro">Videos and courses picked for you. Tap one to watch.</p>' +
      '<div id="learn-list"><div class="loading">Loading…</div></div></main>' +
      '<div class="bottom-bar"><div class="inner"><button class="btn primary" id="add-link">' + ICON.plus + "Add Link</button></div></div>";
    document.getElementById("add-link").onclick = function () { go("#/learn/new"); };

    LearnDB.list().then(function (rows) {
      var el = document.getElementById("learn-list");
      if (!el) return;
      if (!rows.length) {
        el.innerHTML = '<div class="empty"><div class="hand">Tuon ta!</div><h2>Nothing here yet</h2>' +
          "<p>Tap <strong>Add Link</strong> to save a baking video or course.</p></div>";
        return;
      }
      var html = "";
      var extra = rows.map(function (r) { return r.section; }).filter(function (s, i, a) { return SECTIONS.indexOf(s) === -1 && a.indexOf(s) === i; });
      SECTIONS.concat(extra).forEach(function (sec) {
        var items = rows.filter(function (r) { return r.section === sec; });
        if (!items.length) return;
        html += '<div class="learn-sec">' + esc(sec) + "</div>";
        items.forEach(function (r) {
          var yt = youtubeId(r.url);
          html += '<div class="learn-row"><a class="learn-card" href="' + esc(r.url) + '" target="_blank" rel="noopener">' +
            '<span class="lt">' + (yt ? '<img src="https://i.ytimg.com/vi/' + yt + '/mqdefault.jpg" alt="" loading="lazy">' : PLAY_ICON) + "</span>" +
            '<span><span class="tt">' + esc(r.title) + "</span>" +
            (r.note ? '<div class="nt">' + esc(r.note) + "</div>" : "") +
            '<div class="src">' + esc(yt ? "YouTube" : siteName(r.url)) + "</div></span></a>" +
            '<button class="learn-edit" data-edit="' + esc(r.id) + '" aria-label="Edit link">' + PEN_ICON + "</button></div>";
        });
      });
      el.innerHTML = html;
      el.onclick = function (e) {
        var b = e.target.closest("[data-edit]");
        if (b) go("#/learn/edit/" + encodeURIComponent(b.getAttribute("data-edit")));
      };
    }).catch(function (e) {
      var el = document.getElementById("learn-list");
      if (el) el.innerHTML = '<div class="empty"><p>' + esc(friendlyError(e)) + "</p></div>";
    });
  }

  function showLearnForm(id) {
    var editing = !!id;
    dirtyForm = false;
    function render(r) {
      var section = r.section || SECTIONS[0];
      app.innerHTML = topbar({ back: true, sub: "Learn" }) +
        '<main class="form"><h1>' + (editing ? "Edit link" : "Add a link") + "</h1>" +
        '<div class="field"><label for="l-url">Link <span class="req">*</span></label>' +
        '<p class="hint">Paste a YouTube or website link.</p>' +
        '<input type="url" id="l-url" inputmode="url" autocomplete="off" placeholder="https://youtube.com/..." value="' + esc(r.url || "") + '"></div>' +
        '<div class="field"><label for="l-title">Title <span class="req">*</span></label>' +
        '<input type="text" id="l-title" autocomplete="off" placeholder="e.g. Easy chiffon cake" value="' + esc(r.title || "") + '"></div>' +
        '<div class="field"><label>Section</label><div class="chips" id="l-sec">' +
        SECTIONS.map(function (s) { return '<button type="button" class="chip' + (s === section ? " on" : "") + '" data-sec="' + esc(s) + '">' + esc(s) + "</button>"; }).join("") +
        "</div></div>" +
        '<div class="field"><label for="l-note">Note (optional)</label>' +
        '<input type="text" id="l-note" autocomplete="off" placeholder="e.g. Start with this one 😊" value="' + esc(r.note || "") + '"></div>' +
        (editing ? '<button class="btn danger" id="l-del" style="width:100%;flex:none;margin-top:8px">Delete link</button>' : "") +
        "</main>" +
        '<div class="bottom-bar"><div class="inner">' +
        '<button class="btn outline" id="l-cancel" style="flex:0 0 36%">Cancel</button>' +
        '<button class="btn primary" id="l-save">Save</button></div></div>';

      var urlIn = document.getElementById("l-url"), titleIn = document.getElementById("l-title");
      document.getElementById("l-sec").onclick = function (e) {
        var c = e.target.closest("[data-sec]");
        if (!c) return;
        section = c.getAttribute("data-sec"); dirtyForm = true;
        Array.prototype.forEach.call(this.querySelectorAll(".chip"), function (x) { x.classList.toggle("on", x === c); });
      };
      ["l-title", "l-note"].forEach(function (k) { document.getElementById(k).oninput = function () { dirtyForm = true; }; });
      urlIn.oninput = function () { dirtyForm = true; };
      urlIn.onchange = function () {
        var u = cleanUrl(urlIn.value);
        if (!youtubeId(u) || titleIn.value.trim()) return;
        fetch("https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent(u))
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (j) { if (j && j.title && !titleIn.value.trim()) titleIn.value = j.title; })
          .catch(function () {});
      };

      function leave() {
        if (!dirtyForm) return back("#/learn");
        confirmBox("Leave without saving?", "This link won't be saved.", "Leave", true).then(function (ok) {
          if (ok) { dirtyForm = false; back("#/learn"); }
        });
      }
      document.getElementById("back").onclick = leave;
      document.getElementById("l-cancel").onclick = leave;

      document.getElementById("l-save").onclick = function () {
        var url = cleanUrl(urlIn.value), title = titleIn.value.trim();
        if (!url || !siteName(url)) { toast("Please paste a link."); urlIn.focus(); return; }
        if (!title) { toast("Please add a title."); titleIn.focus(); return; }
        var btn = this;
        btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Saving…';
        LearnDB.save({ id: id, url: url, title: title, section: section, note: document.getElementById("l-note").value.trim() })
          .then(function () { dirtyForm = false; toast(editing ? "Link updated" : "Link saved!"); back("#/learn"); })
          .catch(function (e) { btn.disabled = false; btn.textContent = "Save"; toast(friendlyError(e), 4500); });
      };

      var del = document.getElementById("l-del");
      if (del) del.onclick = function () {
        confirmBox("Delete this link?", "“" + titleIn.value + "” will be removed from Learn.", "Delete", true).then(function (ok) {
          if (!ok) return;
          LearnDB.remove(id).then(function () { dirtyForm = false; toast("Link deleted"); back("#/learn"); })
            .catch(function (e) { toast(friendlyError(e), 4000); });
        });
      };
      if (!editing) setTimeout(function () { urlIn.focus(); }, 50);
    }

    if (!editing) { render({}); return; }
    app.innerHTML = topbar({ back: true, sub: "Learn" }) + '<main><div class="loading">Loading…</div></main>';
    LearnDB.get(id).then(render).catch(function (e) { toast(friendlyError(e), 4000); back("#/learn"); });
  }

  /* ---------- start ---------- */
  document.addEventListener("click", function (e) {
    if (e.target.closest("#install-close")) { store.set("robelies-install-hidden", "1"); var s = document.getElementById("install-slot"); if (s) s.innerHTML = ""; }
    if (e.target.closest("#install-btn") && deferredPrompt) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.finally(function () { deferredPrompt = null; var s = document.getElementById("install-slot"); if (s) s.innerHTML = ""; });
    }
  });
  window.addEventListener("hashchange", route);

  function start() {
    if (location.hash && location.hash !== "#/") { depth = 0; }
    route();
  }

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
  }

  if (DEMO) { start(); return; }

  app.innerHTML = '<div class="login">' + LOGO(110) + '<div class="loading">Opening…</div></div>';
  loadSupabaseLib().then(function () {
    sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
    sb.auth.onAuthStateChange(function (evt) { if (evt === "SIGNED_OUT") showLogin(); });
    return sb.auth.getSession();
  }).then(function (res) {
    if (res && res.data && res.data.session) start(); else showLogin();
  }).catch(function (e) {
    app.innerHTML = '<div class="login">' + LOGO(110) + '<p class="err">' + esc(friendlyError(e)) + '</p><button class="btn primary" onclick="location.reload()">Try again</button></div>';
  });
})();
