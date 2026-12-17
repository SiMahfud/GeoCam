(function () {
  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function currentLocalDatetime() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  const state = {
    authenticated: false,
    browserKey: '',
    photos: [], // [{ name, dataUrl, img, width, height, exif }]
    activePhotoIndex: -1,
    mapImg: null,
    mapImageKey: '',
    lat: -8.250082,
    lng: 112.487974,
    title: '',
    countryCode: 'ID',
    fullAddress: '',
    plusCode: '',
    mapType: 'hybrid',
    mapZoom: 17,
    datetime: currentLocalDatetime(),
    timeFormat: '12h',
    utcOffset: 'GMT +07:00',
    temperature: '',
    humidity: '',
    windSpeed: '',
    elevation: '',
    compass: '',
    note: '',
    badgeText: 'GeoCam',
    showMinimap: true,
    showWeather: true,
    showCompass: true,
    showElevation: true,
    showBadge: true,
    showNote: true,
    cardScale: 1.0,
    jpegQuality: 0.92,
    batchTimeMode: 'uniform',
    batchStepMinutes: 2,
    presets: [],
    history: [],
  };

  const el = {
    loginModal: document.getElementById('loginModal'),
    loginForm: document.getElementById('loginForm'),
    pinInput: document.getElementById('pinInput'),
    loginError: document.getElementById('loginError'),
    installAppBtn: document.getElementById('installAppBtn'),
    logoutBtn: document.getElementById('logoutBtn'),
    savePresetModal: document.getElementById('savePresetModal'),
    savePresetForm: document.getElementById('savePresetForm'),
    presetNameInput: document.getElementById('presetNameInput'),
    cancelPresetModalBtn: document.getElementById('cancelPresetModalBtn'),
    toast: document.getElementById('toast'),
    previewPanel: document.getElementById('previewPanel'),
    mobileCollapseBtn: document.getElementById('mobileCollapseBtn'),
    dropzone: document.getElementById('dropzone'),
    dropzoneEmpty: document.getElementById('dropzoneEmpty'),
    previewCanvas: document.getElementById('previewCanvas'),
    previewMeta: document.getElementById('previewMeta'),
    batchStatusPill: document.getElementById('batchStatusPill'),
    batchStrip: document.getElementById('batchStrip'),
    batchConfigCard: document.getElementById('batchConfigCard'),
    batchTimeModeSelect: document.getElementById('batchTimeModeSelect'),
    batchStepMinutesInput: document.getElementById('batchStepMinutesInput'),
    photoFileInput: document.getElementById('photoFileInput'),
    cameraFileInput: document.getElementById('cameraFileInput'),
    emptyPickBtn: document.getElementById('emptyPickBtn'),
    pickPhotoBtn: document.getElementById('pickPhotoBtn'),
    captureCameraBtn: document.getElementById('captureCameraBtn'),
    exifInspectBadge: document.getElementById('exifInspectBadge'),
    downloadBtn: document.getElementById('downloadBtn'),
    downloadBatchBtn: document.getElementById('downloadBatchBtn'),
    mobileDownloadBtn: document.getElementById('mobileDownloadBtn'),
    resetBtn: document.getElementById('resetBtn'),
    savePresetQuickBtn: document.getElementById('savePresetQuickBtn'),
    openSavePresetBtn: document.getElementById('openSavePresetBtn'),
    mobileSavePresetBtn: document.getElementById('mobileSavePresetBtn'),
    refreshPresetsBtn: document.getElementById('refreshPresetsBtn'),
    presetSelect: document.getElementById('presetSelect'),
    presetsList: document.getElementById('presetsList'),
    historyList: document.getElementById('historyList'),
    quickCoordsInput: document.getElementById('quickCoordsInput'),
    latInput: document.getElementById('latInput'),
    lngInput: document.getElementById('lngInput'),
    gpsBtn: document.getElementById('gpsBtn'),
    reverseGeocodeBtn: document.getElementById('reverseGeocodeBtn'),
    placeSearchInput: document.getElementById('placeSearchInput'),
    mapPickerContainer: document.getElementById('mapPickerContainer'),
    mapTypeSelect: document.getElementById('mapTypeSelect'),
    mapZoomInput: document.getElementById('mapZoomInput'),
    mapZoomVal: document.getElementById('mapZoomVal'),
    reloadStaticMapBtn: document.getElementById('reloadStaticMapBtn'),
    titleInput: document.getElementById('titleInput'),
    countryCodeInput: document.getElementById('countryCodeInput'),
    fullAddressInput: document.getElementById('fullAddressInput'),
    plusCodeInput: document.getElementById('plusCodeInput'),
    datetimeInput: document.getElementById('datetimeInput'),
    timeFormatSelect: document.getElementById('timeFormatSelect'),
    utcOffsetInput: document.getElementById('utcOffsetInput'),
    fetchWeatherBtn: document.getElementById('fetchWeatherBtn'),
    weatherSourceNote: document.getElementById('weatherSourceNote'),
    temperatureInput: document.getElementById('temperatureInput'),
    humidityInput: document.getElementById('humidityInput'),
    windSpeedInput: document.getElementById('windSpeedInput'),
    elevationInput: document.getElementById('elevationInput'),
    compassInput: document.getElementById('compassInput'),
    noteInput: document.getElementById('noteInput'),
    badgeTextInput: document.getElementById('badgeTextInput'),
    showMinimapToggle: document.getElementById('showMinimapToggle'),
    showWeatherToggle: document.getElementById('showWeatherToggle'),
    showCompassToggle: document.getElementById('showCompassToggle'),
    showElevationToggle: document.getElementById('showElevationToggle'),
    showBadgeToggle: document.getElementById('showBadgeToggle'),
    showNoteToggle: document.getElementById('showNoteToggle'),
    cardScaleInput: document.getElementById('cardScaleInput'),
    cardScaleVal: document.getElementById('cardScaleVal'),
    jpegQualityInput: document.getElementById('jpegQualityInput'),
    jpegQualityVal: document.getElementById('jpegQualityVal'),
    saveSettingsBtn: document.getElementById('saveSettingsBtn'),
  };

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.add('hidden'), 3200);
  }

  async function apiFetch(url, options = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      ...options,
    });
    if (res.status === 401 && !url.includes('/api/auth/login')) {
      showLoginModal();
      throw new Error('Sesi berakhir. Silakan login kembali.');
    }
    return res;
  }

  function showLoginModal() {
    el.loginModal.classList.remove('hidden');
    el.logoutBtn.classList.add('hidden');
    el.pinInput.focus();
  }

  function hideLoginModal() {
    el.loginModal.classList.add('hidden');
    el.logoutBtn.classList.remove('hidden');
    el.loginError.textContent = '';
  }

  function syncFormFromState() {
    el.latInput.value = Number.isFinite(Number(state.lat)) ? state.lat : '';
    el.lngInput.value = Number.isFinite(Number(state.lng)) ? state.lng : '';
    el.titleInput.value = state.title || '';
    el.countryCodeInput.value = state.countryCode || '';
    el.fullAddressInput.value = state.fullAddress || '';
    el.plusCodeInput.value = state.plusCode || '';
    el.mapTypeSelect.value = state.mapType || 'hybrid';
    el.mapZoomInput.value = state.mapZoom || 17;
    el.mapZoomVal.textContent = String(state.mapZoom || 17);
    el.datetimeInput.value = state.datetime || '';
    el.timeFormatSelect.value = state.timeFormat || '12h';
    el.utcOffsetInput.value = state.utcOffset || '';
    el.temperatureInput.value = state.temperature ?? '';
    el.humidityInput.value = state.humidity ?? '';
    el.windSpeedInput.value = state.windSpeed ?? '';
    el.elevationInput.value = state.elevation ?? '';
    el.compassInput.value = state.compass ?? '';
    el.noteInput.value = state.note || '';
    el.badgeTextInput.value = state.badgeText || 'GeoCam';
    el.showMinimapToggle.checked = state.showMinimap;
    el.showWeatherToggle.checked = state.showWeather;
    el.showCompassToggle.checked = state.showCompass;
    el.showElevationToggle.checked = state.showElevation;
    el.showBadgeToggle.checked = state.showBadge;
    el.showNoteToggle.checked = state.showNote;
    el.cardScaleInput.value = state.cardScale;
    el.cardScaleVal.textContent = `${Number(state.cardScale).toFixed(2)}x`;
    el.jpegQualityInput.value = state.jpegQuality;
    el.jpegQualityVal.textContent = Number(state.jpegQuality).toFixed(2);
    el.batchTimeModeSelect.value = state.batchTimeMode;
    el.batchStepMinutesInput.value = state.batchStepMinutes;
  }

  function getEffectiveDatetimeForIndex(idx) {
    if (state.photos.length <= 1 || state.batchTimeMode !== 'increment' || idx <= 0) {
      return state.datetime;
    }
    const base = new Date(state.datetime);
    if (Number.isNaN(base.getTime())) return state.datetime;
    const stepMs = (Number(state.batchStepMinutes) || 2) * 60 * 1000 * idx;
    const adjusted = new Date(base.getTime() + stepMs);
    return `${adjusted.getFullYear()}-${pad2(adjusted.getMonth() + 1)}-${pad2(adjusted.getDate())}T${pad2(adjusted.getHours())}:${pad2(adjusted.getMinutes())}`;
  }

  function renderPreview() {
    const active = state.photos[state.activePhotoIndex];
    const hasPhoto = Boolean(active && active.img);

    el.downloadBtn.disabled = !hasPhoto;
    el.mobileDownloadBtn.disabled = !hasPhoto;
    el.downloadBatchBtn.disabled = state.photos.length < 2;

    if (!hasPhoto) {
      el.dropzoneEmpty.classList.remove('hidden');
      el.previewCanvas.classList.add('hidden');
      el.previewMeta.textContent = 'Belum ada foto dipilih';
      return;
    }

    el.dropzoneEmpty.classList.add('hidden');
    el.previewCanvas.classList.remove('hidden');

    const effectiveDatetime = getEffectiveDatetimeForIndex(state.activePhotoIndex);
    const renderInfo = window.GeoCamRenderer.renderGeotagCanvas(
      el.previewCanvas,
      active.img,
      state.mapImg,
      {
        ...state,
        datetime: effectiveDatetime,
      }
    );

    if (renderInfo) {
      el.previewMeta.textContent = `${active.name} · ${renderInfo.width}×${renderInfo.height} px (Skala ${renderInfo.scale.toFixed(2)}x)`;
    }
  }

  let staticMapTimer = null;
  function loadStaticMap(forceRefresh = false) {
    if (!state.authenticated || !state.showMinimap) return;
    if (!Number.isFinite(Number(state.lat)) || !Number.isFinite(Number(state.lng))) return;

    const key = `${Number(state.lat).toFixed(5)}_${Number(state.lng).toFixed(5)}_${state.mapZoom}_${state.mapType}`;
    if (!forceRefresh && state.mapImageKey === key && state.mapImg) {
      return;
    }

    clearTimeout(staticMapTimer);
    staticMapTimer = setTimeout(() => {
      const img = new Image();
      img.onload = () => {
        state.mapImg = img;
        state.mapImageKey = key;
        renderPreview();
      };
      img.onerror = () => {
        state.mapImg = null;
        state.mapImageKey = '';
        renderPreview();
      };
      const refreshQuery = forceRefresh ? '&refresh=1' : '';
      img.src = `/api/location/static-map?lat=${encodeURIComponent(state.lat)}&lng=${encodeURIComponent(state.lng)}&zoom=${encodeURIComponent(state.mapZoom)}&type=${encodeURIComponent(state.mapType)}${refreshQuery}`;
    }, 220);
  }

  async function fetchReverseGeocode(silent = false) {
    if (!Number.isFinite(Number(state.lat)) || !Number.isFinite(Number(state.lng))) return;
    try {
      const res = await apiFetch(`/api/location/reverse?lat=${encodeURIComponent(state.lat)}&lng=${encodeURIComponent(state.lng)}`);
      const data = await res.json();
      if (!res.ok) {
        if (!silent) showToast(data.error || 'Gagal mengambil alamat.');
        return;
      }
      if (data.title) state.title = data.title;
      if (data.full_address) state.fullAddress = data.full_address;
      if (data.plus_code) state.plusCode = data.plus_code;
      if (data.country_code) state.countryCode = data.country_code;
      if (data.utc_offset) state.utcOffset = data.utc_offset;
      syncFormFromState();
      renderPreview();
      if (!silent) showToast(data.cached ? 'Alamat dimuat dari cache lokal.' : 'Alamat diperbarui dari Google Geocoding.');
    } catch (err) {
      if (!silent) showToast(err.message);
    }
  }

  async function fetchWeather(silent = false) {
    if (!Number.isFinite(Number(state.lat)) || !Number.isFinite(Number(state.lng))) return;
    try {
      const dt = state.datetime || currentLocalDatetime();
      const res = await apiFetch(`/api/weather?lat=${encodeURIComponent(state.lat)}&lng=${encodeURIComponent(state.lng)}&datetime=${encodeURIComponent(dt)}`);
      const data = await res.json();
      if (!res.ok) {
        if (!silent) showToast(data.error || 'Gagal mengambil data cuaca.');
        return;
      }
      if (data.temperature !== null && data.temperature !== undefined) state.temperature = data.temperature;
      if (data.humidity !== null && data.humidity !== undefined) state.humidity = data.humidity;
      if (data.wind_speed !== null && data.wind_speed !== undefined) state.windSpeed = data.wind_speed;
      if (data.elevation !== null && data.elevation !== undefined && !state.elevation) state.elevation = data.elevation;
      el.weatherSourceNote.textContent = `Sumber: ${data.source} (${data.weather_label || '-'}, jam ${data.matched_time})`;
      syncFormFromState();
      renderPreview();
      if (!silent) showToast(`Cuaca diperbarui (${data.temperature}°C, ${data.humidity}%).`);
    } catch (err) {
      if (!silent) showToast(err.message);
    }
  }

  function updateCoordinates(lat, lng, options = {}) {
    const numLat = Number(lat);
    const numLng = Number(lng);
    if (!Number.isFinite(numLat) || !Number.isFinite(numLng)) return;

    state.lat = Number(numLat.toFixed(6));
    state.lng = Number(numLng.toFixed(6));
    syncFormFromState();
    window.GeoCamMapPicker.setMapPosition(state.lat, state.lng, state.mapZoom, state.mapType);
    loadStaticMap();
    renderPreview();

    if (options.fetchDetails) {
      fetchReverseGeocode(true);
      fetchWeather(true);
    }
  }

  function loadImageElement(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Gagal memuat gambar di browser.'));
      img.src = src;
    });
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Gagal membaca file.'));
      reader.readAsDataURL(file);
    });
  }

  function renderBatchStrip() {
    if (state.photos.length <= 1) {
      el.batchStrip.classList.add('hidden');
      el.batchStatusPill.classList.add('hidden');
      el.downloadBatchBtn.classList.add('hidden');
      el.batchConfigCard.classList.add('hidden');
      el.batchStrip.innerHTML = '';
      return;
    }

    el.batchStrip.classList.remove('hidden');
    el.batchStatusPill.classList.remove('hidden');
    el.downloadBatchBtn.classList.remove('hidden');
    el.batchConfigCard.classList.remove('hidden');
    el.batchStatusPill.textContent = `Batch: ${state.photos.length} foto`;

    el.batchStrip.innerHTML = '';
    state.photos.forEach((p, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `batch-item${idx === state.activePhotoIndex ? ' active' : ''}`;
      btn.innerHTML = `<img src="${p.dataUrl}" alt="" /><span>#${idx + 1} ${p.name.slice(0, 14)}</span>`;
      btn.addEventListener('click', () => {
        state.activePhotoIndex = idx;
        renderBatchStrip();
        renderPreview();
      });
      el.batchStrip.appendChild(btn);
    });
  }

  async function handleFilesSelected(fileList) {
    const files = Array.from(fileList || []).filter((f) =>
      f.type.startsWith('image/') || /\.(heic|heif|jpg|jpeg|png|webp)$/i.test(f.name)
    );
    if (files.length === 0) {
      showToast('Pilih file gambar yang valid (JPG, PNG, WebP, atau HEIC).');
      return;
    }

    showToast(`Memproses ${files.length} foto...`);
    const loadedPhotos = [];

    for (const file of files) {
      try {
        const formData = new FormData();
        formData.append('photo', file);
        const res = await apiFetch('/api/photo/inspect', {
          method: 'POST',
          body: formData,
        });
        const inspect = await res.json();
        if (!res.ok) {
          showToast(inspect.error || `Gagal memproses ${file.name}`);
          continue;
        }

        const dataUrl = inspect.convertedDataUrl || (await readFileAsDataUrl(file));
        const img = await loadImageElement(dataUrl);
        loadedPhotos.push({
          name: file.name,
          dataUrl,
          img,
          width: img.naturalWidth,
          height: img.naturalHeight,
          exif: inspect.exif || {},
          converted: inspect.converted,
        });
      } catch (err) {
        showToast(`${file.name}: ${err.message}`);
      }
    }

    if (loadedPhotos.length === 0) return;

    state.photos = loadedPhotos;
    state.activePhotoIndex = 0;

    const firstExif = loadedPhotos[0].exif || {};
    const exifParts = [];
    if (firstExif.dateTimeOriginal) {
      state.datetime = firstExif.dateTimeOriginal;
      exifParts.push(`Waktu: ${firstExif.dateTimeOriginal.replace('T', ' ')}`);
    }
    if (typeof firstExif.altitude === 'number') {
      state.elevation = firstExif.altitude;
      exifParts.push(`Elevasi: ${firstExif.altitude}m`);
    }
    if (typeof firstExif.compass === 'number') {
      state.compass = firstExif.compass;
      exifParts.push(`Kompas: ${firstExif.compass}°`);
    }
    if (typeof firstExif.lat === 'number' && typeof firstExif.lng === 'number') {
      exifParts.push(`GPS: ${firstExif.lat}, ${firstExif.lng}`);
      updateCoordinates(firstExif.lat, firstExif.lng, { fetchDetails: true });
    } else {
      syncFormFromState();
      loadStaticMap();
    }

    el.exifInspectBadge.textContent = exifParts.length > 0
      ? `EXIF terdeteksi: ${exifParts.join(' · ')}`
      : 'Tidak ada GPS/EXIF di foto; menggunakan koordinat & waktu di form.';

    renderBatchStrip();
    renderPreview();
  }

  async function loadSettings() {
    try {
      const res = await apiFetch('/api/settings');
      if (!res.ok) return;
      const { settings } = await res.json();
      if (!settings) return;
      if (settings.badge_text) state.badgeText = settings.badge_text;
      if (settings.time_format) state.timeFormat = settings.time_format;
      if (settings.jpeg_quality) state.jpegQuality = Number(settings.jpeg_quality) || 0.92;
      if (settings.default_map_type) state.mapType = settings.default_map_type;
      if (settings.default_map_zoom) state.mapZoom = Number(settings.default_map_zoom) || 17;
      if (settings.card_scale) state.cardScale = Number(settings.card_scale) || 1.0;
      state.showMinimap = settings.show_minimap !== 'false';
      state.showWeather = settings.show_weather !== 'false';
      state.showCompass = settings.show_compass !== 'false';
      state.showElevation = settings.show_elevation !== 'false';
      state.showBadge = settings.show_badge !== 'false';
      state.showNote = settings.show_note !== 'false';
      syncFormFromState();
    } catch {
      // ignore
    }
  }

  async function loadPresets() {
    try {
      const res = await apiFetch('/api/presets');
      if (!res.ok) return;
      const { presets } = await res.json();
      state.presets = presets || [];
      renderPresets();
    } catch {
      // ignore
    }
  }

  function applyPreset(preset) {
    if (!preset) return;
    state.lat = preset.lat;
    state.lng = preset.lng;
    if (preset.title_override) state.title = preset.title_override;
    if (preset.address_override) state.fullAddress = preset.address_override;
    if (preset.default_note !== null && preset.default_note !== undefined) state.note = preset.default_note;
    if (preset.map_zoom) state.mapZoom = preset.map_zoom;
    if (preset.map_type) state.mapType = preset.map_type;

    syncFormFromState();
    window.GeoCamMapPicker.setMapPosition(state.lat, state.lng, state.mapZoom, state.mapType);
    loadStaticMap();
    renderPreview();
    if (!preset.title_override && !preset.address_override) {
      fetchReverseGeocode(true);
    }
    showToast(`Preset "${preset.name}" diterapkan.`);
  }

  function renderPresets() {
    el.presetSelect.innerHTML = '<option value="">-- Pilih preset tersimpan --</option>';
    el.presetsList.innerHTML = '';

    if (state.presets.length === 0) {
      el.presetsList.innerHTML = '<div class="preview-meta">Belum ada preset lokasi tersimpan.</div>';
      return;
    }

    state.presets.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = String(p.id);
      opt.textContent = `${p.name} (${Number(p.lat).toFixed(4)}, ${Number(p.lng).toFixed(4)})`;
      el.presetSelect.appendChild(opt);

      const row = document.createElement('div');
      row.className = 'list-row';
      row.innerHTML = `
        <div class="list-row-info">
          <div class="list-row-title">${escapeHtml(p.name)}</div>
          <div class="list-row-sub">${Number(p.lat).toFixed(5)}, ${Number(p.lng).toFixed(5)} · ${escapeHtml(p.default_note || p.title_override || p.map_type)}</div>
        </div>
        <button class="btn btn-sm btn-primary" data-apply="${p.id}" type="button">Pakai</button>
        <button class="btn btn-sm btn-danger" data-del="${p.id}" type="button">Hapus</button>
      `;
      row.querySelector('[data-apply]').addEventListener('click', () => applyPreset(p));
      row.querySelector('[data-del]').addEventListener('click', async () => {
        const res = await apiFetch(`/api/presets/${p.id}`, { method: 'DELETE' });
        if (res.ok) {
          showToast('Preset dihapus.');
          loadPresets();
        }
      });
      el.presetsList.appendChild(row);
    });
  }

  async function loadHistory() {
    try {
      const res = await apiFetch('/api/history?limit=10');
      if (!res.ok) return;
      const { history } = await res.json();
      state.history = history || [];
      el.historyList.innerHTML = '';
      if (state.history.length === 0) {
        el.historyList.innerHTML = '<div class="preview-meta">Belum ada riwayat render.</div>';
        return;
      }
      state.history.forEach((h) => {
        const row = document.createElement('div');
        row.className = 'list-row';
        row.innerHTML = `
          <div class="list-row-info">
            <div class="list-row-title">${escapeHtml(h.original_filename || 'Foto')} · ${escapeHtml(h.note || '-')}</div>
            <div class="list-row-sub">${escapeHtml(h.captured_at || '')} · ${h.lat ?? '-'}, ${h.lng ?? '-'}</div>
          </div>
          <button class="btn btn-sm" type="button">Muat</button>
        `;
        row.querySelector('button').addEventListener('click', () => {
          if (h.overlay_config) {
            Object.assign(state, h.overlay_config);
            syncFormFromState();
            window.GeoCamMapPicker.setMapPosition(state.lat, state.lng, state.mapZoom, state.mapType);
            loadStaticMap();
            renderPreview();
            showToast('Parameter riwayat dimuat.');
          }
        });
        el.historyList.appendChild(row);
      });
    } catch {
      // ignore
    }
  }

  async function exportPhotoAtIndex(idx) {
    const item = state.photos[idx];
    if (!item || !item.img) return;

    const exportCanvas = document.createElement('canvas');
    const effectiveDatetime = getEffectiveDatetimeForIndex(idx);
    const info = window.GeoCamRenderer.renderGeotagCanvas(exportCanvas, item.img, state.mapImg, {
      ...state,
      datetime: effectiveDatetime,
    });
    if (!info) return;

    const quality = Math.min(0.99, Math.max(0.5, Number(state.jpegQuality) || 0.92));
    const rawJpeg = exportCanvas.toDataURL('image/jpeg', quality);
    const srcExif = item.exif || {};
    const finalJpeg = window.GeoCamExifWriter.injectExif(rawJpeg, {
      lat: state.lat,
      lng: state.lng,
      datetime: effectiveDatetime,
      utcOffset: state.utcOffset,
      altitude: state.elevation,
      compass: state.compass,
      note: state.note,
      width: info.width,
      height: info.height,
      make: srcExif.make,
      model: srcExif.model,
      lensModel: srcExif.lensModel,
      exposureTime: srcExif.exposureTime,
      fNumber: srcExif.fNumber,
      iso: srcExif.iso,
      focalLength: srcExif.focalLength,
      focalLengthIn35mm: srcExif.focalLengthIn35mm,
    });

    const blob = window.GeoCamExifWriter.dataUrlToBlob(finalJpeg);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = info.suggestedFilename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);

    try {
      await apiFetch('/api/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          original_filename: item.name,
          lat: state.lat,
          lng: state.lng,
          captured_at: effectiveDatetime,
          note: state.note,
          overlay_config: {
            lat: state.lat,
            lng: state.lng,
            title: state.title,
            countryCode: state.countryCode,
            fullAddress: state.fullAddress,
            plusCode: state.plusCode,
            mapType: state.mapType,
            mapZoom: state.mapZoom,
            datetime: effectiveDatetime,
            timeFormat: state.timeFormat,
            utcOffset: state.utcOffset,
            temperature: state.temperature,
            humidity: state.humidity,
            windSpeed: state.windSpeed,
            elevation: state.elevation,
            compass: state.compass,
            note: state.note,
            badgeText: state.badgeText,
          },
        }),
      });
    } catch {
      // ignore history error during download
    }
  }

  async function initAuthenticatedApp() {
    hideLoginModal();
    await loadSettings();
    await Promise.all([loadPresets(), loadHistory()]);
    await window.GeoCamMapPicker.initMapPicker({
      container: el.mapPickerContainer,
      searchInput: el.placeSearchInput,
      browserKey: state.browserKey,
      lat: state.lat,
      lng: state.lng,
      zoom: state.mapZoom,
      mapType: state.mapType,
      onLocationChange: (lat, lng) => updateCoordinates(lat, lng, { fetchDetails: true }),
    });
    loadStaticMap();
  }

  function bindEvents() {
    // Tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach((c) => c.classList.add('hidden'));
        btn.classList.add('active');
        document.getElementById(`tab-${btn.dataset.tab}`).classList.remove('hidden');
      });
    });

    // Mobile Collapse Preview
    el.mobileCollapseBtn.addEventListener('click', () => {
      const collapsed = el.previewPanel.classList.toggle('collapsed');
      el.mobileCollapseBtn.textContent = collapsed ? 'Perbesar Preview' : 'Ciutkan Preview';
    });

    // Auth
    el.loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      el.loginError.textContent = '';
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ pin: el.pinInput.value }),
        });
        const data = await res.json();
        if (!res.ok) {
          el.loginError.textContent = data.error || 'PIN salah.';
          return;
        }
        state.authenticated = true;
        state.browserKey = data.browserKey || '';
        el.pinInput.value = '';
        await initAuthenticatedApp();
      } catch (err) {
        el.loginError.textContent = err.message;
      }
    });

    el.logoutBtn.addEventListener('click', async () => {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
      state.authenticated = false;
      showLoginModal();
    });

    // File Pickers & Drag/Drop
    el.emptyPickBtn.addEventListener('click', () => el.photoFileInput.click());
    el.pickPhotoBtn.addEventListener('click', () => el.photoFileInput.click());
    el.captureCameraBtn.addEventListener('click', () => el.cameraFileInput.click());

    el.photoFileInput.addEventListener('change', (e) => handleFilesSelected(e.target.files));
    el.cameraFileInput.addEventListener('change', (e) => handleFilesSelected(e.target.files));

    ['dragenter', 'dragover'].forEach((evt) => {
      el.dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        el.dropzone.classList.add('dragover');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      el.dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        el.dropzone.classList.remove('dragover');
      });
    });
    el.dropzone.addEventListener('drop', (e) => {
      if (e.dataTransfer?.files?.length) {
        handleFilesSelected(e.dataTransfer.files);
      }
    });

    // Quick-paste lat, lng
    el.quickCoordsInput.addEventListener('input', () => {
      const m = el.quickCoordsInput.value.match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
      if (m) {
        updateCoordinates(m[1], m[2], { fetchDetails: true });
      }
    });

    const onManualCoordChange = () => {
      const lat = Number(el.latInput.value);
      const lng = Number(el.lngInput.value);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        state.lat = lat;
        state.lng = lng;
        window.GeoCamMapPicker.setMapPosition(lat, lng, state.mapZoom, state.mapType);
        loadStaticMap();
        renderPreview();
      }
    };
    el.latInput.addEventListener('input', onManualCoordChange);
    el.lngInput.addEventListener('input', onManualCoordChange);

    el.gpsBtn.addEventListener('click', () => {
      if (!navigator.geolocation) {
        showToast('Browser tidak mendukung GPS Geolocation.');
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (typeof pos.coords.altitude === 'number') {
            state.elevation = Math.round(pos.coords.altitude);
          }
          if (typeof pos.coords.heading === 'number' && !Number.isNaN(pos.coords.heading)) {
            state.compass = Math.round(pos.coords.heading);
          }
          updateCoordinates(pos.coords.latitude, pos.coords.longitude, { fetchDetails: true });
          showToast('Koordinat GPS perangkat berhasil diambil.');
        },
        (err) => showToast(`Gagal mengambil GPS: ${err.message}`),
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });

    el.reverseGeocodeBtn.addEventListener('click', () => fetchReverseGeocode(false));
    el.fetchWeatherBtn.addEventListener('click', () => fetchWeather(false));
    el.reloadStaticMapBtn.addEventListener('click', () => loadStaticMap(true));

    el.mapTypeSelect.addEventListener('change', () => {
      state.mapType = el.mapTypeSelect.value;
      window.GeoCamMapPicker.setMapPosition(state.lat, state.lng, state.mapZoom, state.mapType);
      loadStaticMap();
    });

    el.mapZoomInput.addEventListener('input', () => {
      state.mapZoom = Number(el.mapZoomInput.value);
      el.mapZoomVal.textContent = String(state.mapZoom);
      window.GeoCamMapPicker.setMapPosition(state.lat, state.lng, state.mapZoom, state.mapType);
      loadStaticMap();
    });

    // Live text & sensor inputs
    const bindField = (node, key, transform = (v) => v) => {
      node.addEventListener('input', () => {
        state[key] = transform(node.value);
        renderPreview();
      });
    };

    bindField(el.titleInput, 'title');
    bindField(el.countryCodeInput, 'countryCode', (v) => v.toUpperCase());
    bindField(el.fullAddressInput, 'fullAddress');
    bindField(el.plusCodeInput, 'plusCode');
    bindField(el.datetimeInput, 'datetime');
    bindField(el.utcOffsetInput, 'utcOffset');
    bindField(el.temperatureInput, 'temperature');
    bindField(el.humidityInput, 'humidity');
    bindField(el.windSpeedInput, 'windSpeed');
    bindField(el.elevationInput, 'elevation');
    bindField(el.compassInput, 'compass');
    bindField(el.noteInput, 'note');
    bindField(el.badgeTextInput, 'badgeText');

    el.timeFormatSelect.addEventListener('change', () => {
      state.timeFormat = el.timeFormatSelect.value;
      renderPreview();
    });

    el.batchTimeModeSelect.addEventListener('change', () => {
      state.batchTimeMode = el.batchTimeModeSelect.value;
      renderPreview();
    });
    el.batchStepMinutesInput.addEventListener('input', () => {
      state.batchStepMinutes = Number(el.batchStepMinutesInput.value) || 2;
      renderPreview();
    });

    // Visibility toggles
    const bindToggle = (node, key, extraFn) => {
      node.addEventListener('change', () => {
        state[key] = node.checked;
        if (extraFn) extraFn();
        renderPreview();
      });
    };
    bindToggle(el.showMinimapToggle, 'showMinimap', () => loadStaticMap());
    bindToggle(el.showWeatherToggle, 'showWeather');
    bindToggle(el.showCompassToggle, 'showCompass');
    bindToggle(el.showElevationToggle, 'showElevation');
    bindToggle(el.showBadgeToggle, 'showBadge');
    bindToggle(el.showNoteToggle, 'showNote');

    el.cardScaleInput.addEventListener('input', () => {
      state.cardScale = Number(el.cardScaleInput.value);
      el.cardScaleVal.textContent = `${state.cardScale.toFixed(2)}x`;
      renderPreview();
    });

    el.jpegQualityInput.addEventListener('input', () => {
      state.jpegQuality = Number(el.jpegQualityInput.value);
      el.jpegQualityVal.textContent = state.jpegQuality.toFixed(2);
    });

    el.saveSettingsBtn.addEventListener('click', async () => {
      const res = await apiFetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          badge_text: state.badgeText,
          time_format: state.timeFormat,
          jpeg_quality: String(state.jpegQuality),
          default_map_type: state.mapType,
          default_map_zoom: String(state.mapZoom),
          card_scale: String(state.cardScale),
          show_minimap: String(state.showMinimap),
          show_weather: String(state.showWeather),
          show_compass: String(state.showCompass),
          show_elevation: String(state.showElevation),
          show_badge: String(state.showBadge),
          show_note: String(state.showNote),
        }),
      });
      if (res.ok) showToast('Pengaturan default disimpan ke SQLite.');
    });

    // Presets
    el.presetSelect.addEventListener('change', () => {
      const found = state.presets.find((p) => String(p.id) === el.presetSelect.value);
      if (found) applyPreset(found);
    });

    el.refreshPresetsBtn.addEventListener('click', loadPresets);

    const openSavePreset = () => {
      el.presetNameInput.value = state.note || '';
      el.savePresetModal.classList.remove('hidden');
      el.presetNameInput.focus();
    };
    el.savePresetQuickBtn.addEventListener('click', openSavePreset);
    el.openSavePresetBtn.addEventListener('click', openSavePreset);
    el.mobileSavePresetBtn.addEventListener('click', openSavePreset);
    el.cancelPresetModalBtn.addEventListener('click', () => el.savePresetModal.classList.add('hidden'));

    el.savePresetForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await apiFetch('/api/presets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: el.presetNameInput.value,
          lat: state.lat,
          lng: state.lng,
          title_override: state.title || null,
          address_override: state.fullAddress || null,
          default_note: state.note || null,
          map_zoom: state.mapZoom,
          map_type: state.mapType,
        }),
      });
      if (res.ok) {
        el.savePresetModal.classList.add('hidden');
        showToast('Preset berhasil disimpan.');
        loadPresets();
      } else {
        const d = await res.json();
        showToast(d.error || 'Gagal menyimpan preset.');
      }
    });

    // Downloads
    const doDownloadSingle = async () => {
      if (state.activePhotoIndex < 0) return;
      await exportPhotoAtIndex(state.activePhotoIndex);
      loadHistory();
      showToast('Foto JPG beresolusi penuh + EXIF diunduh.');
    };
    el.downloadBtn.addEventListener('click', doDownloadSingle);
    el.mobileDownloadBtn.addEventListener('click', doDownloadSingle);

    el.downloadBatchBtn.addEventListener('click', async () => {
      if (state.photos.length === 0) return;
      showToast(`Mengekspor ${state.photos.length} foto batch...`);
      for (let i = 0; i < state.photos.length; i += 1) {
        await exportPhotoAtIndex(i);
        await new Promise((r) => setTimeout(r, 250));
      }
      loadHistory();
      showToast(`Semua ${state.photos.length} foto batch berhasil diunduh!`);
    });

    el.resetBtn.addEventListener('click', () => {
      state.photos = [];
      state.activePhotoIndex = -1;
      el.photoFileInput.value = '';
      el.exifInspectBadge.textContent = 'EXIF asli foto akan otomatis diekstrak saat foto dipilih.';
      renderBatchStrip();
      renderPreview();
    });
  }

  function initPwaSupport() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
      });
    }

    let deferredPrompt = null;
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      if (el.installAppBtn) {
        el.installAppBtn.classList.remove('hidden');
      }
    });

    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      if (el.installAppBtn) {
        el.installAppBtn.classList.add('hidden');
      }
      showToast('GeoCam berhasil diinstal sebagai aplikasi.');
    });

    if (el.installAppBtn) {
      el.installAppBtn.addEventListener('click', async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        await deferredPrompt.userChoice;
        deferredPrompt = null;
        el.installAppBtn.classList.add('hidden');
      });
    }
  }

  async function bootstrap() {
    syncFormFromState();
    bindEvents();
    initPwaSupport();
    try {
      const res = await fetch('/api/auth/status', { credentials: 'same-origin' });
      const data = await res.json();
      if (data.authenticated) {
        state.authenticated = true;
        state.browserKey = data.browserKey || '';
        await initAuthenticatedApp();
      } else {
        showLoginModal();
      }
    } catch {
      showLoginModal();
    }
  }

  bootstrap();
})();
