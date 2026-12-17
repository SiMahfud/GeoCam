const express = require('express');
const multer = require('multer');
const exifr = require('exifr');
const sharp = require('sharp');

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});

function formatLocalDateTimeInput(dateVal) {
  if (!dateVal) return null;
  const d = dateVal instanceof Date ? dateVal : new Date(dateVal);
  if (Number.isNaN(d.getTime())) return null;
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function isHeicFile(filename = '', mimetype = '', metaFormat = '') {
  const lowerName = String(filename).toLowerCase();
  const lowerMime = String(mimetype).toLowerCase();
  const lowerFmt = String(metaFormat).toLowerCase();
  return (
    lowerName.endsWith('.heic') ||
    lowerName.endsWith('.heif') ||
    lowerMime.includes('heic') ||
    lowerMime.includes('heif') ||
    lowerFmt === 'heif' ||
    lowerFmt === 'heic'
  );
}

router.post('/inspect', upload.single('photo'), async (req, res) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ error: 'File foto wajib diunggah.' });
    }

    const { buffer, originalname, mimetype } = req.file;
    let exifData = {};
    try {
      exifData = (await exifr.parse(buffer, { gps: true, tiff: true, exif: true })) || {};
    } catch {
      exifData = {};
    }

    let meta = {};
    try {
      meta = await sharp(buffer).metadata();
    } catch {
      meta = {};
    }

    const parsedExifOrient = Number(exifData.Orientation);
    const parsedMetaOrient = Number(meta.orientation);
    const orientation =
      Number.isFinite(parsedMetaOrient) && parsedMetaOrient >= 1 && parsedMetaOrient <= 8
        ? parsedMetaOrient
        : Number.isFinite(parsedExifOrient) && parsedExifOrient >= 1 && parsedExifOrient <= 8
          ? parsedExifOrient
          : 1;
    const isHeic = isHeicFile(originalname, mimetype, meta.format);
    const needsRotationFix = orientation > 1 && orientation <= 8;

    let width = meta.width || exifData.ExifImageWidth || null;
    let height = meta.height || exifData.ExifImageHeight || null;
    if (needsRotationFix && orientation >= 5 && orientation <= 8 && width && height) {
      [width, height] = [height, width];
    }

    let convertedDataUrl = null;
    let converted = false;

    if (isHeic || needsRotationFix) {
      try {
        const normalizedBuffer = await sharp(buffer)
          .rotate()
          .jpeg({ quality: 95, mozjpeg: false })
          .toBuffer();

        const normMeta = await sharp(normalizedBuffer).metadata();
        width = normMeta.width || width;
        height = normMeta.height || height;
        convertedDataUrl = `data:image/jpeg;base64,${normalizedBuffer.toString('base64')}`;
        converted = true;
      } catch (convErr) {
        if (isHeic) {
          return res.status(422).json({
            error: `Gagal mengonversi file HEIC: ${convErr.message}. Pastikan libheif/HEVC codec tersedia di sistem.`,
          });
        }
      }
    }

    const lat = typeof exifData.latitude === 'number' && Number.isFinite(exifData.latitude)
      ? Number(exifData.latitude.toFixed(6))
      : null;
    const lng = typeof exifData.longitude === 'number' && Number.isFinite(exifData.longitude)
      ? Number(exifData.longitude.toFixed(6))
      : null;

    const altitude = typeof exifData.GPSAltitude === 'number' && Number.isFinite(exifData.GPSAltitude)
      ? Math.round(exifData.GPSAltitude)
      : null;

    const compass = typeof exifData.GPSImgDirection === 'number' && Number.isFinite(exifData.GPSImgDirection)
      ? Math.round(exifData.GPSImgDirection)
      : null;

    const dateTimeOriginal = formatLocalDateTimeInput(
      exifData.DateTimeOriginal || exifData.CreateDate || exifData.ModifyDate
    );

    const exposureTime = typeof exifData.ExposureTime === 'number' && Number.isFinite(exifData.ExposureTime) && exifData.ExposureTime > 0
      ? exifData.ExposureTime
      : null;
    const fNumber = typeof exifData.FNumber === 'number' && Number.isFinite(exifData.FNumber) && exifData.FNumber > 0
      ? exifData.FNumber
      : null;
    const isoRaw = exifData.ISO ?? exifData.ISOSpeedRatings;
    const iso = typeof isoRaw === 'number' && Number.isFinite(isoRaw) && isoRaw > 0
      ? Math.round(isoRaw)
      : null;
    const focalLength = typeof exifData.FocalLength === 'number' && Number.isFinite(exifData.FocalLength) && exifData.FocalLength > 0
      ? Number(exifData.FocalLength.toFixed(2))
      : null;
    const focalLengthIn35mm = typeof exifData.FocalLengthIn35mmFormat === 'number' && Number.isFinite(exifData.FocalLengthIn35mmFormat) && exifData.FocalLengthIn35mmFormat > 0
      ? Math.round(exifData.FocalLengthIn35mmFormat)
      : null;

    return res.json({
      filename: originalname,
      format: meta.format || null,
      width,
      height,
      orientation,
      isHeic,
      converted,
      convertedDataUrl,
      exif: {
        lat,
        lng,
        altitude,
        compass,
        dateTimeOriginal,
        make: exifData.Make || null,
        model: exifData.Model || null,
        lensModel: exifData.LensModel || null,
        exposureTime,
        fNumber,
        iso,
        focalLength,
        focalLengthIn35mm,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Gagal membaca metadata foto.' });
  }
});

module.exports = router;
