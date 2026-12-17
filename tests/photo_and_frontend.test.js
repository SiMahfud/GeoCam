const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const vm = require('node:vm');

const sharp = require('sharp');
const exifr = require('exifr');
const piexif = require('piexifjs');

process.env.APP_PIN = '123456';
process.env.SESSION_SECRET = 'test_secret_photo';

const { createApp } = require('../server');
const { closeDatabase } = require('../src/db/database');

test('Fase 3 & 5: canvasRenderer Smart Scaling & exifWriter EXIF round-trip', async () => {
  // 1. Test canvasRenderer.js in VM with mock 2D canvas
  const rendererCode = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'canvasRenderer.js'), 'utf8');
  const windowMock = {};
  vm.runInNewContext(rendererCode, { window: windowMock, Math, Number, String, Date, Array });

  assert.ok(windowMock.GeoCamRenderer);
  assert.equal(windowMock.GeoCamRenderer.getCardinalDirection(180), 'S');
  assert.equal(windowMock.GeoCamRenderer.formatExportFilename('2026-03-02T07:31'), 'GEOTAG_20260302_073100.jpg');
  assert.equal(
    windowMock.GeoCamRenderer.formatDisplayDateTime('2026-03-02T07:31', '12h', 'GMT +07:00'),
    '02/03/26 07:31 AM GMT +07:00'
  );

  const mockCtx = {
    drawImage() {},
    clearRect() {},
    save() {},
    restore() {},
    beginPath() {},
    moveTo() {},
    arcTo() {},
    arc() {},
    lineTo() {},
    closePath() {},
    clip() {},
    fill() {},
    stroke() {},
    fillRect() {},
    fillText() {},
    measureText: (t) => ({ width: String(t).length * 10 }),
  };

  const mockCanvas = { width: 0, height: 0, getContext: () => mockCtx };
  const portrait12MP = windowMock.GeoCamRenderer.renderGeotagCanvas(
    mockCanvas,
    { naturalWidth: 3000, naturalHeight: 4000 },
    null,
    {
      lat: -8.250082,
      lng: 112.487974,
      title: 'Sumbermanjing Kulon, Jawa Timur, Indonesia',
      countryCode: 'ID',
      fullAddress: 'Jl. Raya Sumbermanjing Kulon, Malang',
      plusCode: 'QFXQ+X5',
      datetime: '2026-03-02T07:31',
      timeFormat: '12h',
      utcOffset: 'GMT +07:00',
      elevation: 240,
      compass: 180,
      temperature: 28,
      humidity: 78,
      windSpeed: 11,
      note: 'Rumah',
      badgeText: 'GeoCam',
    }
  );
  assert.equal(portrait12MP.width, 3000);
  assert.equal(portrait12MP.height, 4000);
  assert.ok(Math.abs(portrait12MP.scale - 3000 / 1080) < 0.001);

  // 2. Test exifWriter.js injecting EXIF into a real sharp-generated JPEG & verifying with exifr
  const exifWriterCode = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'exifWriter.js'), 'utf8');
  const exifWindow = { piexif, console };
  vm.runInNewContext(exifWriterCode, { window: exifWindow, Math, Number, String, Date, Uint8Array, Blob, atob, console });

  const rawJpegBuffer = await sharp({
    create: { width: 200, height: 300, channels: 3, background: { r: 20, g: 120, b: 200 } },
  })
    .jpeg({ quality: 90 })
    .toBuffer();

  const rawDataUrl = `data:image/jpeg;base64,${rawJpegBuffer.toString('base64')}`;
  const taggedDataUrl = exifWindow.GeoCamExifWriter.injectExif(rawDataUrl, {
    lat: -8.250082,
    lng: 112.487974,
    datetime: '2026-03-02T07:31',
    utcOffset: 'GMT +07:00',
    altitude: 240,
    compass: 180,
    note: 'Rumah',
    width: 200,
    height: 300,
    make: 'Samsung',
    model: 'SM-S918B',
    lensModel: 'Wide 23mm f/1.8',
    exposureTime: 0.01,
    fNumber: 1.8,
    iso: 200,
    focalLength: 23,
    focalLengthIn35mm: 24,
  });

  const taggedBase64 = taggedDataUrl.split(',')[1];
  const taggedBuffer = Buffer.from(taggedBase64, 'base64');
  const parsedBack = await exifr.parse(taggedBuffer, { gps: true, tiff: true, exif: true });

  assert.ok(Math.abs(parsedBack.latitude - -8.250082) < 0.0001);
  assert.ok(Math.abs(parsedBack.longitude - 112.487974) < 0.0001);
  assert.equal(parsedBack.GPSVersionID, '2.2.0.0');
  assert.equal(parsedBack.GPSMapDatum, 'WGS-84');
  assert.equal(parsedBack.GPSDateStamp, '2026:03:02');
  assert.equal(parsedBack.GPSTimeStamp, '0:31:0');
  assert.equal(parsedBack.GPSAltitude, 240);
  assert.equal(parsedBack.GPSImgDirection, 180);
  assert.equal(parsedBack.Software, 'GeoCam');
  assert.equal(parsedBack.Make, 'Samsung');
  assert.equal(parsedBack.Model, 'SM-S918B');
  assert.equal(parsedBack.FNumber, 1.8);
  assert.equal(parsedBack.ISO, 200);
  assert.equal(parsedBack.ExifImageWidth, 200);
  assert.equal(parsedBack.ExifImageHeight, 300);
});

