/**
 * GeoCam EXIF Writer (piexifjs wrapper)
 * Injects full standard EXIF + GPS metadata (coordinates, altitude, direction,
 * UTC GPS timestamp/datestamp, DateTimeOriginal, dimensions, and camera info)
 * into exported JPEG data URLs for Google Photos & gallery compatibility.
 */
(function (global) {
  function parseLocalDate(datetimeStr) {
    if (datetimeStr) {
      const m = String(datetimeStr).match(
        /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/
      );
      if (m) {
        return new Date(
          Number(m[1]),
          Number(m[2]) - 1,
          Number(m[3]),
          Number(m[4]),
          Number(m[5]),
          Number(m[6] || 0)
        );
      }
      const parsed = new Date(datetimeStr);
      if (!Number.isNaN(parsed.getTime())) return parsed;
    }
    return new Date();
  }

  function toExifDateTime(datetimeStr) {
    const d = parseLocalDate(datetimeStr);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}:${pad(d.getMonth() + 1)}:${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function parseUtcOffsetMinutes(utcOffsetStr) {
    if (!utcOffsetStr) return null;
    const m = String(utcOffsetStr).match(/([+-])\s*(\d{1,2})(?::?(\d{2}))?/);
    if (!m) return null;
    const sign = m[1] === '-' ? -1 : 1;
    const hours = Number(m[2]) || 0;
    const mins = Number(m[3]) || 0;
    return sign * (hours * 60 + mins);
  }

  function toGpsUtcStamp(datetimeStr, utcOffsetStr) {
    const localDate = parseLocalDate(datetimeStr);
    const offsetMinutes = parseUtcOffsetMinutes(utcOffsetStr);
    let utcDate;

    if (offsetMinutes !== null) {
      const asUtcMs = Date.UTC(
        localDate.getFullYear(),
        localDate.getMonth(),
        localDate.getDate(),
        localDate.getHours(),
        localDate.getMinutes(),
        localDate.getSeconds()
      );
      utcDate = new Date(asUtcMs - offsetMinutes * 60 * 1000);
    } else {
      utcDate = localDate;
    }

    const pad = (n) => String(n).padStart(2, '0');
    return {
      gpsTimeStamp: [
        [utcDate.getUTCHours(), 1],
        [utcDate.getUTCMinutes(), 1],
        [utcDate.getUTCSeconds(), 1],
      ],
      gpsDateStamp: `${utcDate.getUTCFullYear()}:${pad(utcDate.getUTCMonth() + 1)}:${pad(utcDate.getUTCDate())}`,
    };
  }

  function decimalToDmsRational(degFloat) {
    const abs = Math.abs(degFloat);
    let deg = Math.floor(abs);
    const minFloat = (abs - deg) * 60;
    let min = Math.floor(minFloat);
    let sec = Math.round((minFloat - min) * 60 * 1000);

    if (sec >= 60000) {
      sec = 0;
      min += 1;
    }
    if (min >= 60) {
      min = 0;
      deg += 1;
    }

    return [
      [deg, 1],
      [min, 1],
      [sec, 1000],
    ];
  }

  function toPositiveRational(val, scale = 1000) {
    const num = Number(val);
    if (!Number.isFinite(num) || num <= 0) return null;
    if (num < 1) {
      const inv = Math.round(1 / num);
      if (inv > 0 && Math.abs(1 / inv - num) < 0.0005) {
        return [1, inv];
      }
    }
    return [Math.max(1, Math.round(num * scale)), scale];
  }

  function toAsciiSafe(str) {
    return String(str || '').replace(/[^\x20-\x7E]/g, '').trim();
  }

  /**
   * Inject EXIF metadata into a JPEG Data URL.
   * Returns original jpegDataUrl if piexif is unavailable or insertion fails.
   */
  function injectExif(jpegDataUrl, meta = {}) {
    if (!global.piexif || !jpegDataUrl || !jpegDataUrl.startsWith('data:image/jpeg')) {
      return jpegDataUrl;
    }

    try {
      const piexif = global.piexif;
      const exifDict = { '0th': {}, Exif: {}, GPS: {} };
      const exifDate = toExifDateTime(meta.datetime);

      exifDict['0th'][piexif.ImageIFD.Software] = 'GeoCam';
      exifDict['0th'][piexif.ImageIFD.DateTime] = exifDate;
      exifDict['0th'][piexif.ImageIFD.Orientation] = 1;

      const safeMake = toAsciiSafe(meta.make);
      if (safeMake) {
        exifDict['0th'][piexif.ImageIFD.Make] = safeMake;
      }
      const safeModel = toAsciiSafe(meta.model);
      if (safeModel) {
        exifDict['0th'][piexif.ImageIFD.Model] = safeModel;
      }

      const safeNote = toAsciiSafe(meta.note);
      if (safeNote) {
        exifDict['0th'][piexif.ImageIFD.ImageDescription] = safeNote;
        exifDict.Exif[piexif.ExifIFD.UserComment] = `ASCII\x00\x00\x00${safeNote}`;
      }

      exifDict.Exif[piexif.ExifIFD.ExifVersion] = '0232';
      exifDict.Exif[piexif.ExifIFD.DateTimeOriginal] = exifDate;
      exifDict.Exif[piexif.ExifIFD.DateTimeDigitized] = exifDate;
      exifDict.Exif[piexif.ExifIFD.ComponentsConfiguration] = '\x01\x02\x03\x00';
      exifDict.Exif[piexif.ExifIFD.ColorSpace] = 1;

      const width = Number(meta.width);
      const height = Number(meta.height);
      if (Number.isFinite(width) && width > 0) {
        exifDict.Exif[piexif.ExifIFD.PixelXDimension] = Math.round(width);
      }
      if (Number.isFinite(height) && height > 0) {
        exifDict.Exif[piexif.ExifIFD.PixelYDimension] = Math.round(height);
      }

      const exp = toPositiveRational(meta.exposureTime, 1000000);
      if (exp) exifDict.Exif[piexif.ExifIFD.ExposureTime] = exp;

      const fNum = toPositiveRational(meta.fNumber, 10);
      if (fNum) exifDict.Exif[piexif.ExifIFD.FNumber] = fNum;

      const iso = Number(meta.iso);
      if (Number.isFinite(iso) && iso > 0) {
        exifDict.Exif[piexif.ExifIFD.ISOSpeedRatings] = Math.round(iso);
      }

      const focal = toPositiveRational(meta.focalLength, 100);
      if (focal) exifDict.Exif[piexif.ExifIFD.FocalLength] = focal;

      const focal35 = Number(meta.focalLengthIn35mm);
      if (Number.isFinite(focal35) && focal35 > 0) {
        exifDict.Exif[piexif.ExifIFD.FocalLengthIn35mmFilm] = Math.round(focal35);
      }

      const safeLens = toAsciiSafe(meta.lensModel);
      if (safeLens) {
        exifDict.Exif[piexif.ExifIFD.LensModel] = safeLens;
      }

      const lat = Number(meta.lat);
      const lng = Number(meta.lng);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        const { gpsTimeStamp, gpsDateStamp } = toGpsUtcStamp(meta.datetime, meta.utcOffset);
        exifDict.GPS[piexif.GPSIFD.GPSVersionID] = [2, 2, 0, 0];
        exifDict.GPS[piexif.GPSIFD.GPSLatitudeRef] = lat >= 0 ? 'N' : 'S';
        exifDict.GPS[piexif.GPSIFD.GPSLatitude] = decimalToDmsRational(lat);
        exifDict.GPS[piexif.GPSIFD.GPSLongitudeRef] = lng >= 0 ? 'E' : 'W';
        exifDict.GPS[piexif.GPSIFD.GPSLongitude] = decimalToDmsRational(lng);
        exifDict.GPS[piexif.GPSIFD.GPSTimeStamp] = gpsTimeStamp;
        exifDict.GPS[piexif.GPSIFD.GPSDateStamp] = gpsDateStamp;
        exifDict.GPS[piexif.GPSIFD.GPSMapDatum] = 'WGS-84';
      }

      const alt = Number(meta.altitude);
      if (meta.altitude !== '' && meta.altitude !== null && meta.altitude !== undefined && Number.isFinite(alt)) {
        if (!exifDict.GPS[piexif.GPSIFD.GPSVersionID]) {
          exifDict.GPS[piexif.GPSIFD.GPSVersionID] = [2, 2, 0, 0];
        }
        exifDict.GPS[piexif.GPSIFD.GPSAltitudeRef] = alt < 0 ? 1 : 0;
        exifDict.GPS[piexif.GPSIFD.GPSAltitude] = [Math.round(Math.abs(alt) * 10), 10];
      }

      const compass = Number(meta.compass);
      if (meta.compass !== '' && meta.compass !== null && meta.compass !== undefined && Number.isFinite(compass)) {
        if (!exifDict.GPS[piexif.GPSIFD.GPSVersionID]) {
          exifDict.GPS[piexif.GPSIFD.GPSVersionID] = [2, 2, 0, 0];
        }
        const normalized = ((compass % 360) + 360) % 360;
        exifDict.GPS[piexif.GPSIFD.GPSImgDirectionRef] = 'T';
        exifDict.GPS[piexif.GPSIFD.GPSImgDirection] = [Math.round(normalized * 10), 10];
      }

      const exifBytes = piexif.dump(exifDict);
      return piexif.insert(exifBytes, jpegDataUrl);
    } catch (err) {
      console.warn('EXIF injection warning:', err);
      return jpegDataUrl;
    }
  }

  function dataUrlToBlob(dataUrl) {
    const [header, base64] = dataUrl.split(',');
    const mimeMatch = header.match(/data:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const binary = atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  }

  global.GeoCamExifWriter = {
    injectExif,
    dataUrlToBlob,
    toExifDateTime,
    decimalToDmsRational,
  };
})(window);
