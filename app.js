/**
 * app.js — Centro Colores MIDI
 *
 * Connects to an AKAI MIDIMIX via the Web MIDI API and maps each of its
 * top-row knobs to a color channel displayed in the UI.
 *
 * AKAI MIDIMIX factory CC assignments (MIDI ch 1, top knob per strip):
 *   Strip 1 → CC 16   Strip 2 → CC 19   Strip 3 → CC 22
 *   Strip 4 → CC 25   Strip 5 → CC 28   Strip 6 → CC 31
 *   Strip 7 → CC 48
 *
 * Mapping used here:
 *   R  → Strip 1 (CC 16)       C  → Strip 4 (CC 25)
 *   G  → Strip 2 (CC 19)       M  → Strip 5 (CC 28)
 *   B  → Strip 3 (CC 22)       Y  → Strip 6 (CC 31)
 *                               K  → Strip 7 (CC 48)
 */

'use strict';

/* ── CC → channel key mapping ─────────────────────────────────────── */
const CC_MAP = {
  16: 'r',
  19: 'g',
  22: 'b',
  25: 'c',
  28: 'm',
  31: 'y',
  48: 'k',
};

/* ── Live state (MIDI values 0–127) ───────────────────────────────── */
const state = { r: 0, g: 0, b: 0, c: 0, m: 0, y: 0, k: 0 };

/* ── Cached DOM references ────────────────────────────────────────── */
const swatches = {};
const labels   = {};
for (const ch of Object.keys(state)) {
  swatches[ch] = document.getElementById(`swatch-${ch}`);
  labels[ch]   = document.getElementById(`label-${ch}`);
}
const statusEl = document.getElementById('midi-status');

/* ── Helpers ──────────────────────────────────────────────────────── */

/** Map MIDI value (0–127) to RGB byte (0–255). */
function toRgbByte(midi) {
  return Math.round((midi / 127) * 255);
}

/** Map MIDI value (0–127) to ink percentage (0–100). */
function toPercent(midi) {
  return Math.round((midi / 127) * 100);
}

/* ── Render ───────────────────────────────────────────────────────── */

/**
 * Re-render a single channel's swatch colour and label text.
 * @param {string} ch  One of 'r'|'g'|'b'|'c'|'m'|'y'|'k'
 */
function renderChannel(ch) {
  const midi = state[ch];

  switch (ch) {
    case 'r': {
      const v = toRgbByte(midi);
      swatches.r.style.backgroundColor = `rgb(${v},0,0)`;
      labels.r.textContent = `R: ${v}`;
      break;
    }
    case 'g': {
      const v = toRgbByte(midi);
      swatches.g.style.backgroundColor = `rgb(0,${v},0)`;
      labels.g.textContent = `G: ${v}`;
      break;
    }
    case 'b': {
      const v = toRgbByte(midi);
      swatches.b.style.backgroundColor = `rgb(0,0,${v})`;
      labels.b.textContent = `B: ${v}`;
      break;
    }
    case 'c': {
      // Cyan ink: white paper → cyan (0% = white, 100% = cyan)
      const p = toPercent(midi);
      const sub = Math.round(255 * (1 - p / 100));
      swatches.c.style.backgroundColor = `rgb(${sub},255,255)`;
      labels.c.textContent = `C: ${p}%`;
      break;
    }
    case 'm': {
      // Magenta ink: white → magenta
      const p = toPercent(midi);
      const sub = Math.round(255 * (1 - p / 100));
      swatches.m.style.backgroundColor = `rgb(255,${sub},255)`;
      labels.m.textContent = `M: ${p}%`;
      break;
    }
    case 'y': {
      // Yellow ink: white → yellow
      const p = toPercent(midi);
      const sub = Math.round(255 * (1 - p / 100));
      swatches.y.style.backgroundColor = `rgb(255,255,${sub})`;
      labels.y.textContent = `Y: ${p}%`;
      break;
    }
    case 'k': {
      // Key (black) ink: white → black
      const p = toPercent(midi);
      const sub = Math.round(255 * (1 - p / 100));
      swatches.k.style.backgroundColor = `rgb(${sub},${sub},${sub})`;
      labels.k.textContent = `K: ${p}%`;
      break;
    }
  }
}

/** Render all channels at once (initial paint or full refresh). */
function renderAll() {
  for (const ch of Object.keys(state)) {
    renderChannel(ch);
  }
}

/* ── MIDI ─────────────────────────────────────────────────────────── */

function setStatus(text, type = '') {
  statusEl.textContent = text;
  statusEl.className   = `midi-status ${type}`.trim();
}

/**
 * Called for every incoming MIDI message on any active input.
 * Filters for Control Change messages and updates state + UI.
 */
function onMidiMessage(event) {
  const [status, cc, value] = event.data;

  // 0xB0 = Control Change on MIDI channel 1 (channels 2–16 → 0xB1–0xBF)
  if ((status & 0xF0) !== 0xB0) return;

  const ch = CC_MAP[cc];
  if (ch === undefined) return;

  state[ch] = value;
  renderChannel(ch);
}

/** Attach onmidimessage to every currently-available input port. */
function connectAllInputs(midiAccess) {
  const names = [];
  for (const input of midiAccess.inputs.values()) {
    input.onmidimessage = onMidiMessage;
    names.push(input.name);
  }

  if (names.length === 0) {
    setStatus('No MIDI device found — connect your AKAI MIDIMIX and refresh.');
    return;
  }

  const midimix = names.find(n =>
    n.toLowerCase().includes('midimix') || n.toLowerCase().includes('akai'),
  );

  if (midimix) {
    setStatus(`Connected: ${midimix}`, 'connected');
  } else {
    setStatus(`Listening on: ${names.join(', ')}`, 'connected');
  }
}

async function initMidi() {
  if (!navigator.requestMIDIAccess) {
    setStatus('Web MIDI API not supported — try Chrome or Edge.', 'error');
    return;
  }

  try {
    const midiAccess = await navigator.requestMIDIAccess();
    connectAllInputs(midiAccess);

    // Re-scan whenever a device is plugged / unplugged
    midiAccess.onstatechange = () => connectAllInputs(midiAccess);
  } catch (err) {
    setStatus(`MIDI access denied: ${err.message}`, 'error');
  }
}

/* ── Bootstrap ────────────────────────────────────────────────────── */
renderAll();   // paint initial zero-state
initMidi();    // request MIDI access
