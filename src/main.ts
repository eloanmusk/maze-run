import './styles/main.css';
import { App } from './app/App';

function webglAvailable(): boolean {
  try {
    const probe = document.createElement('canvas');
    return !!(probe.getContext('webgl2') ?? probe.getContext('webgl'));
  } catch {
    return false;
  }
}

function showFatal(message: string): void {
  const screen = document.getElementById('screen-error');
  const text = document.getElementById('error-message');
  if (text) text.textContent = message;
  for (const el of document.querySelectorAll<HTMLElement>('[data-screen]')) el.hidden = el !== screen;
}

const canvas = document.getElementById('scene');
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('Missing #scene canvas');
} else if (!webglAvailable()) {
  showFatal(
    'MAZE RUN needs WebGL. Please enable hardware acceleration or try a current version of Chrome, Edge, Firefox or Safari.',
  );
} else {
  try {
    new App(canvas).start();
  } catch (error) {
    console.error(error);
    showFatal('Something went wrong while starting the game. Please reload the page.');
  }
}
