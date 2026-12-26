jest.mock('../src/utils/logger.util', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  debug: jest.fn()
}));

const base = require('../src/services/downloaders/base.service');
const fb = require('../src/services/downloaders/facebook.service');

function mockResponse({ ok = true, status = 200, url = '', headers = {}, text = '', json = null } = {}) {
  const headerMap = new Map(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])
  );
  return {
    ok,
    status,
    url,
    headers: {
      get: name => headerMap.get(String(name).toLowerCase()) || null
    },
    text: jest.fn().mockResolvedValue(typeof text === 'string' ? text : JSON.stringify(json)),
    json: jest.fn().mockResolvedValue(json)
  };
}

describe('Facebook Downloader Service', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = jest.fn();
    jest.restoreAllMocks();
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  describe('module exports & decoy removal', () => {
    it('does not expose tryGetMyFb (Turnstile decoy engine removed)', () => {
      expect(fb.tryGetMyFb).toBeUndefined();
      expect(typeof fb.tryFbDownloader).toBe('function');
      expect(typeof fb.tryFacebookDirectPhoto).toBe('function');
      expect(typeof fb.trySnapSaveFacebook).toBe('function');
      expect(typeof fb.resolveFacebookUrl).toBe('function');
      expect(typeof fb.downloadFacebook).toBe('function');
    });
  });

  describe('helper utilities', () => {
    it('strips tracking parameters from resolved URLs', () => {
      const raw =
        'https://www.facebook.com/100044187561607/posts/1746763420139893/?rdid=abc&share_url=https%3A%2F%2Fwww.facebook.com%2Fshare%2F1JCsRjYSCW%2F&mibextid=xyz&__cft__[0]=foo';
      expect(fb.stripTrackingParams(raw)).toBe(
        'https://www.facebook.com/100044187561607/posts/1746763420139893/'
      );
    });

    it('extracts numeric video IDs from reel, videos, and watch URLs only', () => {
      expect(fb.extractFacebookVideoId('https://www.facebook.com/reel/1703156284931566/')).toBe(
        '1703156284931566'
      );
      expect(fb.extractFacebookVideoId('https://www.facebook.com/watch?v=272591278381388')).toBe(
        '272591278381388'
      );
      expect(fb.extractFacebookVideoId('https://www.facebook.com/page/videos/9876543210/')).toBe(
        '9876543210'
      );
      // Post URLs may embed a video with a distinct video ID, so do not return post ID as video ID
      expect(
        fb.extractFacebookVideoId('https://www.facebook.com/100044187561607/posts/1746763420139893/')
      ).toBeNull();
    });

    it('identifies explicit photo URLs', () => {
      expect(fb.isLikelyPhotoUrl('https://www.facebook.com/share/p/1AbCdEf/')).toBe(true);
      expect(fb.isLikelyPhotoUrl('https://www.facebook.com/photo/?fbid=123456')).toBe(true);
      expect(fb.isLikelyPhotoUrl('https://www.facebook.com/reel/1703156284931566/')).toBe(false);
    });

    it('validates genuine scontent Facebook CDN photo URLs and rejects static assets', () => {
      expect(
        fb.isValidFacebookPhotoUrl('https://scontent-cgk2-2.xx.fbcdn.net/v/t51.71878-15/958_n.jpg')
      ).toBe(true);
      expect(
        fb.isValidFacebookPhotoUrl('https://static.xx.fbcdn.net/rsrc.php/y3/r/zLCimazUicm.webp')
      ).toBe(false);
      expect(
        fb.isValidFacebookPhotoUrl('https://example.com/photo.jpg')
      ).toBe(false);
    });
  });

  describe('resolveFacebookUrl', () => {
    it('resolves facebook.com/share/<id> to canonical post URL and strips tracking params', async () => {
      global.fetch.mockResolvedValueOnce(
        mockResponse({
          status: 302,
          ok: false,
          headers: {
            location:
              'https://www.facebook.com/100044187561607/posts/1746763420139893/?rdid=n45GWcnmalzCZPyK&share_url=https%3A%2F%2Fwww.facebook.com%2Fshare%2F1JCsRjYSCW%2F'
          }
        })
      );

      const resolved = await fb.resolveFacebookUrl('https://www.facebook.com/share/1JCsRjYSCW/');
      expect(resolved).toBe('https://www.facebook.com/100044187561607/posts/1746763420139893/');
      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    it('resolves facebook.com/share/r/<id> to canonical reel URL', async () => {
      global.fetch.mockResolvedValueOnce(
        mockResponse({
          status: 302,
          ok: false,
          headers: {
            location: 'https://www.facebook.com/reel/1703156284931566/?rdid=abc&share_url=xyz'
          }
        })
      );

      const resolved = await fb.resolveFacebookUrl('https://www.facebook.com/share/r/1PxsoPt3qF/');
      expect(resolved).toBe('https://www.facebook.com/reel/1703156284931566/');
    });

    it('follows multi-hop redirects from fb.watch -> /share/r/ -> /reel/', async () => {
      global.fetch
        .mockResolvedValueOnce(
          mockResponse({
            status: 302,
            ok: false,
            headers: { location: 'https://www.facebook.com/share/r/1PxsoPt3qF/' }
          })
        )
        .mockResolvedValueOnce(
          mockResponse({
            status: 302,
            ok: false,
            headers: { location: 'https://www.facebook.com/reel/1703156284931566/' }
          })
        );

      const resolved = await fb.resolveFacebookUrl('https://fb.watch/abc123/');
      expect(resolved).toBe('https://www.facebook.com/reel/1703156284931566/');
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it('blocks unsafe non-Facebook redirect targets (SSRF protection)', async () => {
      global.fetch.mockResolvedValueOnce(
        mockResponse({
          status: 302,
          ok: false,
          headers: { location: 'http://169.254.169.254/latest/meta-data/' }
        })
      );

      const input = 'https://www.facebook.com/share/1JCsRjYSCW/';
      const resolved = await fb.resolveFacebookUrl(input);
      expect(resolved).toBe(input);
    });

    it('stops before following a redirect into Facebook login wall', async () => {
      global.fetch.mockResolvedValueOnce(
        mockResponse({
          status: 302,
          ok: false,
          headers: { location: 'https://www.facebook.com/login/?next=https%3A%2F%2Fwww.facebook.com%2F' }
        })
      );

      const input = 'https://www.facebook.com/share/1Private/';
      const resolved = await fb.resolveFacebookUrl(input);
      expect(resolved).toBe(input);
    });

    it('does not issue network requests for already canonical URLs', async () => {
      const canonical = 'https://www.facebook.com/reel/1703156284931566/';
      const resolved = await fb.resolveFacebookUrl(canonical);
      expect(resolved).toBe(canonical);
      expect(global.fetch).not.toHaveBeenCalled();
    });
  });

  describe('tryFbDownloader', () => {
    it('selects HD download-link-fb button, decodes &amp;, and ignores unrelated anchors', async () => {
      const sampleHtml = `
        <a href="https://ad.example.com/promo">Ad</a>
        <a href="https://dl.snapcdn.app/download?token=sd&amp;dl=1" title="Download 360p (SD)" class="button download-link-fb">Download</a>
        <a href="https://dl.snapcdn.app/download?token=hd&amp;dl=1" title="Download 720p (HD)" class="button download-link-fb">Download</a>
        <input type="hidden" id="FbId" value="1703156284931566" />
      `;
      global.fetch.mockResolvedValueOnce(
        mockResponse({ json: { status: 'ok', data: sampleHtml } })
      );

      const items = await fb.tryFbDownloader('https://www.facebook.com/reel/1703156284931566/');
      expect(items).toEqual([
        {
          url: 'https://dl.snapcdn.app/download?token=hd&dl=1',
          type: 'video',
          ext: 'mp4',
          referer: 'https://fbdownloader.to/'
        }
      ]);
    });

    it('rejects response when returned FbId does not match target reel ID', async () => {
      const mismatchedHtml = `
        <a href="https://dl.snapcdn.app/download?token=wrong" title="Download 720p (HD)" class="button download-link-fb">Download</a>
        <input type="hidden" id="FbId" value="999999999999999" />
      `;
      global.fetch.mockResolvedValueOnce(
        mockResponse({ json: { status: 'ok', data: mismatchedHtml } })
      );

      await expect(
        fb.tryFbDownloader('https://www.facebook.com/reel/1703156284931566/')
      ).rejects.toThrow(/mismatched video ID/i);
    });

    it('throws error when API returns error mess without data', async () => {
      global.fetch.mockResolvedValueOnce(
        mockResponse({
          json: {
            status: 'ok',
            mess: 'Error: Video is private! <a href="/private">help</a>'
          }
        })
      );

      await expect(
        fb.tryFbDownloader('https://www.facebook.com/100044187561607/posts/1746763420139893/')
      ).rejects.toThrow(/Video is private/i);
    });
  });

  describe('tryFacebookDirectPhoto', () => {
    it('extracts and deduplicates full-resolution viewer_image URLs from photo album SSR HTML', async () => {
      const ssrHtml = `
        <html><head><title>Album Post</title></head><body>
          <script>
            {"viewer_image":{"height":4096,"width":3072,"uri":"https:\\/\\/scontent-cgk2-2.xx.fbcdn.net\\/v\\/t51.71878-15\\/photo1.png?a=1\\u0026b=2"}}
            {"viewer_image":{"height":4096,"width":3072,"uri":"https:\\/\\/scontent-cgk2-2.xx.fbcdn.net\\/v\\/t51.71878-15\\/photo1.png?a=1\\u0026b=2"}}
            {"viewer_image":{"height":2730,"width":4096,"uri":"https:\\/\\/scontent-cgk2-1.xx.fbcdn.net\\/v\\/t51.71878-15\\/photo2.png?a=3\\u0026b=4"}}
          </script>
        </body></html>
      `;
      global.fetch.mockResolvedValueOnce(
        mockResponse({
          url: 'https://www.facebook.com/100044187561607/posts/1746763420139893/',
          text: ssrHtml
        })
      );

      const items = await fb.tryFacebookDirectPhoto(
        'https://www.facebook.com/100044187561607/posts/1746763420139893/'
      );
      expect(items).toHaveLength(2);
      expect(items[0]).toEqual({
        url: 'https://scontent-cgk2-2.xx.fbcdn.net/v/t51.71878-15/photo1.png?a=1&b=2',
        type: 'image',
        ext: 'jpg',
        referer: 'https://www.facebook.com/'
      });
      expect(items[1].url).toBe(
        'https://scontent-cgk2-1.xx.fbcdn.net/v/t51.71878-15/photo2.png?a=3&b=4'
      );
    });

    it('rejects login wall HTML', async () => {
      global.fetch.mockResolvedValueOnce(
        mockResponse({
          url: 'https://www.facebook.com/100044187561607/posts/1746763420139893/',
          text: '<html><body><form id="login_form"></form></body></html>'
        })
      );

      await expect(
        fb.tryFacebookDirectPhoto('https://www.facebook.com/100044187561607/posts/1746763420139893/')
      ).rejects.toThrow(/login|privat/i);
    });

    it('rejects video posts so video thumbnails are never downloaded as photos', async () => {
      global.fetch.mockResolvedValueOnce(
        mockResponse({
          url: 'https://www.facebook.com/100044187561607/posts/999999/',
          text: '{"browser_native_hd_url":"https:\\/\\/video.xx.fbcdn.net\\/v\\/vid.mp4","viewer_image":{"uri":"https:\\/\\/scontent.xx.fbcdn.net\\/thumb.jpg"}}'
        })
      );

      await expect(
        fb.tryFacebookDirectPhoto('https://www.facebook.com/100044187561607/posts/999999/')
      ).rejects.toThrow(/video/i);
    });

    it('rejects reel URLs', async () => {
      global.fetch.mockResolvedValueOnce(
        mockResponse({
          url: 'https://www.facebook.com/reel/1703156284931566/',
          text: '<html><body></body></html>'
        })
      );

      await expect(
        fb.tryFacebookDirectPhoto('https://www.facebook.com/reel/1703156284931566/')
      ).rejects.toThrow(/video\/reel/i);
    });
  });

  describe('trySnapSaveFacebook', () => {
    it('rejects HTML 500 error pages safely without executing VM', async () => {
      global.fetch.mockResolvedValueOnce(
        mockResponse({ ok: false, status: 500, text: '<html><title>500</title></html>' })
      );

      await expect(
        fb.trySnapSaveFacebook('https://www.facebook.com/reel/1703156284931566/')
      ).rejects.toThrow(/HTTP error: 500/i);
    });

    it('rejects 200 HTML error/challenge pages cleanly', async () => {
      global.fetch.mockResolvedValueOnce(
        mockResponse({ ok: true, status: 200, text: '<html><body>Blocked</body></html>' })
      );

      await expect(
        fb.trySnapSaveFacebook('https://www.facebook.com/reel/1703156284931566/')
      ).rejects.toThrow(/HTML error page/i);
    });

    it('detects #alert private video message safely without bare host eval', async () => {
      const script = `eval('document.querySelector("#alert").innerHTML = "Error: The video is private. Please use <a href=\\"/download-private-video\\">tool</a>";')`;
      global.fetch.mockResolvedValueOnce(mockResponse({ text: script }));

      await expect(
        fb.trySnapSaveFacebook('https://www.facebook.com/share/1JCsRjYSCW/')
      ).rejects.toThrow(/privat/i);
    });

    it('extracts valid CDN download link from unpacked SnapSave HTML', async () => {
      const innerHtml = `<a href="https://d.rapidcdn.app/v2?token=abc&amp;dl=1" class="button is-success">Download</a>`;
      const script = `eval(${JSON.stringify(`document.getElementById("download-section").innerHTML = ${JSON.stringify(innerHtml)};`)})`;
      global.fetch.mockResolvedValueOnce(mockResponse({ text: script }));

      const items = await fb.trySnapSaveFacebook('https://www.facebook.com/reel/1703156284931566/');
      expect(items).toEqual([
        {
          url: 'https://d.rapidcdn.app/v2?token=abc&dl=1',
          type: 'video',
          ext: 'mp4',
          referer: 'https://snapsave.app/'
        }
      ]);
    });
  });

  describe('downloadFacebook fallback orchestration', () => {
    it('resolves /share/ album post, falls back from fbdownloader.to to FB-Photo-SSR, and downloads photos', async () => {
      const downloadSpy = jest
        .spyOn(base, 'downloadMediaItems')
        .mockResolvedValue({
          items: [{ filePath: '/tmp/fb_1.jpg', type: 'image', ext: 'jpg' }],
          filePath: '/tmp/fb_1.jpg',
          type: 'image',
          ext: 'jpg'
        });
      jest.spyOn(base, 'cleanupPartialDownloads').mockImplementation(() => {});

      // 1. resolveFacebookUrl HEAD redirect
      global.fetch.mockResolvedValueOnce(
        mockResponse({
          status: 302,
          ok: false,
          headers: {
            location: 'https://www.facebook.com/100044187561607/posts/1746763420139893/?rdid=abc'
          }
        })
      );
      // 2. fbdownloader.to returns private/no-video error
      global.fetch.mockResolvedValueOnce(
        mockResponse({ json: { status: 'ok', mess: 'Error: Video is private!' } })
      );
      // 3. FB-Photo-SSR returns album photo
      global.fetch.mockResolvedValueOnce(
        mockResponse({
          url: 'https://www.facebook.com/100044187561607/posts/1746763420139893/',
          text: '{"viewer_image":{"height":4096,"width":3072,"uri":"https:\\/\\/scontent-cgk2-2.xx.fbcdn.net\\/v\\/t51\\/pic1.jpg"}}'
        })
      );

      const res = await fb.downloadFacebook('https://www.facebook.com/share/1JCsRjYSCW/');
      expect(res.type).toBe('image');
      expect(downloadSpy).toHaveBeenCalledTimes(1);
      expect(downloadSpy.mock.calls[0][0]).toEqual([
        {
          url: 'https://scontent-cgk2-2.xx.fbcdn.net/v/t51/pic1.jpg',
          type: 'image',
          ext: 'jpg',
          referer: 'https://www.facebook.com/'
        }
      ]);
      // Ensure getmyfb.com was NEVER contacted
      const calledUrls = global.fetch.mock.calls.map(c => c[0]);
      expect(calledUrls.some(u => String(u).includes('getmyfb.com'))).toBe(false);
    });

    it('throws descriptive error when all engines fail and never calls getmyfb.com', async () => {
      jest.spyOn(base, 'cleanupPartialDownloads').mockImplementation(() => {});
      jest.spyOn(base, 'tryYtDlp').mockRejectedValue(new Error('yt-dlp failed'));

      // 1. resolveFacebookUrl (no redirect)
      global.fetch.mockResolvedValueOnce(mockResponse({ status: 404, ok: false }));
      // 2. fbdownloader.to fails
      global.fetch.mockResolvedValueOnce(
        mockResponse({ json: { status: 'ok', mess: 'Error: Video is private!' } })
      );
      // 3. FB-Photo-SSR fails
      global.fetch.mockResolvedValueOnce(
        mockResponse({ ok: false, status: 404, text: 'Not found' })
      );
      // 4. SnapSave fails
      global.fetch.mockResolvedValueOnce(
        mockResponse({ ok: false, status: 500, text: '<html>500</html>' })
      );

      await expect(
        fb.downloadFacebook('https://www.facebook.com/share/1NONEXISTENT999/')
      ).rejects.toThrow(/Gagal mengunduh media dari Facebook/i);

      const calledUrls = global.fetch.mock.calls.map(c => c[0]);
      expect(calledUrls.some(u => String(u).includes('getmyfb.com'))).toBe(false);
    });
  });
});
