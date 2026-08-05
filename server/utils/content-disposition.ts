/**
 * `Content-Disposition: attachment` value for an arbitrary filename.
 *
 * MongoDB collection names may contain double quotes (which would end the
 * quoted-string early) and non-Latin-1 characters (which make Node's
 * `setHeader` throw ERR_INVALID_CHAR). So the plain `filename` parameter
 * carries an ASCII-safe stand-in, and the RFC 5987 `filename*` parameter
 * carries the real name UTF-8 percent-encoded — browsers that understand
 * `filename*` prefer it (RFC 6266 §4.3).
 */
export function contentDispositionAttachment(filename: string): string {
  const asciiFallback = filename.replace(/["\\]|[^\x20-\x7e]/g, "_");

  // encodeURIComponent leaves ' ( ) * bare, but they are not RFC 5987
  // attr-chars, so they get percent-encoded on top.
  const utf8Encoded = encodeURIComponent(filename).replace(
    /['()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );

  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${utf8Encoded}`;
}
