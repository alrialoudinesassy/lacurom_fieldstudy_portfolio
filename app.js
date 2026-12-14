// Field Study Workbook App - WVSU BECE
// Auto-save to localStorage, interactive calendar, navigation

const STORAGE_KEY = 'wvsu_fs_workbook_2026';

function loadData() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
}

function saveData(data) {
  const json = JSON.stringify(data);
  try {
    localStorage.setItem(STORAGE_KEY, json);
  } catch (e) {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.setItem(STORAGE_KEY, json);
  }
}

function shrinkImageFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const max = 1100;
      let w = img.naturalWidth || img.width;
      let h = img.naturalHeight || img.height;
      if (w > max || h > max) {
        if (w >= h) { h = Math.round(h * max / w); w = max; }
        else { w = Math.round(w * max / h); h = max; }
      }
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, w);
      canvas.height = Math.max(1, h);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject();
    };
    img.src = url;
  });
}

function readPhoto(file) {
  const isVideo = file.type.startsWith('video') || /\.(mp4|mov|webm|mkv)$/i.test(file.name || '');
  if (isVideo) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ type: 'video', src: reader.result, name: file.name });
      reader.readAsDataURL(file);
    });
  }
  return shrinkImageFile(file).then(src => ({ type: 'image', src, name: file.name }));
}

function shrinkDataUrl(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const max = 1100;
      let w = img.naturalWidth || img.width;
      let h = img.naturalHeight || img.height;
      if (w <= max && h <= max && src.length < 220000) { resolve(src); return; }
      if (w > max || h > max) {
        if (w >= h) { h = Math.round(h * max / w); w = max; }
        else { w = Math.round(w * max / h); h = max; }
      }
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, w);
      canvas.height = Math.max(1, h);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });
}

async function compactStoredPhotos() {
  const jobs = [];
  Object.keys(data).forEach(key => {
    const value = data[key];
    if (typeof value === 'string' && value.startsWith('data:image') && value.length > 220000) {
      jobs.push(shrinkDataUrl(value).then(src => { if (src !== value) data[key] = src; }));
    } else if (Array.isArray(value)) {
      value.forEach((item, index) => {
        if (item && typeof item.src === 'string' && item.src.startsWith('data:image') && item.src.length > 220000) {
          jobs.push(shrinkDataUrl(item.src).then(src => {
            if (src !== item.src) data[key][index] = { ...item, type: item.type || 'image', src };
          }));
        }
      });
    }
  });
  if (!jobs.length) return;
  await Promise.all(jobs);
  try { saveData(data); } catch (e) {}
  evidenceRefreshers.forEach(fn => fn());
}

let data = loadData();

const sampleAnswers = {
  'u1-notes': 'Sample note: Observation is the foundation of Field Study 1. I learned to focus on environment, learners, and teachers with purpose and intentionality.',
  'u2-gate-notes': 'There are separate pedestrian walkways away from the main vehicle entrance.',
  'u2-seating': 'Tables are lightweight and can be rearranged for circle time.',
  'u2-portfolio-obs': 'The classroom has low bulletin boards and a dedicated reading corner.'
};
let clearedSample = false;
Object.keys(sampleAnswers).forEach(key => {
  if (data[key] === sampleAnswers[key]) {
    delete data[key];
    clearedSample = true;
  }
});
if (clearedSample && data['u2-gate-status'] === 'Yes' && data['u2-gate-notes'] === undefined) {
  delete data['u2-gate-status'];
}
if (clearedSample) saveData(data);

const evidenceRefreshers = [];
const fileRefreshers = [];

async function loadOfficialAnswers() {
  try {
    const res = await fetch('./answers.json');
    if (res.ok) {
      const official = await res.json();
      if (!official || typeof official !== 'object' || !Object.keys(official).length) return;
      data = { ...data, ...official };
      saveData(data);
      document.querySelectorAll('.autosave').forEach(el => {
        const key = el.dataset.key;
        if (data[key] !== undefined) el.value = data[key];
      });
      document.querySelectorAll('.yesno-cell').forEach(bindYesNo);
      updateProgress();
      renderSubmittedAnswers();
    }
  } catch (e) {}
}

