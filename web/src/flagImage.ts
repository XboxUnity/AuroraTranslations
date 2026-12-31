import type { Flag } from './flag';

/** The width and height of a flag in a pack and on the sheet. */
export const FLAG_SIZE = 64;
const PNG_TYPE = 'image/png';
const PNG_URL_START = `data:${PNG_TYPE};base64,`;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function flagCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = FLAG_SIZE;
  canvas.height = FLAG_SIZE;
  const context = canvas.getContext('2d');
  if (context === null) {
    throw new Error('This browser cannot draw the flag.');
  }
  return [canvas, context];
}

/** With toDataURL, because toBlob waits until the page has nothing else to do, which can take seconds. */
function toPng(canvas: HTMLCanvasElement): Uint8Array {
  const url = canvas.toDataURL(PNG_TYPE);
  if (!url.startsWith(PNG_URL_START)) {
    throw new Error('This browser cannot save the flag as PNG.');
  }
  return Uint8Array.from(atob(url.slice(PNG_URL_START.length)), (character) => character.charCodeAt(0));
}

export async function flagFromSheet(sheet: CanvasImageSource, flag: Flag): Promise<Uint8Array> {
  const [canvas, context] = flagCanvas();
  context.drawImage(sheet, flag.x, flag.y, FLAG_SIZE, FLAG_SIZE, 0, 0, FLAG_SIZE, FLAG_SIZE);
  return toPng(canvas);
}

async function decode(name: string, picture: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(picture);
  } catch (error) {
    throw new Error(`${name}: this image cannot be read. Use a PNG or JPEG picture.`, { cause: error });
  }
}

/** Scales an image to fit inside the flag, keeping its shape, with the rest transparent. */
function scaled(image: ImageBitmap): Uint8Array {
  const [canvas, context] = flagCanvas();
  const scale = Math.min(FLAG_SIZE / image.width, FLAG_SIZE / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  context.drawImage(image, (FLAG_SIZE - width) / 2, (FLAG_SIZE - height) / 2, width, height);
  return toPng(canvas);
}

/** The translator's own picture as a flag. */
export async function flagFromImage(file: File): Promise<Uint8Array> {
  const image = await decode(file.name, file);
  const flag = scaled(image);
  image.close();
  return flag;
}

/** A saved flag. One that already is a PNG of the right size is kept byte for byte. */
export async function flagFromSaved(name: string, bytes: Uint8Array): Promise<Uint8Array> {
  const image = await decode(name, new Blob([bytes as BlobPart]));
  const ready =
    image.width === FLAG_SIZE && image.height === FLAG_SIZE && PNG_SIGNATURE.every((byte, index) => bytes[index] === byte);
  let flag = bytes;
  if (!ready) {
    flag = scaled(image);
  }
  image.close();
  return flag;
}
