(() => {
  'use strict';

  const INTEGRATIONS = {
    vkUrl: 'https://vk.ru/travla_klopov',
    telegramBotToken: '',
    telegramChatId: '',
    adminPin: '7474',
  };

  const STORAGE_KEY = 'ses74_config_v2';
  const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const DEFAULT_CONFIG = {
    phone: '+7 (351) 000-00-00',
    prices: {
      klop_base: 1500,
      tarakan_base: 1400,
      gryzun_base: 1800,
      plesen_base: 1600,
      blohi_base: 1400,
      kleschi_base: 1500,
    },
  };

  const PEST_META = {
    klopy: { label: 'Клопы', key: 'klop_base', warranty: '12 мес.' },
    tarakany: { label: 'Тараканы', key: 'tarakan_base', warranty: '12 мес.' },
    gryzuny: { label: 'Мыши / крысы', key: 'gryzun_base', warranty: '6–12 мес.' },
    plesen: { label: 'Плесень / запах', key: 'plesen_base', warranty: '12 мес.' },
    blohi: { label: 'Блохи / муравьи', key: 'blohi_base', warranty: '6–12 мес.' },
    kleschi: { label: 'Клещи (участок)', key: 'kleschi_base', warranty: 'сезон (1,5–2 мес.)' },
  };

  const PROPERTY_META = {
    room: { label: 'Комната / МОП', delta: -200, time: '25–30 мин' },
    '1k': { label: '1-комнатная кв.', delta: 0, time: '35–45 мин' },
    '2k': { label: '2-комнатная кв.', delta: 300, time: '45–55 мин' },
    '3k': { label: '3-комнатная кв.', delta: 600, time: '55–70 мин' },
    house: { label: 'Частный дом', delta: 900, time: '60–90 мин' },
    biz: { label: 'Кафе / офис / склад', delta: 1100, time: '60–90 мин' },
  };

  const METHOD_META = {
    cold: { label: 'Холодный туман (базовый)', delta: 0 },
    double: { label: 'Двойной удар + барьер', delta: 500 },
    eco: { label: 'Без запаха PRO (4 класс)', delta: 700 },
  };

  let config = loadConfig();
  let state = {
    pest: 'klopy',
    prop: '1k',
    method: 'double',
    urgent: false,
    barrier: false,
    docs: false,
    activePriceTab: 'insects',
    photos: [],
  };

  let displayedMin = 2000;
  let displayedMax = 2400;
  let priceAnimFrame = null;

  function loadConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_CONFIG);
      const parsed = JSON.parse(raw);
      return {
        phone: parsed.phone || DEFAULT_CONFIG.phone,
        prices: { ...DEFAULT_CONFIG.prices, ...(parsed.prices || {}) },
      };
    } catch {
      return structuredClone(DEFAULT_CONFIG);
    }
  }

  function saveConfig(next) {
    config = next;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // ignore storage errors
    }
    syncStaticPricesAndContacts();
    renderPriceTable();
    updateCalculator(true);
  }

  function formatRub(num) {
    return `${Math.max(0, Math.round(num)).toLocaleString('ru-RU')} ₽`;
  }

  function cleanTelHref(phone) {
    const digits = String(phone).replace(/\D/g, '');
    if (!digits) return 'tel:+73510000000';
    return `tel:+${digits.startsWith('8') ? '7' + digits.slice(1) : digits}`;
  }

  function syncStaticPricesAndContacts() {
    document.querySelectorAll('[data-price-key]').forEach((el) => {
      const key = el.getAttribute('data-price-key');
      if (config.prices[key] != null) el.textContent = formatRub(config.prices[key]);
    });
    const phoneLink = document.getElementById('displayPhoneLink');
    if (phoneLink) {
      phoneLink.textContent = config.phone;
      phoneLink.href = cleanTelHref(config.phone);
    }
  }

  /* =========================================================================
     1. Scroll Progress, Floating Header & Staggered Scroll Reveals
     ========================================================================= */
  function initScrollChoreography() {
    const progress = document.getElementById('scrollProgress');
    const header = document.getElementById('header');
    let ticking = false;

    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        if (progress) progress.style.transform = `scaleX(${Math.min(1, y / max)})`;
        if (header) header.classList.toggle('is-scrolled', y > 24);
        ticking = false;
      });
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    const reveals = document.querySelectorAll('.reveal');
    if (REDUCED_MOTION || !('IntersectionObserver' in window)) {
      reveals.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const el = entry.target;
          const siblings = Array.from(el.parentElement?.children || []).filter((c) =>
            c.classList.contains('reveal')
          );
          const idx = siblings.indexOf(el);
          if (idx > 0 && idx < 6) {
            el.style.transitionDelay = `${idx * 65}ms`;
          }
          el.classList.add('is-visible');
          observer.unobserve(el);
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -36px 0px' }
    );

    reveals.forEach((el) => observer.observe(el));
  }

  /* =========================================================================
     2. Hero Cold-Fog Particle Mist Canvas (60fps lightweight)
     ========================================================================= */
  function initMistCanvas() {
    const canvas = document.getElementById('mistCanvas');
    if (!canvas || REDUCED_MOTION) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = 0;
    let h = 0;
    let mouseX = -999;
    let mouseY = -999;

    const colors = [
      'rgba(0, 229, 153, ',
      'rgba(0, 194, 255, ',
      'rgba(180, 255, 232, ',
    ];

    const particles = [];

    function resize() {
      const rect = canvas.parentElement.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = rect.width;
      h = rect.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function createParticles() {
      particles.length = 0;
      const count = w < 720 ? 22 : 42;
      for (let i = 0; i < count; i++) {
        particles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: 1.5 + Math.random() * 4.5,
          vx: (Math.random() - 0.5) * 0.32,
          vy: -(0.18 + Math.random() * 0.42),
          alpha: 0.14 + Math.random() * 0.34,
          color: colors[i % colors.length],
          phase: Math.random() * Math.PI * 2,
        });
      }
    }

    canvas.parentElement.addEventListener('pointermove', (e) => {
      const rect = canvas.getBoundingClientRect();
      mouseX = e.clientX - rect.left;
      mouseY = e.clientY - rect.top;
    });

    canvas.parentElement.addEventListener('pointerleave', () => {
      mouseX = -999;
      mouseY = -999;
    });

    resize();
    createParticles();
    window.addEventListener('resize', () => {
      resize();
      createParticles();
    });

    function tick(time) {
      ctx.clearRect(0, 0, w, h);
      for (const p of particles) {
        p.x += p.vx + Math.sin(time * 0.0008 + p.phase) * 0.18;
        p.y += p.vy;

        const dx = p.x - mouseX;
        const dy = p.y - mouseY;
        const dist = Math.hypot(dx, dy);
        if (dist > 0 && dist < 110) {
          const push = (1 - dist / 110) * 0.9;
          p.x += (dx / dist) * push;
          p.y += (dy / dist) * push;
        }

        if (p.y < -16) {
          p.y = h + 16;
          p.x = Math.random() * w;
        }
        if (p.x < -16) p.x = w + 16;
        if (p.x > w + 16) p.x = -16;

        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 2.4);
        grad.addColorStop(0, `${p.color}${p.alpha})`);
        grad.addColorStop(1, `${p.color}0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      requestAnimationFrame(tick);
    }

    requestAnimationFrame(tick);
  }

  /* =========================================================================
     3. 3D Hero Tilt & Service Card Cursor Spotlight
     ========================================================================= */
  function initPointerPolish() {
    if (REDUCED_MOTION || window.matchMedia('(pointer: coarse)').matches) return;

    document.querySelectorAll('[data-tilt]').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        card.style.transform = `perspective(900px) rotateY(${px * 7}deg) rotateX(${-py * 7}deg)`;
      });
      card.addEventListener('pointerleave', () => {
        card.style.transform = '';
      });
    });

    document.querySelectorAll('[data-spotlight]').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${e.clientX - r.left}px`);
        card.style.setProperty('--my', `${e.clientY - r.top}px`);
      });
    });
  }

  /* =========================================================================
     4. Interactive Chelyabinsk District Radar
     ========================================================================= */
  function initDistrictRadar() {
    const container = document.getElementById('districtPills');
    const etaEl = document.getElementById('districtEta');
    const selectEl = document.getElementById('clientDistrict');
    if (!container || !etaEl) return;

    container.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-district]');
      if (!btn) return;

      container.querySelectorAll('.d-pill').forEach((p) => p.classList.toggle('is-active', p === btn));
      const eta = btn.getAttribute('data-eta') || '';
      const district = btn.getAttribute('data-district') || '';

      etaEl.style.opacity = '0.2';
      setTimeout(() => {
        etaEl.textContent = eta;
        etaEl.style.opacity = '1';
      }, 120);

      if (selectEl) {
        const match = Array.from(selectEl.options).find((o) => o.value === district);
        if (match) selectEl.value = district;
      }
    });
  }

  /* =========================================================================
     5. Interactive Draggable Before / After Wiper
     ========================================================================= */
  function initBeforeAfterSlider() {
    const slider = document.getElementById('baSlider');
    const divider = document.getElementById('baDivider');
    if (!slider || !divider) return;

    let pos = 52;
    let dragging = false;

    function setPos(next) {
      pos = Math.max(4, Math.min(96, next));
      slider.style.setProperty('--pos', `${pos}%`);
      divider.setAttribute('aria-valuenow', String(Math.round(pos)));
    }

    function updateFromClientX(clientX) {
      const rect = slider.getBoundingClientRect();
      const pct = ((clientX - rect.left) / rect.width) * 100;
      setPos(pct);
    }

    slider.addEventListener('pointerdown', (e) => {
      dragging = true;
      slider.classList.add('is-dragging');
      slider.setPointerCapture(e.pointerId);
      updateFromClientX(e.clientX);
    });

    slider.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      updateFromClientX(e.clientX);
    });

    function endDrag() {
      if (!dragging) return;
      dragging = false;
      slider.classList.remove('is-dragging');
    }

    slider.addEventListener('pointerup', endDrag);
    slider.addEventListener('pointercancel', endDrag);

    divider.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') setPos(pos - 5);
      if (e.key === 'ArrowRight') setPos(pos + 5);
    });

    // Subtle one-time demo glide when first scrolled into view
    if (!REDUCED_MOTION && 'IntersectionObserver' in window) {
      const obs = new IntersectionObserver(
        (entries) => {
          if (!entries[0].isIntersecting) return;
          obs.disconnect();
          const start = performance.now();
          function hint(now) {
            if (dragging) return;
            const t = Math.min(1, (now - start) / 1400);
            const wave = Math.sin(t * Math.PI * 2) * 14 * (1 - t * 0.35);
            setPos(52 + wave);
            if (t < 1) requestAnimationFrame(hint);
            else setPos(52);
          }
          setTimeout(() => requestAnimationFrame(hint), 280);
        },
        { threshold: 0.45 }
      );
      obs.observe(slider);
    }
  }

  /* =========================================================================
     6. Calculator with Smooth Rolling Number Counter
     ========================================================================= */
  function calculateEstimate() {
    const pest = PEST_META[state.pest];
    const prop = PROPERTY_META[state.prop];
    const method = METHOD_META[state.method];

    const base = Number(config.prices[pest.key]) || 1500;
    let total = Math.max(1200, base + prop.delta + method.delta);
    if (state.urgent) total += 300;
    if (state.barrier) total += 400;

    const minPrice = total;
    const maxPrice = total + (state.prop === 'house' || state.prop === 'biz' ? 600 : 400);
    return { minPrice, maxPrice, pest, prop, method };
  }

  function animatePriceRange(targetMin, targetMax, instant = false) {
    const priceEl = document.getElementById('calcPriceDisplay');
    if (!priceEl) return;

    if (instant || REDUCED_MOTION) {
      displayedMin = targetMin;
      displayedMax = targetMax;
      priceEl.textContent = `${targetMin.toLocaleString('ru-RU')} – ${targetMax.toLocaleString('ru-RU')} ₽`;
      return;
    }

    if (priceAnimFrame) cancelAnimationFrame(priceAnimFrame);
    const startMin = displayedMin;
    const startMax = displayedMax;
    const startTime = performance.now();
    const duration = 360;

    function frame(now) {
      const p = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const curMin = Math.round(startMin + (targetMin - startMin) * eased);
      const curMax = Math.round(startMax + (targetMax - startMax) * eased);
      priceEl.textContent = `${curMin.toLocaleString('ru-RU')} – ${curMax.toLocaleString('ru-RU')} ₽`;
      if (p < 1) {
        priceAnimFrame = requestAnimationFrame(frame);
      } else {
        displayedMin = targetMin;
        displayedMax = targetMax;
      }
    }
    priceAnimFrame = requestAnimationFrame(frame);
  }

  function updateCalculator(instant = false) {
    const { minPrice, maxPrice, pest, prop, method } = calculateEstimate();
    animatePriceRange(minPrice, maxPrice, instant);

    const timeEl = document.getElementById('calcTimeDisplay');
    const warrantyEl = document.getElementById('calcWarrantyDisplay');
    const breakdownEl = document.getElementById('calcBreakdown');

    if (timeEl) timeEl.textContent = prop.time;
    if (warrantyEl) warrantyEl.textContent = pest.warranty;

    if (breakdownEl) {
      const rows = [
        ['Проблема', pest.label],
        ['Объект', prop.label],
        ['Метод', method.label],
      ];
      if (state.urgent) rows.push(['Срочный выезд сегодня', '+300 ₽']);
      if (state.barrier) rows.push(['Гель-барьер на вентиляцию', '+400 ₽']);
      if (state.docs) rows.push(['Договор и акт СЭС', '0 ₽']);
      if (state.photos.length > 0) rows.push(['Прикреплено фото', `${state.photos.length} шт.`]);

      breakdownEl.innerHTML = rows
        .map(([k, v]) => `<li><span>${k}</span><strong>${v}</strong></li>`)
        .join('');
    }
  }

  function setChipActive(containerId, attr, value) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.querySelectorAll(`[${attr}]`).forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute(attr) === value);
    });
  }

  function jumpToCalculator(pest, prop) {
    if (pest && PEST_META[pest]) {
      state.pest = pest;
      setChipActive('pestChips', 'data-pest', pest);
    }
    if (prop && PROPERTY_META[prop]) {
      state.prop = prop;
      setChipActive('propertyChips', 'data-prop', prop);
    }
    updateCalculator();
    document.getElementById('calculator')?.scrollIntoView({ behavior: 'smooth' });
  }

  function initCalculatorControls() {
    document.getElementById('pestChips')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pest]');
      if (!btn) return;
      state.pest = btn.getAttribute('data-pest');
      setChipActive('pestChips', 'data-pest', state.pest);
      updateCalculator();
    });

    document.getElementById('propertyChips')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-prop]');
      if (!btn) return;
      state.prop = btn.getAttribute('data-prop');
      setChipActive('propertyChips', 'data-prop', state.prop);
      updateCalculator();
    });

    document.getElementById('methodCards')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-method]');
      if (!btn) return;
      state.method = btn.getAttribute('data-method');
      setChipActive('methodCards', 'data-method', state.method);
      updateCalculator();
    });

    document.getElementById('addonUrgent')?.addEventListener('change', (e) => {
      state.urgent = e.target.checked;
      updateCalculator();
    });
    document.getElementById('addonBarrier')?.addEventListener('change', (e) => {
      state.barrier = e.target.checked;
      updateCalculator();
    });
    document.getElementById('addonDocs')?.addEventListener('change', (e) => {
      state.docs = e.target.checked;
      updateCalculator();
    });

    document.querySelectorAll('[data-select-pest]').forEach((card) => {
      card.addEventListener('click', () => jumpToCalculator(card.getAttribute('data-select-pest')));
    });

    document.querySelectorAll('[data-jump-pest]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        jumpToCalculator(btn.getAttribute('data-jump-pest'));
      });
    });
  }

  /* =========================================================================
     7. Photo Upload with Animated Thumbnails
     ========================================================================= */
  function initPhotoUpload() {
    const zone = document.getElementById('uploadZone');
    const input = document.getElementById('photoInput');
    const previews = document.getElementById('uploadPreviews');
    if (!zone || !input || !previews) return;

    function addFiles(fileList) {
      const incoming = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
      for (const file of incoming) {
        if (state.photos.length >= 5) break;
        state.photos.push({ file, url: URL.createObjectURL(file) });
      }
      renderPreviews();
      updateCalculator();
    }

    function renderPreviews() {
      previews.innerHTML = '';
      state.photos.forEach((item, idx) => {
        const wrap = document.createElement('div');
        wrap.className = 'preview-thumb';

        const img = document.createElement('img');
        img.src = item.url;
        img.alt = item.file.name;

        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'preview-thumb__del';
        del.setAttribute('aria-label', 'Удалить фото');
        del.textContent = '×';
        del.addEventListener('click', (e) => {
          e.stopPropagation();
          URL.revokeObjectURL(item.url);
          state.photos.splice(idx, 1);
          renderPreviews();
          updateCalculator();
        });

        wrap.appendChild(img);
        wrap.appendChild(del);
        previews.appendChild(wrap);
      });
    }

    zone.addEventListener('click', (e) => {
      if (e.target.closest('.preview-thumb__del')) return;
      input.click();
    });

    input.addEventListener('change', () => {
      if (input.files?.length) {
        addFiles(input.files);
        input.value = '';
      }
    });

    zone.addEventListener('dragover', (e) => {
      e.preventDefault();
      zone.classList.add('is-dragover');
    });
    zone.addEventListener('dragleave', () => zone.classList.remove('is-dragover'));
    zone.addEventListener('drop', (e) => {
      e.preventDefault();
      zone.classList.remove('is-dragover');
      if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files);
    });
  }

  /* =========================================================================
     8. Price Table with Smooth Sliding Tab Indicator
     ========================================================================= */
  function getPriceTableData() {
    const { klop_base: k, tarakan_base: t, gryzun_base: g, plesen_base: p, kleschi_base: kl } = config.prices;
    return {
      insects: [
        { title: 'Комната / гостинка', sub: 'Клопы, тараканы, блохи, муравьи', method: 'Холодный туман', time: '25–30 мин', price: `от ${formatRub(Math.max(1200, t - 100))}`, pest: 'tarakany', prop: 'room' },
        { title: '1-комнатная квартира', sub: 'Спальня, кухня, санузел и плинтусы', method: 'Туман / барьер', time: '35–45 мин', price: `от ${formatRub(k)}`, pest: 'klopy', prop: '1k' },
        { title: '2-комнатная квартира', sub: 'Полная обработка комнат, мебели и вентиляции', method: 'Двойной удар', time: '45–55 мин', price: `от ${formatRub(k + 300)}`, pest: 'klopy', prop: '2k' },
        { title: '3-комнатная квартира', sub: 'Комплексная защита всей квартиры + барьер', method: 'Двойной удар + барьер', time: '55–70 мин', price: `от ${formatRub(k + 600)}`, pest: 'klopy', prop: '3k' },
        { title: 'Частный дом / коттедж', sub: 'Жилые этажи, цоколь, веранда', method: 'Холодный / горячий туман', time: '60–90 мин', price: `от ${formatRub(k + 900)}`, pest: 'blohi', prop: 'house' },
      ],
      disinfection: [
        { title: 'Удаление плесени в ванной / санузле', sub: 'Зачистка очага + антигрибковая обработка', method: 'Фунгицид + туман', time: '40–50 мин', price: `от ${formatRub(p)}`, pest: 'plesen', prop: '1k' },
        { title: 'Плесень на стенах в комнате (1–2 очага)', sub: 'Уничтожение грибка и спор в воздухе', method: 'Глубокая дезинфекция', time: '50–60 мин', price: `от ${formatRub(p + 500)}`, pest: 'plesen', prop: '2k' },
        { title: 'Устранение запахов (гарь, сырость, питомцы)', sub: 'Нейтрализация молекул запаха без маскировки', method: 'Туман / озонирование', time: '40–60 мин', price: `от ${formatRub(p + 300)}`, pest: 'plesen', prop: '1k' },
        { title: 'Дезинфекция квартиры от вирусов и бактерий', sub: 'После болезни, арендаторов или покупки жилья', method: 'Сертифицированный туман', time: '35–50 мин', price: `от ${formatRub(p)}`, pest: 'plesen', prop: '1k' },
      ],
      rodents: [
        { title: 'Мыши / крысы в квартире или подвале', sub: 'Закрытые станции без запаха разложения', method: 'Дератизация', time: '35–45 мин', price: `от ${formatRub(g)}`, pest: 'gryzuny', prop: '1k' },
        { title: 'Дератизация частного дома и хозпостроек', sub: 'Безопасно для собак и кошек', method: 'Комплексные станции', time: '50–70 мин', price: `от ${formatRub(g + 600)}`, pest: 'gryzuny', prop: 'house' },
        { title: 'Участок от клещей (до 6 соток)', sub: 'Дачи, СНТ и придомовая территория', method: 'Акарицидный туман', time: '30–40 мин', price: `от ${formatRub(kl)}`, pest: 'kleschi', prop: 'house' },
        { title: 'Участок от клещей и комаров (6–12 соток)', sub: 'Барьерная защита на 1,5–2 месяца', method: 'Акарицидный барьер', time: '45–60 мин', price: `от ${formatRub(kl + 900)}`, pest: 'kleschi', prop: 'house' },
      ],
      business: [
        { title: 'Кафе, пекарни, доставка еды (до 80 м²)', sub: 'Ночной выезд, договор и акт для проверок СЭС', method: 'Дезинсекция + дератизация', time: '50–70 мин', price: `от ${formatRub(k + 1100)}`, pest: 'tarakany', prop: 'biz' },
        { title: 'Офисы, магазины, пункты выдачи', sub: 'Без остановки работы на следующий день', method: 'Без запаха PRO', time: '45–60 мин', price: `от ${formatRub(k + 900)}`, pest: 'tarakany', prop: 'biz' },
        { title: 'Общежития, хостелы, съёмный фонд', sub: 'Скидка при обработке от 3 комнат', method: 'Двойной удар', time: 'от 60 мин', price: 'от 1 100 ₽ / комн.', pest: 'klopy', prop: 'biz' },
        { title: 'Склады и производственные площади', sub: 'Разовый выезд или договор на год', method: 'Комплекс по площади', time: 'по объёму', price: 'от 35 ₽ / м²', pest: 'gryzuny', prop: 'biz' },
      ],
    };
  }

  function moveTabsSlider() {
    const bar = document.getElementById('priceTabs');
    const slider = document.getElementById('tabsSlider');
    if (!bar || !slider) return;
    const active = bar.querySelector('.tab-btn.is-active');
    if (!active) return;
    slider.style.width = `${active.offsetWidth}px`;
    slider.style.transform = `translateX(${active.offsetLeft - 5}px)`;
  }

  function renderPriceTable() {
    const tbody = document.getElementById('priceTableBody');
    if (!tbody) return;
    const rows = getPriceTableData()[state.activePriceTab] || [];

    tbody.innerHTML = rows
      .map(
        (row) => `
        <tr>
          <td>
            <span class="price-table__title">${row.title}</span>
            <span class="price-table__sub">${row.sub}</span>
          </td>
          <td>${row.method}</td>
          <td class="tabular">${row.time}</td>
          <td class="price-table__val tabular">${row.price}</td>
          <td style="text-align:right">
            <button type="button" class="pick-btn" data-pick-pest="${row.pest}" data-pick-prop="${row.prop}">
              Выбрать
            </button>
          </td>
        </tr>
      `
      )
      .join('');
  }

  function initPriceTabs() {
    const tabs = document.getElementById('priceTabs');
    const tbody = document.getElementById('priceTableBody');

    tabs?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tab]');
      if (!btn) return;
      state.activePriceTab = btn.getAttribute('data-tab');
      tabs.querySelectorAll('[data-tab]').forEach((t) => {
        const active = t === btn;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', String(active));
      });
      moveTabsSlider();
      renderPriceTable();
    });

    tbody?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pick-pest]');
      if (!btn) return;
      jumpToCalculator(btn.getAttribute('data-pick-pest'), btn.getAttribute('data-pick-prop'));
    });

    window.addEventListener('resize', moveTabsSlider);
    requestAnimationFrame(moveTabsSlider);
  }

  /* =========================================================================
     9. Phone Mask, Smooth Modals & Lead Form
     ========================================================================= */
  function openModal(modal) {
    if (!modal) return;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('is-locked');
  }

  function closeModal(modal) {
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('is-locked');
  }

  function initPhoneMask() {
    const phoneInput = document.getElementById('clientPhone');
    if (!phoneInput) return;

    phoneInput.addEventListener('input', () => {
      let digits = phoneInput.value.replace(/\D/g, '');
      if (!digits) {
        phoneInput.value = '';
        return;
      }
      if (digits[0] === '8') digits = '7' + digits.slice(1);
      if (digits[0] !== '7') digits = '7' + digits;
      digits = digits.slice(0, 11);

      let out = '+7';
      if (digits.length > 1) out += ' (' + digits.slice(1, 4);
      if (digits.length >= 4) out += ') ' + digits.slice(4, 7);
      if (digits.length >= 7) out += '-' + digits.slice(7, 9);
      if (digits.length >= 9) out += '-' + digits.slice(9, 11);
      phoneInput.value = out;
    });
  }

  function buildLeadMessage(name, phone, district, channel) {
    const { minPrice, maxPrice, pest, prop, method } = calculateEstimate();
    const addons = [];
    if (state.urgent) addons.push('Срочный выезд сегодня');
    if (state.barrier) addons.push('Гель-барьер на вентиляцию');
    if (state.docs) addons.push('Договор и акт СЭС');

    return [
      '🛡 Новая заявка — БИОЩИТ · 74 (Челябинск)',
      '────────────────────',
      `👤 Имя: ${name}`,
      `📞 Телефон: ${phone}`,
      `📍 Район: ${district}`,
      `💬 Удобный канал: ${channel}`,
      '',
      `🪲 Проблема: ${pest.label}`,
      `🏠 Объект: ${prop.label}`,
      `💨 Метод: ${method.label}`,
      `➕ Доп. опции: ${addons.length ? addons.join(', ') : 'нет'}`,
      `💰 Расчёт: ${minPrice.toLocaleString('ru-RU')} – ${maxPrice.toLocaleString('ru-RU')} ₽`,
      `📎 Фото: ${state.photos.length ? `${state.photos.length} шт. (${state.photos.map((p) => p.file.name).join(', ')})` : 'не прикреплены'}`,
    ].join('\n');
  }

  async function trySendToTelegram(text) {
    if (!INTEGRATIONS.telegramBotToken || !INTEGRATIONS.telegramChatId) return false;
    try {
      const res = await fetch(`https://api.telegram.org/bot${INTEGRATIONS.telegramBotToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: INTEGRATIONS.telegramChatId, text }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  function initLeadForm() {
    const form = document.getElementById('leadForm');
    const errorEl = document.getElementById('formError');
    const modal = document.getElementById('leadModal');
    const previewEl = document.getElementById('leadPreviewText');
    const copyBtn = document.getElementById('copyLeadBtn');
    if (!form || !modal) return;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (errorEl) errorEl.hidden = true;

      const name = document.getElementById('clientName')?.value.trim() || '';
      const phone = document.getElementById('clientPhone')?.value.trim() || '';
      const district = document.getElementById('clientDistrict')?.value || 'Челябинск';
      const channel = form.querySelector('input[name="channel"]:checked')?.value || 'Telegram';

      if (name.length < 2) {
        if (errorEl) {
          errorEl.textContent = 'Пожалуйста, укажите ваше имя.';
          errorEl.hidden = false;
        }
        document.getElementById('clientName')?.focus();
        return;
      }

      if (phone.replace(/\D/g, '').length < 11) {
        if (errorEl) {
          errorEl.textContent = 'Укажите корректный номер телефона (11 цифр).';
          errorEl.hidden = false;
        }
        document.getElementById('clientPhone')?.focus();
        return;
      }

      const message = buildLeadMessage(name, phone, district, channel);
      await trySendToTelegram(message);
      if (previewEl) previewEl.textContent = message;
      openModal(modal);
    });

    copyBtn?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(previewEl?.textContent || '');
        const orig = copyBtn.textContent;
        copyBtn.textContent = '✓ Скопировано в буфер!';
        setTimeout(() => {
          copyBtn.textContent = orig;
        }, 1800);
      } catch {
        copyBtn.textContent = 'Выделите текст выше и скопируйте';
      }
    });

    modal.querySelectorAll('[data-close-modal]').forEach((el) => {
      el.addEventListener('click', () => closeModal(modal));
    });
  }

  /* =========================================================================
     10. Smooth FAQ, Mobile Menu & Owner Price Panel (PIN 7474)
     ========================================================================= */
  function initFaq() {
    const list = document.getElementById('faqList');
    if (!list) return;
    list.addEventListener('click', (e) => {
      const btn = e.target.closest('.faq-q');
      if (!btn) return;
      const item = btn.closest('.faq-item');
      const willOpen = !item.classList.contains('is-open');
      list.querySelectorAll('.faq-item').forEach((other) => {
        other.classList.remove('is-open');
        other.querySelector('.faq-q')?.setAttribute('aria-expanded', 'false');
      });
      if (willOpen) {
        item.classList.add('is-open');
        btn.setAttribute('aria-expanded', 'true');
      }
    });
  }

  function initMobileMenu() {
    const burger = document.getElementById('burgerBtn');
    const menu = document.getElementById('mobileMenu');
    if (!burger || !menu) return;

    function toggle(forceClose = false) {
      const isOpen = forceClose ? false : !menu.classList.contains('is-open');
      menu.classList.toggle('is-open', isOpen);
      menu.setAttribute('aria-hidden', String(!isOpen));
      burger.setAttribute('aria-expanded', String(isOpen));
    }

    burger.addEventListener('click', () => toggle());
    menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => toggle(true)));
  }

  function initAdminPanel() {
    const openBtn = document.getElementById('openAdminBtn');
    const modal = document.getElementById('adminModal');
    const pinView = document.getElementById('adminPinView');
    const editorView = document.getElementById('adminEditorView');
    const pinInput = document.getElementById('adminPinInput');
    const pinSubmit = document.getElementById('adminPinSubmit');
    const pinError = document.getElementById('adminPinError');
    const saveBtn = document.getElementById('saveAdminBtn');
    const resetBtn = document.getElementById('resetAdminBtn');
    if (!openBtn || !modal) return;

    function populateFields() {
      document.getElementById('editPhone').value = config.phone;
      document.getElementById('editKlop').value = config.prices.klop_base;
      document.getElementById('editTarakan').value = config.prices.tarakan_base;
      document.getElementById('editGryzun').value = config.prices.gryzun_base;
      document.getElementById('editPlesen').value = config.prices.plesen_base;
      document.getElementById('editBlohi').value = config.prices.blohi_base;
    }

    function checkPin() {
      if (pinInput.value.trim() === INTEGRATIONS.adminPin) {
        pinError.hidden = true;
        pinView.hidden = true;
        editorView.hidden = false;
        populateFields();
      } else {
        pinError.hidden = false;
      }
    }

    openBtn.addEventListener('click', () => {
      pinView.hidden = false;
      editorView.hidden = true;
      pinInput.value = '';
      pinError.hidden = true;
      openModal(modal);
      setTimeout(() => pinInput.focus(), 120);
    });

    pinSubmit.addEventListener('click', checkPin);
    pinInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') checkPin();
    });

    saveBtn.addEventListener('click', () => {
      saveConfig({
        phone: document.getElementById('editPhone').value.trim() || DEFAULT_CONFIG.phone,
        prices: {
          klop_base: Math.max(500, Number(document.getElementById('editKlop').value) || DEFAULT_CONFIG.prices.klop_base),
          tarakan_base: Math.max(500, Number(document.getElementById('editTarakan').value) || DEFAULT_CONFIG.prices.tarakan_base),
          gryzun_base: Math.max(500, Number(document.getElementById('editGryzun').value) || DEFAULT_CONFIG.prices.gryzun_base),
          plesen_base: Math.max(500, Number(document.getElementById('editPlesen').value) || DEFAULT_CONFIG.prices.plesen_base),
          blohi_base: Math.max(500, Number(document.getElementById('editBlohi').value) || DEFAULT_CONFIG.prices.blohi_base),
          kleschi_base: config.prices.kleschi_base,
        },
      });
      closeModal(modal);
    });

    resetBtn.addEventListener('click', () => {
      saveConfig(structuredClone(DEFAULT_CONFIG));
      populateFields();
    });

    modal.querySelectorAll('[data-close-admin]').forEach((el) => {
      el.addEventListener('click', () => closeModal(modal));
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    ['leadModal', 'adminModal'].forEach((id) => {
      const m = document.getElementById(id);
      if (m?.classList.contains('is-open')) closeModal(m);
    });
  });

  // Boot
  syncStaticPricesAndContacts();
  initScrollChoreography();
  initMistCanvas();
  initPointerPolish();
  initDistrictRadar();
  initBeforeAfterSlider();
  initCalculatorControls();
  initPhotoUpload();
  initPriceTabs();
  renderPriceTable();
  updateCalculator(true);
  initPhoneMask();
  initLeadForm();
  initFaq();
  initMobileMenu();
  initAdminPanel();
})();
