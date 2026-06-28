'use strict';

// HumanisePW — background service worker
// Receives batched events from content scripts and writes them to chunked storage.

const CHUNK_SIZE = 1000;

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'EVENTS') {
    appendEvents(msg.events);
    return false;
  }
});

async function appendEvents(events) {
  if (!events || events.length === 0) return;

  const stored = await chrome.storage.local.get(['event_count', 'chunk_index']);
  let count = stored.event_count || 0;
  let chunkIndex = stored.chunk_index || 0;

  const chunkKey = `chunk_${chunkIndex}`;
  const chunkResult = await chrome.storage.local.get(chunkKey);
  let chunk = chunkResult[chunkKey] || [];

  const updates = {};

  for (const event of events) {
    if (chunk.length >= CHUNK_SIZE) {
      updates[`chunk_${chunkIndex}`] = chunk;
      chunkIndex++;
      chunk = [];
    }
    chunk.push(event);
    count++;
  }

  updates[`chunk_${chunkIndex}`] = chunk;
  updates.chunk_index = chunkIndex;
  updates.event_count = count;

  await chrome.storage.local.set(updates);
}
