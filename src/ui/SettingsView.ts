import type { Quality, Settings } from '../app/stores';
import { byId } from './dom';

/** Binds the settings form. Changes apply live and are reported via onChange. */
export class SettingsView {
  private readonly sensitivity = byId<HTMLInputElement>('set-sensitivity');
  private readonly sensitivityValue = byId('set-sensitivity-value');
  private readonly invertY = byId<HTMLInputElement>('set-invert');
  private readonly fov = byId<HTMLInputElement>('set-fov');
  private readonly fovValue = byId('set-fov-value');
  private readonly compass = byId<HTMLInputElement>('set-compass');
  private readonly quality = byId<HTMLSelectElement>('set-quality');
  private readonly volume = byId<HTMLInputElement>('set-volume');
  private readonly volumeValue = byId('set-volume-value');
  private readonly name = byId<HTMLInputElement>('set-name');

  constructor(
    private settings: Settings,
    onChange: (settings: Settings) => void,
    onNameChange: (name: string) => void,
  ) {
    const emit = () => {
      this.settings = {
        sensitivity: Number(this.sensitivity.value),
        invertY: this.invertY.checked,
        fov: Number(this.fov.value),
        compass: this.compass.checked,
        quality: this.quality.value as Quality,
        volume: Number(this.volume.value) / 100,
      };
      this.renderValues();
      onChange(this.settings);
    };
    for (const input of [this.sensitivity, this.invertY, this.fov, this.compass, this.quality, this.volume]) {
      input.addEventListener('input', emit);
      input.addEventListener('change', emit);
    }
    this.name.addEventListener('change', () => onNameChange(this.name.value));
  }

  populate(settings: Settings, name: string): void {
    this.settings = settings;
    this.sensitivity.value = String(settings.sensitivity);
    this.invertY.checked = settings.invertY;
    this.fov.value = String(settings.fov);
    this.compass.checked = settings.compass;
    this.quality.value = settings.quality;
    this.volume.value = String(Math.round(settings.volume * 100));
    this.name.value = name;
    this.renderValues();
  }

  private renderValues(): void {
    this.sensitivityValue.textContent = `${this.settings.sensitivity.toFixed(2)}×`;
    this.fovValue.textContent = `${this.settings.fov}°`;
    this.volumeValue.textContent = `${Math.round(this.settings.volume * 100)}%`;
  }
}
