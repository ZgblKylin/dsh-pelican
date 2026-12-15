/**
 * 《鹈鹕测试》程序配乐 · WAV 编码（16-bit PCM，交织立体声）。
 */

/**
 * 把 AudioBuffer 编码为 16-bit PCM 的 RIFF/WAVE 文件字节（ArrayBuffer）。
 * 支持任意声道数（本项目为 2 声道）；样本被限幅到 [-1, 1) 并四舍五入。
 */
export function audioBufferToWav(audioBuffer) {
  if (!audioBuffer || typeof audioBuffer.getChannelData !== 'function') throw new TypeError('audioBufferToWav 需要一个 AudioBuffer');
  const channels = Math.max(1, audioBuffer.numberOfChannels);
  const frames = audioBuffer.length;
  const sampleRate = audioBuffer.sampleRate;
  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const dataSize = frames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const writeAscii = (offset, text) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);
  const data = [];
  for (let c = 0; c < channels; c += 1) data.push(audioBuffer.getChannelData(c));
  let offset = 44;
  for (let i = 0; i < frames; i += 1) {
    for (let c = 0; c < channels; c += 1) {
      let sample = data[c][i];
      if (!Number.isFinite(sample)) sample = 0;
      if (sample > 1) sample = 1;
      else if (sample < -1) sample = -1;
      view.setInt16(offset, sample < 0 ? Math.round(sample * 32768) : Math.round(sample * 32767), true);
      offset += 2;
    }
  }
  return buffer;
}

/** 解析 16-bit PCM WAV 的头部（供工具与测试自检）。 */
export function parseWavHeader(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (offset, len) => String.fromCharCode(...bytes.subarray(offset, offset + len));
  if (bytes.byteLength < 44 || ascii(0, 4) !== 'RIFF' || ascii(8, 4) !== 'WAVE') throw new Error('不是有效的 RIFF/WAVE 数据');
  let cursor = 12;
  let fmt = null;
  let dataOffset = -1;
  let dataSize = 0;
  while (cursor + 8 <= bytes.byteLength) {
    const id = ascii(cursor, 4);
    const size = view.getUint32(cursor + 4, true);
    if (id === 'fmt ') {
      fmt = {
        format: view.getUint16(cursor + 8, true),
        channels: view.getUint16(cursor + 10, true),
        sampleRate: view.getUint32(cursor + 12, true),
        byteRate: view.getUint32(cursor + 16, true),
        blockAlign: view.getUint16(cursor + 20, true),
        bitsPerSample: view.getUint16(cursor + 22, true),
      };
    } else if (id === 'data') {
      dataOffset = cursor + 8;
      dataSize = size;
      break;
    }
    cursor += 8 + size + (size % 2);
  }
  if (!fmt || dataOffset < 0) throw new Error('WAV 缺少 fmt 或 data 块');
  const frames = dataSize / fmt.blockAlign;
  return { ...fmt, dataOffset, dataSize, frames, duration: frames / fmt.sampleRate, byteLength: bytes.byteLength };
}
