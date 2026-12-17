const WMO_CODES = {
  0: { label: 'Cerah', icon: 'sun' },
  1: { label: 'Cerah Berawan', icon: 'partly-cloudy' },
  2: { label: 'Berawan Sebagian', icon: 'partly-cloudy' },
  3: { label: 'Mendung', icon: 'cloud' },
  45: { label: 'Berkabut', icon: 'fog' },
  48: { label: 'Kabut Beku', icon: 'fog' },
  51: { label: 'Gerimis Ringan', icon: 'rain' },
  53: { label: 'Gerimis Sedang', icon: 'rain' },
  55: { label: 'Gerimis Lebat', icon: 'rain' },
  61: { label: 'Hujan Ringan', icon: 'rain' },
  63: { label: 'Hujan Sedang', icon: 'rain' },
  65: { label: 'Hujan Lebat', icon: 'rain' },
  80: { label: 'Hujan Lokal Ringan', icon: 'rain' },
  81: { label: 'Hujan Lokal Sedang', icon: 'rain' },
  82: { label: 'Hujan Lokal Deras', icon: 'rain' },
  95: { label: 'Badai Petir', icon: 'storm' },
  96: { label: 'Badai Petir & Hujan Es', icon: 'storm' },
  99: { label: 'Badai Petir Lebat', icon: 'storm' },
};

function describeWmoCode(code) {
  const numeric = Number(code);
  return WMO_CODES[numeric] || { label: 'Berawan', icon: 'cloud' };
}

/**
 * Parse input datetime string (e.g. "2026-03-02T07:31" or ISO) into { dateStr, hourPrefix }.
 */
function parseTargetDateTime(datetime) {
  if (!datetime) {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const hourStr = pad(now.getHours());
    return {
      dateStr,
      targetPrefix: `${dateStr}T${hourStr}:00`,
      dateObj: now,
    };
  }

  const raw = String(datetime).trim();
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2})/);
  if (match) {
    const dateStr = match[1];
    const hourStr = match[2];
    return {
      dateStr,
      targetPrefix: `${dateStr}T${hourStr}:00`,
      dateObj: new Date(`${dateStr}T${hourStr}:00:00`),
    };
  }

  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    const err = new Error('Format datetime tidak valid. Gunakan YYYY-MM-DDTHH:mm.');
    err.status = 400;
    throw err;
  }
  const pad = (n) => String(n).padStart(2, '0');
  const dateStr = `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`;
  return {
    dateStr,
    targetPrefix: `${dateStr}T${pad(parsed.getHours())}:00`,
    dateObj: parsed,
  };
}

/**
 * Find index in hourly.time array matching targetPrefix or closest hour.
 */
function findClosestHourIndex(times, targetPrefix) {
  if (!Array.isArray(times) || times.length === 0) return -1;
  const exactIdx = times.indexOf(targetPrefix);
  if (exactIdx !== -1) return exactIdx;

  const targetMs = new Date(targetPrefix).getTime();
  if (Number.isNaN(targetMs)) return 0;

  let bestIdx = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < times.length; i += 1) {
    const ms = new Date(times[i]).getTime();
    if (!Number.isNaN(ms)) {
      const diff = Math.abs(ms - targetMs);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    }
  }
  return bestIdx;
}

/**
 * Fetch live or historical hourly weather + elevation from Open-Meteo (no API key required).
 */
async function getWeather({ lat, lng, datetime }, options = {}) {
  const fetchFn = options.fetchImpl || fetch;
  const now = options.now ? new Date(options.now) : new Date();

  const numLat = Number(lat);
  const numLng = Number(lng);
  if (!Number.isFinite(numLat) || numLat < -90 || numLat > 90) {
    const err = new Error('Latitude tidak valid (-90 s.d. 90).');
    err.status = 400;
    throw err;
  }
  if (!Number.isFinite(numLng) || numLng < -180 || numLng > 180) {
    const err = new Error('Longitude tidak valid (-180 s.d. 180).');
    err.status = 400;
    throw err;
  }

  const { dateStr, targetPrefix, dateObj } = parseTargetDateTime(datetime);
  const diffDays = (now.getTime() - dateObj.getTime()) / (1000 * 60 * 60 * 24);
  const useArchive = diffDays > 5;

  const endpoint = useArchive
    ? 'https://archive-api.open-meteo.com/v1/archive'
    : 'https://api.open-meteo.com/v1/forecast';

  const url = new URL(endpoint);
  url.searchParams.set('latitude', numLat.toFixed(5));
  url.searchParams.set('longitude', numLng.toFixed(5));
  url.searchParams.set('hourly', 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code');
  url.searchParams.set('start_date', dateStr);
  url.searchParams.set('end_date', dateStr);
  url.searchParams.set('timezone', 'auto');

  const response = await fetchFn(url.toString());
  if (!response.ok) {
    const err = new Error(`Open-Meteo API HTTP ${response.status}`);
    err.status = 502;
    throw err;
  }

  const data = await response.json();
  if (data.error) {
    const err = new Error(`Open-Meteo error: ${data.reason || 'Permintaan gagal.'}`);
    err.status = 502;
    throw err;
  }

  const hourly = data.hourly || {};
  const idx = findClosestHourIndex(hourly.time, targetPrefix);

  const temperature = idx >= 0 && Array.isArray(hourly.temperature_2m) ? hourly.temperature_2m[idx] : null;
  const humidity = idx >= 0 && Array.isArray(hourly.relative_humidity_2m) ? hourly.relative_humidity_2m[idx] : null;
  const windSpeed = idx >= 0 && Array.isArray(hourly.wind_speed_10m) ? hourly.wind_speed_10m[idx] : null;
  const weatherCode = idx >= 0 && Array.isArray(hourly.weather_code) ? hourly.weather_code[idx] : null;
  const matchedTime = idx >= 0 && Array.isArray(hourly.time) ? hourly.time[idx] : targetPrefix;
  const weatherDesc = describeWmoCode(weatherCode);

  return {
    lat: Number(numLat.toFixed(5)),
    lng: Number(numLng.toFixed(5)),
    elevation: typeof data.elevation === 'number' ? Math.round(data.elevation) : null,
    temperature: typeof temperature === 'number' ? Math.round(temperature * 10) / 10 : null,
    humidity: typeof humidity === 'number' ? Math.round(humidity) : null,
    wind_speed: typeof windSpeed === 'number' ? Math.round(windSpeed * 10) / 10 : null,
    weather_code: weatherCode,
    weather_label: weatherDesc.label,
    weather_icon: weatherDesc.icon,
    matched_time: matchedTime,
    source: useArchive ? 'open-meteo-archive' : 'open-meteo-forecast',
    timezone: data.timezone || null,
    utc_offset_seconds: typeof data.utc_offset_seconds === 'number' ? data.utc_offset_seconds : null,
  };
}

module.exports = {
  getWeather,
  parseTargetDateTime,
  findClosestHourIndex,
  describeWmoCode,
};
