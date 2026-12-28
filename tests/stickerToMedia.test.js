const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { promisify } = require('util');
const sharp = require('sharp');

jest.mock('../src/utils/logger.util', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  debug: jest.fn()
}));

const {
  parseBackgroundColor,
  convertStickerToMedia
} = require('../src/services/stickerToMedia.service');
const { parseConversionOptions } = require('../src/commands/toMedia');

const execFileAsync = promisify(execFile);
const TEMP_DIR = path.resolve(__dirname, '../temp');

async function generateAnimatedWebpBuffer() {
  fs.mkdirSync(TEMP_DIR, { recursive: true });
  const tmpWebp = path.join(TEMP_DIR, `test_anim_${crypto.randomUUID()}.webp`);
  try {
    await execFileAsync('ffmpeg', [
      '-y',
      '-f', 'lavfi',
      '-i', 'testsrc=duration=0.6:size=128x128:rate=10',
      '-vcodec', 'libwebp',
      '-loop', '0',
      tmpWebp
    ]);
    return fs.readFileSync(tmpWebp);
  } finally {
    try { fs.unlinkSync(tmpWebp); } catch {}
  }
}

async function generateStaticWebpBuffer() {
  return sharp({
    create: {
      width: 128,
      height: 128,
      channels: 4,
      background: { r: 255, g: 120, b: 0, alpha: 0.5 }
    }
  })
    .webp()
    .toBuffer();
}

