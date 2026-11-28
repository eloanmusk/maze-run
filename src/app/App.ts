import { AudioEngine } from '../audio/AudioEngine';
import { CAMERA, type MazeSizeName } from '../config/constants';
import { createControlFrame, resetControlFrame } from '../core/controls';
import { GameLoop } from '../core/GameLoop';
import { KeyboardMouseSource } from '../core/KeyboardMouseSource';
import { PointerLock } from '../core/PointerLock';
import { browserStorage } from '../core/storage';
import { Game, type RunResult } from '../game/Game';
import { createLeaderboard } from '../leaderboard';
import { dayNumber, msUntilNextDay, utcDateKey } from '../maze/daily';
import { GameRenderer } from '../render/GameRenderer';
import { Hud } from '../ui/Hud';
import { LeaderboardView } from '../ui/LeaderboardView';
import { MenuView } from '../ui/MenuView';
import { NameView } from '../ui/NameView';
import { ResultsView } from '../ui/ResultsView';
import { ScreenRouter } from '../ui/ScreenRouter';
import { SettingsView } from '../ui/SettingsView';
import { randomSeed } from '../utils/random';
import { dailyDescriptor, practiceDescriptor, type LevelDescriptor } from '../world/Level';
import { ProgressStore, loadSettings, saveSettings, type Settings } from './stores';

type Mode = 'menu' | 'run' | 'results';

const sameMaze = (a: LevelDescriptor | undefined, b: LevelDescriptor): boolean =>
  !!a && a.mode === b.mode && a.seed === b.seed && a.size === b.size;

/**
 * Composition root and flow controller: menu -> run -> results.
 * Owns the subsystems and connects game events to UI, audio and storage.
 */
export class App {
  private readonly storage = browserStorage();
  private settings: Settings = loadSettings(this.storage);
  private readonly progress = new ProgressStore(this.storage);
  private readonly leaderboard = createLeaderboard(this.storage);
  private readonly game = new Game();
  private readonly renderer: GameRenderer;
  private readonly audio = new AudioEngine();
  private readonly router = new ScreenRouter();
  private readonly pointer: PointerLock;
  private readonly input: KeyboardMouseSource;
  private readonly controls = createControlFrame();
  private readonly loop = new GameLoop((dt, now) => this.frame(dt, now));
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  private readonly hud: Hud;
  private readonly menu: MenuView;
  private readonly settingsView: SettingsView;
  private readonly leaderboardView: LeaderboardView;
  private readonly results: ResultsView;
  private readonly nameView = new NameView();

  private mode: Mode = 'menu';
  private todayKey = utcDateKey();
  private lastClockCheck = 0;
  private renderOnceThenStop = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new GameRenderer(canvas);
    this.pointer = new PointerLock(canvas);
    this.input = new KeyboardMouseSource(canvas, () => this.pointer.isLocked);

    this.hud = new Hud(() => this.pause());
    this.menu = new MenuView({
      onPlayDaily: () => void this.playDaily(),
      onPlayPractice: (size) => this.playPractice(size),
      onOpen: (screen) => this.openPanel(screen),
    });
    this.settingsView = new SettingsView(
      this.settings,
      (settings) => this.applySettings(settings),
      (name) => (this.progress.name = name),
    );
    this.leaderboardView = new LeaderboardView(this.leaderboard);
    this.results = new ResultsView({
      onRetry: () => this.retry(),
      onMenu: () => this.showMenu(),
      onLeaderboard: () => this.openPanel('leaderboard'),
    });

