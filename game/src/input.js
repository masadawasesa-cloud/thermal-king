// Keyboard, mouse-drag and touch input, rewritten in this recorded
// session. A/D bank, W/S pitch, Space pedal, Shift fold, F spoiler,
// P pause, R restart, M mute. Touch: drag steers, buttons pedal/fold.
export class FlightInput {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.keys = new Set();
    this.touch = new Set();
    this.drag = null;
    this.dragBank = 0;
    this.dragPitch = 0;
    window.addEventListener('keydown', e => this.onKey(e, true));
    window.addEventListener('keyup', e => this.onKey(e, false));
    window.addEventListener('blur', () => {
      this.keys.clear(); this.touch.clear();
      if (this.handlers.onBlur) this.handlers.onBlur();
    });
  }

  onKey(event, down) {
    const code = event.code;
    const flightKeys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'];
    if (flightKeys.includes(code)) event.preventDefault();
    if (down && !event.repeat) {
      if (code === 'KeyP' && this.handlers.onPause) this.handlers.onPause();
      if (code === 'KeyR' && this.handlers.onRestart) this.handlers.onRestart();
      if (code === 'KeyM' && this.handlers.onMute) this.handlers.onMute();
    }
    if (down) this.keys.add(code); else this.keys.delete(code);
  }

  bindDrag(element) {
    element.addEventListener('pointerdown', e => {
      this.drag = { x: e.clientX, y: e.clientY };
    });
    element.addEventListener('pointermove', e => {
      if (!this.drag) return;
      this.dragBank = clampUnit((e.clientX - this.drag.x) / 130);
      this.dragPitch = clampUnit((this.drag.y - e.clientY) / 130);
    });
    const end = () => { this.drag = null; this.dragBank = 0; this.dragPitch = 0; };
    element.addEventListener('pointerup', end);
    element.addEventListener('pointercancel', end);
    element.addEventListener('pointerleave', end);
  }

  setTouch(name, down) {
    if (down) this.touch.add(name); else this.touch.delete(name);
  }

  clear() {
    this.keys.clear(); this.touch.clear();
    this.drag = null; this.dragBank = 0; this.dragPitch = 0;
  }

  read() {
    const k = this.keys, t = this.touch;
    let bank = 0, pitch = 0;
    if (k.has('KeyA') || k.has('ArrowLeft') || t.has('bankLeft')) bank -= 1;
    if (k.has('KeyD') || k.has('ArrowRight') || t.has('bankRight')) bank += 1;
    if (k.has('KeyW') || k.has('ArrowUp') || t.has('pitchUp')) pitch += 1;
    if (k.has('KeyS') || k.has('ArrowDown') || t.has('pitchDown')) pitch -= 1;
    if (bank === 0) bank = this.dragBank;
    if (pitch === 0) pitch = this.dragPitch;
    return {
      bank, pitch,
      pedal: k.has('Space') || t.has('pedal'),
      fold: k.has('ShiftLeft') || k.has('ShiftRight') || t.has('fold'),
      spoiler: k.has('KeyF') || t.has('spoiler'),
    };
  }
}

function clampUnit(v) { return Math.max(-1, Math.min(1, v)); }
