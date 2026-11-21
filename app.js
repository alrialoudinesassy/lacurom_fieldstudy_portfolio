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
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

let data = loadData();

// Load official answers from answers.json (for public viewing on Netlify)
async function loadOfficialAnswers() {
  try {
    const res = await fetch('./answers.json');
    if (res.ok) {
      const official = await res.json();
      data = { ...data, ...official };
      saveData(data); // keep local copy
      // Re-populate form fields
      document.querySelectorAll('.autosave').forEach(el => {
        const key = el.dataset.key;
        if (data[key] !== undefined) el.value = data[key];
      });
      document.querySelectorAll('.yesno-cell').forEach(cell => {
        const key = cell.dataset.key;
        cell.innerHTML = createYesNo(key);
        cell.querySelectorAll('input').forEach(radio => {
          radio.addEventListener('change', () => {
            data[key] = radio.value;
            saveData(data);
            updateProgress();
            renderSubmittedAnswers();
          });
        });
      });
      updateProgress();
      renderSubmittedAnswers();
    }
  } catch (e) {
    // answers.json not present or failed — ignore
  }
}

// Navigation
function showSection(id) {
  document.querySelectorAll('section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  document.querySelector(`.nav-btn[data-section="${id}"]`).classList.add('active');
  if (id === 'portfolio') renderPortfolioSummary();
  if (id === 'calendar') renderCalendar();
  if (id.startsWith('unit')) renderSubmittedAnswers(id);
  window.scrollTo(0, 0);
}

document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => showSection(btn.dataset.section));
});

// Auto-save for textareas, inputs, selects
document.querySelectorAll('.autosave').forEach(el => {
  const key = el.dataset.key;
  if (data[key] !== undefined) {
    el.value = data[key];
  }
  el.addEventListener('input', () => {
    data[key] = el.value;
    saveData(data);
    const status = el.parentElement.querySelector('.save-status') || document.getElementById('save-' + key.split('-')[0]);
    if (status) {
      status.classList.add('show');
      setTimeout(() => status.classList.remove('show'), 1200);
    }
    updateProgress();
    renderSubmittedAnswers();
  });
});

// Yes/No cells
function createYesNo(key) {
  const val = data[key] || '';
  return `
    <div class="yesno">
      <label><input type="radio" name="${key}" value="Yes" ${val === 'Yes' ? 'checked' : ''}> Yes</label>
      <label><input type="radio" name="${key}" value="No" ${val === 'No' ? 'checked' : ''}> No</label>
    </div>
  `;
}

document.querySelectorAll('.yesno-cell').forEach(cell => {
  const key = cell.dataset.key;
  cell.innerHTML = createYesNo(key);
  cell.querySelectorAll('input').forEach(radio => {
    radio.addEventListener('change', () => {
      data[key] = radio.value;
      saveData(data);
      updateProgress();
      renderSubmittedAnswers();
    });
  });
});

// Progress calculation (rough estimate based on filled fields)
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
  // Approximate total possible fields (tune as needed)
  const total = Math.max(allFields.length, 80);
  const pct = Math.min(100, Math.round((filled / total) * 100));
  const bar = document.getElementById('overall-progress');
  const text = document.getElementById('progress-text');
  if (bar) bar.style.width = pct + '%';
  if (text) text.textContent = `Overall progress: ${pct}% of fields filled`;
}

// Calendar
const months = [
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

function renderCalendar() {
  const container = document.getElementById('calendar-container');
  if (!container) return;
  container.innerHTML = '';

  months.forEach(month => {
    const card = document.createElement('div');
    card.className = 'month-card';
    card.innerHTML = `
      <div class="month-header">${month.name}</div>
      <div class="days-header">
        <div>S</div><div>M</div><div>T</div><div>W</div><div>T</div><div>F</div><div>S</div>
      </div>
      <div class="days-grid" id="grid-${month.name.replace(/\s/g,'')}"></div>
    `;
    container.appendChild(card);

    const grid = card.querySelector('.days-grid');
    // empty cells for start day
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
      if (data['highlight-' + dateStr]) cell.classList.add('important');
      if (data['note-' + dateStr]) cell.classList.add('has-note');
      cell.addEventListener('click', () => openNote(dateStr, month.name + ' ' + d));
      grid.appendChild(cell);
    }
  });
}

