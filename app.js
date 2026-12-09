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

// Drop the old sample answers so a test starts blank. Real answers are left alone.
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

// Load official answers from answers.json (for public viewing on Netlify)
async function loadOfficialAnswers() {
  try {
    const res = await fetch('./answers.json');
    if (res.ok) {
      const official = await res.json();
      if (!official || typeof official !== 'object' || !Object.keys(official).length) return;
      data = { ...data, ...official };
      saveData(data); // keep local copy
      document.querySelectorAll('.autosave').forEach(el => {
        const key = el.dataset.key;
        if (data[key] !== undefined) el.value = data[key];
      });
      document.querySelectorAll('.yesno-cell').forEach(bindYesNo);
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

// FS mode based on current page
const currentMode = location.pathname.includes('fs2') ? 'fs2' : 'fs1';
if (currentMode === 'fs2') document.body.classList.add('fs2');

// Auto-save for textareas, inputs, selects
document.querySelectorAll('.autosave').forEach(el => {
  const key = el.dataset.key;
  if (data[key] !== undefined) {
    el.value = data[key];
  }
  const saveField = () => {
    data[key] = el.value;
    saveData(data);
    const status = el.parentElement.querySelector('.save-status') || document.getElementById('save-' + key.split('-')[0]);
    if (status) {
      status.classList.add('show');
      setTimeout(() => status.classList.remove('show'), 1200);
    }
    updateProgress();
    renderSubmittedAnswers();
  };
  el.addEventListener('input', saveField);
  if (el.tagName === 'SELECT') el.addEventListener('change', saveField);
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
    radio.addEventListener('click', (e) => {
      if (data[key] === radio.value) {
        e.preventDefault();
        radio.checked = false;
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

// Evidence photo upload for checklists
document.querySelectorAll('.evidence-area').forEach(area => {
  const btn = area.querySelector('.add-evidence-btn');
  const input = area.querySelector('.evidence-input');
  const preview = area.querySelector('.evidence-preview');
  const key = 'evidence-' + area.dataset.evidence;

  function showPreview() {
    if (data[key]) {
      preview.innerHTML = `
        <img src="${data[key]}" alt="Evidence" style="max-width:200px; border-radius:6px; margin-top:0.5rem;">
        <button type="button" class="btn btn-outline remove-evidence-btn" style="margin-top:0.4rem; font-size:0.85rem;">Remove Photo</button>
      `;
      preview.querySelector('.remove-evidence-btn').addEventListener('click', () => {
        delete data[key];
        saveData(data);
        preview.innerHTML = '';
        input.value = '';
      });
    } else {
      preview.innerHTML = '';
    }
  }

  showPreview();

  btn.addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    const file = input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      data[key] = reader.result;
      saveData(data);
      showPreview();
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
    const headings = section.querySelectorAll('h3');
    headings.forEach((heading, idx) => {
      const fields = [];
      let node = heading.nextElementSibling;
      while (node && node.tagName !== 'H3') {
        node.querySelectorAll?.('.autosave, .yesno-cell').forEach(el => fields.push(el));
        node = node.nextElementSibling;
      }
      if (fields.length === 0) return;
      const wrapper = document.createElement('div');
      wrapper.className = 'section-answers';
      let hasAnswers = false;
      fields.forEach(el => {
        const key = el.dataset.key;
        if (!key || !data[key] || String(data[key]).trim() === '') return;
        hasAnswers = true;
        let label = key;
        const parent = el.closest('li, tr, p, div');
        if (parent) {
          const strong = parent.querySelector('strong');
          if (strong) label = strong.textContent.replace(/:$/, '').trim();
          else if (el.closest('td')?.previousElementSibling) {
            label = el.closest('td').previousElementSibling.textContent.trim() || label;
          }
        }
        const value = String(data[key]).replace(/</g, '<').replace(/>/g, '>');
        const card = document.createElement('div');
        card.className = 'inline-answer answer-card';
        card.innerHTML = `<strong>${label}</strong><p>${value}</p>`;
        wrapper.appendChild(card);
      });
      if (hasAnswers) {
        const sectionKey = uid + '-section-' + idx;
        const reactions = getReactions(sectionKey);
        const reactDiv = document.createElement('div');
        reactDiv.className = 'section-reactions';
        reactDiv.innerHTML = `
          <div class="reactions">
            <button class="reaction-btn ${reactions.insightful ? 'active' : ''}" onclick="react('${sectionKey}','insightful')">👍 Insightful</button>
            <button class="reaction-btn ${reactions.good ? 'active' : ''}" onclick="react('${sectionKey}','good')">💡 Good point</button>
            <button class="reaction-btn ${reactions.question ? 'active' : ''}" onclick="react('${sectionKey}','question')">❓ Question</button>
          </div>
        `;
        wrapper.appendChild(reactDiv);
        const nextHeading = headings[idx + 1];
        if (nextHeading) {
          nextHeading.parentNode.insertBefore(wrapper, nextHeading);
        } else {
          heading.parentNode.appendChild(wrapper);
        }
      }
    });
  });
}

updateProgress();
loadOfficialAnswers().then(() => {
  renderSubmittedAnswers();
  renderDashboard();
  updateFloatProgress();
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
  section.querySelectorAll('.answer-card').forEach(card => {
    const label = card.querySelector('strong')?.textContent || '';
    const value = card.querySelector('p')?.textContent || '';
    text += `${label}\n${value}\n\n`;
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
  ['unit2', 'unit3', 'unit4', 'unit5', 'unit6'].forEach(id => {
    const section = document.getElementById(id);
    if (!section) return;
    section.classList.add('unit-feed');
    const kids = Array.from(section.children);
    let body = null;
    kids.forEach(node => {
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

console.log('WVSU Field Study Workbook loaded. Progress saved locally.');

