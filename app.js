const byId = id => document.getElementById(id);
function element(tag, value) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  return node;
}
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
function renderPalette(data) {
  byId('palette-note').textContent = data.paletteNote;
  const colors = byId('colors');
  const more = byId('more-colors');
  const previewSize = 8;
  for (const color of data.colors) {
    const item = element('div');
    const swatch = element('i');
    swatch.style.backgroundColor = color.hex;
    item.append(swatch, element('small', color.name));
    colors.append(item);
  }
  function expand(open) {
    Array.from(colors.children).forEach((item, index) => {
      item.hidden = !open && index >= previewSize;
    });
    more.setAttribute('aria-expanded', String(open));
    more.textContent = open ? 'نمایش کمتر' : 'دیدن همه‌ی ' + data.colors.length.toLocaleString('fa') + ' رنگ';
  }
  more.hidden = data.colors.length <= previewSize;
  expand(false);
  more.onclick = () => expand(more.getAttribute('aria-expanded') !== 'true');
}

function renderProducts(products) {
  byId('grid').replaceChildren();
  byId('status').textContent = products.length ? '' : 'هنوز محصولی در این دسته ثبت نشده.';
  for (const product of products) {
    const card = element('button');
    card.className = 'card';
    const img = element('img');
    img.src = product.images[0];
    img.alt = '';
    img.loading = 'lazy';
    card.append(img, element('small', product.category + (product.demo ? ' · طرح نمونه' : '')), element('strong', product.name));
    card.onclick = () => showProduct(product);
    byId('grid').append(card);
  }
}

async function load() {
  const response = await fetch('catalog.json', { cache: 'no-cache' });
  if (!response.ok) throw Error();
  const data = await response.json();
  renderPalette(data);
  const filters = byId('filters');
  for (const category of [null, ...data.categories]) {
    const button = element('button', category ?? 'همه');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(category === null));
    button.onclick = () => {
      for (const item of filters.children) {
        item.setAttribute('aria-pressed', String(item === button));
      }
      renderProducts(category === null ? data.products : data.products.filter(p => p.category === category));
    };
    filters.append(button);
  }
  renderProducts(data.products);
}
load().catch(() => { byId('status').textContent = 'کاتالوگ بارگذاری نشد. صفحه را دوباره باز کنید.'; });