function showSection(id) {
  document.querySelectorAll('section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  document.querySelector(`.nav-btn[data-section="${id}"]`).classList.add('active');
  if (id === 'portfolio') renderPortfolioSummary();
  if (id === 'calendar') renderCalendar();
  if (id.startsWith('unit') || id.startsWith('fs2-')) {
    renderSubmittedAnswers(id);
    showReveal();
  }
  if (id === 'home') renderDashboard();
  updateFloatProgress();
  window.scrollTo(0, 0);
  history.replaceState(null, '', '#' + id);
}

document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => showSection(btn.dataset.section));
});

const currentMode = location.pathname.includes('fs2') ? 'fs2' : 'fs1';
if (currentMode === 'fs2') document.body.classList.add('fs2');

document.querySelectorAll('.autosave').forEach(el => {
  const key = el.dataset.key;
  if (data[key] !== undefined) {
    el.value = data[key];
    if (el.tagName === 'SELECT' && el.value !== String(data[key])) {
      const saved = String(data[key]).toLowerCase();
      if (saved.includes('summative')) el.value = 'Summative';
      else if (saved.includes('formative')) el.value = 'Formative';
      else if (saved.includes('none')) el.value = 'None';
      if (el.value) data[key] = el.value;
    }
  }
  const saveField = () => {
    data[key] = el.value;
    saveData(data);
    colorLevel(el);
    const status = el.parentElement.querySelector('.save-status') || document.getElementById('save-' + key.split('-')[0]);
    if (status) {
      status.classList.add('show');
      setTimeout(() => status.classList.remove('show'), 1200);
    }
    updateProgress();
    renderSubmittedAnswers();
  };
  el.addEventListener('input', saveField);
  if (el.tagName === 'SELECT') {
    colorLevel(el);
    el.addEventListener('change', saveField);
  }
});

function colorLevel(el) {
  if (!el || el.tagName !== 'SELECT') return;
  el.classList.remove('level-high', 'level-moderate', 'level-low');
  if (el.value === 'High') el.classList.add('level-high');
  if (el.value === 'Moderate') el.classList.add('level-moderate');
  if (el.value === 'Low') el.classList.add('level-low');
}

function createYesNo(key) {
  const val = data[key] || '';
  return `
    <div class="yesno">
      <label><input type="radio" name="${key}" value="Yes" ${val === 'Yes' ? 'checked' : ''}> Yes</label>
      <label><input type="radio" name="${key}" value="No" ${val === 'No' ? 'checked' : ''}> No</label>
    </div>
  `;
}

function updateYesNoColor(cell, value) {
  cell.classList.remove('yes-bg', 'no-bg');
  if (value === 'Yes') cell.classList.add('yes-bg');
  if (value === 'No') cell.classList.add('no-bg');
}

function bindYesNo(cell) {
  const key = cell.dataset.key;
  cell.innerHTML = createYesNo(key);
  updateYesNoColor(cell, data[key]);
  cell.querySelectorAll('input').forEach(radio => {
    radio.addEventListener('pointerdown', (e) => {
      if (data[key] === radio.value) e.preventDefault();
    });
    radio.addEventListener('click', (e) => {
      if (data[key] === radio.value) {
        e.preventDefault();
        radio.checked = false;
        setTimeout(() => { radio.checked = false; }, 0);
        delete data[key];
        saveData(data);
        updateYesNoColor(cell, '');
        updateProgress();
        renderSubmittedAnswers();
        return;
      }
      data[key] = radio.value;
      saveData(data);
      updateYesNoColor(cell, radio.value);
      updateProgress();
      renderSubmittedAnswers();
    });
  });
}

document.querySelectorAll('.yesno-cell').forEach(bindYesNo);

