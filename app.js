const byId = id => document.getElementById(id);
function element(tag, value) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  return node;
}
const menuButton = document.querySelector('.menu-button');
const navigation = byId('main-nav');

function setMenuOpen(open) {
  navigation.classList.toggle('open', open);
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.setAttribute('aria-label', open ? 'بستن منو' : 'باز کردن منو');
}

menuButton.addEventListener('click', () => {
  setMenuOpen(menuButton.getAttribute('aria-expanded') !== 'true');
});

navigation.querySelectorAll('a').forEach(link => {
  link.addEventListener('click', () => setMenuOpen(false));
});

document.querySelector('.site-header').addEventListener('keydown', event => {
  if (event.key === 'Escape' && menuButton.getAttribute('aria-expanded') === 'true') {
    setMenuOpen(false);
    menuButton.focus();
  }
});

const detail = byId('detail');
byId('close').onclick = () => detail.close();
detail.addEventListener('click', event => {
  if (event.target !== detail) return;
  const box = detail.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) detail.close();
});
function showProduct(product) {
  byId('product-name').textContent = product.name;
  byId('metadata').textContent = product.category + (product.demo ? ' · طرح نمونه' : '');
  byId('size').textContent = 'ابعاد: ' + (product.dimensions || 'هنوز ثبت نشده');
  const gallery = byId('gallery');
  gallery.replaceChildren();
  let current = 0;
  const total = product.images.length;
  const controls = byId('photo-controls');
  controls.hidden = total < 2;
  function step(offset) {
    select((current + offset + total) % total);
  }
  byId('prev-photo').onclick = () => step(-1);
  byId('next-photo').onclick = () => step(1);
  const photo = byId('photo');
  let start;
  photo.ontouchstart = event => {
    start = event.touches.length === 1 ? event.touches[0] : null;
  };
  photo.ontouchcancel = () => { start = null; };
  photo.ontouchend = event => {
    if (!start || total < 2) return;
    const dx = event.changedTouches[0].clientX - start.clientX;
    const dy = event.changedTouches[0].clientY - start.clientY;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) step(dx > 0 ? 1 : -1);
    start = null;
  };
  function select(index) {
    current = index;
    byId('photo-count').textContent = (index + 1).toLocaleString('fa') + ' از ' + total.toLocaleString('fa');
    photo.onload = () => {
      if (detail.open && matchMedia('(prefers-reduced-motion: no-preference)').matches) {
        photo.animate([{ opacity: 0.65 }, { opacity: 1 }], { duration: 160 });
      }
    };
    photo.src = product.images[index];
    byId('photo').alt = product.name + '، تصویر ' + (index + 1).toLocaleString('fa');
    Array.from(gallery.children).forEach((button, i) => button.setAttribute('aria-pressed', i === index));
  }
  if (product.images.length > 1) product.images.forEach((url, index) => {
    const button = element('button');
    const thumbnail = element('img');
    thumbnail.src = url;
    thumbnail.alt = 'نمای ' + (index + 1).toLocaleString('fa');
    button.append(thumbnail);
    button.onclick = () => select(index);
    gallery.append(button);
  });
  select(0);
  detail.showModal();
}
function renderPalette(colors) {
  const swatches = byId('colors');
  for (const { name, hex } of colors) {
    const swatch = element('article');
    swatch.className = 'swatch';
    swatch.style.setProperty('--swatch-color', hex);

    const label = element('div');
    label.append(element('span', name));
    swatch.append(label);
    swatches.append(swatch);
  }
}

const PRODUCTS_PER_PAGE = 8;
const moreWrap = element('div');
moreWrap.style.textAlign = 'center';
const moreButton = element('button', 'نمایش بیشتر');
moreButton.type = 'button';
moreButton.className = 'button';
moreButton.setAttribute('aria-controls', 'grid');
moreWrap.append(moreButton);
byId('grid').after(moreWrap);

function renderProducts(products) {
  const grid = byId('grid');
  grid.replaceChildren();
  byId('status').textContent = products.length ? '' : 'هنوز محصولی در این دسته ثبت نشده.';
  let shown = 0;
  function showNext() {
    const firstNewIndex = shown;
    const next = products.slice(shown, shown + PRODUCTS_PER_PAGE);
    for (const product of next) {
      const card = element('button');
      card.type = 'button';
      card.className = 'card';
      const img = element('img');
      img.src = product.images[0];
      img.alt = '';
      img.loading = 'lazy';
      card.append(img, element('small', product.category + (product.demo ? ' · طرح نمونه' : '')), element('strong', product.name));
      card.onclick = () => showProduct(product);
      grid.append(card);
    }
    shown += next.length;
    moreWrap.hidden = shown >= products.length;
    if (firstNewIndex && moreWrap.hidden) grid.children[firstNewIndex]?.focus();
  }
  moreButton.onclick = showNext;
  showNext();
}

