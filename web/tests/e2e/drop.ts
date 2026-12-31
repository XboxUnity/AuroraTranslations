import type { Page } from '@playwright/test';

/** Drops files on the element `target`, as dragging them from the computer does. */
export async function dropFiles(page: Page, target: string, files: { name: string; buffer: Buffer }[]): Promise<void> {
  const transfer = await page.evaluateHandle(
    (contents) => {
      const data = new DataTransfer();
      for (const { name, bytes } of contents) {
        data.items.add(new File([new Uint8Array(bytes)], name));
      }
      return data;
    },
    files.map((file) => ({ name: file.name, bytes: [...file.buffer] })),
  );
  await page.dispatchEvent(target, 'dragover', { dataTransfer: transfer });
  await page.dispatchEvent(target, 'drop', { dataTransfer: transfer });
}