document.querySelectorAll('.evidence-area').forEach(area => {
  const btn = area.querySelector('.add-evidence-btn');
  const input = area.querySelector('.evidence-input');
  const preview = area.querySelector('.evidence-preview');
  if (!input || !preview) return;
  const key = 'evidence-' + area.dataset.evidence;
  if (typeof data[key] === 'string' && data[key]) {
    data[key] = [{ type: 'image', src: data[key], name: 'Photo' }];
  }
  if (!Array.isArray(data[key])) data[key] = [];

   const isFs2 = document.body.classList.contains('fs2');
  const SLOTS = isFs2
    ? ['fs2-a','fs2-b','fs2-c','fs2-d','fs2-e','fs2-f','fs2-g','fs2-h']
    : ['slot-a','slot-b','slot-c','slot-e1','slot-f','slot-e2','slot-g','slot-h','slot-e3','slot-k','slot-l','slot-m','slot-e4','slot-circle'];

  function showPreview() {
    while (data[key].length < SLOTS.length) data[key].push(null);
    preview.innerHTML = '';
    SLOTS.forEach((slotName, index) => {
      let item = data[key][index];
      if (typeof item === 'string' && item) item = { type: 'image', src: item, name: 'Photo' };
      const wrap = document.createElement('div');
      wrap.className = 'collage-slot ' + slotName + (slotName === 'slot-circle' ? ' is-circle' : '');
      if (item && item.type === 'video') {
        wrap.innerHTML = `<video src="${item.src}" controls></video>`;
      } else if (item && item.src) {
        wrap.innerHTML = `<img src="${item.src}" alt="${item.name || 'Photo'}">`;
      }
            if (item && item.src) {
        wrap.classList.add('has-photo');
        wrap.addEventListener('click', (e) => {
          if (e.target.closest('.slot-actions')) return;
          const open = wrap.classList.contains('is-open');
          preview.querySelectorAll('.collage-slot.is-open').forEach(el => el.classList.remove('is-open'));
          if (!open) wrap.classList.add('is-open');
        });
      }
      const actions = document.createElement('div');
      actions.className = 'slot-actions';
      const add = document.createElement('button');
      add.type = 'button';
      add.className = 'btn btn-outline slot-add';
      add.textContent = item && item.src ? 'Replace' : 'Add';
      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = 'image/*,video/*';
      fileInput.hidden = true;
      add.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', () => {
        const file = fileInput.files && fileInput.files[0];
                readPhoto(file).then(item => {
          data[key][index] = item;
          try { saveData(data); }
          catch (e) { alert('That photo is too large to save in this browser. Try a smaller file.'); }
          showPreview();
        }).catch(() => alert('That photo could not be added. Try a different file.'));
      });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn btn-outline remove-evidence-btn';
      remove.textContent = 'Remove';
      remove.addEventListener('click', () => {
        data[key][index] = null;
        saveData(data);
        showPreview();
      });
      actions.appendChild(add);
      actions.appendChild(remove);
      actions.appendChild(fileInput);
      wrap.appendChild(actions);
      preview.appendChild(wrap);
    });
  }

  showPreview();
    if (btn) btn.addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    const files = Array.from(input.files || []);
    if (!files.length) return;
    let pending = files.length;
    let cursor = 0;
    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = () => {
        const isVideo = file.type.startsWith('video') || /\.(mp4|mov|webm|mkv)$/i.test(file.name);
        const item = { type: isVideo ? 'video' : 'image', src: reader.result, name: file.name };
        while (cursor < data[key].length && data[key][cursor]) cursor += 1;
        if (cursor < SLOTS.length) data[key][cursor] = item;
        cursor += 1;
        pending -= 1;
        if (pending === 0) {
          try { saveData(data); }
          catch (e) { alert('Those files are too large to save in this browser. Try fewer or smaller files.'); }
          showPreview();
          input.value = '';
        }
      };
      reader.readAsDataURL(file);
    });
  });
});

