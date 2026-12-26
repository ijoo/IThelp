// Modal tambah/ubah generik: tombol [data-edit]='{"id":..}' + data-edit-target="#modal" mengisi form di modal.
// Setelah gagal simpan, server memasang [data-reopen] supaya modal terbuka lagi dengan isian dan pesan galat.
(function () {
  'use strict';
  function show(el, on) { if (el) { el.classList.toggle('d-none', !on); } }

  function fillForm(modalEl, data, error) {
    if (!modalEl) { return; }
    var form = modalEl.querySelector('form');
    var title = modalEl.querySelector('[data-title-add]');
    form.reset();
    if (form.elements.id) { form.elements.id.value = data.id || ''; }
    if (title) { title.textContent = data.id ? title.dataset.titleEdit : title.dataset.titleAdd; }
    Object.keys(data).forEach(function (key) {
      var f = form.elements[key];
      // RadioNodeList (pilihan radio, mis. peran): .value memilih radio yang nilainya sama.
      if (!f || key === 'id' || (!f.name && !(window.RadioNodeList && f instanceof RadioNodeList))) { return; }
      f.value = data[key] == null ? '' : data[key];
    });
    var err = modalEl.querySelector('[data-form-error]');
    if (err) { err.textContent = error || ''; show(err, !!error); }
    form.querySelectorAll('[data-add-only]').forEach(function (b) { show(b, !data.id); });
    bootstrap.Modal.getOrCreateInstance(modalEl).show();
  }

  document.querySelectorAll('[data-edit]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      fillForm(document.querySelector(btn.dataset.editTarget), JSON.parse(btn.dataset.edit || '{}'));
    });
  });
  var reopen = document.querySelector('[data-reopen]');
  if (reopen) {
    fillForm(document.querySelector(reopen.dataset.reopen), JSON.parse(reopen.dataset.reopenData || '{}'), reopen.dataset.reopenError);
  }
})();

// Tombol [data-copy-url]: salin alamat halaman ini (mis. tautan status tiket).
(function () {
  'use strict';
  document.querySelectorAll('[data-copy-url]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var label = btn.querySelector('span');
      var done = function (ok) {
        if (label) { label.textContent = ok ? 'Tersalin' : 'Salin manual dari kolom alamat'; }
        setTimeout(function () { if (label) { label.textContent = 'Salin tautan'; } }, 2500);
      };
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(location.href).then(function () { done(true); }, function () { done(false); });
      } else {
        var t = document.createElement('textarea');
        t.value = location.href; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
        document.body.appendChild(t); t.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        document.body.removeChild(t); done(ok);
      }
    });
  });
})();

// Pengaturan > Email: memilih penyedia mengisi host/port/keamanan/username bawaan dan menukar kolom SMTP ↔ API Key.
(function () {
  'use strict';
  var form = document.querySelector('[data-mail-form]');
  if (!form) { return; }
  var presets = JSON.parse(form.dataset.mailPresets || '{}');
  var select = form.querySelector('[data-mail-preset]');
  var note = form.querySelector('[data-mail-note]');
  select.addEventListener('change', function () {
    var p = presets[select.value];
    if (!p) { return; }
    if (note) { note.textContent = p.note; }
    form.querySelectorAll('[data-mail-show]').forEach(function (el) { el.hidden = el.dataset.mailShow !== p.transport; });
    if (p.transport !== 'smtp' || select.value === 'custom') { return; }
    form.elements.host.value = p.host;
    form.elements.port.value = p.port;
    form.elements.security.value = p.security;
    if (p.user) { form.elements.user.value = p.user; }
  });
})();

// Detail tiket: status "Menunggu pelapor" mewajibkan pesan untuk pelapor (juga dicek di server).
(function () {
  'use strict';
  var form = document.querySelector('[data-ticket-form]');
  if (!form) { return; }
  var note = form.elements.note;
  function sync() {
    var waiting = form.querySelector('input[name=status]:checked');
    // Wajib hanya saat status berubah menjadi Menunggu pelapor (data-ticket-form = status saat halaman dibuka).
    var need = Boolean(waiting && waiting.value === 'waiting' && form.dataset.ticketForm !== 'waiting');
    note.required = need;
    form.querySelector('[data-note-required]').hidden = !need;
    form.querySelector('[data-note-optional]').hidden = need;
  }
  form.querySelectorAll('input[name=status]').forEach(function (r) { r.addEventListener('change', sync); });
  sync();
})();

