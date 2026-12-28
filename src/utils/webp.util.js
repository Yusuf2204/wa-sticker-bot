const DEFAULT_FRAME_DURATION_MS = 100;
const MIN_FRAME_DURATION_MS = 20;
const MAX_FRAME_DURATION_MS = 5000;

/**
 * Clamp raw ANMF frame duration (ms) to safe playback bounds.
 * Per WebP spec / browser behavior, 0ms durations fall back to 100ms.
 */
function normalizeFrameDuration(rawMs) {
  if (!Number.isFinite(rawMs) || rawMs <= 0) {
    return DEFAULT_FRAME_DURATION_MS;
  }
  return Math.min(MAX_FRAME_DURATION_MS, Math.max(MIN_FRAME_DURATION_MS, Math.round(rawMs)));
}

/**
 * Verify whether a Buffer starts with valid RIFF/WEBP magic bytes.
 */
function isValidWebp(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return false;
  }
  return (
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  );
}

/**
 * Inspect a WebP buffer at the RIFF chunk level (zero external dependencies).
 * Returns structural metadata including animation status, dimensions, alpha,
 * frame count, and exact per-frame durations in milliseconds.
 */
function inspectWebp(buffer) {
  if (!isValidWebp(buffer)) {
    return {
      valid: false,
      isAnimated: false,
      hasAlpha: false,
      width: 0,
      height: 0,
      frameCount: 0,
      frameDurationsMs: [],
      totalDurationMs: 0
    };
  }

  let hasAlpha = false;
  let hasAnimFlag = false;
  let hasAnimChunk = false;
  let width = 0;
  let height = 0;
  const frameDurationsMs = [];

  let offset = 12;
  const len = buffer.length;

  while (offset + 8 <= len) {
    const chunkId = buffer.toString('ascii', offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const payloadOffset = offset + 8;

    // Guard against malformed / truncated chunk sizes
    if (payloadOffset + chunkSize > len) {
      break;
    }

    if (chunkId === 'VP8X' && chunkSize >= 10) {
      const flags = buffer[payloadOffset];
      if ((flags & 0x10) !== 0) hasAlpha = true;
      if ((flags & 0x02) !== 0) hasAnimFlag = true;
      width = 1 + buffer.readUIntLE(payloadOffset + 4, 3);
      height = 1 + buffer.readUIntLE(payloadOffset + 7, 3);
    } else if (chunkId === 'ANIM') {
      hasAnimChunk = true;
    } else if (chunkId === 'ANMF' && chunkSize >= 16) {
      const rawDuration = buffer.readUIntLE(payloadOffset + 12, 3);
      frameDurationsMs.push(normalizeFrameDuration(rawDuration));
    } else if (chunkId === 'ALPH') {
      hasAlpha = true;
    } else if (chunkId === 'VP8 ' && chunkSize >= 10 && width === 0) {
      if (
        buffer[payloadOffset + 3] === 0x9d &&
        buffer[payloadOffset + 4] === 0x01 &&
        buffer[payloadOffset + 5] === 0x2a
      ) {
        width = buffer.readUInt16LE(payloadOffset + 6) & 0x3fff;
        height = buffer.readUInt16LE(payloadOffset + 8) & 0x3fff;
      }
    } else if (chunkId === 'VP8L' && chunkSize >= 5 && width === 0) {
      if (buffer[payloadOffset] === 0x2f) {
        const bits = buffer.readUInt32LE(payloadOffset + 1);
        width = (bits & 0x3fff) + 1;
        height = ((bits >> 14) & 0x3fff) + 1;
        if (((bits >> 28) & 0x1) !== 0) hasAlpha = true;
      }
    }

    // RIFF chunks are padded to an even byte boundary
    const paddedSize = chunkSize + (chunkSize % 2);
    offset = payloadOffset + paddedSize;
  }

  const anmfCount = frameDurationsMs.length;
  const frameCount = anmfCount > 0 ? anmfCount : 1;
  const isAnimated = anmfCount > 1 || (anmfCount === 0 && (hasAnimFlag || hasAnimChunk));
  const totalDurationMs = frameDurationsMs.reduce((sum, d) => sum + d, 0);

  return {
    valid: true,
    isAnimated,
    hasAlpha,
    width,
    height,
    frameCount,
    frameDurationsMs,
    totalDurationMs
  };
}

module.exports = {
  DEFAULT_FRAME_DURATION_MS,
  MIN_FRAME_DURATION_MS,
  MAX_FRAME_DURATION_MS,
  normalizeFrameDuration,
  isValidWebp,
  inspectWebp
};