document.querySelectorAll('.evidence-area').forEach(area => {
  const fileBtn = area.querySelector('.add-file-btn');
  const fileInput = area.querySelector('.file-input');
  const filePreview = area.querySelector('.file-preview');
  if (!fileBtn || !fileInput || !filePreview) return;
  const fileKey = 'files-' + area.dataset.evidence;
  if (!Array.isArray(data[fileKey])) data[fileKey] = [];

  const safe = (value) => String(value || 'File').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const kindOf = (file) => {
    const name = file.name || '';
    if (file.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|svg|heic|avif)$/i.test(name)) return 'image';
    if (file.type === 'application/pdf' || /\.pdf$/i.test(name)) return 'pdf';
    if (file.type.startsWith('text/') || /\.(txt|md|csv)$/i.test(name)) return 'text';
    return 'file';
  };

  function openAttachedFile(item) {
    let overlay = document.getElementById('file-viewer');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'file-viewer';
      overlay.className = 'file-viewer';
      overlay.innerHTML = '<div class="file-viewer-box"><button type="button" class="btn btn-outline file-viewer-close">Close</button><div class="file-viewer-body"></div></div>';
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay || e.target.classList.contains('file-viewer-close')) overlay.classList.remove('show');
      });
      document.body.appendChild(overlay);
    }
    const body = overlay.querySelector('.file-viewer-body');
    const name = safe(item.name);
    if (item.kind === 'image') body.innerHTML = `<img src="${item.src}" alt="${name}">`;
    else if (item.kind === 'text') {
      let text = '';
      try { text = decodeURIComponent(escape(atob(item.src.slice(item.src.indexOf(',') + 1)))); }
      catch (e) { text = 'This file cannot be previewed.'; }
      body.innerHTML = '<pre></pre>';
      body.querySelector('pre').textContent = text;
    } else body.innerHTML = `<iframe src="${item.src}" title="${name}"></iframe>`;
    overlay.classList.add('show');
  }

  function showFiles() {
  filePreview.innerHTML = '';
  fileBtn.classList.toggle('is-small', data[fileKey].length > 0);
  data[fileKey].forEach((item, index) => {
    const fileButton = document.createElement('button');
    fileButton.type = 'button';
    fileButton.className = 'attached-file';
    fileButton.textContent = item.name || 'File';
    fileButton.addEventListener('click', () => openAttachedFile(item));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'file-remove';
    remove.textContent = '×';
    remove.setAttribute('aria-label', 'Remove file');
    remove.addEventListener('click', () => {
      data[fileKey].splice(index, 1);
      saveData(data);
      showFiles();
    });
    filePreview.appendChild(fileButton);
    filePreview.appendChild(remove);
  });
}

  showFiles();
  fileRefreshers.push(showFiles);
  fileBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const files = Array.from(fileInput.files || []);
    if (!files.length) return;
    let pending = files.length;
    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = () => {
        data[fileKey].push({ kind: kindOf(file), src: reader.result, name: file.name });
        pending -= 1;
        if (pending === 0) {
          try { saveData(data); }
          catch (e) { alert('Those files are too large to save in this browser. Try fewer or smaller files.'); }
          showFiles();
          fileInput.value = '';
        }
      };
      reader.readAsDataURL(file);
    });
  });
});

document.querySelectorAll('.teacher-photo-wrap').forEach(wrap => {
  const key = wrap.dataset.photoKey;
  const img = wrap.querySelector('img');
  const input = wrap.querySelector('input');
  const btn = wrap.querySelector('button');
  const show = () => {
    if (data[key]) {
      img.src = data[key];
      img.classList.add('is-set');
    }
  };
  show();
  btn.addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    const file = input.files && input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      data[key] = reader.result;
      try { saveData(data); }
      catch (e) { alert('That photo is too large to save in this browser. Try a smaller photo.'); }
      show();
      input.value = '';
    };
    reader.readAsDataURL(file);
  });
});

function updateProgress() {
  const allFields = document.querySelectorAll('.autosave, .yesno-cell input');
  let filled = 0;
  allFields.forEach(el => {
    if (el.type === 'radio') {
      if (el.checked) filled++;
    } else if (el.value && el.value.trim() !== '') {
      filled++;
    }
  });
  const total = Math.max(allFields.length, 80);
  const pct = Math.min(100, Math.round((filled / total) * 100));
  const bar = document.getElementById('overall-progress');
  const text = document.getElementById('progress-text');
  if (bar) bar.style.width = pct + '%';
  if (text) text.textContent = `Overall progress: ${pct}% of fields filled`;
}

