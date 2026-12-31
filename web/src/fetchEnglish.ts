/** Gets `<version>/EN-US.xml` from next to the page. */
export async function fetchEnglish(version: string): Promise<Uint8Array> {
  const path = `${version}/EN-US.xml`;
  let response: Response;
  let body: ArrayBuffer;
  try {
    response = await fetch(new URL(path, document.baseURI));
    body = await response.arrayBuffer();
  } catch (error) {
    throw new Error(`The English texts ${path} could not be downloaded. Check the connection and try again.`, {
      cause: error,
    });
  }
  if (response.status === 404) {
    throw new Error(`There are no English texts for version ${version}.`);
  }
  if (!response.ok) {
    throw new Error(`The English texts ${path} could not be downloaded (the server answered ${response.status}).`);
  }
  return new Uint8Array(body);
}
