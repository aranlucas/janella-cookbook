const CHARSET = /charset\s*=\s*["']?\s*([\w:.-]+)/i;

function labelFrom(contentType: string | undefined, bytes: Uint8Array): string | undefined {
  const header = contentType ? CHARSET.exec(contentType)?.[1] : undefined;

  if (header) {
    return header;
  }

  // A <meta charset> or http-equiv declaration sits in the first bytes and is plain ASCII.
  return CHARSET.exec(new TextDecoder("latin1").decode(bytes.subarray(0, 2048)))?.[1];
}

/**
 * Decode a fetched page with the encoding it declares (header first, then a meta tag), so an
 * ISO-8859-1 "Crème" is not turned into replacement characters. Unknown or missing labels use UTF-8.
 */
export function decodeBody(body: Uint8Array, contentType?: string): string {
  const label = labelFrom(contentType, body);

  if (label) {
    try {
      return new TextDecoder(label).decode(body);
    } catch {
      // Not an encoding this runtime knows; fall back to UTF-8 below.
    }
  }

  return new TextDecoder("utf-8").decode(body);
}