function openNote(dateStr, title) {
  currentNoteDate = dateStr;
  document.getElementById('modal-date-title').textContent = title;
  document.getElementById('modal-note').value = data['note-' + dateStr] || '';
  document.getElementById('modal-highlight').checked = !!data['highlight-' + dateStr];
  document.getElementById('note-modal').classList.add('show');
}

function closeModal() {
  document.getElementById('note-modal').classList.remove('show');
  currentNoteDate = null;
}

function saveNote() {
  if (!currentNoteDate) return;
  const note = document.getElementById('modal-note').value.trim();
  if (note) {
    data['note-' + currentNoteDate] = note;
  } else {
    delete data['note-' + currentNoteDate];
  }
  const highlighted = document.getElementById('modal-highlight').checked;
  if (highlighted) {
    data['highlight-' + currentNoteDate] = true;
  } else {
    delete data['highlight-' + currentNoteDate];
  }
  saveData(data);
  closeModal();
  renderCalendar();
}

document.getElementById('note-modal').addEventListener('click', (e) => {
  if (e.target.id === 'note-modal') closeModal();
});

// Portfolio summary
function renderPortfolioSummary() {
  const container = document.getElementById('portfolio-summary');
  const keys = Object.keys(data).filter(k => k.startsWith('u') && data[k] && data[k].toString().trim());
  if (keys.length === 0) {
    container.innerHTML = '<p>No entries yet. Start filling units to see your portfolio grow.</p>';
    return;
  }
  let html = '<p>You have filled content in the following areas:</p><ul>';
  const units = {};
  keys.forEach(k => {
    const unit = k.split('-')[0].toUpperCase();
    units[unit] = (units[unit] || 0) + 1;
  });
  Object.entries(units).forEach(([u, count]) => {
    html += `<li>${u}: ${count} field(s) completed</li>`;
  });
  html += '</ul>';
  container.innerHTML = html;
}

// Export / Clear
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

// Render readable Submitted Answers for a unit (or all)
function renderSubmittedAnswers(unitId) {
  const units = unitId ? [unitId] : ['unit1','unit2','unit3','unit4','unit5','unit6'];
  units.forEach(uid => {
    const container = document.getElementById('answers-' + uid);
    if (!container) return;
    const section = document.getElementById(uid);
    if (!section) return;

    const fields = section.querySelectorAll('.autosave, .yesno-cell');
    let html = '<h3>Submitted Answers</h3>';
    let hasAny = false;

    fields.forEach(el => {
      const key = el.dataset.key;
      if (!key || !data[key] || String(data[key]).trim() === '') return;
      hasAny = true;

      // Find a nearby label
      let label = key;
      const parent = el.closest('li, tr, p, div');
      if (parent) {
        const strong = parent.querySelector('strong');
        if (strong) label = strong.textContent.replace(/:$/, '').trim();
        else {
          const td = el.closest('td');
          if (td && td.previousElementSibling) {
            label = td.previousElementSibling.textContent.trim() || label;
          }
        }
      }

      const value = String(data[key]).replace(/</g, '<').replace(/>/g, '>');
      html += `<div class="answer-card"><strong>${label}</strong><p>${value}</p></div>`;
    });

    if (!hasAny) {
      html += '<p class="answer-empty">No answers submitted yet for this unit.</p>';
    }
    container.innerHTML = html;
  });
}

// Init
updateProgress();
loadOfficialAnswers().then(() => {
  renderSubmittedAnswers();
});
console.log('WVSU Field Study Workbook loaded. Progress saved locally.');
