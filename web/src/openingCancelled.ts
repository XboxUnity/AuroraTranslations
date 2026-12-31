/** The translator chose not to open the file. */
export class OpeningCancelled extends Error {
  constructor(file: string) {
    super(`${file} was not opened.`);
    this.name = 'OpeningCancelled';
  }
}
