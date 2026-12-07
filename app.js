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

async function load() {
  const response = await fetch('catalog.json', { cache: 'no-cache' });
  if (!response.ok) throw Error();
  const data = await response.json();
  renderPalette(data.colors);
  const filters = byId('filters');
  const copyWrap = element('div');
  copyWrap.style.cssText = 'display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:-8px 0 24px';
  const copyButton = element('button', 'کپی لینک دسته');
  copyButton.type = 'button';
  copyButton.style.cssText = 'border:1px solid var(--line);border-radius:100px;padding:.35em 1em;min-height:44px;background:transparent';
  const copyStatus = element('span');
  copyStatus.setAttribute('role', 'status');
  copyWrap.append(copyButton, copyStatus);
  filters.after(copyWrap);

  const filterButtons = new Map();
  function categoryFromUrl() {
    const value = new URL(location.href).searchParams.get('category');
    return data.categories.includes(value) ? value : null;
  }
  function applyCategory(category) {
    for (const [value, button] of filterButtons) {
      button.setAttribute('aria-pressed', String(value === category));
    }
    copyStatus.textContent = '';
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
  copyButton.onclick = async () => {
    const url = categoryUrl(categoryFromUrl()).href;
    try {
      await navigator.clipboard.writeText(url);
      copyStatus.textContent = 'لینک کپی شد';
    } catch {
      copyStatus.textContent = 'لینک را از نوار آدرس مرورگر کپی کن.';
    }
  };
  window.addEventListener('popstate', () => applyCategory(categoryFromUrl()));
  applyCategory(categoryFromUrl());
}
load().catch(() => { byId('status').textContent = 'کاتالوگ بارگذاری نشد. صفحه را دوباره باز کنید.'; });
