/**
 * GeoCam EXIF Writer (piexifjs wrapper)
 * Injects GPS coordinates, altitude, direction, and custom DateTimeOriginal into exported JPEG data URLs.
 */
(function (global) {
  function toExifDateTime(datetimeStr) {
    let d = datetimeStr ? new Date(datetimeStr) : new Date();
    if (Number.isNaN(d.getTime())) d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}:${pad(d.getMonth() + 1)}:${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function decimalToDmsRational(degFloat) {
    const abs = Math.abs(degFloat);
    const deg = Math.floor(abs);
    const minFloat = (abs - deg) * 60;
    const min = Math.floor(minFloat);
    const sec = Math.round((minFloat - min) * 60 * 1000);
    return [
      [deg, 1],
      [min, 1],
      [sec, 1000],
    ];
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

      const safeNote = toAsciiSafe(meta.note);
      if (safeNote) {
        exifDict['0th'][piexif.ImageIFD.ImageDescription] = safeNote;
      }

      exifDict.Exif[piexif.ExifIFD.DateTimeOriginal] = exifDate;
      exifDict.Exif[piexif.ExifIFD.DateTimeDigitized] = exifDate;

      const lat = Number(meta.lat);
      const lng = Number(meta.lng);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        exifDict.GPS[piexif.GPSIFD.GPSLatitudeRef] = lat >= 0 ? 'N' : 'S';
        exifDict.GPS[piexif.GPSIFD.GPSLatitude] = decimalToDmsRational(lat);
        exifDict.GPS[piexif.GPSIFD.GPSLongitudeRef] = lng >= 0 ? 'E' : 'W';
        exifDict.GPS[piexif.GPSIFD.GPSLongitude] = decimalToDmsRational(lng);
      }

      const alt = Number(meta.altitude);
      if (meta.altitude !== '' && meta.altitude !== null && meta.altitude !== undefined && Number.isFinite(alt)) {
        exifDict.GPS[piexif.GPSIFD.GPSAltitudeRef] = alt < 0 ? 1 : 0;
        exifDict.GPS[piexif.GPSIFD.GPSAltitude] = [Math.round(Math.abs(alt) * 10), 10];
      }

      const compass = Number(meta.compass);
      if (meta.compass !== '' && meta.compass !== null && meta.compass !== undefined && Number.isFinite(compass)) {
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