test('Fase 4 & 5: POST /api/photo/inspect extracts EXIF and auto-rotates oriented JPEG', async (t) => {
  const app = createApp({ dbPath: ':memory:' });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  t.after(() => {
    server.close();
    closeDatabase();
  });

  // Login first
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin: '123456' }),
  });
  const cookie = loginRes.headers.get('set-cookie').split(';')[0];

  // Create a 120x80 JPEG with Orientation=6 (rotated 90deg CW) and GPS EXIF via piexif
  const baseBuf = await sharp({
    create: { width: 120, height: 80, channels: 3, background: { r: 220, g: 80, b: 40 } },
  })
    .jpeg()
    .toBuffer();

  const exifObj = {
    '0th': {
      [piexif.ImageIFD.Orientation]: 6,
    },
    Exif: {
      [piexif.ExifIFD.DateTimeOriginal]: '2026:03:02 07:31:00',
    },
    GPS: {
      [piexif.GPSIFD.GPSLatitudeRef]: 'S',
      [piexif.GPSIFD.GPSLatitude]: [[8, 1], [15, 1], [295, 1000]],
      [piexif.GPSIFD.GPSLongitudeRef]: 'E',
      [piexif.GPSIFD.GPSLongitude]: [[112, 1], [29, 1], [16706, 1000]],
    },
  };
  const withExifDataUrl = piexif.insert(piexif.dump(exifObj), `data:image/jpeg;base64,${baseBuf.toString('base64')}`);
  const uploadBuf = Buffer.from(withExifDataUrl.split(',')[1], 'base64');

  const form = new FormData();
  form.append('photo', new Blob([uploadBuf], { type: 'image/jpeg' }), 'test_rotated.jpg');

  const inspectRes = await fetch(`${baseUrl}/api/photo/inspect`, {
    method: 'POST',
    headers: { Cookie: cookie },
    body: form,
  });
  assert.equal(inspectRes.status, 200);
  const body = await inspectRes.json();

  assert.equal(body.orientation, 6);
  assert.equal(body.converted, true);
  assert.ok(body.convertedDataUrl.startsWith('data:image/jpeg;base64,'));
  assert.equal(body.width, 80);
  assert.equal(body.height, 120);
  assert.equal(body.exif.dateTimeOriginal, '2026-03-02T07:31');
  assert.ok(Math.abs(body.exif.lat - -8.250082) < 0.001);
  assert.ok(Math.abs(body.exif.lng - 112.487974) < 0.001);

  // Verify PWA manifest, service worker, and SVG/PNG icons are publicly served
  const manifestRes = await fetch(`${baseUrl}/manifest.webmanifest`);
  assert.equal(manifestRes.status, 200);
  const manifest = await manifestRes.json();
  assert.equal(manifest.short_name, 'GeoCam');
  assert.equal(manifest.display, 'standalone');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 4);

  for (const assetPath of [
    '/sw.js',
    '/icons/icon.svg',
    '/icons/icon-maskable.svg',
    '/icons/icon-192.png',
    '/icons/icon-512.png',
    '/icons/icon-maskable-512.png',
    '/icons/apple-touch-icon.png',
  ]) {
    const assetRes = await fetch(`${baseUrl}${assetPath}`);
    assert.equal(assetRes.status, 200, `${assetPath} should return 200`);
  }
});
