const RATE = 24000;
const MAX_SECONDS = 900;
const GAP = Math.round(0.36 * RATE);

export async function decodeAudio(blob) {
  const context = new OfflineAudioContext(1, 1, RATE);
  try {
    return await context.decodeAudioData(await blob.arrayBuffer());
  } catch {
    throw new Error('Selain ei pystynyt lukemaan äänitiedostoa.');
  }
}

function wav(samples) {
  const bytes = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(bytes);
  for (const [offset, label] of [[0, 'RIFF'], [8, 'WAVE'], [12, 'fmt '], [36, 'data']]) {
    [...label].forEach((char, index) => view.setUint8(offset + index, char.charCodeAt(0)));
  }
  view.setUint32(4, bytes.byteLength - 8, true);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  view.setUint32(40, samples.length * 2, true);
  let peak = 1;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample) / 0.97);
  samples.forEach((sample, index) => view.setInt16(44 + 2 * index, Math.round(sample * 32767 / peak), true));
  return new Blob([bytes], { type: 'audio/wav' });
}

function voiceSamples(buffer) {
  const samples = new Float32Array(buffer.length);
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) => buffer.getChannelData(index));
  let activity = 0, power = 0, peak = 0, previous = 0, filtered = 0;
  for (let index = 0; index < samples.length; index++) {
    let current = 0;
    for (const channel of channels) current += channel[index] / channels.length;
    // Remove low-frequency rumble before active-speech leveling.
    filtered = 0.9845 * (filtered + current - previous);
    previous = current;
    samples[index] = filtered;
    const amplitude = Math.abs(filtered);
    peak = Math.max(peak, amplitude);
    if (amplitude < 0.018) continue;
    power += amplitude ** 2;
    activity++;
  }
  const gain = activity ? Math.min(4, 0.14 / Math.sqrt(power / activity), 0.86 / peak) : 1;
  const fade = Math.round(RATE * 0.01);
  for (let index = 0; index < samples.length; index++) {
    samples[index] *= gain * Math.min(1, index / fade, (samples.length - 1 - index) / fade);
  }
  return samples;
}

export async function mixBook(book) {
  const tracks = [];
  let length = 0;
  for (const scene of book.scenes) {
    for (const turn of scene.turns) {
      if (!turn.audio || !turn.text.trim()) continue;
      const buffer = await decodeAudio(turn.audio);
      if (length + buffer.length > MAX_SECONDS * RATE) throw new Error('Yhden kuvakertomuksen äänimiksauksen enimmäiskesto on 15 minuuttia.');
      const start = length / RATE;
      length += buffer.length;
      tracks.push({ scene: scene.id, turn: turn.id, start, end: length / RATE, samples: voiceSamples(buffer) });
      length += GAP;
    }
  }
  if (!tracks.length) throw new Error('Lisää ensin vähintään yksi luettu vuoro.');
  const samples = new Float32Array(length - GAP);
  for (const track of tracks) {
    samples.set(track.samples, Math.round(track.start * RATE));
    delete track.samples;
  }
  if (book.music && book.musicGain > 0) {
    const music = await decodeAudio(book.music);
    const channels = Array.from({ length: music.numberOfChannels }, (_, index) => music.getChannelData(index));
    const fade = RATE * 0.65;
    // Play the selected music once, fading at the end of the bed or story.
    const bedLength = Math.min(music.length, samples.length);
    for (let index = 0; index < bedLength; index++) {
      const value = channels.reduce((sum, channel) => sum + channel[index], 0) / channels.length;
      samples[index] += value * book.musicGain * Math.min(1, index / fade, (bedLength - 1 - index) / fade);
    }
  }
  return { audio: wav(samples), tracks, duration: samples.length / RATE };
}
