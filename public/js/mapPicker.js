/**
 * GeoCam Interactive Google Map Picker (Browser Key)
 * Supports draggable marker, map click, and Places Autocomplete search.
 */
(function (global) {
  let map = null;
  let marker = null;
  let autocomplete = null;
  let scriptPromise = null;
  let activeCallback = null;

  function isKeyValid(key) {
    return Boolean(key && typeof key === 'string' && key.trim() && !key.includes('your_browser_api_key'));
  }

  function loadGoogleMapsScript(browserKey) {
    if (global.google && global.google.maps) {
      return Promise.resolve();
    }
    if (scriptPromise) return scriptPromise;

    scriptPromise = new Promise((resolve, reject) => {
      const callbackName = '__geoCamInitMaps';
      global[callbackName] = () => {
        resolve();
        delete global[callbackName];
      };
      const script = document.createElement('script');
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(browserKey)}&libraries=places&callback=${callbackName}`;
      script.async = true;
      script.defer = true;
      script.onerror = () => reject(new Error('Gagal memuat Google Maps JavaScript API.'));
      document.head.appendChild(script);
    });

    return scriptPromise;
  }

  async function initMapPicker({
    container,
    searchInput,
    browserKey,
    lat = -8.250082,
    lng = 112.487974,
    zoom = 17,
    mapType = 'hybrid',
    onLocationChange,
  }) {
    activeCallback = onLocationChange;
    if (!container) return false;

    if (!isKeyValid(browserKey)) {
      container.innerHTML = `
        <div class="map-fallback-msg">
          <strong>Map Picker Interaktif belum aktif</strong><br/>
          Isi <code>GOOGLE_BROWSER_KEY</code> pada file <code>.env</code> untuk mengaktifkan Google Maps JS & Places Autocomplete.<br/>
          Input manual koordinat, tempel cepat, dan tombol GPS tetap berfungsi penuh.
        </div>`;
      return false;
    }

    try {
      await loadGoogleMapsScript(browserKey);
    } catch (err) {
      container.innerHTML = `<div class="map-fallback-msg">${err.message}</div>`;
      return false;
    }

    const center = { lat: Number(lat) || -8.250082, lng: Number(lng) || 112.487974 };
    const typeMap = {
      hybrid: google.maps.MapTypeId.HYBRID,
      satellite: google.maps.MapTypeId.SATELLITE,
      roadmap: google.maps.MapTypeId.ROADMAP,
    };

    map = new google.maps.Map(container, {
      center,
      zoom: Number(zoom) || 17,
      mapTypeId: typeMap[mapType] || google.maps.MapTypeId.HYBRID,
      streetViewControl: false,
      fullscreenControl: true,
    });

    marker = new google.maps.Marker({
      position: center,
      map,
      draggable: true,
      title: 'Geser pin untuk memilih lokasi',
    });

    marker.addListener('dragend', () => {
      const pos = marker.getPosition();
      if (pos && activeCallback) {
        activeCallback(pos.lat(), pos.lng());
      }
    });

    map.addListener('click', (e) => {
      if (!e.latLng) return;
      marker.setPosition(e.latLng);
      if (activeCallback) {
        activeCallback(e.latLng.lat(), e.latLng.lng());
      }
    });

    if (searchInput && google.maps.places) {
      autocomplete = new google.maps.places.Autocomplete(searchInput, {
        fields: ['geometry', 'name', 'formatted_address'],
      });
      autocomplete.addListener('place_changed', () => {
        const place = autocomplete.getPlace();
        if (!place.geometry || !place.geometry.location) return;
        const loc = place.geometry.location;
        map.panTo(loc);
        marker.setPosition(loc);
        if (activeCallback) {
          activeCallback(loc.lat(), loc.lng(), place);
        }
      });
    }

    return true;
  }

  function setMapPosition(lat, lng, zoom, mapType) {
    if (!map || !marker || !global.google || !global.google.maps) return;
    const numLat = Number(lat);
    const numLng = Number(lng);
    if (!Number.isFinite(numLat) || !Number.isFinite(numLng)) return;

    const pos = { lat: numLat, lng: numLng };
    marker.setPosition(pos);
    map.panTo(pos);

    if (zoom) {
      map.setZoom(Number(zoom));
    }
    if (mapType) {
      const typeMap = {
        hybrid: google.maps.MapTypeId.HYBRID,
        satellite: google.maps.MapTypeId.SATELLITE,
        roadmap: google.maps.MapTypeId.ROADMAP,
      };
      if (typeMap[mapType]) map.setMapTypeId(typeMap[mapType]);
    }
  }

  global.GeoCamMapPicker = {
    initMapPicker,
    setMapPosition,
  };
})(window);
