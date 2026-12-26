const {
  DEFAULT_FRAME_DURATION_MS,
  MIN_FRAME_DURATION_MS,
  MAX_FRAME_DURATION_MS,
  normalizeFrameDuration,
  isValidWebp,
  inspectWebp
} = require('../src/utils/webp.util');

function makeChunk(fourCC, payload) {
  const header = Buffer.alloc(8);
  header.write(fourCC, 0, 4, 'ascii');
  header.writeUInt32LE(payload.length, 4);
  const pad = payload.length % 2 === 1 ? Buffer.from([0]) : Buffer.alloc(0);
  return Buffer.concat([header, payload, pad]);
}

function makeWebp(chunks) {
  const body = Buffer.concat(chunks);
  const riff = Buffer.alloc(12);
  riff.write('RIFF', 0, 4, 'ascii');
  riff.writeUInt32LE(4 + body.length, 4);
  riff.write('WEBP', 8, 4, 'ascii');
  return Buffer.concat([riff, body]);
}

function makeVp8x({ width = 512, height = 512, alpha = false, animated = false } = {}) {
  const payload = Buffer.alloc(10);
  let flags = 0;
  if (alpha) flags |= 0x10;
  if (animated) flags |= 0x02;
  payload[0] = flags;
  payload.writeUIntLE(width - 1, 4, 3);
  payload.writeUIntLE(height - 1, 7, 3);
  return makeChunk('VP8X', payload);
}

function makeAnmf(durationMs) {
  const payload = Buffer.alloc(17); // odd size to test RIFF even-byte padding
  payload.writeUIntLE(durationMs, 12, 3);
  return makeChunk('ANMF', payload);
}

describe('WebP Binary Inspector (webp.util)', () => {
  describe('normalizeFrameDuration', () => {
    it('defaults 0 or non-positive durations to 100ms', () => {
      expect(normalizeFrameDuration(0)).toBe(DEFAULT_FRAME_DURATION_MS);
      expect(normalizeFrameDuration(-10)).toBe(DEFAULT_FRAME_DURATION_MS);
      expect(normalizeFrameDuration(NaN)).toBe(DEFAULT_FRAME_DURATION_MS);
    });

    it('clamps very short and very long durations to safe bounds', () => {
      expect(normalizeFrameDuration(5)).toBe(MIN_FRAME_DURATION_MS);
      expect(normalizeFrameDuration(99999)).toBe(MAX_FRAME_DURATION_MS);
      expect(normalizeFrameDuration(83)).toBe(83);
    });
  });

  describe('isValidWebp', () => {
    it('accepts valid RIFF/WEBP buffers', () => {
      const buf = makeWebp([makeVp8x({ width: 512, height: 512 })]);
      expect(isValidWebp(buf)).toBe(true);
    });

    it('rejects non-WebP, PNG, truncated, and non-Buffer inputs', () => {
      expect(isValidWebp(null)).toBe(false);
      expect(isValidWebp('RIFF0000WEBP')).toBe(false);
      expect(isValidWebp(Buffer.from('short'))).toBe(false);
      expect(isValidWebp(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe(false);
    });
  });

  describe('inspectWebp', () => {
    it('returns invalid result for non-WebP buffers', () => {
      const info = inspectWebp(Buffer.from('{"v":"5.7.4","layers":[]}'));
      expect(info.valid).toBe(false);
      expect(info.isAnimated).toBe(false);
      expect(info.frameCount).toBe(0);
    });

    it('detects static VP8X WebP with alpha and dimensions', () => {
      const buf = makeWebp([makeVp8x({ width: 512, height: 320, alpha: true, animated: false })]);
      const info = inspectWebp(buf);
      expect(info).toEqual({
        valid: true,
        isAnimated: false,
        hasAlpha: true,
        width: 512,
        height: 320,
        frameCount: 1,
        frameDurationsMs: [],
        totalDurationMs: 0
      });
    });

    it('detects animated WebP, reads exact ANMF durations across odd-sized chunks, and clamps 0ms', () => {
      const animChunk = makeChunk('ANIM', Buffer.alloc(6));
      const buf = makeWebp([
        makeVp8x({ width: 512, height: 512, alpha: true, animated: true }),
        animChunk,
        makeAnmf(83),
        makeAnmf(120),
        makeAnmf(0) // should default to 100ms
      ]);

      const info = inspectWebp(buf);
      expect(info.valid).toBe(true);
      expect(info.isAnimated).toBe(true);
      expect(info.hasAlpha).toBe(true);
      expect(info.width).toBe(512);
      expect(info.height).toBe(512);
      expect(info.frameCount).toBe(3);
      expect(info.frameDurationsMs).toEqual([83, 120, 100]);
      expect(info.totalDurationMs).toBe(303);
    });

    it('treats single-frame ANMF container as static (isAnimated: false)', () => {
      const buf = makeWebp([
        makeVp8x({ width: 256, height: 256, animated: true }),
        makeChunk('ANIM', Buffer.alloc(6)),
        makeAnmf(100)
      ]);
      const info = inspectWebp(buf);
      expect(info.valid).toBe(true);
      expect(info.frameCount).toBe(1);
      expect(info.isAnimated).toBe(false);
    });
  });
});