const months = [
  { name: 'August 2026', year: 2026, mon: 8, days: 31, start: 6 },
  { name: 'September 2026', year: 2026, mon: 9, days: 30, start: 2 },
  { name: 'October 2026', year: 2026, mon: 10, days: 31, start: 4 },
  { name: 'November 2026', year: 2026, mon: 11, days: 30, start: 0 },
  { name: 'December 2026', year: 2026, mon: 12, days: 31, start: 2 },
  { name: 'January 2027', year: 2027, mon: 1, days: 31, start: 5 },
  { name: 'February 2027', year: 2027, mon: 2, days: 28, start: 1 },
  { name: 'March 2027', year: 2027, mon: 3, days: 31, start: 1 },
  { name: 'April 2027', year: 2027, mon: 4, days: 30, start: 4 },
  { name: 'May 2027', year: 2027, mon: 5, days: 31, start: 6 },
  { name: 'June 2027', year: 2027, mon: 6, days: 30, start: 2 },
  { name: 'July 2027', year: 2027, mon: 7, days: 31, start: 4 },
  { name: 'August 2027', year: 2027, mon: 8, days: 31, start: 0 }
];

let currentNoteDate = null;
let currentNotePrefix = '';

function renderCalendar() {
  const container = document.getElementById('calendar-container');
  if (!container) return;
  container.innerHTML = '';
  const prefix = currentMode === 'fs2' ? 'fs2-' : '';
  const title = currentMode === 'fs2' ? 'FS2 Calendar 2026–2027' : 'Field Study Calendar 2026–2027';
  const titleEl = document.querySelector('#calendar .cal-title');
  if (titleEl) titleEl.textContent = title;

  months.forEach(month => {
    const card = document.createElement('div');
    card.className = 'month-card';
    const shortName = month.name.replace(/ \d+$/, '');
    card.innerHTML = `
      <div class="month-header">${shortName}<span>${month.year}</span></div>
      <div class="days-header">
        <div>S</div><div>M</div><div>T</div><div>W</div><div>T</div><div>F</div><div>S</div>
      </div>
      <div class="days-grid"></div>
    `;
    container.appendChild(card);

    const grid = card.querySelector('.days-grid');
    for (let i = 0; i < month.start; i++) {
      const empty = document.createElement('div');
      empty.className = 'day-cell';
      grid.appendChild(empty);
    }
    for (let d = 1; d <= month.days; d++) {
      const cell = document.createElement('div');
      cell.className = 'day-cell';
      cell.textContent = d;
      const dateStr = `${month.year}-${String(month.mon).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
      const noteKey = prefix + 'note-' + dateStr;
      const highKey = prefix + 'highlight-' + dateStr;
      if (data[highKey]) cell.classList.add('important');
      if (data[noteKey]) cell.classList.add('has-note');
      cell.addEventListener('click', () => openNote(dateStr, month.name + ' ' + d, prefix));
      grid.appendChild(cell);
    }
  });
}

function openNote(dateStr, title, prefix = '') {
  currentNoteDate = dateStr;
  currentNotePrefix = prefix;
  document.getElementById('modal-date-title').textContent = title;
  document.getElementById('modal-note').value = data[prefix + 'note-' + dateStr] || '';
  document.getElementById('modal-highlight').checked = !!data[prefix + 'highlight-' + dateStr];
  document.getElementById('note-modal').classList.add('show');
}

function closeModal() {
  document.getElementById('note-modal').classList.remove('show');
  currentNoteDate = null;
}

function saveNote() {
  if (!currentNoteDate) return;
  const note = document.getElementById('modal-note').value.trim();
  const noteKey = currentNotePrefix + 'note-' + currentNoteDate;
  const highKey = currentNotePrefix + 'highlight-' + currentNoteDate;
  if (note) {
    data[noteKey] = note;
  } else {
    delete data[noteKey];
  }
  const highlighted = document.getElementById('modal-highlight').checked;
  if (highlighted) {
    data[highKey] = true;
  } else {
    delete data[highKey];
  }
  saveData(data);
  closeModal();
  renderCalendar();
}

document.getElementById('note-modal').addEventListener('click', (e) => {
  if (e.target.id === 'note-modal') closeModal();
});

function renderPortfolioSummary() {
  const container = document.getElementById('portfolio-summary');
  const isFs2 = document.body.classList.contains('fs2');
  const sections = isFs2
    ? [
        { label: 'M1', id: 'fs2-mod1' },
        { label: 'M2', id: 'fs2-mod2' },
        { label: 'M3', id: 'fs2-mod3' },
        { label: 'M4', id: 'fs2-mod4' },
        { label: 'M5', id: 'fs2-mod5' },
        { label: 'M6', id: 'fs2-mod6' },
        { label: 'M7', id: 'fs2-mod7' }
      ]
    : [
        { label: 'U1', id: 'unit1' },
        { label: 'U2', id: 'unit2' },
        { label: 'U3', id: 'unit3' },
        { label: 'U4', id: 'unit4' },
        { label: 'U5', id: 'unit5' },
        { label: 'U6', id: 'unit6' }
      ];

  let html = '<p>I have filled content in the following areas:</p><ul>';
  sections.forEach(({ label, id }) => {
    const sec = document.getElementById(id);
    if (!sec) return;
    const textCount = Array.from(sec.querySelectorAll('textarea, input[type="text"], select'))
      .filter(el => el.value && el.value.trim()).length;
    const fileCount = Array.from(sec.querySelectorAll('.evidence-area'))
      .reduce((sum, area) => {
        const key = 'files-' + area.dataset.evidence;
        return sum + (Array.isArray(data[key]) ? data[key].length : 0);
      }, 0);
    html += `<li>${label}: ${textCount + fileCount} field(s) completed</li>`;
  });
  html += '</ul>';
  container.innerHTML = html;
}

function exportData() {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `WVSU-FS-Workbook-${new Date().toISOString().slice(0,10)}.json`;
  a.click();
}

function clearAllData() {
  if (confirm('Are you sure you want to clear ALL saved progress? This cannot be undone.')) {
    localStorage.removeItem(STORAGE_KEY);
    data = {};
    location.reload();
  }
}

function renderSubmittedAnswers(unitId) {
  const units = unitId ? [unitId] : ['unit1','unit2','unit3','unit4','unit5','unit6','fs2-mod1','fs2-mod2','fs2-mod3','fs2-mod4','fs2-mod5','fs2-mod6','fs2-mod7'];
  units.forEach(uid => {
    const section = document.getElementById(uid);
    if (!section) return;

    section.querySelectorAll('.inline-answer, .section-reactions').forEach(el => el.remove());

    section.querySelectorAll('.autosave, .yesno-cell').forEach(el => {
      if (el.tagName !== 'TEXTAREA') return;
      if (el.closest('table') || el.closest('.checklist')) return;
      const key = el.dataset.key;
      if (!key || data[key] == null || typeof data[key] === 'object' || String(data[key]).trim() === '') return;
      const answerKey = uid + '-answer-' + key;
      const reactions = getReactions(answerKey);
            const questions = getQuestions(answerKey);
      const qFlag = questions.length ? `<span class="question-flag">${questions.length}</span>` : '';
      const row = document.createElement('div');
      row.className = 'section-reactions';
      row.innerHTML = `
        <div class="reactions">
          <button class="reaction-btn ${reactions.insightful ? 'active' : ''}" onclick="react('${answerKey}','insightful')">👍 Insightful</button>
          <button class="reaction-btn ${reactions.good ? 'active' : ''}" onclick="react('${answerKey}','good')">💡 Good point</button>
          <button class="reaction-btn question-btn" onclick="openQuestionChat('${answerKey}')">${qFlag}❓ Question</button>
        </div>
      `;
      if (el.tagName === 'TD') el.appendChild(row);
      else el.insertAdjacentElement('afterend', row);
    });
  });
}

updateProgress();
loadOfficialAnswers().then(() => {
  renderSubmittedAnswers();
  evidenceRefreshers.forEach(fn => fn());
  evidenceRefreshers.forEach(fn => fn());
  fileRefreshers.forEach(fn => fn());
  updateFloatProgress();
  renderCalendar();
  const hash = location.hash.slice(1);
  if (hash && document.getElementById(hash)) showSection(hash);
});

const REVIEW_KEY = 'wvsu_fs_reviewed';
function getReviewed() {
  try { return JSON.parse(localStorage.getItem(REVIEW_KEY)) || {}; }
  catch { return {}; }
}
function saveReviewed(obj) { localStorage.setItem(REVIEW_KEY, JSON.stringify(obj)); }

function markReviewed(unitId) {
  const reviewed = getReviewed();
  if (reviewed[unitId]) return;
  reviewed[unitId] = true;
  saveReviewed(reviewed);
  launchConfetti();
  updateFloatProgress();
  renderDashboard();
  const btn = document.querySelector(`#${unitId} .unit-actions button`);
  if (btn) btn.textContent = 'Reviewed ✓';
}

function updateFloatProgress() {
  const reviewed = getReviewed();
  const count = Object.keys(reviewed).length;
  const el = document.getElementById('float-progress');
  if (el) el.textContent = `Viewed ${count}/6`;
}

function showReveal() {
  const overlay = document.getElementById('reveal-overlay');
  if (!overlay) return;
  overlay.classList.remove('show');
  void overlay.offsetWidth;
  overlay.classList.add('show');
}

function launchConfetti() {
  const container = document.getElementById('confetti-container');
  if (!container) return;
  const colors = ['#0a4d8c', '#d4a017', '#1a6bb5', '#f0c75e', '#27ae60'];
  for (let i = 0; i < 40; i++) {
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    piece.style.left = Math.random() * 100 + '%';
    piece.style.background = colors[Math.floor(Math.random() * colors.length)];
    piece.style.animationDuration = (2 + Math.random() * 2) + 's';
    piece.style.animationDelay = Math.random() * 0.5 + 's';
    container.appendChild(piece);
    setTimeout(() => piece.remove(), 4000);
  }
}

const REACTION_KEY = 'wvsu_fs_reactions';
function getReactions(key) {
  try {
    const all = JSON.parse(localStorage.getItem(REACTION_KEY)) || {};
    return all[key] || {};
  } catch { return {}; }
}
function react(key, type) {
  const all = JSON.parse(localStorage.getItem(REACTION_KEY) || '{}');
  if (!all[key]) all[key] = {};
  all[key][type] = !all[key][type];
  localStorage.setItem(REACTION_KEY, JSON.stringify(all));
  renderSubmittedAnswers();
}

const QUESTION_KEY = 'wvsu_fs_questions';
let questionTarget = '';

function getQuestions(key) {
  try {
    const all = JSON.parse(localStorage.getItem(QUESTION_KEY)) || {};
    return Array.isArray(all[key]) ? all[key] : [];
  } catch { return []; }
}

function openQuestionChat(key) {
  questionTarget = key;
  let modal = document.getElementById('question-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'note-modal';
    modal.id = 'question-modal';
    modal.innerHTML = `
      <div class="modal-content question-chat">
        <h3>Question</h3>
        <div id="question-list"></div>
        <textarea id="question-input" placeholder="Type a question..."></textarea>
        <div>
          <button type="button" class="btn" id="question-save">Save</button>
          <button type="button" class="btn btn-outline" id="question-close">Close</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    modal.addEventListener('click', (e) => {
      if (e.target.id === 'question-modal') modal.classList.remove('show');
    });
    document.getElementById('question-close').addEventListener('click', () => modal.classList.remove('show'));
    document.getElementById('question-save').addEventListener('click', () => {
      const input = document.getElementById('question-input');
      const text = input.value.trim();
      if (!text) return;
      const all = JSON.parse(localStorage.getItem(QUESTION_KEY) || '{}');
      if (!Array.isArray(all[questionTarget])) all[questionTarget] = [];
      all[questionTarget].push(text);
      localStorage.setItem(QUESTION_KEY, JSON.stringify(all));
      modal.classList.remove('show');
      renderSubmittedAnswers();
    });
  }
  const list = document.getElementById('question-list');
  const saved = getQuestions(key);
  list.innerHTML = saved.map(q => `<div class="question-bubble">${String(q).replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))}</div>`).join('') || '<p class="answer-empty">No questions yet.</p>';
  document.getElementById('question-input').value = '';
  modal.classList.add('show');
  document.getElementById('question-input').focus();
}

document.getElementById('theme-toggle')?.addEventListener('click', () => {
  document.body.classList.toggle('dark');
  localStorage.setItem('wvsu_theme', document.body.classList.contains('dark') ? 'dark' : 'light');
  document.getElementById('theme-toggle').textContent = document.body.classList.contains('dark') ? '☀️' : '🌙';
});
if (localStorage.getItem('wvsu_theme') === 'dark') {
  document.body.classList.add('dark');
  const t = document.getElementById('theme-toggle');
  if (t) t.textContent = '☀️';
}

document.getElementById('reading-toggle')?.addEventListener('click', () => {
  document.body.classList.toggle('reading-mode');
  const btn = document.getElementById('reading-toggle');
  btn.textContent = document.body.classList.contains('reading-mode') ? '✕' : '📖';
});

function copyUnitAnswers(unitId) {
  const section = document.getElementById(unitId);
  if (!section) return;
  let text = `=== ${unitId.toUpperCase()} ANSWERS ===\n\n`;
  section.querySelectorAll('.autosave, .yesno-cell').forEach(el => {
    const key = el.dataset.key;
    if (!key || data[key] == null || typeof data[key] === 'object' || String(data[key]).trim() === '') return;
    text += `${String(data[key]).trim()}\n\n`;
  });
  navigator.clipboard.writeText(text).then(() => {
    alert('Answers copied to clipboard!');
  }).catch(() => alert('Copy failed — select and copy manually.'));
}

function shareUnit(unitId) {
  const url = location.origin + location.pathname + '#' + unitId;
  navigator.clipboard.writeText(url).then(() => {
    alert('Share link copied!\n' + url);
  }).catch(() => alert('Link: ' + url));
}

function renderDashboard() {
  const container = document.getElementById('dashboard');
  if (!container) return;
  const reviewed = getReviewed();
  const reviewedCount = Object.keys(reviewed).length;
  const answerKeys = Object.keys(data).filter(k => k.startsWith('u') && data[k] && String(data[k]).trim());
  const totalAnswers = answerKeys.length;
  const text = answerKeys.map(k => data[k]).join(' ').toLowerCase();
  const words = text.match(/\b[a-z]{5,}\b/g) || [];
  const freq = {};
  words.forEach(w => { if (!['there','their','about','would','could','should','which','these','those','other'].includes(w)) freq[w] = (freq[w]||0)+1; });
  const top = Object.entries(freq).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([w])=>w);
  let html = `
    <div class="dash-card"><strong>${reviewedCount}/6</strong>Units Reviewed</div>
    <div class="dash-card"><strong>${totalAnswers}</strong>Answers Filled</div>
    <div class="dash-card">
      <strong>Themes</strong>
      <div class="keywords">${top.map(w => `<span class="keyword">${w}</span>`).join('') || '<span class="answer-empty">Fill answers to see themes</span>'}</div>
    </div>
  `;
  if (reviewedCount === 6) {
    html += `<div class="dash-card" style="grid-column:1/-1; background:#e8f8f0;"><strong>🎉 All units reviewed!</strong><p>You’ve completed the full journey through Alria’s Field Study answers.</p></div>`;
  }
  container.innerHTML = html;
}

function wrapUnitSections() {
  ['unit2', 'unit3', 'unit4', 'unit5', 'unit6', 'fs2-mod1', 'fs2-mod2', 'fs2-mod3', 'fs2-mod4', 'fs2-mod5', 'fs2-mod6', 'fs2-mod7'].forEach(id => {
    const section = document.getElementById(id);
    if (!section) return;
    section.classList.add('unit-feed');
    const kids = Array.from(section.children);
    let body = null;
    kids.forEach(node => {
      if (node.id === 'fs2-teacher' || node.id === 'fs2-profile') {
        body = null;
        return;
      }
      if (node.tagName === 'H3') {
        const card = document.createElement('article');
        card.className = 'feed-card';
        body = document.createElement('div');
        body.className = 'feed-body';
        node.replaceWith(card);
        card.appendChild(node);
        card.appendChild(body);
      } else if (body && node.parentElement === section) {
        body.appendChild(node);
      }
    });
  });
}
wrapUnitSections();
compactStoredPhotos();

console.log('WVSU Field Study Workbook loaded. Progress saved locally.');
