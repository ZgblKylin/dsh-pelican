// PNG 头解析：校验截图为真实 PNG 并读取像素尺寸，不解码像素。
import { readFile } from 'node:fs/promises';

const PNG_SIGNATURE = '89504e470d0a1a0a';

export function pngInfo(buffer) {
  if (!buffer || buffer.length < 24 || buffer.subarray(0, 8).toString('hex') !== PNG_SIGNATURE) return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20), bytes: buffer.length };
}

export async function readPngInfo(filePath) {
  const buffer = await readFile(filePath);
  return pngInfo(buffer);
}
