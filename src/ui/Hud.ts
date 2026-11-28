import { PLAYER } from '../config/constants';
import { SYMBOL_COLORS, SYMBOL_NAMES } from '../render/palette';
import { formatTime } from '../utils/format';
import { byId, setText } from './dom';

const COMPASS_STEP = Math.PI / 4;

/** In-run overlay: clock, compass, stamina, hints and landmark toasts. */
export class Hud {
  private readonly root = byId('hud');
  private readonly mode = byId('hud-mode');
  private readonly time = byId('hud-time');
  private readonly compass = byId('hud-compass');
  private readonly needle = byId('hud-compass-needle');
  private readonly stamina = byId('hud-stamina');
  private readonly staminaFill = byId('hud-stamina-fill');
  private readonly hint = byId('hud-hint');
  private readonly toast = byId('hud-toast');
  private readonly toastSwatch = byId('hud-toast-swatch');
  private readonly toastText = byId('hud-toast-text');
  private toastTimer = 0;
  private lastNeedle = Number.NaN;
  private lastStamina = -1;

  constructor(onPause: () => void) {
    byId('hud-pause').addEventListener('click', onPause);
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }

  setMode(label: string): void {
    setText(this.mode, label);
  }

  setCompassEnabled(enabled: boolean): void {
    this.compass.hidden = !enabled;
  }

  setHint(text: string | null): void {
    this.hint.hidden = text === null;
    if (text) setText(this.hint, text);
  }

  setTime(ms: number): void {
    setText(this.time, formatTime(ms));
  }

  /** Points roughly toward the exit, in 45-degree steps, relative to the camera. */
  setCompass(relativeAngle: number): void {
    const snapped = Math.round(relativeAngle / COMPASS_STEP) * COMPASS_STEP;
    if (snapped === this.lastNeedle) return;
    this.lastNeedle = snapped;
    this.needle.style.transform = `rotate(${snapped}rad)`;
  }

  setStamina(value: number, exhausted: boolean): void {
    const ratio = Math.round((value / PLAYER.staminaMax) * 100) / 100;
    if (ratio === this.lastStamina) return;
    this.lastStamina = ratio;
    this.staminaFill.style.transform = `scaleX(${ratio})`;
    this.stamina.classList.toggle('is-full', ratio >= 1);
    this.stamina.classList.toggle('is-exhausted', exhausted);
  }

  showLandmark(symbol: number): void {
    this.toastSwatch.style.background = SYMBOL_COLORS[symbol] ?? '#333';
    setText(this.toastText, `${SYMBOL_NAMES[symbol] ?? 'Unknown'} junction`);
    this.toast.hidden = false;
    this.toast.classList.remove('is-showing');
    void this.toast.offsetWidth; // restart the CSS animation
    this.toast.classList.add('is-showing');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => (this.toast.hidden = true), 2200);
  }
}
