// ─────────────────────────────────────────────────────────────────────────────
// AKAI MIDIMIX — CC mapping (default factory settings, MIDI channel 1)
//
// Physical layout: 8 channel strips, each with 3 knobs (top/mid/bot) + fader.
//
// Strip 1:  top=CC16  mid=CC17  bot=CC18  fader=CC19
// Strip 2:  top=CC20  mid=CC21  bot=CC22  fader=CC23
// Strip 3:  top=CC24  mid=CC25  bot=CC26  fader=CC27
// ...
//
// This mapping uses:
//   R, G, B  →  the 3 knobs on strip 1 (CC 16, 17, 18)
//   C, M, Y  →  the 3 knobs on strip 2 (CC 20, 21, 22)
//   K        →  top knob of strip 3    (CC 24)
// ─────────────────────────────────────────────────────────────────────────────

const CC_MAP = {
  16: 'r',
  17: 'g',
  18: 'b',
  20: 'c',
  21: 'm',
  22: 'y',
  24: 'k',
};

// Raw MIDI values (0–127) for each channel
const state = { r: 0, g: 0, b: 0, c: 0, m: 0, y: 0, k: 0 };

// ── DOM references ────────────────────────────────────────────────────────────

const statusEl   = document.getElementById('midi-status');
const statusText = statusEl.querySelector('.status-text');

function el(id) { return document.getElementById(id); }

const ui = {
  r: { swatch: el('swatch-r'), value: el('value-r'), card: el('card-r') },
  g: { swatch: el('swatch-g'), value: el('value-g'), card: el('card-g') },
  b: { swatch: el('swatch-b'), value: el('value-b'), card: el('card-b') },
  c: { swatch: el('swatch-c'), value: el('value-c'), card: el('card-c') },
  m: { swatch: el('swatch-m'), value: el('value-m'), card: el('card-m') },
  y: { swatch: el('swatch-y'), value: el('value-y'), card: el('card-y') },
  k: { swatch: el('swatch-k'), value: el('value-k'), card: el('card-k') },
};

// ── Value helpers ─────────────────────────────────────────────────────────────

// MIDI 0-127 → 0-255 for RGB display
function toRGB8(midi) {
  return Math.round((midi / 127) * 255);
}

// MIDI 0-127 → 0-100 percentage for CMYK display
function toPercent(midi) {
  return Math.round((midi / 127) * 100);
}

// ── Swatch color calculators ──────────────────────────────────────────────────

// RGB swatches show the isolated channel against black (additive baseline)
function swatchRGB(channel) {
  const r = toRGB8(state.r);
  const g = toRGB8(state.g);
  const b = toRGB8(state.b);
  if (channel === 'r') return `rgb(${r}, 0, 0)`;
  if (channel === 'g') return `rgb(0, ${g}, 0)`;
  if (channel === 'b') return `rgb(0, 0, ${b})`;
}

// CMYK swatches show the ink channel against white (subtractive baseline).
// Each ink absorbs one primary — the swatch deepens as ink coverage rises.
function swatchCMYK(channel) {
  const c = state.c / 127;
  const m = state.m / 127;
  const y = state.y / 127;
  const k = state.k / 127;

  if (channel === 'c') return `rgb(${Math.round(255 * (1 - c))}, 255, 255)`;
  if (channel === 'm') return `rgb(255, ${Math.round(255 * (1 - m))}, 255)`;
  if (channel === 'y') return `rgb(255, 255, ${Math.round(255 * (1 - y))})`;
  if (channel === 'k') {
    const v = Math.round(255 * (1 - k));
    return `rgb(${v}, ${v}, ${v})`;
  }
}

// ── Render ────────────────────────────────────────────────────────────────────

function renderChannel(ch) {
  const { swatch, value, card } = ui[ch];
  const midi = state[ch];

  // Swatch color
  if ('rgb'.includes(ch)) {
    swatch.style.backgroundColor = swatchRGB(ch);
    // Display value 0-255
    value.firstChild.textContent = toRGB8(midi);
  } else {
    swatch.style.backgroundColor = swatchCMYK(ch);
    // Display value 0-100%
    value.firstChild.textContent = toPercent(midi);
  }

  // Brief "active" flash on the card
  card.classList.add('active');
  clearTimeout(card._activeTimer);
  card._activeTimer = setTimeout(() => card.classList.remove('active'), 300);
}

function renderAll() {
  for (const ch of Object.keys(state)) renderChannel(ch);
}

// ── MIDI handling ─────────────────────────────────────────────────────────────

function onMIDIMessage(event) {
  const [status, cc, value] = event.data;

  // Accept Control Change messages on any channel (0xB0–0xBF)
  if ((status & 0xF0) !== 0xB0) return;

  const channel = CC_MAP[cc];
  if (channel === undefined) return;

  state[channel] = value;
  renderChannel(channel);
}

function connectInputs(access) {
  let connected = 0;
  for (const input of access.inputs.values()) {
    input.onmidimessage = onMIDIMessage;
    connected++;
  }
  return connected;
}

function setStatus(type, text) {
  statusEl.className = `midi-status ${type}`;
  statusText.textContent = text;
}

function initMIDI() {
  if (!navigator.requestMIDIAccess) {
    setStatus('error', 'Web MIDI no disponible');
    return;
  }

  navigator.requestMIDIAccess({ sysex: false })
    .then(access => {
      const count = connectInputs(access);
      if (count > 0) {
        setStatus('connected', `${count} dispositivo${count > 1 ? 's' : ''} conectado${count > 1 ? 's' : ''}`);
      } else {
        setStatus('disconnected', 'Sin dispositivos MIDI');
      }

      // React to device plug/unplug
      access.onstatechange = (e) => {
        const count = connectInputs(access);
        if (count > 0) {
          setStatus('connected', `${count} dispositivo${count > 1 ? 's' : ''} conectado${count > 1 ? 's' : ''}`);
        } else {
          setStatus('disconnected', 'Sin dispositivos MIDI');
        }
      };
    })
    .catch(err => {
      setStatus('error', 'Acceso MIDI denegado');
      console.error('MIDI access error:', err);
    });
}

// ── Init ──────────────────────────────────────────────────────────────────────

renderAll();
initMIDI();
