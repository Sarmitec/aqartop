(() => {
  const apiBaseUrl = window.API_BASE_URL.replace(/\/+$/, '');
  const officeWhatsApp = window.OFFICE_WHATSAPP;
  const list = document.getElementById('property-list');
  const filterForm = document.getElementById('filter-form');
  const errorBox = document.getElementById('properties-error');
  const emptyState = document.getElementById('empty-state');
  const count = document.getElementById('result-count');
  const modal = document.getElementById('property-modal');
  const modalMedia = document.getElementById('modal-media');
  const thumbnails = document.getElementById('modal-thumbnails');
  const galleryControls = document.getElementById('gallery-controls');
  const formatter = new Intl.NumberFormat('ar-SY');
  const propertyCacheStorageKey = 'aqarTop.properties.v2';
  let requestNumber = 0;
  let activeGallery = [];
  let activeGalleryIndex = 0;

  document.getElementById('current-year').textContent = String(new Date().getFullYear());
  document.getElementById('header-contact').href = officeUrl('مرحباً، أود التواصل مع مكتب عقار توب.');
  document.getElementById('office-contact').href = officeUrl('مرحباً، أود الاستفسار عن العقارات المتاحة في عقار توب.');

  function apiUrl(path) {
    return `${apiBaseUrl}${path}`;
  }

  function mediaUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && url.hostname && !url.username && !url.password
        ? url.href
        : '';
    } catch {
      return '';
    }
  }

  function youtubeEmbedUrl(value) {
    try {
      const url = new URL(value);
      let videoId = '';
      if (url.hostname === 'youtu.be') {
        videoId = url.pathname.split('/').filter(Boolean)[0] || '';
      } else if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'].includes(url.hostname)) {
        if (url.pathname === '/watch') videoId = url.searchParams.get('v') || '';
        else videoId = /^\/(?:embed|shorts)\/([^/]+)/.exec(url.pathname)?.[1] || '';
      }
      return /^[\w-]{11}$/.test(videoId)
        ? `https://www.youtube-nocookie.com/embed/${videoId}`
        : '';
    } catch {
      return '';
    }
  }

  function officeUrl(message) {
    return `https://wa.me/${officeWhatsApp}?text=${encodeURIComponent(message)}`;
  }

  function propertyWhatsAppUrl(property) {
    return officeUrl(`مرحباً، أود الاستفسار عن العقار «${property.title}» (رقم العقار: ${property.id}).`);
  }

  function svgIcon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.6');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    const shapes = {
      area: [['path', 'd', 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4'], ['path', 'd', 'M8 12h8']],
      deed: [['path', 'd', 'M6 3h9l4 4v14H6z'], ['path', 'd', 'M14 3v5h5M9 13h7M9 17h5']],
      floor: [['path', 'd', 'M3 10.5 12 5l9 5.5v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z'], ['path', 'd', 'M9 20v-6h6v6']],
    };
    if (name === 'photo') {
      const rect = document.createElementNS(svg.namespaceURI, 'rect');
      rect.setAttribute('x', '3'); rect.setAttribute('y', '4');
      rect.setAttribute('width', '18'); rect.setAttribute('height', '16');
      rect.setAttribute('rx', '2'); svg.append(rect);
      const circle = document.createElementNS(svg.namespaceURI, 'circle');
      circle.setAttribute('cx', '9'); circle.setAttribute('cy', '10'); circle.setAttribute('r', '1.5');
      const path = document.createElementNS(svg.namespaceURI, 'path');
      path.setAttribute('d', 'm21 15-5-5L5 20');
      svg.append(circle, path);
      return svg;
    }
    (shapes[name] || []).forEach(([tag, attribute, value]) => {
      const shape = document.createElementNS(svg.namespaceURI, tag);
      shape.setAttribute(attribute, value);
      svg.append(shape);
    });
    return svg;
  }

  function makeSpec(label, value, iconName) {
    const item = document.createElement('div');
    item.className = 'property-spec';
    const icon = document.createElement('span');
    icon.className = 'spec-icon';
    icon.append(svgIcon(iconName));
    const text = document.createElement('span');
    const title = document.createElement('small');
    title.textContent = label;
    const valueElement = document.createElement('strong');
    valueElement.textContent = value;
    text.append(title, valueElement);
    item.append(icon, text);
    return item;
  }

  function makeImagePlaceholder(message) {
    const placeholder = document.createElement('div');
    placeholder.className = 'image-placeholder';
    placeholder.textContent = message;
    return placeholder;
  }

  function buildCard(property) {
    const card = document.createElement('article');
    card.className = 'property-card';
    const imageWrap = document.createElement('div');
    imageWrap.className = 'property-image-wrap';
    const imageUrl = (property.image_urls || []).map(mediaUrl).find(Boolean);
    if (imageUrl) {
      const image = document.createElement('img');
      image.className = 'property-image';
      image.alt = `صورة العقار: ${property.title}`;
      image.loading = 'lazy';
      image.decoding = 'async';
      image.src = imageUrl;
      image.addEventListener('error', () => {
        image.replaceWith(makeImagePlaceholder('تعذر تحميل صورة هذا العقار.'));
      }, { once: true });
      imageWrap.append(image);
    } else {
      imageWrap.append(makeImagePlaceholder('لا توجد صورة لهذا العقار.'));
    }

    const badges = document.createElement('div');
    badges.className = 'property-badges';
    const listingBadge = document.createElement('span');
    listingBadge.className = `badge ${property.listing_type === 'إيجار' ? 'badge-rent' : 'badge-sale'}`;
    listingBadge.textContent = property.listing_type === 'إيجار' ? 'للإيجار' : 'للبيع';
    const areaBadge = document.createElement('span');
    areaBadge.className = 'badge badge-area';
    areaBadge.textContent = property.area;
    badges.append(listingBadge, areaBadge);
    imageWrap.append(badges);

    const body = document.createElement('div');
    body.className = 'property-card-body';
    const title = document.createElement('h3');
    title.textContent = property.title;
    const price = document.createElement('p');
    price.className = 'property-price';
    price.textContent = `${formatter.format(property.price)} ${property.currency || 'ل.س'}`;
    const specs = document.createElement('div');
    specs.className = 'property-specs';
    specs.append(
      makeSpec('المساحة', `${formatter.format(property.area_m2)} م²`, 'area'),
      makeSpec('الطابو', property.deed_type || 'غير محدد', 'deed')
    );
    if (property.floor_number !== null && property.floor_number !== undefined) {
      specs.append(makeSpec('الطابق', String(property.floor_number), 'floor'));
    }

    const actions = document.createElement('div');
    actions.className = 'property-actions';
    const details = document.createElement('button');
    details.type = 'button';
    details.className = 'button button-details';
    details.append(svgIcon('photo'), document.createTextNode('التفاصيل والصور'));
    details.addEventListener('click', () => openDetails(property));
    const whatsapp = document.createElement('a');
    whatsapp.className = 'button button-whatsapp';
    whatsapp.href = propertyWhatsAppUrl(property);
    whatsapp.target = '_blank';
    whatsapp.rel = 'noopener noreferrer';
    whatsapp.append(makeWhatsAppIcon(), document.createTextNode('تواصل واتساب'));
    actions.append(details, whatsapp);
    body.append(title, price, specs, actions);
    card.append(imageWrap, body);
    return card;
  }

  function makeWhatsAppIcon() {
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('aria-hidden', 'true');
    icon.setAttribute('fill', 'none');
    icon.setAttribute('stroke', 'currentColor');
    icon.setAttribute('stroke-width', '1.6');
    icon.setAttribute('stroke-linecap', 'round');
    icon.setAttribute('stroke-linejoin', 'round');
    const bubble = document.createElementNS(icon.namespaceURI, 'path');
    bubble.setAttribute('d', 'M20 11.6a8 8 0 0 1-11.8 7l-4.2 1.1 1.1-4.1A8 8 0 1 1 20 11.6Z');
    const handset = document.createElementNS(icon.namespaceURI, 'path');
    handset.setAttribute('d', 'M9 8.5c.3-.6.6-.6.9-.6h.4c.2 0 .4.1.5.4l.7 1.7c.1.2.1.4 0 .6l-.5.7c-.2.2-.2.4 0 .7.5.8 1.2 1.5 2 2 .3.2.5.2.7 0l.8-.9c.2-.2.4-.2.7-.1l1.6.8c.3.1.4.3.4.5 0 .6-.3 1.3-.8 1.7-.5.4-1.2.6-2 .4-1.1-.3-2.5-.9-4-2.3-1.3-1.2-2.2-2.7-2.5-3.8-.2-.7 0-1.4.4-1.8Z');
    icon.append(bubble, handset);
    return icon;
  }

  function openDetails(property) {
    const images = (property.image_urls || [])
      .map(mediaUrl)
      .filter(Boolean)
      .map((url) => ({ type: 'image', url }));
    const videoUrl = property.video_url ? mediaUrl(property.video_url) : '';
    activeGallery = images;
    if (videoUrl) activeGallery.push({ type: 'video', url: videoUrl });
    activeGalleryIndex = 0;

    document.getElementById('modal-area').textContent = `${property.area} · ${property.listing_type === 'إيجار' ? 'للإيجار' : 'للبيع'}`;
    document.getElementById('modal-title').textContent = property.title;
    document.getElementById('modal-price').textContent = `${formatter.format(property.price)} ${property.currency || 'ل.س'}`;
    document.getElementById('modal-description').textContent = property.description || 'تواصل مع المكتب لمعرفة مزيد من التفاصيل حول هذا العقار.';
    document.getElementById('modal-reference').textContent = `رقم العقار: ${property.id}`;
    document.getElementById('modal-whatsapp').href = propertyWhatsAppUrl(property);

    const specs = document.getElementById('modal-specs');
    specs.replaceChildren(
      makeSpec('المساحة', `${formatter.format(property.area_m2)} م²`, 'area'),
      makeSpec('نوع الطابو', property.deed_type || 'غير محدد', 'deed')
    );
    if (property.floor_number !== null && property.floor_number !== undefined) {
      specs.append(makeSpec('الطابق', String(property.floor_number), 'floor'));
    }
    renderGallery();
    if (!modal.open) modal.showModal();
  }

  function renderGallery() {
    modalMedia.replaceChildren();
    thumbnails.replaceChildren();
    const items = activeGallery;
    if (!items.length) {
      modalMedia.append(makeImagePlaceholder('لا توجد صور متاحة لهذا العقار.'));
      galleryControls.hidden = true;
      document.getElementById('gallery-count').textContent = '';
      return;
    }

    const current = items[activeGalleryIndex];
    if (current.type === 'video') {
      const embedUrl = youtubeEmbedUrl(current.url);
      if (embedUrl) {
        const frame = document.createElement('iframe');
        frame.src = embedUrl;
        frame.title = 'فيديو العقار على YouTube';
        frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
        frame.allowFullscreen = true;
        frame.referrerPolicy = 'strict-origin-when-cross-origin';
        modalMedia.append(frame);
      } else {
        const video = document.createElement('video');
        video.controls = true;
        video.preload = 'metadata';
        video.src = current.url;
        video.setAttribute('aria-label', 'فيديو العقار');
        modalMedia.append(video);
      }
    } else {
      const image = document.createElement('img');
      image.src = current.url;
      image.alt = 'صورة العقار';
      image.addEventListener('error', () => {
        image.replaceWith(makeImagePlaceholder('تعذر تحميل صورة هذا العقار.'));
      }, { once: true });
      modalMedia.append(image);
    }

    galleryControls.hidden = items.length < 2;
    document.getElementById('gallery-count').textContent = `${formatter.format(activeGalleryIndex + 1)} / ${formatter.format(items.length)}`;
    items.forEach((item, index) => {
      const thumbnail = document.createElement('button');
      thumbnail.type = 'button';
      thumbnail.className = `thumbnail-button${index === activeGalleryIndex ? ' is-active' : ''}`;
      thumbnail.setAttribute('aria-label', item.type === 'video' ? 'عرض فيديو العقار' : `عرض الصورة ${index + 1}`);
      if (item.type === 'video') {
        const label = document.createElement('span');
        label.className = 'video-thumbnail';
        label.textContent = '▶ فيديو';
        thumbnail.append(label);
      } else {
        const image = document.createElement('img');
        image.src = item.url;
        image.alt = '';
        image.loading = 'lazy';
        image.decoding = 'async';
        thumbnail.append(image);
      }
      thumbnail.addEventListener('click', () => {
        activeGalleryIndex = index;
        renderGallery();
      });
      thumbnails.append(thumbnail);
    });
  }

  function filterCacheKey(filters) {
    return JSON.stringify([filters.area, filters.listingType, filters.maxPrice, filters.deedType]);
  }

  function readCachedProperties(key) {
    try {
      const cached = JSON.parse(window.localStorage.getItem(propertyCacheStorageKey) || 'null');
      return cached && cached.key === key && Array.isArray(cached.properties)
        ? cached.properties
        : null;
    } catch (error) {
      console.warn('تعذرت قراءة العقارات المحفوظة محلياً.', error);
      return null;
    }
  }

  function cacheProperties(key, properties) {
    try {
      window.localStorage.setItem(propertyCacheStorageKey, JSON.stringify({ key, properties }));
    } catch (error) {
      console.warn('تعذر حفظ العقارات محلياً.', error);
    }
  }

  function renderProperties(properties, label) {
    count.textContent = `${formatter.format(properties.length)} ${label}`;
    emptyState.hidden = properties.length > 0;
    list.replaceChildren();
    if (!properties.length) return;

    const cards = document.createDocumentFragment();
    properties.forEach((property) => cards.append(buildCard(property)));
    list.append(cards);
  }

  async function loadProperties(event) {
    if (event) event.preventDefault();
    const thisRequest = ++requestNumber;
    errorBox.hidden = true;
    const formData = new FormData(filterForm);
    const filters = {
      area: formData.get('area'),
      listingType: formData.get('listing_type'),
      maxPrice: formData.get('max_price'),
      deedType: formData.get('deed_type'),
    };
    const cacheKey = filterCacheKey(filters);
    const cachedProperties = readCachedProperties(cacheKey);
    if (cachedProperties) renderProperties(cachedProperties, 'عقار متاح');

    const params = new URLSearchParams();
    if (filters.area) params.set('area', filters.area);
    if (filters.listingType) params.set('listing_type', filters.listingType);
    if (filters.maxPrice !== '') params.set('max_price', filters.maxPrice);
    if (filters.deedType) params.set('deed_type', filters.deedType);

    try {
      const response = await fetch(apiUrl(`/api/properties?${params.toString()}`));
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'تعذر تحميل العقارات.');
      if (thisRequest !== requestNumber) return;
      const properties = result.properties;
      cacheProperties(cacheKey, properties);
      renderProperties(properties, 'عقار متاح');
    } catch (error) {
      if (thisRequest !== requestNumber) return;
      count.textContent = '';
      errorBox.textContent = `تعذر تحميل العقارات: ${error.message}`;
      errorBox.hidden = false;
    }
  }

  filterForm.addEventListener('submit', loadProperties);
  filterForm.querySelectorAll('select').forEach((select) => select.addEventListener('change', loadProperties));
  filterForm.querySelector('input[name="max_price"]').addEventListener('change', loadProperties);
  document.getElementById('clear-filters').addEventListener('click', () => {
    filterForm.reset();
    loadProperties();
  });
  document.getElementById('modal-close').addEventListener('click', () => modal.close());
  modal.addEventListener('click', (event) => {
    if (event.target === modal) modal.close();
  });
  document.getElementById('gallery-prev').addEventListener('click', () => {
    activeGalleryIndex = (activeGalleryIndex - 1 + activeGallery.length) % activeGallery.length;
    renderGallery();
  });
  document.getElementById('gallery-next').addEventListener('click', () => {
    activeGalleryIndex = (activeGalleryIndex + 1) % activeGallery.length;
    renderGallery();
  });

  loadProperties();
})();
