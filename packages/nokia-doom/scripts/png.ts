// A packed LCD frame as a PNG: two colours, one bit per pixel, each LCD pixel `scale` wide.
import { crc32, deflateSync } from "node:zlib";

export const LCD_WIDTH = 84;
export const LCD_HEIGHT = 48;

/** The LCD's backdrop and its ink, as r, g, b. */
const COLOURS = [0xc7, 0xf0, 0xd8, 0x43, 0x52, 0x3d];

function chunk(type: string, data: Uint8Array): Uint8Array {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

/** `packed`: 84×48 bits, row-major, MSB first, 1 = ink. */
export function framePng(packed: Uint8Array, scale = 1): Uint8Array {
  if (!Number.isInteger(scale) || scale < 1)
    throw new RangeError(`scale ${scale} is not 1 or more`);
  const width = LCD_WIDTH * scale;
  const height = LCD_HEIGHT * scale;
  const stride = Math.ceil(width / 8) + 1; // a filter byte, then the row's bits
  const rows = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const row = y * stride + 1;
    const line = Math.floor(y / scale) * LCD_WIDTH;
    for (let x = 0; x < width; x++) {
      const bit = line + Math.floor(x / scale);
      if (packed[bit >> 3]! & (0x80 >> (bit & 7))) rows[row + (x >> 3)]! |= 0x80 >> (x & 7);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([1, 3, 0, 0, 0], 8); // 1 bit deep, palette, deflate, no filter, no interlace
  return Buffer.concat([
    Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
    chunk("IHDR", header),
    chunk("PLTE", Uint8Array.from(COLOURS)),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", new Uint8Array(0)),
  ]);
}
