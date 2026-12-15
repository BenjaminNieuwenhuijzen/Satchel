(function () {
  'use strict';

  var HINT = 'Verzenden downloadt het pakket als zip en opent een e‑mailconcept.';
  var REMOVE_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';

  var el = {};
  ['dropzone', 'empty', 'filled', 'summary', 'clear', 'file-list', 'pick-files', 'pick-folder', 'form', 'name',
    'recipient', 'recipient-error', 'message', 'actions', 'send', 'download', 'progress', 'progress-bar',
    'progress-text', 'cancel', 'status'].forEach(function (id) {
    el[id] = document.getElementById(id);
  });

  var state = {
    files: [],    // { id, file, path }
    bundle: null, // Blob van het gemaakte pakket; vervalt zodra de bestanden wijzigen
    abort: null,  // AbortController zolang het pakket wordt gemaakt
    nextId: 1
  };

  var numberFormat = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 1 });

  function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    var units = ['kB', 'MB', 'GB', 'TB'];
    var value = bytes;
    var unit = -1;
    do {
      value /= 1024;
      unit++;
    } while (value >= 1024 && unit < units.length - 1);
    return numberFormat.format(value >= 100 ? Math.round(value) : value) + ' ' + units[unit];
  }

  function countLabel(count) {
    return count + (count === 1 ? ' bestand' : ' bestanden');
  }

  function totalSize() {
    return state.files.reduce(function (sum, entry) { return sum + entry.file.size; }, 0);
  }

  function isBusy() {
    return state.abort !== null;
  }

  function packageName() {
    return el.name.value.trim() || el.name.defaultValue;
  }

  function fileName() {
    return packageName().replace(/[\\/:*?"<>|]+/g, '-') + '.zip';
  }

  /* Melding onder de knoppen. `link` is optioneel: { label, href }. */
  function setStatus(text, kind, link) {
    el.status.textContent = text;
    if (kind) el.status.dataset.kind = kind;
    else delete el.status.dataset.kind;
    if (link) {
      var a = document.createElement('a');
      a.href = link.href;
      a.textContent = link.label;
      el.status.append(' ', a);
    }
  }

  /* Bestanden toevoegen en verwijderen */

  function addFiles(entries) {
    if (isBusy()) return;
    var known = new Set(state.files.map(keyOf));
    var added = 0;
    entries.forEach(function (entry) {
      var key = keyOf(entry);
      if (known.has(key)) return;
      known.add(key);
      state.files.push({ id: state.nextId++, file: entry.file, path: entry.path });
      added++;
    });

    var skipped = entries.length - added;
    if (!entries.length) {
      setStatus('Geen bestanden gevonden.', 'error');
    } else if (!added) {
      setStatus(skipped === 1 ? 'Dit bestand zit al in het pakket.' : 'Deze bestanden zitten al in het pakket.');
    } else {
      setStatus(countLabel(added) + ' toegevoegd' + (skipped ? ', ' + skipped + ' zat er al in.' : '.'));
    }
    if (added) filesChanged();
  }

  function keyOf(entry) {
    return entry.path + '|' + entry.file.size + '|' + entry.file.lastModified;
  }

  function removeFile(id) {
    if (isBusy()) return;
    var index = state.files.findIndex(function (entry) { return entry.id === id; });
    if (index < 0) return;
    state.files.splice(index, 1);
    setStatus(HINT);
    filesChanged();

    // Houd de focus in de lijst, zodat verwijderen met het toetsenbord doorloopt.
    var buttons = el['file-list'].querySelectorAll('.file-remove');
    var next = buttons[Math.min(index, buttons.length - 1)];
    (next || el.empty.querySelector('button')).focus();
  }

  function clearAll() {
    if (isBusy()) return;
    state.files = [];
    setStatus(HINT);
    filesChanged();
    el.empty.querySelector('button').focus();
  }

  function filesChanged() {
    state.bundle = null;
    render();
  }

  function render() {
    var hasFiles = state.files.length > 0;
    var busy = isBusy();

    el.empty.hidden = hasFiles;
    el.filled.hidden = !hasFiles;
    el.summary.textContent = countLabel(state.files.length) + ' · ' + formatSize(totalSize());

    el['file-list'].replaceChildren.apply(el['file-list'], state.files.map(renderFile));

    el.send.disabled = !hasFiles;
    el.download.disabled = !hasFiles;
    el.actions.hidden = busy;
    el.progress.hidden = !busy;
    el.dropzone.querySelectorAll('button').forEach(function (button) {
      button.disabled = busy;
    });
  }

  function renderFile(entry) {
    var slash = entry.path.lastIndexOf('/');
    var base = entry.path.slice(slash + 1);
    var dot = base.lastIndexOf('.');

    var item = document.createElement('li');
    item.className = 'file';

    var ext = document.createElement('span');
    ext.className = 'file-ext';
    ext.textContent = dot > 0 ? base.slice(dot + 1, dot + 5) : '—';

    var name = document.createElement('div');
    name.className = 'file-name';
    var title = document.createElement('span');
    title.textContent = base;
    title.title = entry.path;
    name.append(title);
    if (slash > 0) {
      var dir = document.createElement('span');
      dir.className = 'file-dir';
      dir.textContent = entry.path.slice(0, slash);
      name.append(dir);
    }

    var size = document.createElement('span');
    size.className = 'file-size';
    size.textContent = formatSize(entry.file.size);

    var remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'file-remove';
    remove.setAttribute('aria-label', 'Verwijder ' + base);
    remove.innerHTML = REMOVE_ICON;
    remove.addEventListener('click', function () { removeFile(entry.id); });

    item.append(ext, name, size, remove);
    return item;
  }

  /* Slepen: bestanden en mappen */

  function readEntry(entry, prefix, out) {
    if (entry.isFile) {
      return new Promise(function (resolve, reject) { entry.file(resolve, reject); }).then(function (file) {
        out.push({ file: file, path: prefix + entry.name });
      });
    }
    if (!entry.isDirectory) return Promise.resolve();

    var reader = entry.createReader();
    var children = [];
    // readEntries geeft de inhoud in delen terug; doorlezen tot er niets meer komt.
    function readAll() {
      return new Promise(function (resolve, reject) { reader.readEntries(resolve, reject); }).then(function (batch) {
        if (!batch.length) return;
        children = children.concat(Array.from(batch));
        return readAll();
      });
    }
    return readAll().then(function () {
      return children.reduce(function (chain, child) {
        return chain.then(function () { return readEntry(child, prefix + entry.name + '/', out); });
      }, Promise.resolve());
    });
  }

  function entriesFromDrop(dataTransfer) {
    // De items zijn alleen tijdens het drop-event leesbaar: eerst alles ophalen, dan pas wachten.
    var sources = Array.from(dataTransfer.items || []).filter(function (item) {
      return item.kind === 'file';
    }).map(function (item) {
      var entry = item.webkitGetAsEntry ? item.webkitGetAsEntry() : null;
      return entry ? { entry: entry } : { file: item.getAsFile() };
    });
    if (!sources.length) {
      sources = Array.from(dataTransfer.files || []).map(function (file) { return { file: file }; });
    }

    var out = [];
    return sources.reduce(function (chain, source) {
      return chain.then(function () {
        if (source.entry) return readEntry(source.entry, '', out);
        if (source.file) out.push({ file: source.file, path: source.file.name });
      });
    }, Promise.resolve()).then(function () { return out; });
  }

  function hasFiles(event) {
    return event.dataTransfer && Array.from(event.dataTransfer.types || []).indexOf('Files') >= 0;
  }

  var dragDepth = 0;

  window.addEventListener('dragenter', function (event) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth++;
    if (!isBusy()) el.dropzone.classList.add('dragover');
  });

  window.addEventListener('dragover', function (event) {
    if (hasFiles(event)) event.preventDefault();
  });

  window.addEventListener('dragleave', function (event) {
    if (!hasFiles(event)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) el.dropzone.classList.remove('dragover');
  });

  // Overal in het venster loslaten werkt; zo opent de browser het bestand nooit zelf.
  window.addEventListener('drop', function (event) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth = 0;
    el.dropzone.classList.remove('dragover');
    if (isBusy()) return;
    entriesFromDrop(event.dataTransfer).then(addFiles, function () {
      setStatus('De bestanden konden niet worden gelezen. Probeer het opnieuw.', 'error');
    });
  });

  /* Kiezen via de knoppen */

  el.dropzone.addEventListener('click', function (event) {
    var button = event.target.closest('[data-action]');
    if (button) el[button.dataset.action].click();
  });

  [el['pick-files'], el['pick-folder']].forEach(function (input) {
    input.addEventListener('change', function () {
      addFiles(Array.from(input.files).map(function (file) {
        return { file: file, path: file.webkitRelativePath || file.name };
      }));
      input.value = ''; // hetzelfde bestand kan daarna opnieuw gekozen worden
    });
  });

  el.clear.addEventListener('click', clearAll);

  /* Pakket maken, downloaden en verzenden */

  function ensureBundle() {
    if (state.bundle) return Promise.resolve(state.bundle);

    var controller = new AbortController();
    state.abort = controller;
    el['progress-bar'].value = 0;
    el['progress-text'].textContent = 'Pakket maken…';
    setStatus('');
    render();

    var files = state.files.map(function (entry) { return { name: entry.path, file: entry.file }; });
    return window.SatchelZip.create(files, {
      signal: controller.signal,
      onProgress: function (done, total, current) {
        el['progress-bar'].value = total ? done / total : 1;
        if (current) el['progress-text'].textContent = 'Pakket maken… ' + current;
      }
    }).then(function (blob) {
      state.bundle = blob;
      return blob;
    }).finally(function () {
      state.abort = null;
      render();
    });
  }

  function reportFailure(error) {
    if (error.name === 'AbortError') {
      setStatus('Geannuleerd.');
    } else if (error.code === 'UNREADABLE') {
      setStatus('“' + error.fileName + '” kon niet worden gelezen. Controleer of het bestand nog bestaat en voeg het opnieuw toe.', 'error');
    } else if (error.code === 'TOO_LARGE') {
      setStatus('Het pakket is groter dan 4 GB. Verwijder een paar bestanden en probeer het opnieuw.', 'error');
    } else if (error.code === 'TOO_MANY') {
      setStatus('Een pakket kan maximaal 65.535 bestanden bevatten. Verwijder een paar bestanden en probeer het opnieuw.', 'error');
    } else {
      setStatus('Het pakket kon niet worden gemaakt. Probeer het opnieuw.', 'error');
    }
  }

  function clickLink(href, downloadName) {
    var a = document.createElement('a');
    a.href = href;
    if (downloadName) a.download = downloadName;
    document.body.append(a);
    a.click();
    a.remove();
  }

  function saveBundle(blob) {
    var url = URL.createObjectURL(blob);
    clickLink(url, fileName());
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }

  function mailLink(blob) {
    var recipients = el.recipient.value.split(',').map(function (address) { return address.trim(); }).filter(Boolean);
    var lines = [];
    if (el.message.value.trim()) lines.push(el.message.value.trim(), '');
    lines.push('Bijlage: ' + fileName() + ' (' + formatSize(blob.size) + ')');
    return 'mailto:' + recipients.join(',') +
      '?subject=' + encodeURIComponent(packageName()) +
      '&body=' + encodeURIComponent(lines.join('\n').replace(/\r?\n/g, '\r\n'));
  }

  function download() {
    if (!state.files.length || isBusy()) return;
    ensureBundle().then(function (blob) {
      saveBundle(blob);
      setStatus(fileName() + ' (' + formatSize(blob.size) + ') is gedownload.', 'ok');
    }, reportFailure);
  }

  function send() {
    if (!state.files.length || isBusy()) return;
    if (!el.recipient.checkValidity()) {
      el.recipient.setAttribute('aria-invalid', 'true');
      el['recipient-error'].hidden = false;
      el.recipient.focus();
      return;
    }
    ensureBundle().then(function (blob) {
      var href = mailLink(blob);
      saveBundle(blob);
      clickLink(href);
      setStatus(fileName() + ' is gedownload. Voeg het als bijlage toe aan het e‑mailconcept.', 'ok',
        { label: 'E‑mailconcept opnieuw openen', href: href });
    }, reportFailure);
  }

  el.form.addEventListener('submit', function (event) {
    event.preventDefault();
    send();
  });

  el.download.addEventListener('click', download);

  el.cancel.addEventListener('click', function () {
    if (state.abort) state.abort.abort();
  });

  el.recipient.addEventListener('input', function () {
    el.recipient.removeAttribute('aria-invalid');
    el['recipient-error'].hidden = true;
  });

  /* Start */

  var today = new Date();
  var stamp = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
  el.name.defaultValue = 'Satchel-' + stamp;
  el.name.value = el.name.defaultValue;

  setStatus(HINT);
  render();
})();