function productKey(product) {
  if (product.id) return String(product.id);
  const first = (product.images && product.images[0]) || '';
  const match = first.match(/assets\/products\/([^/]+)\//);
  return match ? match[1] : product.name;
}

async function fetchOptionalJson(url, fallback) {
  try {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) return fallback;
    return await res.json();
  } catch {
    return fallback;
  }
}

async function load() {
  const [response, hiddenList, customProducts, overridesRaw] = await Promise.all([
    fetch('catalog.json', { cache: 'no-cache' }),
    fetchOptionalJson('hidden.json', []),
    fetchOptionalJson('custom-products.json', []),
    fetchOptionalJson('site-overrides.json', { categories: [], productCategories: {} }),
  ]);
  if (!response.ok) throw Error();
  const data = await response.json();
  const hiddenSet = new Set(Array.isArray(hiddenList) ? hiddenList : []);
  const extra = Array.isArray(customProducts) ? customProducts : [];
  const overrides = overridesRaw && typeof overridesRaw === 'object' ? overridesRaw : {};
  const categoryOverrides = overrides.productCategories && typeof overrides.productCategories === 'object' ? overrides.productCategories : {};
  const extraCategories = Array.isArray(overrides.categories) ? overrides.categories : [];
  const allProducts = [...data.products, ...extra]
    .filter(p => !hiddenSet.has(productKey(p)) && !hiddenSet.has(p.name))
    .map(p => {
      const key = productKey(p);
      const overrideCat = categoryOverrides[key] || categoryOverrides[p.name];
      return overrideCat ? { ...p, category: overrideCat } : p;
    });
  const categories = [...data.categories];
  for (const c of extraCategories) {
    if (c && !categories.includes(c)) categories.push(c);
  }
  for (const p of allProducts) {
    if (p.category && !categories.includes(p.category)) categories.push(p.category);
  }
  data.products = allProducts;
  data.categories = categories;
  renderPalette(data.colors);
  const filters = byId('filters');
  const filterButtons = new Map();
  function categoryFromUrl() {
    const value = new URL(location.href).searchParams.get('category');
    return data.categories.includes(value) ? value : null;
  }
  function applyCategory(category) {
    for (const [value, button] of filterButtons) {
      button.setAttribute('aria-pressed', String(value === category));
    }
    renderProducts(category === null ? data.products : data.products.filter(p => p.category === category));
  }
  function categoryUrl(category) {
    const url = new URL(location.href);
    if (category === null) url.searchParams.delete('category');
    else url.searchParams.set('category', category);
    url.hash = 'catalog';
    return url;
  }
  for (const category of [null, ...data.categories]) {
    const button = element('button', category ?? 'همه');
    button.type = 'button';
    button.onclick = () => {
      const url = categoryUrl(category);
      if (url.href !== location.href) history.pushState(null, '', url);
      applyCategory(category);
    };
    filterButtons.set(category, button);
    filters.append(button);
  }
  window.addEventListener('popstate', () => applyCategory(categoryFromUrl()));
  applyCategory(categoryFromUrl());
}
load().catch(() => { byId('status').textContent = 'کاتالوگ بارگذاری نشد. صفحه را دوباره باز کنید.'; });

void fetchOptionalJson('site-banner.json', null).then((banner) => {
  if (!banner || typeof banner !== 'object') return;
  if (typeof banner.title === 'string' && banner.title) byId('banner-title').textContent = banner.title;
  if (typeof banner.accent === 'string') byId('banner-accent').textContent = banner.accent;
  if (typeof banner.description === 'string' && banner.description) {
    byId('banner-description').textContent = banner.description;
  }
  const image = byId('banner-image');
  if (typeof banner.image !== 'string') return;
  let source;
  try { source = new URL(banner.image, location.href); } catch { return; }
  if (source.protocol !== 'https:' || source.username || source.password) return;
  const candidate = new Image();
  candidate.onload = () => {
    image.src = candidate.src;
    if (typeof banner.alt === 'string') image.alt = banner.alt;
  };
  candidate.src = source.href;
});