    this.bindGameEvents();
    this.bindBrowserEvents();
  }

  start(): void {
    this.applySettings(this.settings, false);
    this.resize();
    this.showMenu();
  }

  // ---------------------------------------------------------------- flows

  private showMenu(): void {
    this.mode = 'menu';
    this.input.enabled = false;
    this.pointer.release();
    this.hud.setVisible(false);
    this.audio.setAmbience(false);
    // The menu backdrop is today's opening view: exactly what every runner sees first.
    const today = dailyDescriptor(this.todayKey);
    if (!sameMaze(this.game.level?.descriptor, today)) this.game.load(today);
    else this.game.restart();
    this.refreshMenu();
    this.router.show('menu');
    this.loop.start();
  }

  private async playDaily(): Promise<void> {
    this.audio.unlock();
    if (!this.progress.name) {
      this.progress.name = await this.nameView.ask(() => this.router.open('name'));
      this.settingsView.populate(this.settings, this.progress.name);
    }
    this.beginRun(dailyDescriptor(this.todayKey));
  }

  private playPractice(size: MazeSizeName): void {
    this.beginRun(practiceDescriptor(size, randomSeed()));
  }

  private retry(): void {
    const level = this.game.level;
    if (level) this.beginRun(level.descriptor);
  }

  private beginRun(descriptor: LevelDescriptor): void {
    this.audio.unlock();
    if (sameMaze(this.game.level?.descriptor, descriptor)) this.game.restart();
    else this.game.load(descriptor);
    if (descriptor.mode === 'daily' && descriptor.dateKey) this.progress.recordAttempt(descriptor.dateKey);

    this.mode = 'run';
    this.router.show(null);
    this.hud.setMode(
      descriptor.mode === 'daily' ? `Daily #${descriptor.dayNumber}` : `Practice · ${descriptor.sizeName}`,
    );
    this.hud.setTime(0);
    this.hud.setVisible(true);
    this.input.reset();
    this.input.enabled = true;
    this.pointer.request();
    this.audio.start();
    this.audio.setAmbience(true);
    this.loop.start();
  }

  private pause(): void {
    if (this.mode !== 'run') return;
    const state = this.game.state;
    if (state !== 'ready' && state !== 'playing') return;
    this.game.pause();
    this.input.enabled = false;
    this.input.reset();
    this.pointer.release();
    // In the daily, the pause screen hides the maze entirely: pausing never helps.
    const daily = this.game.level?.descriptor.mode === 'daily';
    document.getElementById('screen-pause')?.classList.toggle('screen--opaque', daily);
    this.router.show('pause');
    this.audio.setAmbience(false);
    this.loop.stop();
  }

  private resume(): void {
    if (this.game.state !== 'paused') return;
    this.router.show(null);
    this.game.resume();
    this.input.reset();
    this.input.enabled = true;
    this.pointer.request();
    this.audio.setAmbience(true);
    this.loop.start();
  }

  private finish(result: RunResult): void {
    this.mode = 'results';
    this.input.enabled = false;
    this.pointer.release();
    this.hud.setVisible(false);
    this.audio.setAmbience(false);
    this.audio.finish();

    const d = result.descriptor;
    let isNewBest = false;
    let best: number | null = null;
    if (d.mode === 'daily' && d.dateKey) {
      isNewBest = this.progress.recordCompletion(d.dateKey, result.timeMs);
      best = this.progress.day(d.dateKey).bestMs;
      this.leaderboard
        .submit({
          name: this.progress.name,
          timeMs: result.timeMs,
          dateKey: d.dateKey,
          submittedAt: Date.now(),
        })
        .then((r) => this.results.setRank(r.rank, this.leaderboard.scope))
        .catch(() => this.results.setRankError());
    }
    this.results.show(result, best, isNewBest);
    this.router.show('results');
    this.renderOnceThenStop = true;
  }

  private openPanel(screen: 'leaderboard' | 'howto' | 'settings'): void {
    if (screen === 'settings') this.settingsView.populate(this.settings, this.progress.name);
    if (screen === 'leaderboard') {
      const level = this.game.level?.descriptor;
      const dateKey = level?.mode === 'daily' && level.dateKey ? level.dateKey : this.todayKey;
      void this.leaderboardView.load(dateKey, dayNumber(dateKey), this.progress.name);
    }
    this.router.open(screen);
  }

  private refreshMenu(): void {
    const day = this.progress.day(this.todayKey);
    this.menu.update({
      dateKey: this.todayKey,
      dayNumber: dayNumber(this.todayKey),
      bestMs: day.bestMs,
      attempts: day.attempts,
      streak: this.progress.streak(this.todayKey),
    });
    this.menu.setCountdown(msUntilNextDay());
  }

  private applySettings(settings: Settings, persist = true): void {
    this.settings = settings;
    if (persist) saveSettings(this.storage, settings);
    this.renderer.setQuality(settings.quality);
    this.renderer.setFov(settings.fov);
    this.hud.setCompassEnabled(settings.compass);
    this.audio.setVolume(settings.volume);
    if (!this.loop.isRunning && this.game.level) this.renderer.render(this.game, 0, performance.now() / 1000);
  }

  // ---------------------------------------------------------------- frame

  private frame(dt: number, now: number): void {
    const time = now / 1000;
    if (this.mode === 'menu') this.menuFrame(time);
    else if (this.mode === 'run') this.runFrame(dt);

    this.renderer.render(this.game, Math.min(dt, 0.1), time);
    if (this.renderOnceThenStop) {
      this.renderOnceThenStop = false;
      this.loop.stop();
    }
  }

  private menuFrame(time: number): void {
    const level = this.game.level;
    if (level) {
      const sway = this.reducedMotion ? 0 : Math.sin(time * 0.12) * 0.22;
      const s = level.start;
      this.game.camera.reset(s.yaw + sway, s.pitch, s.x, CAMERA.targetHeight, s.z, level.collision);
    }
    if (time - this.lastClockCheck >= 1) {
      this.lastClockCheck = time;
      const key = utcDateKey();
      if (key !== this.todayKey) {
        this.todayKey = key; // a new daily maze just went live
        this.showMenu();
      } else {
        this.menu.setCountdown(msUntilNextDay());
      }
    }
  }

  private runFrame(dt: number): void {
    resetControlFrame(this.controls);
    this.input.poll(this.controls);
    this.game.frame(dt, this.controls, this.settings);

    const { player, camera } = this.game;
    const level = this.game.level;
    this.hud.setTime(this.game.elapsedMs);
    this.hud.setStamina(player.stamina, player.exhausted);
    if (level && this.settings.compass) {
      const ex = level.exit.beaconX - player.x;
      const ez = level.exit.beaconZ - player.z;
      const fx = -Math.sin(camera.yaw);
      const fz = -Math.cos(camera.yaw);
      this.hud.setCompass(Math.atan2(ex * -fz + ez * fx, ex * fx + ez * fz));
    }
    const state = this.game.state;
    if (state === 'ready') {
      this.hud.setHint(
        this.pointer.isLocked ? 'Move to start the clock' : 'Click the view to look around · move to start',
      );
    } else if (!this.pointer.isLocked && state === 'playing') {
      this.hud.setHint('Click the view to look around');
    } else {
      this.hud.setHint(null);
    }
  }

  // ---------------------------------------------------------------- wiring

  private bindGameEvents(): void {
    const events = this.game.events;
    events.on('level', ({ level }) => this.renderer.setLevel(level));
    events.on('footstep', ({ sprinting }) => this.audio.footstep(sprinting));
    events.on('jump', () => this.audio.jump());
    events.on('land', () => this.audio.land());
    events.on('landmark', ({ symbol }) => {
      this.hud.showLandmark(symbol);
      this.audio.landmark();
    });
    events.on('finished', ({ result }) => this.finish(result));
  }

  private bindBrowserEvents(): void {
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.pause();
    });
    // Esc releases pointer lock in every browser; treat that as "pause".
    this.pointer.onChange((locked) => {
      if (!locked && this.mode === 'run' && this.game.state === 'playing') this.pause();
    });
    this.canvas.addEventListener('click', () => {
      if (this.mode === 'run' && !this.pointer.isLocked) this.pointer.request();
    });
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    byId('btn-resume').addEventListener('click', () => this.resume());
    byId('btn-pause-restart').addEventListener('click', () => this.retry());
    byId('btn-pause-settings').addEventListener('click', () => this.openPanel('settings'));
    byId('btn-pause-quit').addEventListener('click', () => this.showMenu());

    window.addEventListener('keydown', (event) => {
      if (event.target instanceof HTMLInputElement) return;
      const screen = this.router.current;
      if (event.code === 'Escape' || event.code === 'KeyP') {
        if (this.mode === 'run' && screen === null) this.pause();
        else if (screen === 'pause' && event.code === 'KeyP') this.resume();
        else if (
          screen &&
          screen !== 'menu' &&
          screen !== 'pause' &&
          screen !== 'results' &&
          screen !== 'name'
        )
          this.router.back();
      } else if (event.code === 'KeyR' && (screen === 'results' || screen === 'pause')) {
        this.retry();
      }
    });
  }

  private resize(): void {
    this.renderer.resize(window.innerWidth, window.innerHeight);
    if (!this.loop.isRunning && this.game.level) this.renderer.render(this.game, 0, performance.now() / 1000);
  }
}

function byId(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element #${id}`);
  return element;
}
