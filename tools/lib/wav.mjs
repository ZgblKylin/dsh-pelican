// WAV 解析：读取 RIFF 头并解码为 [-1, 1] 的浮点采样，供 qa-audio 与导出阶段校验使用。
import { readFile } from 'node:fs/promises';

export function parseWav(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 44) throw new Error('WAV 文件过短或不是 Buffer');
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('不是 RIFF/WAVE 文件');
  }
  let fmt = null;
  let data = null;
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    const body = offset + 8;
    if (id === 'fmt ' && size >= 16 && body + 16 <= buffer.length) {
      let formatTag = buffer.readUInt16LE(body);
      const channels = buffer.readUInt16LE(body + 2);
      const sampleRate = buffer.readUInt32LE(body + 4);
      const byteRate = buffer.readUInt32LE(body + 8);
      const blockAlign = buffer.readUInt16LE(body + 12);
      const bitsPerSample = buffer.readUInt16LE(body + 14);
      if (formatTag === 0xfffe && size >= 40 && body + 26 <= buffer.length) formatTag = buffer.readUInt16LE(body + 24);
      fmt = { formatTag, channels, sampleRate, byteRate, blockAlign, bitsPerSample };
    }
    if (id === 'data') {
      data = { offset: body, bytes: Math.min(size, buffer.length - body) };
      break;
    }
    offset = body + size + (size % 2);
  }
  if (!fmt) throw new Error('WAV 缺少 fmt 数据块');
  if (!data) throw new Error('WAV 缺少 data 数据块');
  if (!fmt.channels || !fmt.sampleRate || !fmt.bitsPerSample) throw new Error('WAV fmt 字段无效');
  const bytesPerSample = fmt.bitsPerSample / 8;
  const blockAlign = fmt.blockAlign || bytesPerSample * fmt.channels;
  const frames = Math.floor(data.bytes / blockAlign);
  const duration = frames / fmt.sampleRate;
  const supported = fmt.formatTag === 1 || fmt.formatTag === 3;
  if (!supported) throw new Error('不支持的 WAV 编码格式：' + fmt.formatTag);
  return { ...fmt, dataOffset: data.offset, dataBytes: data.bytes, frames, duration, supported };
}

export function decodeWav(buffer) {
  const info = parseWav(buffer);
  const { channels, frames, bitsPerSample, dataOffset, formatTag } = info;
  const out = new Float32Array(frames * channels);
  let cursor = dataOffset;
  if (formatTag === 3) {
    if (bitsPerSample !== 32) throw new Error('仅支持 32 位浮点 WAV');
    for (let i = 0; i < out.length; i += 1) { out[i] = buffer.readFloatLE(cursor); cursor += 4; }
  } else if (bitsPerSample === 16) {
    for (let i = 0; i < out.length; i += 1) { out[i] = buffer.readInt16LE(cursor) / 32768; cursor += 2; }
  } else if (bitsPerSample === 24) {
    for (let i = 0; i < out.length; i += 1) { out[i] = buffer.readIntLE(cursor, 3) / 8388608; cursor += 3; }
  } else if (bitsPerSample === 32) {
    for (let i = 0; i < out.length; i += 1) { out[i] = buffer.readInt32LE(cursor) / 2147483648; cursor += 4; }
  } else if (bitsPerSample === 8) {
    for (let i = 0; i < out.length; i += 1) { out[i] = (buffer.readUInt8(cursor) - 128) / 128; cursor += 1; }
  } else {
    throw new Error('不支持的位深：' + bitsPerSample);
  }
  return { info, samples: out };
}

export async function readWavInfo(filePath) {
  const buffer = await readFile(filePath);
  return parseWav(buffer);
}
