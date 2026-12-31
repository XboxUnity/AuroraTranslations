const HEX = 16;
const DIGITS_PER_BYTE = 2;

/**
 * The SHA-256 of `bytes` in hexadecimal digits. Null where the browser does not offer it, which is
 * so for a page that did not come over a secure connection.
 */
export async function sha256Hex(bytes: Uint8Array): Promise<string | null> {
  if (crypto.subtle === undefined) {
    console.warn('This browser cannot compare published packs here, as the connection is not secure.');
    return null;
  }
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(HEX).padStart(DIGITS_PER_BYTE, '0')).join('');
}