// Buat Tiket (Tim IT): email pengguna terdaftar mengisi nama bila masih kosong; status Diproses mewajibkan petugas.
(function () {
  'use strict';
  var form = document.querySelector('[data-new-ticket]');
  if (!form) { return; }
  var people = {};
  JSON.parse(form.dataset.people || '[]').forEach(function (p) { people[p.email.toLowerCase()] = p.name; });
  var email = form.elements.requester_email;
  var name = form.elements.requester_name;
  email.addEventListener('change', function () {
    var n = people[email.value.trim().toLowerCase()];
    if (n && !name.value.trim()) { name.value = n; }
  });
  function sync() {
    var s = form.querySelector('input[name=status]:checked');
    form.elements.assignee_id.required = Boolean(s && s.value === 'in_progress');
  }
  form.querySelectorAll('input[name=status]').forEach(function (r) { r.addEventListener('change', sync); });
  sync();
})();

// Editor artikel Basis Pengetahuan: penghitung karakter, isi minimal sebelum terbit, dan pemulihan isi dari
// sessionStorage bila simpan ditolak server (isi panjang tidak muat di cookie pengisi ulang form).
(function () {
  'use strict';
  var form = document.querySelector('[data-kb-editor]');
  if (!form) { return; }
  var key = form.dataset.kbEditor;
  var body = form.elements.body;
  var count = form.querySelector('[data-kb-count]');
  var max = body.maxLength;
  try {
    var saved = sessionStorage.getItem(key);
    if (form.dataset.kbRestore && saved !== null) { body.value = saved; }
    sessionStorage.removeItem(key);
  } catch (e) { /* sessionStorage tidak tersedia */ }
  function update() {
    if (count) { count.textContent = body.value.length.toLocaleString('id-ID') + ' / ' + max.toLocaleString('id-ID'); }
    var short = form.elements.published.checked && body.value.trim().length < 20;
    body.setCustomValidity(short ? 'Isi artikel minimal 20 karakter sebelum diterbitkan.' : '');
  }
  body.addEventListener('input', update);
  form.elements.published.addEventListener('change', update);
  form.addEventListener('submit', function () {
    try { sessionStorage.setItem(key, body.value); } catch (e) { /* abaikan */ }
  });
  update();
})();

// Laporan: pilih periode siap pakai langsung menampilkan; mengubah tanggal berarti periode khusus.
(function () {
  'use strict';
  var sel = document.querySelector('[data-rep-preset]');
  if (!sel) { return; }
  var form = sel.form;
  sel.addEventListener('change', function () { if (sel.value) { form.submit(); } });
  ['from', 'to'].forEach(function (n) {
    form.elements[n].addEventListener('change', function () { sel.value = ''; });
  });
})();

// Tiket Saya: tampilkan arti bintang yang dipilih (mis. "4 · Baik").
(function () {
  'use strict';
  var labels = ['', 'Sangat kurang', 'Kurang', 'Cukup', 'Baik', 'Sangat baik'];
  document.querySelectorAll('[data-stars-form]').forEach(function (form) {
    var hint = form.querySelector('[data-stars-hint]');
    function show() {
      var r = form.querySelector('input[name="rating"]:checked');
      if (hint) { hint.textContent = r ? r.value + ' · ' + labels[+r.value] : 'Pilih 1–5 bintang'; }
    }
    form.addEventListener('change', show);
    show();
  });
})();

// Isian panjang tidak boleh hilang bila kiriman ditolak server. Cookie pengisi ulang form dibatasi ±4 KB, jadi teks
// panjang di sana dipotong. Isi utuh setiap textarea disimpan di sessionStorage saat form[data-draft] dikirim, lalu
// dipulihkan bila halaman dibuka lagi dengan data-draft-restore (kiriman ditolak). Selain itu draf dibuang.
(function () {
  'use strict';
  function get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function put(k, v) { try { if (v === null) { sessionStorage.removeItem(k); } else { sessionStorage.setItem(k, v); } } catch (e) { /* abaikan */ } }
  document.querySelectorAll('form[data-draft]').forEach(function (form) {
    var key = 'draft:' + form.dataset.draft;
    var saved = null;
    try { saved = JSON.parse(get(key) || 'null'); } catch (e) { saved = null; }
    put(key, null);
    if (saved && form.hasAttribute('data-draft-restore')) {
      Object.keys(saved).forEach(function (name) {
        var el = form.elements[name];
        var v = saved[name];
        // Hanya bila isian di halaman kosong atau versi terpotong dari draf (bukan isian lain yang lebih baru).
        if (el && el.tagName === 'TEXTAREA' && typeof v === 'string' && v.length > el.value.length
          && v.replace(/\r\n?/g, '\n').indexOf(el.value.replace(/\r\n?/g, '\n')) === 0) {
          el.value = v;
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
    }
    form.addEventListener('submit', function () {
      var o = {};
      form.querySelectorAll('textarea[name]').forEach(function (t) { if (t.value) { o[t.name] = t.value; } });
      put(key, Object.keys(o).length ? JSON.stringify(o) : null);
    });
  });
})();
