/**
 * 浏览器内 WebM 录制：canvas.captureStream() + Web Audio 音频流 → MediaRecorder。
 * 实时录制；完成后返回带音轨的 Blob。
 */
export async function recordWebM({ canvas, engine, from = 0, to = 143, fps = 30, onProgress = null, onStatus = null } = {}) {
  if (!canvas || typeof canvas.captureStream !== 'function') throw new Error('当前浏览器不支持 canvas.captureStream()');
  if (typeof window.MediaRecorder === 'undefined') throw new Error('当前浏览器不支持 MediaRecorder');
  if (!engine) throw new Error('音频引擎尚未就绪');
  if (onStatus) onStatus('正在准备音频与编码器…');
  await engine.prepare();
  const audioStream = engine.getStream();
  if (!audioStream || audioStream.getAudioTracks().length === 0) throw new Error('无法取得音频录制流');
  const videoStream = canvas.captureStream(fps);
  const combined = new MediaStream([...videoStream.getVideoTracks(), ...audioStream.getAudioTracks()]);
  const candidates = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const mimeType = candidates.find(t => MediaRecorder.isTypeSupported(t)) || '';
  const options = { videoBitsPerSecond: 10_000_000, audioBitsPerSecond: 192_000 };
  if (mimeType) options.mimeType = mimeType;
  let rec;
  try { rec = new MediaRecorder(combined, options); }
  catch (err) { rec = new MediaRecorder(combined); }
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
  const stopped = new Promise((resolve, reject) => {
    rec.onstop = resolve;
    rec.onerror = (e) => reject((e && e.error) || new Error('MediaRecorder 录制出错'));
  });
  rec.start(1000);
  if (onStatus) onStatus('录制中：正在合成声音并实时捕获画面，请保持本标签页在前台…');
  await engine.play(from);
  const span = to - from;
  const wallStart = performance.now();
  await new Promise((resolve, reject) => {
    const timer = setInterval(() => {
      let t = 0;
      try { t = engine.getTime(); } catch { t = from; }
      if (onProgress) onProgress(t);
      const wall = (performance.now() - wallStart) / 1000;
      // 引擎时钟在片尾会被钳制在 DURATION，不能等待超过片尾的值；到达终点或墙钟兜底即停。
      if (t >= to - 0.01 || wall > span + 8) { clearInterval(timer); resolve(); }
    }, 50);
    rec.onerror = (e) => { clearInterval(timer); reject((e && e.error) || new Error('MediaRecorder 录制出错')); };
  });
  rec.stop();
  await stopped;
  try { engine.pause(); } catch {}
  for (const tr of videoStream.getTracks()) tr.stop();
  if (onStatus) onStatus('录制完成，正在封装 WebM…');
  return new Blob(chunks, { type: mimeType || 'video/webm' });
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.style.display = 'none';
  document.body.appendChild(a); a.click();
  setTimeout(() => { a.remove(); }, 4000);
  return url;
}