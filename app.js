(() => {
  'use strict';

  const INTEGRATIONS = {
    vkUrl: 'https://vk.ru/travla_klopov',
    telegramBotToken: '',
    telegramChatId: '',
    adminPin: '7474',
  };

  const STORAGE_KEY = 'ses74_sharp_cfg_v5';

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

  const ROOM_META = {
    bedroom: {
      title: 'Спальня и диван — главный очаг клопов',
      priceKey: 'klop_base',
      pest: 'klopy',
      text: 'Спреи из магазина не достают до внутренних стыков дивана и кладок яиц за плинтусом. Мы разбираем каркас, проходим швы матраса, ламели, розетки и плинтусы мелкодисперсным туманом без пятен на обивке.',
    },
    kitchen: {
      title: 'Кухня — скрытые колонии тараканов',
      priceKey: 'tarakan_base',
      pest: 'tarakany',
      text: 'Тараканы прячутся за задней стенкой холодильника, под цоколем гарнитура и вокруг мойки. Проходим все тёплые зоны холодным туманом и ставим барьер по коммуникациям.',
    },
    bath: {
      title: 'Санузел и углы — плесень, грибок, мокрицы',
      priceKey: 'plesen_base',
      pest: 'plesen',
      text: 'Обычная хлорка отбеливает только верхний слой, оставляя споры в стене. Мы зачищаем очаг, пропитываем профессиональным фунгицидом и обрабатываем воздух от спор.',
    },
    vent: {
      title: 'Вентиляция и стояки — защита от соседей',
      priceKey: 'tarakan_base',
      pest: 'tarakany',
      text: 'Если в доме есть неблагополучная квартира, насекомые возвращаются по вентканалам и трубам. Наносим профессиональный гель-барьер длительного действия вокруг всех входов.',
    },
  };

  const PEST_META = {
    klopy: { label: 'Клопы', key: 'klop_base', warranty: '12 мес.' },
    tarakany: { label: 'Тараканы', key: 'tarakan_base', warranty: '12 мес.' },
    gryzuny: { label: 'Мыши / крысы', key: 'gryzun_base', warranty: '6–12 мес.' },
    plesen: { label: 'Плесень / запах', key: 'plesen_base', warranty: '12 мес.' },
    blohi: { label: 'Блохи / муравьи', key: 'blohi_base', warranty: '6–12 мес.' },
    kleschi: { label: 'Клещи (участок)', key: 'kleschi_base', warranty: 'сезон' },
  };

  const PROP_META = {
    room: { label: 'Комната / МОП', delta: -200, time: '25–30 мин' },
    '1k': { label: '1-комн. квартира', delta: 0, time: '35–45 мин' },
    '2k': { label: '2-комн. квартира', delta: 300, time: '45–55 мин' },
    '3k': { label: '3-комн. квартира', delta: 600, time: '55–70 мин' },
    house: { label: 'Частный дом', delta: 900, time: '60–90 мин' },
    biz: { label: 'Кафе / офис / склад', delta: 1100, time: '60–90 мин' },
  };

  const METHOD_META = {
    cold: { label: 'Холодный туман (базовый)', delta: 0 },
    double: { label: 'Двойная обработка + барьер', delta: 500 },
    eco: { label: 'Без запаха (микрокапсулы)', delta: 700 },
  };

  let config = loadConfig();
  let state = {
    room: 'bedroom',
    pest: 'klopy',
    prop: '1k',
    method: 'double',
    urgent: false,
    barrier: false,
    docs: false,
    tab: 'insects',
    photos: [],
  };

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
    syncPricesAndContacts();
    renderRoomDetail();
    renderPriceTable();
    updateCalculator();
  }

  function rub(n) {
    return `${Math.max(0, Math.round(n)).toLocaleString('ru-RU')} ₽`;
  }

  function cleanTel(p) {
    const d = String(p).replace(/\D/g, '');
    if (!d) return 'tel:+73510000000';
    return `tel:+${d.startsWith('8') ? '7' + d.slice(1) : d}`;
  }

  function syncPricesAndContacts() {
    document.querySelectorAll('[data-price-key]').forEach((el) => {
      const k = el.getAttribute('data-price-key');
      if (config.prices[k] != null) el.textContent = rub(config.prices[k]);
    });
    const link = document.getElementById('displayPhoneLink');
    if (link) {
      link.textContent = config.phone;
      link.href = cleanTel(config.phone);
    }
  }

  /* Interactive Apartment Treatment Map */
  function renderRoomDetail() {
    const info = ROOM_META[state.room];
    if (!info) return;
    const t = document.getElementById('roomTitle');
    const p = document.getElementById('roomPrice');
    const tx = document.getElementById('roomText');
    const btn = document.getElementById('roomJumpBtn');
    if (t) t.textContent = info.title;
    if (p) p.textContent = `от ${rub(config.prices[info.priceKey] || 1500)}`;
    if (tx) tx.textContent = info.text;
    if (btn) btn.setAttribute('data-target-pest', info.pest);
  }

  function initRoomMap() {
    const map = document.getElementById('roomMap');
    const btn = document.getElementById('roomJumpBtn');
    map?.addEventListener('click', (e) => {
      const r = e.target.closest('[data-room]');
      if (!r) return;
      state.room = r.getAttribute('data-room');
      map.querySelectorAll('[data-room]').forEach((x) => x.classList.toggle('is-active', x === r));
      renderRoomDetail();
    });
    btn?.addEventListener('click', () => {
      jumpToCalc(btn.getAttribute('data-target-pest'));
    });
    renderRoomDetail();
  }

  function calc() {
    const pest = PEST_META[state.pest];
    const prop = PROP_META[state.prop];
    const method = METHOD_META[state.method];
    let total = Math.max(1200, (Number(config.prices[pest.key]) || 1500) + prop.delta + method.delta);
    if (state.urgent) total += 300;
    if (state.barrier) total += 400;
    return {
      min: total,
      max: total + (state.prop === 'house' || state.prop === 'biz' ? 600 : 400),
      pest,
      prop,
      method,
    };
  }

  function updateCalculator() {
    const { min, max, pest, prop, method } = calc();
    const pEl = document.getElementById('calcPriceDisplay');
    const tEl = document.getElementById('calcTimeDisplay');
    const wEl = document.getElementById('calcWarrantyDisplay');
    const list = document.getElementById('calcBreakdown');

    if (pEl) pEl.textContent = `${min.toLocaleString('ru-RU')} – ${max.toLocaleString('ru-RU')} ₽`;
    if (tEl) tEl.textContent = prop.time;
    if (wEl) wEl.textContent = pest.warranty;

    if (list) {
      const rows = [
        ['Услуга', pest.label],
        ['Объект', prop.label],
        ['Способ', method.label],
      ];
      if (state.urgent) rows.push(['Срочный выезд сегодня', '+300 ₽']);
      if (state.barrier) rows.push(['Гель-барьер на вентиляцию', '+400 ₽']);
      if (state.docs) rows.push(['Договор и акт', '0 ₽']);
      if (state.photos.length) rows.push(['Фото', `${state.photos.length} шт.`]);
      list.innerHTML = rows.map(([k, v]) => `<li><span>${k}</span><strong>${v}</strong></li>`).join('');
    }
  }

  function setGroup(id, attr, val) {
    const box = document.getElementById(id);
    if (!box) return;
    box.querySelectorAll(`[${attr}]`).forEach((b) => {
      b.classList.toggle('is-active', b.getAttribute(attr) === val);
    });
  }

  function jumpToCalc(pest, prop) {
    if (pest && PEST_META[pest]) {
      state.pest = pest;
      setGroup('pestChips', 'data-pest', pest);
    }
    if (prop && PROP_META[prop]) {
      state.prop = prop;
      setGroup('propertyChips', 'data-prop', prop);
    }
    updateCalculator();
    document.getElementById('calculator')?.scrollIntoView({ behavior: 'smooth' });
  }

  function initCalculator() {
    document.getElementById('pestChips')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pest]');
      if (!b) return;
      state.pest = b.getAttribute('data-pest');
      setGroup('pestChips', 'data-pest', state.pest);
      updateCalculator();
    });

    document.getElementById('propertyChips')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-prop]');
      if (!b) return;
      state.prop = b.getAttribute('data-prop');
      setGroup('propertyChips', 'data-prop', state.prop);
      updateCalculator();
    });

    document.getElementById('methodCards')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-method]');
      if (!b) return;
      state.method = b.getAttribute('data-method');
      setGroup('methodCards', 'data-method', state.method);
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

    document.querySelectorAll('[data-select-pest]').forEach((el) => {
      el.addEventListener('click', () => jumpToCalc(el.getAttribute('data-select-pest')));
    });
  }

  function initPhotos() {
    const zone = document.getElementById('uploadZone');
    const input = document.getElementById('photoInput');
    const thumbs = document.getElementById('uploadPreviews');
    if (!zone || !input || !thumbs) return;

    function add(files) {
      for (const f of Array.from(files).filter((x) => x.type.startsWith('image/'))) {
        if (state.photos.length >= 5) break;
        state.photos.push({ file: f, url: URL.createObjectURL(f) });
      }
      render();
      updateCalculator();
    }

    function render() {
      thumbs.innerHTML = '';
      state.photos.forEach((item, idx) => {
        const d = document.createElement('div');
        d.className = 'thumb';
        const img = document.createElement('img');
        img.src = item.url;
        img.alt = item.file.name;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'thumb__del';
        btn.textContent = '×';
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          URL.revokeObjectURL(item.url);
          state.photos.splice(idx, 1);
          render();
          updateCalculator();
        });
        d.appendChild(img);
        d.appendChild(btn);
        thumbs.appendChild(d);
      });
    }

    zone.addEventListener('click', (e) => {
      if (e.target.closest('.thumb__del')) return;
      input.click();
    });
    input.addEventListener('change', () => {
      if (input.files?.length) {
        add(input.files);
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
      if (e.dataTransfer?.files?.length) add(e.dataTransfer.files);
    });
  }

  function getPriceData() {
    const { klop_base: k, tarakan_base: t, gryzun_base: g, plesen_base: p, kleschi_base: kl } = config.prices;
    return {
      insects: [
        { title: 'Комната / гостинка', sub: 'Клопы, тараканы, блохи, муравьи', method: 'Холодный туман', time: '25–30 мин', price: `от ${rub(Math.max(1200, t - 100))}`, pest: 'tarakany', prop: 'room' },
        { title: '1-комнатная квартира', sub: 'Комната, кухня, санузел, плинтусы', method: 'Туман / барьер', time: '35–45 мин', price: `от ${rub(k)}`, pest: 'klopy', prop: '1k' },
        { title: '2-комнатная квартира', sub: 'Полная обработка помещений и мебели', method: 'Двойная обработка', time: '45–55 мин', price: `от ${rub(k + 300)}`, pest: 'klopy', prop: '2k' },
        { title: '3-комнатная квартира', sub: 'Вся квартира + барьер на вентиляцию', method: 'Двойная + барьер', time: '55–70 мин', price: `от ${rub(k + 600)}`, pest: 'klopy', prop: '3k' },
        { title: 'Частный дом', sub: 'Жилые комнаты, цоколь, веранда', method: 'Туман / барьер', time: '60–90 мин', price: `от ${rub(k + 900)}`, pest: 'blohi', prop: 'house' },
      ],
      disinfection: [
        { title: 'Плесень в ванной / санузле', sub: 'Зачистка очага и антигрибковая пропитка', method: 'Фунгицид + туман', time: '40–50 мин', price: `от ${rub(p)}`, pest: 'plesen', prop: '1k' },
        { title: 'Плесень на стенах в комнате', sub: 'Удаление грибка и спор в воздухе', method: 'Глубокая обработка', time: '50–60 мин', price: `от ${rub(p + 500)}`, pest: 'plesen', prop: '2k' },
        { title: 'Удаление запахов (гарь, сырость, питомцы)', sub: 'Нейтрализация источника запаха', method: 'Туман / озон', time: '40–60 мин', price: `от ${rub(p + 300)}`, pest: 'plesen', prop: '1k' },
        { title: 'Дезинфекция после арендаторов / болезней', sub: 'Антивирусная и антибактериальная обработка', method: 'Сертифицированный состав', time: '35–50 мин', price: `от ${rub(p)}`, pest: 'plesen', prop: '1k' },
      ],
      rodents: [
        { title: 'Мыши / крысы в квартире или подвале', sub: 'Закрытые станции без запаха', method: 'Дератизация', time: '35–45 мин', price: `от ${rub(g)}`, pest: 'gryzuny', prop: '1k' },
        { title: 'Частный дом и хозпостройки', sub: 'Безопасно для домашних животных', method: 'Закрытые станции', time: '50–70 мин', price: `от ${rub(g + 600)}`, pest: 'gryzuny', prop: 'house' },
        { title: 'Участок от клещей (до 6 соток)', sub: 'Дачи, СНТ и дворы', method: 'Акарицидный туман', time: '30–40 мин', price: `от ${rub(kl)}`, pest: 'kleschi', prop: 'house' },
        { title: 'Участок от клещей (6–12 соток)', sub: 'Защита территории на 1,5–2 месяца', method: 'Барьерная обработка', time: '45–60 мин', price: `от ${rub(kl + 900)}`, pest: 'kleschi', prop: 'house' },
      ],
      business: [
        { title: 'Кафе, пекарни, доставка еды (до 80 м²)', sub: 'Ночной выезд, договор и акты', method: 'Комплекс', time: '50–70 мин', price: `от ${rub(k + 1100)}`, pest: 'tarakany', prop: 'biz' },
        { title: 'Офисы, магазины, ПВЗ', sub: 'Без запаха и остановки работы', method: 'Микрокапсулы', time: '45–60 мин', price: `от ${rub(k + 900)}`, pest: 'tarakany', prop: 'biz' },
        { title: 'Общежития и хостелы', sub: 'Скидка от 3 комнат за один выезд', method: 'Двойная обработка', time: 'от 60 мин', price: 'от 1 100 ₽ / комн.', pest: 'klopy', prop: 'biz' },
        { title: 'Склады и цеха', sub: 'Разовая обработка или обслуживание', method: 'По площади', time: 'по объёму', price: 'от 35 ₽ / м²', pest: 'gryzuny', prop: 'biz' },
      ],
    };
  }

  function renderPriceTable() {
    const tbody = document.getElementById('priceTableBody');
    if (!tbody) return;
    const rows = getPriceData()[state.tab] || [];
    tbody.innerHTML = rows
      .map(
        (r) => `
      <tr>
        <td><span class="pt-title">${r.title}</span><span class="pt-sub">${r.sub}</span></td>
        <td>${r.method}</td>
        <td class="tabular">${r.time}</td>
        <td class="pt-val tabular">${r.price}</td>
        <td style="text-align:right"><button type="button" class="pt-pick" data-pick-pest="${r.pest}" data-pick-prop="${r.prop}">Выбрать</button></td>
      </tr>`
      )
      .join('');
  }

  function initPriceTabs() {
    const tabs = document.getElementById('priceTabs');
    const tbody = document.getElementById('priceTableBody');
    tabs?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-tab]');
      if (!b) return;
      state.tab = b.getAttribute('data-tab');
      tabs.querySelectorAll('[data-tab]').forEach((t) => {
        const a = t === b;
        t.classList.toggle('is-active', a);
        t.setAttribute('aria-selected', String(a));
      });
      renderPriceTable();
    });

    tbody?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pick-pest]');
      if (!b) return;
      jumpToCalc(b.getAttribute('data-pick-pest'), b.getAttribute('data-pick-prop'));
    });
  }

  function initPrepChecklist() {
    const boxes = document.querySelectorAll('.prep-chk');
    const label = document.getElementById('prepProgress');
    if (!boxes.length || !label) return;
    function update() {
      const done = Array.from(boxes).filter((b) => b.checked).length;
      label.textContent = `${done} / ${boxes.length} готово`;
    }
    boxes.forEach((b) => b.addEventListener('change', update));
  }

  function initPhoneMask() {
    const input = document.getElementById('clientPhone');
    if (!input) return;
    input.addEventListener('input', () => {
      let d = input.value.replace(/\D/g, '');
      if (!d) {
        input.value = '';
        return;
      }
      if (d[0] === '8') d = '7' + d.slice(1);
      if (d[0] !== '7') d = '7' + d;
      d = d.slice(0, 11);
      let out = '+7';
      if (d.length > 1) out += ' (' + d.slice(1, 4);
      if (d.length >= 4) out += ') ' + d.slice(4, 7);
      if (d.length >= 7) out += '-' + d.slice(7, 9);
      if (d.length >= 9) out += '-' + d.slice(9, 11);
      input.value = out;
    });
  }

  function initForm() {
    const form = document.getElementById('leadForm');
    const err = document.getElementById('formError');
    const modal = document.getElementById('leadModal');
    const pre = document.getElementById('leadPreviewText');
    const copyBtn = document.getElementById('copyLeadBtn');
    if (!form || !modal) return;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (err) err.hidden = true;

      const name = document.getElementById('clientName')?.value.trim() || '';
      const phone = document.getElementById('clientPhone')?.value.trim() || '';
      const district = document.getElementById('clientDistrict')?.value || 'Челябинск';
      const channel = form.querySelector('input[name="channel"]:checked')?.value || 'Telegram';

      if (name.length < 2) {
        if (err) {
          err.textContent = 'Укажите ваше имя.';
          err.hidden = false;
        }
        return;
      }
      if (phone.replace(/\D/g, '').length < 11) {
        if (err) {
          err.textContent = 'Укажите номер телефона полностью.';
          err.hidden = false;
        }
        return;
      }

      const { min, max, pest, prop, method } = calc();
      const addons = [];
      if (state.urgent) addons.push('Срочный выезд сегодня');
      if (state.barrier) addons.push('Гель-барьер на вентиляцию');
      if (state.docs) addons.push('Договор и акт');

      const text = [
        'Заявка с сайта (Дезслужба · Челябинск)',
        '────────────────────',
        `Имя: ${name}`,
        `Телефон: ${phone}`,
        `Район: ${district}`,
        `Связь: ${channel}`,
        '',
        `Услуга: ${pest.label}`,
        `Объект: ${prop.label}`,
        `Способ: ${method.label}`,
        `Дополнительно: ${addons.length ? addons.join(', ') : 'нет'}`,
        `Ориентир: ${min.toLocaleString('ru-RU')} – ${max.toLocaleString('ru-RU')} ₽`,
        `Фото: ${state.photos.length ? `${state.photos.length} шт. (${state.photos.map((p) => p.file.name).join(', ')})` : 'не прикреплены'}`,
      ].join('\n');

      if (INTEGRATIONS.telegramBotToken && INTEGRATIONS.telegramChatId) {
        try {
          await fetch(`https://api.telegram.org/bot${INTEGRATIONS.telegramBotToken}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: INTEGRATIONS.telegramChatId, text }),
          });
        } catch {
          // fallback to modal
        }
      }

      if (pre) pre.textContent = text;
      modal.hidden = false;
      document.body.classList.add('is-locked');
    });

    copyBtn?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(pre?.textContent || '');
        const orig = copyBtn.textContent;
        copyBtn.textContent = 'Скопировано';
        setTimeout(() => {
          copyBtn.textContent = orig;
        }, 1600);
      } catch {
        copyBtn.textContent = 'Выделите и скопируйте текст выше';
      }
    });

    modal.querySelectorAll('[data-close-modal]').forEach((el) => {
      el.addEventListener('click', () => {
        modal.hidden = true;
        document.body.classList.remove('is-locked');
      });
    });
  }

  function initFaq() {
    const list = document.getElementById('faqList');
    if (!list) return;
    list.addEventListener('click', (e) => {
      const btn = e.target.closest('.faq-q');
      if (!btn) return;
      const item = btn.closest('.faq-item');
      const open = !item.classList.contains('is-open');
      list.querySelectorAll('.faq-item').forEach((o) => {
        o.classList.remove('is-open');
        o.querySelector('.faq-q')?.setAttribute('aria-expanded', 'false');
      });
      if (open) {
        item.classList.add('is-open');
        btn.setAttribute('aria-expanded', 'true');
      }
    });
  }

  function initMobileMenu() {
    const burger = document.getElementById('burgerBtn');
    const menu = document.getElementById('mobileMenu');
    if (!burger || !menu) return;
    burger.addEventListener('click', () => {
      const next = !menu.hidden;
      menu.hidden = next;
      burger.setAttribute('aria-expanded', String(!next));
    });
    menu.querySelectorAll('a').forEach((a) => {
      a.addEventListener('click', () => {
        menu.hidden = true;
        burger.setAttribute('aria-expanded', 'false');
      });
    });
  }

  function initAdmin() {
    const openBtn = document.getElementById('openAdminBtn');
    const modal = document.getElementById('adminModal');
    const pinView = document.getElementById('adminPinView');
    const editView = document.getElementById('adminEditorView');
    const pinInput = document.getElementById('adminPinInput');
    const pinSubmit = document.getElementById('adminPinSubmit');
    const pinErr = document.getElementById('adminPinError');
    if (!openBtn || !modal) return;

    function fill() {
      document.getElementById('editPhone').value = config.phone;
      document.getElementById('editKlop').value = config.prices.klop_base;
      document.getElementById('editTarakan').value = config.prices.tarakan_base;
      document.getElementById('editGryzun').value = config.prices.gryzun_base;
      document.getElementById('editPlesen').value = config.prices.plesen_base;
      document.getElementById('editBlohi').value = config.prices.blohi_base;
    }

    function check() {
      if (pinInput.value.trim() === INTEGRATIONS.adminPin) {
        pinErr.hidden = true;
        pinView.hidden = true;
        editView.hidden = false;
        fill();
      } else {
        pinErr.hidden = false;
      }
    }

    openBtn.addEventListener('click', () => {
      pinView.hidden = false;
      editView.hidden = true;
      pinInput.value = '';
      pinErr.hidden = true;
      modal.hidden = false;
      document.body.classList.add('is-locked');
      setTimeout(() => pinInput.focus(), 80);
    });

    pinSubmit.addEventListener('click', check);
    pinInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') check();
    });

    document.getElementById('saveAdminBtn')?.addEventListener('click', () => {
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
      modal.hidden = true;
      document.body.classList.remove('is-locked');
    });

    document.getElementById('resetAdminBtn')?.addEventListener('click', () => {
      saveConfig(structuredClone(DEFAULT_CONFIG));
      fill();
    });

    modal.querySelectorAll('[data-close-admin]').forEach((el) => {
      el.addEventListener('click', () => {
        modal.hidden = true;
        document.body.classList.remove('is-locked');
      });
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    ['leadModal', 'adminModal'].forEach((id) => {
      const m = document.getElementById(id);
      if (m && !m.hidden) {
        m.hidden = true;
        document.body.classList.remove('is-locked');
      }
    });
  });

  const DIAG_META = {
    bites: {
      label: 'Постельные клопы',
      title: 'Нужна обработка спальных мест + плинтусов, иначе за 3 недели колония вырастет в 4 раза',
      desc: 'Рекомендуем двойную обработку холодным туманом с разбором дивана — уничтожает взрослых особей и кладки яиц за 1 выезд (40 мин).',
      pest: 'klopy',
    },
    kitchen: {
      label: 'Рыжие / чёрные тараканы',
      title: 'Магазинные ловушки не остановят приток из вентиляции — нужен туман + барьер',
      desc: 'Обрабатываем кухню, зону за холодильником и ставим профессиональный гель-барьер на вентиляцию и стояки труб.',
      pest: 'tarakany',
    },
    mold: {
      label: 'Чёрная плесень и грибок',
      title: 'Споры грибка уже в воздухе — обычная хлорка снимает только верхний слой на 10 дней',
      desc: 'Зачищаем поражённый угол, пропитываем глубоким фунгицидом и обрабатываем помещение туманом от спор и запаха сырости.',
      pest: 'plesen',
    },
    scratch: {
      label: 'Мыши / крысы (дератизация)',
      title: 'Закрытые приманочные станции без запаха — безопасно для домашних животных',
      desc: 'Расставляем станции с мумифицирующим составом в местах прохода: грызуны уходят за 5–7 дней без неприятного запаха.',
      pest: 'gryzuny',
    },
    jump: {
      label: 'Земляные / подвальные блохи',
      title: 'Часто поднимаются с подвала или на обуви — обрабатываются полы, ковры и нижняя часть стен',
      desc: 'Один выезд холодным туманом полностью снимает проблему за 35 минут, безопасно для детей и животных после проветривания.',
      pest: 'blohi',
    },
  };

  function initInteractiveExtras() {
    // 1. Symptom Diagnostic
    const pills = document.getElementById('diagPills');
    const actionBtn = document.getElementById('diagActionBtn');
    pills?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-diag]');
      if (!b) return;
      const key = b.getAttribute('data-diag');
      const info = DIAG_META[key];
      if (!info) return;
      pills.querySelectorAll('[data-diag]').forEach((p) => p.classList.toggle('is-active', p === b));
      document.getElementById('diagLabel').textContent = info.label;
      document.getElementById('diagTitle').textContent = info.title;
      document.getElementById('diagDesc').textContent = info.desc;
      actionBtn?.setAttribute('data-diag-pest', info.pest);
    });
    actionBtn?.addEventListener('click', () => {
      jumpToCalc(actionBtn.getAttribute('data-diag-pest'));
    });

    // 2. Interactive Spray Spend Slider
    const slider = document.getElementById('sprayRange');
    const mLabel = document.getElementById('sprayMonthsLabel');
    const spentEl = document.getElementById('spraySpentVal');
    const effEl = document.getElementById('sprayEffectVal');
    const costEl = document.getElementById('masterCostVal');
    const deltaEl = document.getElementById('savingsDeltaVal');

    function updateSavings() {
      if (!slider) return;
      const steps = Number(slider.value) || 4; // 1 step = 2 weeks
      const weeks = steps * 2;
      const spent = steps * 800;
      const base = Number(config.prices.klop_base) || 1500;
      const diff = spent - base;

      if (mLabel) {
        if (weeks < 4) mLabel.textContent = `${weeks} недели`;
        else {
          const months = Math.round((weeks / 4) * 10) / 10;
          const mTxt = Number.isInteger(months) ? months : String(months).replace('.', ',');
          mLabel.textContent = `${mTxt} мес.`;
        }
      }
      if (spentEl) spentEl.textContent = `~ ${spent.toLocaleString('ru-RU')} ₽`;
      if (costEl) costEl.textContent = `от ${base.toLocaleString('ru-RU')} ₽`;
      if (effEl) {
        effEl.textContent =
          steps <= 2
            ? 'Едкий запах, а кладки яиц в щелях остались целы'
            : steps <= 6
            ? 'Вредители привыкли к бытовым спреям и расплодились'
            : 'Слитые деньги и нервы — колония заняла всю квартиру';
      }
      if (deltaEl) {
        deltaEl.textContent =
          diff > 0
            ? `Переплата на спреях ~${diff.toLocaleString('ru-RU')} ₽ · мастер решает за 40 мин`
            : '1 выезд на 40 мин вместо недель борьбы с баллончиками';
      }
    }
    slider?.addEventListener('input', updateSavings);
    updateSavings();

    // 3. Interactive Case Filters
    const filters = document.getElementById('caseFilters');
    const grid = document.getElementById('casesGrid');
    filters?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-case-filter]');
      if (!btn) return;
      const cat = btn.getAttribute('data-case-filter');
      filters.querySelectorAll('[data-case-filter]').forEach((b) => b.classList.toggle('is-active', b === btn));
      grid?.querySelectorAll('[data-case-cat]').forEach((card) => {
        const match = cat === 'all' || card.getAttribute('data-case-cat') === cat;
        card.classList.toggle('is-hidden', !match);
      });
    });
  }

  syncPricesAndContacts();
  initRoomMap();
  initInteractiveExtras();
  initCalculator();
  initPhotos();
  initPriceTabs();
  renderPriceTable();
  updateCalculator();
  initPrepChecklist();
  initPhoneMask();
  initForm();
  initFaq();
  initMobileMenu();
  initAdmin();
})();
