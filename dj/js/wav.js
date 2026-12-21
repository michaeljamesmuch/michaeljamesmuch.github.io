/* 16-bit PCM WAV encode / inspect helpers for DJ Studio. */
(function (global) {
  function writeString(view, offset, str) {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  }

  function encodeWav(buffer, opts) {
    const normalize = !opts || opts.normalize !== false;
    const channels = Math.max(1, Math.min(2, buffer.numberOfChannels || 1));
    const length = buffer.length;
    const sampleRate = buffer.sampleRate;
    let peak = 0;
    const chans = [];
    for (let c = 0; c < channels; c++) {
      const data = buffer.getChannelData(Math.min(c, buffer.numberOfChannels - 1));
      chans.push(data);
      for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(data[i]));
    }
    const target = 0.89;
    const scale = normalize && peak > 0.0001 ? target / peak : 1;
    const bytesPerSample = 2;
    const blockAlign = channels * bytesPerSample;
    const dataSize = length * blockAlign;
    const wav = new ArrayBuffer(44 + dataSize);
    const view = new DataView(wav);
    writeString(view, 0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    writeString(view, 8, "WAVE");
    writeString(view, 12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, channels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, 16, true);
    writeString(view, 36, "data");
    view.setUint32(40, dataSize, true);
    let offset = 44;
    let sumSq = 0;
    let count = 0;
    let outPeak = 0;
    for (let i = 0; i < length; i++) {
      for (let c = 0; c < channels; c++) {
        let s = chans[c][i] * scale;
        s = Math.max(-1, Math.min(1, s));
        outPeak = Math.max(outPeak, Math.abs(s));
        sumSq += s * s;
        count += 1;
        view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        offset += 2;
      }
    }
    return {
      blob: new Blob([wav], { type: "audio/wav" }),
      buffer: wav,
      peak,
      outPeak,
      rms: Math.sqrt(sumSq / Math.max(1, count)),
      duration: length / sampleRate,
      sampleRate,
      channels,
    };
  }

  function inspectWav(arrayBuffer) {
    const view = new DataView(arrayBuffer);
    const tag = (offset, n) => {
      let s = "";
      for (let i = 0; i < n; i++) s += String.fromCharCode(view.getUint8(offset + i));
      return s;
    };
    if (arrayBuffer.byteLength < 44) return { ok: false, reason: "too small" };
    const riff = tag(0, 4);
    const wave = tag(8, 4);
    const fmt = tag(12, 4);
    const audioFormat = view.getUint16(20, true);
    const channels = view.getUint16(22, true);
    const sampleRate = view.getUint32(24, true);
    const bits = view.getUint16(34, true);
    const dataTag = tag(36, 4);
    const dataSize = view.getUint32(40, true);
    return {
      ok: riff === "RIFF" && wave === "WAVE" && fmt === "fmt " && dataTag === "data" && audioFormat === 1 && bits === 16,
      riff,
      wave,
      audioFormat,
      channels,
      sampleRate,
      bits,
      dataSize,
      duration: dataSize / Math.max(1, sampleRate * channels * 2),
    };
  }

  function concatFloat32(chunks) {
    const length = chunks.reduce((n, c) => n + c.length, 0);
    const out = new Float32Array(length);
    let offset = 0;
    chunks.forEach((c) => {
      out.set(c, offset);
      offset += c.length;
    });
    return out;
  }

  function interleaveToBuffer(ctx, leftChunks, rightChunks, sampleRate) {
    const left = concatFloat32(leftChunks);
    const right = concatFloat32(rightChunks && rightChunks.length ? rightChunks : leftChunks);
    const length = Math.min(left.length, right.length);
    const buffer = ctx.createBuffer(2, Math.max(1, length), sampleRate || ctx.sampleRate);
    buffer.getChannelData(0).set(left.subarray(0, length));
    buffer.getChannelData(1).set(right.subarray(0, length));
    return buffer;
  }

  global.DjWav = { encodeWav, inspectWav, concatFloat32, interleaveToBuffer };
})(window);