describe('Sticker to Media Conversion Service', () => {
  const createdFiles = [];

  afterEach(() => {
    while (createdFiles.length > 0) {
      const f = createdFiles.pop();
      try { fs.unlinkSync(f); } catch {}
    }
  });

  describe('option parsing helpers', () => {
    it('normalizes background color aliases and hex strings', () => {
      expect(parseBackgroundColor('white')).toBe('#ffffff');
      expect(parseBackgroundColor('putih')).toBe('#ffffff');
      expect(parseBackgroundColor('black')).toBe('#000000');
      expect(parseBackgroundColor('hitam')).toBe('#000000');
      expect(parseBackgroundColor('#12ab34')).toBe('#12ab34');
      expect(parseBackgroundColor('invalid')).toBe('#000000');
    });

    it('parses command names and optional arguments accurately', () => {
      expect(parseConversionOptions('tomedia', [])).toEqual({
        mode: 'auto',
        imageFormat: 'png',
        background: '#000000'
      });
      expect(parseConversionOptions('toimg', ['jpg'])).toEqual({
        mode: 'image',
        imageFormat: 'jpg',
        background: '#000000'
      });
      expect(parseConversionOptions('tovid', ['white'])).toEqual({
        mode: 'video',
        imageFormat: 'png',
        background: '#ffffff'
      });
      expect(parseConversionOptions('togif', [])).toEqual({
        mode: 'gif',
        imageFormat: 'png',
        background: '#000000'
      });
    });
  });

  describe('static WebP sticker conversion', () => {
    it('converts static WebP sticker to valid PNG preserving transparency', async () => {
      const webpBuf = await generateStaticWebpBuffer();
      const res = await convertStickerToMedia(
        { data: webpBuf.toString('base64'), mimetype: 'image/webp' },
        { mode: 'auto' }
      );
      createdFiles.push(res.filePath);

      expect(res.type).toBe('image');
      expect(res.ext).toBe('png');
      expect(res.asGif).toBe(false);
      expect(res.isAnimatedSource).toBe(false);
      expect(res.wasStaticFallback).toBe(false);

      const outBuf = fs.readFileSync(res.filePath);
      // PNG magic bytes: 89 50 4E 47
      expect(outBuf[0]).toBe(0x89);
      expect(outBuf[1]).toBe(0x50);
      expect(outBuf[2]).toBe(0x4e);
      expect(outBuf[3]).toBe(0x47);

      const meta = await sharp(outBuf).metadata();
      expect(meta.hasAlpha).toBe(true);
    });

    it('converts static WebP sticker to valid JPEG when imageFormat is jpg', async () => {
      const webpBuf = await generateStaticWebpBuffer();
      const res = await convertStickerToMedia(webpBuf, { mode: 'image', imageFormat: 'jpg' });
      createdFiles.push(res.filePath);

      expect(res.type).toBe('image');
      expect(res.ext).toBe('jpg');

      const outBuf = fs.readFileSync(res.filePath);
      // JPEG magic bytes: FF D8 FF
      expect(outBuf[0]).toBe(0xff);
      expect(outBuf[1]).toBe(0xd8);
      expect(outBuf[2]).toBe(0xff);
    });

    it('falls back cleanly to image with wasStaticFallback=true when video mode requested on static sticker', async () => {
      const webpBuf = await generateStaticWebpBuffer();
      const res = await convertStickerToMedia(webpBuf, { mode: 'video' });
      createdFiles.push(res.filePath);

      expect(res.type).toBe('image');
      expect(res.wasStaticFallback).toBe(true);
    });
  });

  describe('animated WebP sticker conversion', () => {
    it('converts animated WebP sticker into WhatsApp-compatible H.264 yuv420p MP4', async () => {
      const animWebp = await generateAnimatedWebpBuffer();
      const res = await convertStickerToMedia(animWebp, { mode: 'auto' });
      createdFiles.push(res.filePath);

      expect(res.type).toBe('video');
      expect(res.ext).toBe('mp4');
      expect(res.asGif).toBe(false);
      expect(res.isAnimatedSource).toBe(true);
      expect(res.frameCount).toBeGreaterThan(1);

      const { stdout } = await execFileAsync('ffprobe', [
        '-v', 'error',
        '-select_streams', 'v:0',
        '-show_entries', 'stream=codec_name,pix_fmt,width,height',
        '-of', 'json',
        res.filePath
      ]);
      const probe = JSON.parse(stdout);
      expect(probe.streams).toHaveLength(1);
      expect(probe.streams[0].codec_name).toBe('h264');
      expect(probe.streams[0].pix_fmt).toBe('yuv420p');
      expect(probe.streams[0].width % 2).toBe(0);
      expect(probe.streams[0].height % 2).toBe(0);

      // Verify temporary frame working directories were cleaned up
      const leftovers = fs.readdirSync(TEMP_DIR).filter(f => f.startsWith('st2m_work_'));
      expect(leftovers).toHaveLength(0);
    }, 30000);

    it('extracts first frame as PNG when mode=image on an animated sticker', async () => {
      const animWebp = await generateAnimatedWebpBuffer();
      const res = await convertStickerToMedia(animWebp, { mode: 'image' });
      createdFiles.push(res.filePath);

      expect(res.type).toBe('image');
      expect(res.ext).toBe('png');
      expect(res.isAnimatedSource).toBe(true);
      expect(res.frameCount).toBe(1);
    }, 20000);

    it('sets asGif=true when mode=gif on an animated sticker', async () => {
      const animWebp = await generateAnimatedWebpBuffer();
      const res = await convertStickerToMedia(animWebp, { mode: 'gif', background: 'white' });
      createdFiles.push(res.filePath);

      expect(res.type).toBe('video');
      expect(res.ext).toBe('mp4');
      expect(res.asGif).toBe(true);
    }, 30000);
  });

  describe('error handling', () => {
    it('rejects non-WebP / Lottie sticker payloads with friendly error', async () => {
      const fakeLottie = Buffer.from('{"v":"5.7.4","fr":60,"layers":[]}');
      await expect(convertStickerToMedia(fakeLottie)).rejects.toThrow(/bukan WebP valid|Lottie/i);
    });

    it('rejects empty input', async () => {
      await expect(convertStickerToMedia(Buffer.alloc(0))).rejects.toThrow(/kosong/i);
    });
  });
});
