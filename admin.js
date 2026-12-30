(() => {
  const apiBaseUrl = window.API_BASE_URL.replace(/\/+$/, '');
  const loginPanel = document.getElementById('login-panel');
  const dashboard = document.getElementById('dashboard');
  const loginForm = document.getElementById('login-form');
  const loginMessage = document.getElementById('login-message');
  const errorBox = document.getElementById('admin-error');
  const successBox = document.getElementById('admin-success');
  const propertyList = document.getElementById('admin-property-list');
  const emptyState = document.getElementById('admin-empty');
  const propertyForm = document.getElementById('property-form');
  const tokenStorageKey = 'aqarTop.adminToken';
  let token = window.sessionStorage.getItem(tokenStorageKey);

  function showMessage(element, message) {
    element.textContent = message;
    element.hidden = !message;
  }

  function setAuthenticated(isAuthenticated) {
    loginPanel.hidden = isAuthenticated;
    dashboard.hidden = !isAuthenticated;
    if (!isAuthenticated) {
      propertyList.replaceChildren();
      emptyState.hidden = true;
    }
  }

  async function apiRequest(path, options = {}) {
    const headers = new Headers(options.headers || {});
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (options.body && !(options.body instanceof FormData)) {
      headers.set('Content-Type', 'application/json');
    }
    const response = await fetch(`${apiBaseUrl}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body instanceof FormData
        ? options.body
        : options.body === undefined
          ? undefined
          : JSON.stringify(options.body),
    });
    let result = {};
    try {
      result = await response.json();
    } catch {
      result = {};
    }
    if (response.status === 401) {
      token = null;
      window.sessionStorage.removeItem(tokenStorageKey);
      setAuthenticated(false);
      showMessage(loginMessage, result.error || 'انتهت الجلسة. سجّل الدخول مجدداً.');
    }
    if (!response.ok) throw new Error(result.error || 'حدث خطأ أثناء الاتصال بالخادم.');
    return result;
  }

  function createAdminCard(property) {
    const card = document.createElement('article');
    card.className = 'admin-property-card';
    const title = document.createElement('h3');
    title.textContent = property.title;
    const summary = document.createElement('p');
    summary.textContent = `${property.area} · ${property.listing_type} · ${new Intl.NumberFormat('ar-SY').format(property.price)} ${property.currency} · ${new Intl.NumberFormat('ar-SY').format(property.area_m2)} م²`;
    const identity = document.createElement('p');
    identity.className = 'secret-summary';
    const secret = property.property_secrets && property.property_secrets[0];
    identity.textContent = secret
      ? `بيانات المالك: ${secret.owner_name} · ${secret.owner_phone} · الموقع: ${secret.exact_location} · العمولة: ${secret.commission_percent}%`
      : 'لا توجد بيانات مالك مسجلة.';
    const controls = document.createElement('div');
    controls.className = 'admin-card-controls';
    const status = document.createElement('select');
    status.setAttribute('aria-label', `حالة العقار ${property.title}`);
    [['متاح', 'متاح'], ['محجوز', 'محجوز'], ['تم البيع', 'مباع']].forEach(([value, text]) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = text;
      status.append(option);
    });
    status.value = property.status;
    status.addEventListener('change', () => updateProperty(property.id, { status: status.value }, 'تم تحديث حالة العقار.'));

    const price = document.createElement('input');
    price.type = 'number';
    price.min = '1';
    price.step = '1';
    price.value = String(property.price);
    price.setAttribute('aria-label', `السعر الجديد للعقار ${property.title}`);
    const savePrice = document.createElement('button');
    savePrice.type = 'button';
    savePrice.className = 'button button-dark button-small';
    savePrice.textContent = 'حفظ السعر';
    savePrice.addEventListener('click', () => {
      const nextPrice = Number(price.value);
      if (!Number.isFinite(nextPrice) || nextPrice <= 0) {
        showMessage(errorBox, 'أدخل سعراً صحيحاً أكبر من صفر.');
        return;
      }
      updateProperty(property.id, { price: nextPrice }, 'تم تحديث السعر.');
    });

    const removeButton = document.createElement('button');
    removeButton.type = 'button';
    removeButton.className = 'button button-danger button-small';
    removeButton.textContent = 'حذف العقار';
    removeButton.addEventListener('click', () => deleteProperty(property));
    controls.append(status, price, savePrice, removeButton);
    card.append(title, summary, identity, controls);
    return card;
  }

  async function loadAdminProperties() {
    showMessage(errorBox, '');
    try {
      const result = await apiRequest('/api/admin/properties');
      propertyList.replaceChildren();
      emptyState.hidden = result.properties.length > 0;
      result.properties.forEach((property) => propertyList.append(createAdminCard(property)));
    } catch (error) {
      showMessage(errorBox, `تعذر تحميل العقارات: ${error.message}`);
    }
  }

  async function updateProperty(id, updates, message) {
    showMessage(errorBox, '');
    showMessage(successBox, '');
    try {
      await apiRequest(`/api/admin/properties/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: updates,
      });
      showMessage(successBox, message);
      await loadAdminProperties();
    } catch (error) {
      showMessage(errorBox, `تعذر تحديث العقار: ${error.message}`);
      await loadAdminProperties();
    }
  }

  async function deleteProperty(property) {
    if (!window.confirm(`هل تريد حذف العقار «${property.title}» نهائياً؟`)) return;
    showMessage(errorBox, '');
    showMessage(successBox, '');
    try {
      await apiRequest(`/api/admin/properties/${encodeURIComponent(property.id)}`, { method: 'DELETE' });
      showMessage(successBox, 'تم حذف العقار.');
      await loadAdminProperties();
    } catch (error) {
      showMessage(errorBox, error.message);
      await loadAdminProperties();
    }
  }

  function normalizeHttpsUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && url.hostname && !url.username && !url.password
        ? url.href
        : '';
    } catch {
      return '';
    }
  }

  function parseImageUrls(value) {
    const lines = value.split('\n').map((line) => line.trim()).filter(Boolean);
    if (lines.length > 100) return { urls: [], error: 'لا يمكن إضافة أكثر من 100 رابط صورة.' };
    const urls = lines.map(normalizeHttpsUrl);
    if (urls.some((url) => !url)) return { urls: [], error: 'أدخل رابط HTTPS صالحاً لكل صورة.' };
    return { urls, error: '' };
  }

  function updateImagePreview() {
    const preview = document.getElementById('image-preview');
    const lines = document.getElementById('image-urls').value
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    preview.replaceChildren();

    lines.slice(0, 100).forEach((line, index) => {
      const figure = document.createElement('figure');
      const caption = document.createElement('figcaption');
      const imageUrl = normalizeHttpsUrl(line);
      if (!imageUrl) {
        caption.textContent = `الرابط ${index + 1} غير صالح (استخدم HTTPS).`;
        figure.append(caption);
        preview.append(figure);
        return;
      }

      const image = document.createElement('img');
      image.src = imageUrl;
      image.alt = `معاينة الصورة ${index + 1}`;
      image.loading = 'lazy';
      image.addEventListener('error', () => {
        caption.textContent = `تعذر تحميل الصورة ${index + 1}.`;
      }, { once: true });
      caption.textContent = `الصورة ${index + 1}`;
      figure.append(image, caption);
      preview.append(figure);
    });

    if (lines.length > 100) {
      const notice = document.createElement('p');
      notice.textContent = 'الحد الأقصى 100 رابط صورة؛ احذف الروابط الزائدة قبل الحفظ.';
      preview.append(notice);
    }
  }

  async function addProperty(event) {
    event.preventDefault();
    if (!token) {
      showMessage(errorBox, 'انتهت جلسة المدير. سجّل الدخول مجدداً.');
      setAuthenticated(false);
      return;
    }
    showMessage(errorBox, '');
    showMessage(successBox, '');
    const formData = new FormData(propertyForm);

    try {
      const imageResult = parseImageUrls(String(formData.get('image_urls') || ''));
      if (imageResult.error) {
        showMessage(errorBox, imageResult.error);
        return;
      }
      const videoInput = String(formData.get('video_url') || '').trim();
      const videoUrl = videoInput ? normalizeHttpsUrl(videoInput) : null;
      if (videoInput && !videoUrl) {
        showMessage(errorBox, 'أدخل رابط فيديو صالحاً يبدأ بـ HTTPS.');
        return;
      }

      const property = {
        title: String(formData.get('title')).trim(),
        description: String(formData.get('description') || '').trim(),
        area: String(formData.get('area')),
        listing_type: String(formData.get('listing_type')),
        price: Number(formData.get('price')),
        currency: String(formData.get('currency')).trim(),
        area_m2: Number(formData.get('area_m2')),
        floor_number: formData.get('floor_number') === '' ? null : Number(formData.get('floor_number')),
        deed_type: String(formData.get('deed_type')),
        image_urls: imageResult.urls,
        video_url: videoUrl,
      };
      const secret = {
        owner_name: String(formData.get('owner_name')).trim(),
        owner_phone: String(formData.get('owner_phone')).trim(),
        exact_location: String(formData.get('exact_location')).trim(),
        commission_percent: Number(formData.get('commission_percent')),
      };
      await apiRequest('/api/admin/properties', {
        method: 'POST',
        body: { property, secret },
      });
      propertyForm.reset();
      updateImagePreview();
      showMessage(successBox, 'تمت إضافة العقار بنجاح.');
      await loadAdminProperties();
    } catch (error) {
      showMessage(errorBox, error.message);
    }
  }

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    showMessage(loginMessage, '');
    const formData = new FormData(loginForm);
    try {
      const result = await apiRequest('/api/admin/login', {
        method: 'POST',
        body: {
          email: String(formData.get('email')).trim(),
          password: String(formData.get('password')),
        },
      });
      token = result.token;
      window.sessionStorage.setItem(tokenStorageKey, token);
      setAuthenticated(true);
      showMessage(loginMessage, '');
      await loadAdminProperties();
    } catch (error) {
      showMessage(loginMessage, `تعذر تسجيل الدخول: ${error.message}`);
    }
  });

  document.getElementById('logout-button').addEventListener('click', () => {
    token = null;
    window.sessionStorage.removeItem(tokenStorageKey);
    setAuthenticated(false);
    showMessage(loginMessage, '');
  });
  document.getElementById('refresh-button').addEventListener('click', loadAdminProperties);
  document.getElementById('image-urls').addEventListener('input', updateImagePreview);
  propertyForm.addEventListener('submit', addProperty);

  if (token) {
    setAuthenticated(true);
    loadAdminProperties();
  } else {
    setAuthenticated(false);
  }
})();
