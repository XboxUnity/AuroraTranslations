import { errorMessage } from './errorMessage';
import { saveFile } from './saveFile';

/** Makes the file and puts it in the downloads. Says how that went, and returns whether it did. */
export function downloadFile(
  name: string,
  content: () => Uint8Array | string,
  report: (message: string, failed: boolean) => void,
): boolean {
  let failed = false;
  try {
    saveFile(name, content());
    report(`${name} is in your downloads.`, failed);
  } catch (error) {
    console.error(error);
    failed = true;
    report(`${name} could not be made: ${errorMessage(error)}`, failed);
  }
  return !failed;
}
