import { errorMessage } from './errorMessage';
import type { ThemeChoice } from './themeChoice';

const STORAGE_KEY = 'theme';

function chosen(): ThemeChoice {
  const theme = document.documentElement.dataset.theme;
  if (theme === 'light' || theme === 'dark') {
    return theme;
  }
  return 'system';
}

/**
 * Connects every button in `root` that chooses a theme. A choice overrides the computer's setting.
 * index.html applies the remembered choice on load.
 */
export function setUpThemeSwitch(root: ParentNode, report: (message: string) => void): void {
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-theme-choice]')];
  const show = () => {
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(button.dataset.themeChoice === chosen()));
    }
  };
  for (const button of buttons) {
    button.addEventListener('click', () => {
      const theme = button.dataset.themeChoice as ThemeChoice;
      if (theme === 'system') {
        delete document.documentElement.dataset.theme;
      } else {
        document.documentElement.dataset.theme = theme;
      }
      show();
      try {
        if (theme === 'system') {
          localStorage.removeItem(STORAGE_KEY);
        } else {
          localStorage.setItem(STORAGE_KEY, theme);
        }
      } catch (error) {
        // SecurityError: the browser blocks storage. The choice then lasts for this visit.
        if (!(error instanceof DOMException && error.name === 'SecurityError')) {
          console.error(error);
          report(`The theme could not be remembered: ${errorMessage(error)}`);
        }
      }
    });
  }
  show();
}
