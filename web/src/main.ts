import { startApp } from './app';
import { loadCore } from './core/loadCore';
import { startPage } from './startPage';

const app = document.querySelector<HTMLElement>('#app');
if (app === null) {
  throw new Error('index.html has no #app element.');
}

void startPage(app, loadCore, startApp);
