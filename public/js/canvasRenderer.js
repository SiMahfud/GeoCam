/**
 * GeoCam Hi-Res Canvas Rendering Engine
 * Renders full-resolution photo + 4-layer geotag overlay card with Smart Scaling.
 */
(function (global) {
  function drawRoundedRect(ctx, x, y, width, height, radius) {
    const r = Math.max(0, Math.min(radius, width / 2, height / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
  }

  function wrapTextLines(ctx, text, maxWidth) {
    if (!text) return [];
    const words = String(text).trim().split(/\s+/);
    const lines = [];
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        // Handle single very long token
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function getCardinalDirection(deg) {
    const num = Number(deg);
    if (!Number.isFinite(num)) return '';
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const normalized = ((num % 360) + 360) % 360;
    return dirs[Math.round(normalized / 45) % 8];
  }

  function formatDisplayDateTime(datetimeStr, timeFormat = '12h', utcOffset = 'GMT +07:00') {
    let d;
    if (datetimeStr) {
      d = new Date(datetimeStr);
    }
    if (!d || Number.isNaN(d.getTime())) {
      d = new Date();
    }
    const pad = (n) => String(n).padStart(2, '0');
    const day = pad(d.getDate());
    const month = pad(d.getMonth() + 1);
    const year = String(d.getFullYear()).slice(-2);
    const hours24 = d.getHours();
    const mins = pad(d.getMinutes());

    let timeStr;
    if (timeFormat === '24h') {
      timeStr = `${pad(hours24)}:${mins}`;
    } else {
      const ampm = hours24 >= 12 ? 'PM' : 'AM';
      const hours12 = hours24 % 12 || 12;
      timeStr = `${pad(hours12)}:${mins} ${ampm}`;
    }

    const offsetPart = utcOffset ? ` ${utcOffset}` : '';
    return `${day}/${month}/${year} ${timeStr}${offsetPart}`;
  }

  function formatExportFilename(datetimeStr) {
    let d = datetimeStr ? new Date(datetimeStr) : new Date();
    if (Number.isNaN(d.getTime())) d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const y = d.getFullYear();
    const m = pad(d.getMonth() + 1);
    const day = pad(d.getDate());
    const h = pad(d.getHours());
    const min = pad(d.getMinutes());
    const s = pad(d.getSeconds());
    return `GEOTAG_${y}${m}${day}_${h}${min}${s}.jpg`;
  }

  /**
   * Draw crisp vector country flag (no emoji font dependency).
   */
  function drawCountryFlag(ctx, countryCode, x, y, w, h) {
    const code = String(countryCode || '').toUpperCase().trim();
    if (!code) return 0;

    ctx.save();
    drawRoundedRect(ctx, x, y, w, h, h * 0.18);
    ctx.clip();

    if (code === 'ID') {
      ctx.fillStyle = '#E11D48';
      ctx.fillRect(x, y, w, h / 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x, y + h / 2, w, h / 2);
    } else if (code === 'PL') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x, y, w, h / 2);
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(x, y + h / 2, w, h / 2);
    } else if (code === 'SG') {
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(x, y, w, h / 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x, y + h / 2, w, h / 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(x + w * 0.24, y + h * 0.25, h * 0.14, 0, Math.PI * 2);
      ctx.fill();
    } else if (code === 'JP') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, h * 0.28, 0, Math.PI * 2);
      ctx.fill();
    } else if (code === 'MY') {
      const stripes = 7;
      for (let i = 0; i < stripes; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? '#DC2626' : '#FFFFFF';
        ctx.fillRect(x, y + (i * h) / stripes, w, h / stripes + 0.5);
      }
      ctx.fillStyle = '#1D4ED8';
      ctx.fillRect(x, y, w * 0.48, h * 0.55);
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(x + w * 0.24, y + h * 0.27, h * 0.14, 0, Math.PI * 2);
      ctx.fill();
    } else if (code === 'TH') {
      const bands = ['#DC2626', '#FFFFFF', '#1E3A8A', '#1E3A8A', '#FFFFFF', '#DC2626'];
      bands.forEach((color, idx) => {
        ctx.fillStyle = color;
        ctx.fillRect(x, y + (idx * h) / 6, w, h / 6 + 0.5);
      });
    } else if (code === 'US') {
      for (let i = 0; i < 7; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? '#DC2626' : '#FFFFFF';
        ctx.fillRect(x, y + (i * h) / 7, w, h / 7 + 0.5);
      }
      ctx.fillStyle = '#1E3A8A';
      ctx.fillRect(x, y, w * 0.45, (h * 4) / 7);
    } else if (code === 'NL') {
      ctx.fillStyle = '#AE1C28';
      ctx.fillRect(x, y, w, h / 3);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x, y + h / 3, w, h / 3);
      ctx.fillStyle = '#21468B';
      ctx.fillRect(x, y + (2 * h) / 3, w, h / 3);
    } else if (code === 'DE') {
      ctx.fillStyle = '#111827';
      ctx.fillRect(x, y, w, h / 3);
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(x, y + h / 3, w, h / 3);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(x, y + (2 * h) / 3, w, h / 3);
    } else if (code === 'FR') {
      ctx.fillStyle = '#1D4ED8';
      ctx.fillRect(x, y, w / 3, h);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x + w / 3, y, w / 3, h);
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(x + (2 * w) / 3, y, w / 3, h);
    } else {
      ctx.fillStyle = '#2563EB';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `bold ${Math.round(h * 0.62)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(code.slice(0, 2), x + w / 2, y + h / 2 + 0.5);
    }

    ctx.restore();
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = Math.max(1, h * 0.06);
    drawRoundedRect(ctx, x, y, w, h, h * 0.18);
    ctx.stroke();
    ctx.restore();

    return w;
  }

  function drawMapPlaceholder(ctx, x, y, size, scale) {
    ctx.save();
    drawRoundedRect(ctx, x, y, size, size, 12 * scale);
    ctx.clip();

    // Subtle map-like dark slate background
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x, y, size, size);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = Math.max(1, 1.5 * scale);
    const step = size / 4;
    for (let i = 1; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x + step * i, y);
      ctx.lineTo(x + step * i, y + size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y + step * i);
      ctx.lineTo(x + size, y + step * i);
      ctx.stroke();
    }

    // Center red pin
    const cx = x + size / 2;
    const cy = y + size / 2;
    const pinR = 14 * scale;
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(cx, cy - pinR * 0.5, pinR, Math.PI, 0, false);
    ctx.lineTo(cx, cy + pinR * 1.15);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy - pinR * 0.5, pinR * 0.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawPinBadgeIcon(ctx, cx, cy, r) {
    ctx.save();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.25, r * 0.72, Math.PI, 0, false);
    ctx.lineTo(cx, cy + r * 0.95);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.25, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /**
   * Render full-resolution geotag photo on the provided HTMLCanvasElement.
   */
  function renderGeotagCanvas(canvas, photoImg, mapImg, state) {
    if (!canvas || !photoImg) return null;

    const photoWidth = photoImg.naturalWidth || photoImg.width;
    const photoHeight = photoImg.naturalHeight || photoImg.height;
    if (!photoWidth || !photoHeight) return null;

    canvas.width = photoWidth;
    canvas.height = photoHeight;
    const ctx = canvas.getContext('2d');

    // Layer 1: Original Photo (full resolution)
    ctx.clearRect(0, 0, photoWidth, photoHeight);
    ctx.drawImage(photoImg, 0, 0, photoWidth, photoHeight);

    // Smart Scaling: proportional to photoWidth / 1080 with landscape height safety guard
    const cardScaleMul = Math.max(0.6, Math.min(1.5, Number(state.cardScale) || 1.0));
    const baseScale = photoWidth / 1080;
    const safeLandscapeMax = (photoHeight * 0.38) / 290;
    const scale = Math.min(baseScale, safeLandscapeMax) * cardScaleMul;

    const outerMargin = 24 * scale;
    const cardPadding = 20 * scale;
    const cardRadius = 18 * scale;
    const showMinimap = state.showMinimap !== false;
    const mapSize = showMinimap ? 206 * scale : 0;
    const mapGap = showMinimap ? 20 * scale : 0;
    const cardWidth = photoWidth - outerMargin * 2;
    const textXOffset = outerMargin + cardPadding + mapSize + mapGap;
    const textMaxWidth = Math.max(120 * scale, outerMargin + cardWidth - cardPadding - textXOffset);

    // Fonts scaled proportionally
    const titleFontSize = Math.round(28 * scale);
    const bodyFontSize = Math.round(19 * scale);
    const metaFontSize = Math.round(17 * scale);
    const badgeFontSize = Math.round(15 * scale);
    const fontFamily = '"Inter", "Segoe UI", system-ui, -apple-system, sans-serif';

    // Measure text content first to compute dynamic card height
    const titleText = (state.title || 'Lokasi Belum Dipilih').trim();
    const addressParts = [];
    if (state.fullAddress) addressParts.push(state.fullAddress.trim());
    if (state.plusCode && (!state.fullAddress || !state.fullAddress.includes(state.plusCode))) {
      addressParts.push(state.plusCode.trim());
    }
    const addressText = addressParts.join(' · ');

    const latNum = Number(state.lat);
    const lngNum = Number(state.lng);
    const hasCoords = Number.isFinite(latNum) && Number.isFinite(lngNum);
    const coordsText = hasCoords
      ? `Lat ${latNum.toFixed(6)}°   Long ${lngNum.toFixed(6)}°`
      : 'Lat --°   Long --°';

    const dateTimeText = formatDisplayDateTime(
      state.datetime,
      state.timeFormat || '12h',
      state.utcOffset || 'GMT +07:00'
    );

    const sensorTokens = [];
    if (state.showElevation !== false && state.elevation !== '' && state.elevation !== null && state.elevation !== undefined) {
      sensorTokens.push(`▲ ${Math.round(Number(state.elevation))} m`);
    }
    if (state.showCompass !== false && state.compass !== '' && state.compass !== null && state.compass !== undefined) {
      const deg = Math.round(Number(state.compass));
      sensorTokens.push(`🧭 ${deg}° ${getCardinalDirection(deg)}`);
    }
    if (state.showWeather !== false) {
      const wTokens = [];
      if (state.temperature !== '' && state.temperature !== null && state.temperature !== undefined) {
        wTokens.push(`${state.temperature}°C`);
      }
      if (state.humidity !== '' && state.humidity !== null && state.humidity !== undefined) {
        wTokens.push(`${state.humidity}%`);
      }
      if (state.windSpeed !== '' && state.windSpeed !== null && state.windSpeed !== undefined) {
        wTokens.push(`${state.windSpeed} km/h`);
      }
      if (wTokens.length > 0) {
        sensorTokens.push(wTokens.join(' · '));
      }
    }
    const sensorLine = sensorTokens.join('   |   ');
    const noteText = state.showNote !== false && state.note && String(state.note).trim()
      ? `Note : ${String(state.note).trim()}`
      : '';

    // Reserve space on top right if badge is visible
    const showBadge = state.showBadge !== false && state.badgeText && String(state.badgeText).trim();
    const badgeLabel = showBadge ? String(state.badgeText).trim() : '';

    ctx.font = `700 ${titleFontSize}px ${fontFamily}`;
    const flagW = state.countryCode ? Math.round(titleFontSize * 1.15) : 0;
    const flagGap = flagW ? 10 * scale : 0;
    const badgeReserve = showBadge ? 140 * scale : 0;
    const titleLines = wrapTextLines(ctx, titleText, Math.max(100 * scale, textMaxWidth - flagW - flagGap - badgeReserve));

    ctx.font = `400 ${bodyFontSize}px ${fontFamily}`;
    const addressLines = wrapTextLines(ctx, addressText, textMaxWidth).slice(0, 3);

    const lineGap = 6 * scale;
    const titleLineHeight = titleFontSize * 1.24;
    const bodyLineHeight = bodyFontSize * 1.32;
    const metaLineHeight = metaFontSize * 1.35;

    let textBlockHeight = 0;
    textBlockHeight += Math.max(1, titleLines.length) * titleLineHeight + 6 * scale;
    if (addressLines.length > 0) {
      textBlockHeight += addressLines.length * bodyLineHeight + lineGap;
    }
    textBlockHeight += metaLineHeight + 4 * scale; // coords
    textBlockHeight += metaLineHeight + 4 * scale; // datetime
    if (sensorLine) {
      textBlockHeight += metaLineHeight + 4 * scale;
    }
    if (noteText) {
      ctx.font = `500 ${metaFontSize}px ${fontFamily}`;
      const noteLines = wrapTextLines(ctx, noteText, textMaxWidth).slice(0, 2);
      textBlockHeight += noteLines.length * metaLineHeight + 4 * scale;
    }

    const contentHeight = Math.max(mapSize, textBlockHeight);
    const cardHeight = contentHeight + cardPadding * 2;
    const cardX = outerMargin;
    const cardY = photoHeight - outerMargin - cardHeight;

    // Layer 2: Semi-transparent background card + top-right badge
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    drawRoundedRect(ctx, cardX, cardY, cardWidth, cardHeight, cardRadius);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = Math.max(1, 1.2 * scale);
    ctx.stroke();
    ctx.restore();

    if (showBadge) {
      ctx.save();
      ctx.font = `600 ${badgeFontSize}px ${fontFamily}`;
      const labelW = ctx.measureText(badgeLabel).width;
      const iconW = 16 * scale;
      const badgePadX = 12 * scale;
      const badgeH = 28 * scale;
      const badgeW = labelW + iconW + badgePadX * 2 + 6 * scale;
      const badgeX = cardX + cardWidth - badgeW - 14 * scale;
      const badgeY = cardY - badgeH * 0.45;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 8 * scale);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = Math.max(1, 1 * scale);
      ctx.stroke();

      drawPinBadgeIcon(ctx, badgeX + badgePadX + iconW * 0.35, badgeY + badgeH / 2, 7.5 * scale);

      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeLabel, badgeX + badgePadX + iconW + 4 * scale, badgeY + badgeH / 2 + 0.5 * scale);
      ctx.restore();
    }

    // Layer 3: Mini Map on the left side of the card
    if (showMinimap) {
      const mapX = cardX + cardPadding;
      const mapY = cardY + (cardHeight - mapSize) / 2;

      if (mapImg && (mapImg.naturalWidth || mapImg.width)) {
        ctx.save();
        drawRoundedRect(ctx, mapX, mapY, mapSize, mapSize, 12 * scale);
        ctx.clip();

        // Cover-crop square
        const mw = mapImg.naturalWidth || mapImg.width;
        const mh = mapImg.naturalHeight || mapImg.height;
        const side = Math.min(mw, mh);
        const sx = (mw - side) / 2;
        const sy = (mh - side) / 2;
        ctx.drawImage(mapImg, sx, sy, side, side, mapX, mapY, mapSize, mapSize);
        ctx.restore();

        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = Math.max(1, 1.5 * scale);
        drawRoundedRect(ctx, mapX, mapY, mapSize, mapSize, 12 * scale);
        ctx.stroke();
        ctx.restore();
      } else {
        drawMapPlaceholder(ctx, mapX, mapY, mapSize, scale);
      }
    }

    // Layer 4: Right-side typography
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    let cursorY = cardY + cardPadding;

    // Title + flag
    ctx.font = `700 ${titleFontSize}px ${fontFamily}`;
    ctx.fillStyle = '#ffffff';
    titleLines.forEach((line, idx) => {
      ctx.fillText(line, textXOffset, cursorY);
      if (idx === 0 && flagW > 0) {
        const lineW = ctx.measureText(line).width;
        const flagH = Math.round(titleFontSize * 0.78);
        drawCountryFlag(
          ctx,
          state.countryCode,
          textXOffset + lineW + flagGap,
          cursorY + (titleFontSize - flagH) * 0.35,
          flagW,
          flagH
        );
      }
      cursorY += titleLineHeight;
    });
    cursorY += 6 * scale;

    // Address + Plus Code
    if (addressLines.length > 0) {
      ctx.font = `400 ${bodyFontSize}px ${fontFamily}`;
      ctx.fillStyle = 'rgba(241, 245, 249, 0.94)';
      for (const line of addressLines) {
        ctx.fillText(line, textXOffset, cursorY);
        cursorY += bodyLineHeight;
      }
      cursorY += lineGap;
    }

    // Coordinates
    ctx.font = `500 ${metaFontSize}px ${fontFamily}`;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(coordsText, textXOffset, cursorY);
    cursorY += metaLineHeight + 4 * scale;

    // Date & time
    ctx.font = `500 ${metaFontSize}px ${fontFamily}`;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(dateTimeText, textXOffset, cursorY);
    cursorY += metaLineHeight + 4 * scale;

    // Elevation / Compass / Weather
    if (sensorLine) {
      ctx.font = `500 ${metaFontSize}px ${fontFamily}`;
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(sensorLine, textXOffset, cursorY);
      cursorY += metaLineHeight + 4 * scale;
    }

    // Note
    if (noteText) {
      ctx.font = `500 ${metaFontSize}px ${fontFamily}`;
      ctx.fillStyle = '#fde68a';
      const noteLines = wrapTextLines(ctx, noteText, textMaxWidth).slice(0, 2);
      for (const nLine of noteLines) {
        ctx.fillText(nLine, textXOffset, cursorY);
        cursorY += metaLineHeight;
      }
    }

    ctx.restore();

    return {
      width: photoWidth,
      height: photoHeight,
      scale,
      suggestedFilename: formatExportFilename(state.datetime),
    };
  }

  global.GeoCamRenderer = {
    renderGeotagCanvas,
    formatDisplayDateTime,
    formatExportFilename,
    getCardinalDirection,
  };
})(window);
