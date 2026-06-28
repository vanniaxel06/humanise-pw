'use strict';

const toggleBtn = document.getElementById('toggle-btn');
const exportBtn = document.getElementById('export-btn');
const clearBtn = document.getElementById('clear-btn');
const statusBadge = document.getElementById('status-badge');
const countEl = document.getElementById('event-count');

let capturing = false;
let pollTimer = null;

async function init() {
  const data = await chrome.storage.local.get(['capturing', 'event_count']);
  capturing = !!data.capturing;
  updateUI(capturing, data.event_count || 0);
  startPolling();
}

function updateUI(isCapturing, count) {
  capturing = isCapturing;
  countEl.textContent = count.toLocaleString();

  if (isCapturing) {
    toggleBtn.textContent = 'Stop Capture';
    toggleBtn.classList.add('active');
    statusBadge.textContent = 'Capturing';
    statusBadge.className = 'badge capturing';
  } else {
    toggleBtn.textContent = 'Start Capture';
    toggleBtn.classList.remove('active');
    statusBadge.textContent = 'Stopped';
    statusBadge.className = 'badge stopped';
  }

  exportBtn.disabled = count === 0;
  clearBtn.disabled = count === 0;
}

function startPolling() {
  pollTimer = setInterval(async () => {
    const { event_count = 0 } = await chrome.storage.local.get('event_count');
    const count = event_count;
    countEl.textContent = count.toLocaleString();
    exportBtn.disabled = count === 0;
    clearBtn.disabled = count === 0;
  }, 1000);
}

// Toggle capture on/off
toggleBtn.addEventListener('click', async () => {
  capturing = !capturing;
  await chrome.storage.local.set({ capturing });
  const { event_count = 0 } = await chrome.storage.local.get('event_count');
  updateUI(capturing, event_count);
});

// Export all events as capture.json
exportBtn.addEventListener('click', async () => {
  exportBtn.disabled = true;
  exportBtn.textContent = 'Exporting…';

  const { chunk_index = 0 } = await chrome.storage.local.get('chunk_index');
  const keys = [];
  for (let i = 0; i <= chunk_index; i++) keys.push(`chunk_${i}`);

  const result = await chrome.storage.local.get(keys);
  const all = [];
  for (let i = 0; i <= chunk_index; i++) {
    const chunk = result[`chunk_${i}`] || [];
    for (const e of chunk) all.push(e);
  }

  const json = JSON.stringify(all);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `capture-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  exportBtn.textContent = 'Export JSON';
  const { event_count = 0 } = await chrome.storage.local.get('event_count');
  exportBtn.disabled = event_count === 0;
});

// Clear with two-tap confirmation
clearBtn.addEventListener('click', async () => {
  if (clearBtn.dataset.confirming !== 'true') {
    clearBtn.textContent = 'Are you sure?';
    clearBtn.classList.add('confirming');
    clearBtn.dataset.confirming = 'true';
    setTimeout(() => {
      clearBtn.textContent = 'Clear';
      clearBtn.classList.remove('confirming');
      clearBtn.dataset.confirming = '';
    }, 3000);
    return;
  }

  clearBtn.dataset.confirming = '';
  clearBtn.classList.remove('confirming');

  const { chunk_index = 0 } = await chrome.storage.local.get('chunk_index');
  const keys = ['event_count', 'chunk_index'];
  for (let i = 0; i <= chunk_index; i++) keys.push(`chunk_${i}`);
  await chrome.storage.local.remove(keys);
  await chrome.storage.local.set({ event_count: 0, chunk_index: 0, capturing: false });

  updateUI(false, 0);
});

window.addEventListener('unload', () => clearInterval(pollTimer));

init();
