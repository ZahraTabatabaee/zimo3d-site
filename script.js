// عکس هر محصول را در assets/products/ بگذار و مسیرش را در image وارد کن.
// برای ساخت محصول تازه، یک خط جدید با همین الگو به آرایه اضافه کن.
const products = [
  { title: 'گلدان موج', category: 'home', categoryLabel: 'خانه', colors: 'سفید، آبی آسمانی', price: '۴۹۰٬۰۰۰ تومان', description: 'فرمی نرم و آرام برای گل‌های کوچک و شاخه‌های خشک؛ مناسب میز، شلف و کنج‌های روشن خانه.', image: '', art: 'vase', bg: '#69c8ee' },
  { title: 'چراغ هاله', category: 'home', categoryLabel: 'خانه', colors: 'زرد، مشکی', price: '۷۹۰٬۰۰۰ تومان', description: 'چراغ رومیزی با نور ملایم برای ساعت‌های آرام عصر و فضای دنج خانه.', image: '', art: 'lamp', bg: '#ffffff' },
  { title: 'سینی آفتاب', category: 'gift', categoryLabel: 'هدیه', colors: 'زرد، آبی آسمانی', price: '۳۹۰٬۰۰۰ تومان', description: 'یک سینی خوش‌فرم برای سرو، نظم‌دادن و هدیه‌دادن؛ ساده و پرکاربرد.', image: '', art: 'tray', bg: '#69c8ee' },
  { title: 'نظم‌دهنده', category: 'desk', categoryLabel: 'میز کار', colors: 'مشکی، سفید', price: '۲۹۰٬۰۰۰ تومان', description: 'برای قلم‌ها و ابزارهای کوچک روی میز؛ تا تمرکزت فقط روی کار بماند.', image: '', art: 'holder', bg: '#ffe34d' },
  { title: 'قاب لحظه', category: 'gift', categoryLabel: 'هدیه', colors: 'آبی آسمانی، زرد', price: '۳۴۰٬۰۰۰ تومان', description: 'قابی کوچک برای عکس، کارت یا یادگاری‌هایی که دوست داری همیشه جلوی چشمت باشند.', image: '', art: 'frame', bg: '#ffffff' },
  { title: 'شمع غروب', category: 'home', categoryLabel: 'خانه', colors: 'آبی آسمانی، زرد', price: '۲۲۰٬۰۰۰ تومان', description: 'شمعی برای ساختن چند دقیقه سکوت؛ یک همراه گرم برای انتهای روز.', image: '', art: 'candle', bg: '#ffe34d' }
];

const grid = document.querySelector('#products-grid');
const dialog = document.querySelector('#product-dialog');
const dialogArt = document.querySelector('#dialog-art');

function renderProducts(filter = 'all') {
  grid.innerHTML = products.map((product, index) => `
    <button class="product-card ${filter !== 'all' && filter !== product.category ? 'hidden' : ''}" data-index="${index}">
      <div class="product-art" style="--card-bg:${product.bg}">${product.image ? `<img src="${product.image}" alt="${product.title}" />` : `<div class="object ${product.art}"></div>`}</div>
      <div class="card-meta"><div><h3>${product.title}</h3><p>${product.categoryLabel}</p></div><div class="card-side"><strong>${product.price}</strong><span>جزئیات ←</span></div></div>
    </button>`).join('');
}

function openProduct(product) {
  dialogArt.innerHTML = product.image ? `<img src="${product.image}" alt="${product.title}" />` : `<div class="object ${product.art}"></div>`;
  dialogArt.style.setProperty('--card-bg', product.bg);
  document.querySelector('#dialog-category').textContent = product.categoryLabel;
  document.querySelector('#dialog-title').textContent = product.title;
  document.querySelector('#dialog-description').textContent = product.description;
  document.querySelector('#dialog-colors').textContent = product.colors;
  document.querySelector('#dialog-price').textContent = product.price;
  dialog.showModal();
}

renderProducts();
grid.addEventListener('click', event => {
  const card = event.target.closest('.product-card');
  if (card) openProduct(products[card.dataset.index]);
});
document.querySelectorAll('.filter').forEach(button => button.addEventListener('click', () => {
  document.querySelector('.filter.active').classList.remove('active');
  button.classList.add('active');
  renderProducts(button.dataset.filter);
}));
document.querySelector('.dialog-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
const menuButton = document.querySelector('.menu-button');
menuButton.addEventListener('click', () => {
  const nav = document.querySelector('.main-nav');
  nav.classList.toggle('open');
  menuButton.setAttribute('aria-expanded', nav.classList.contains('open'));
});
document.querySelectorAll('.main-nav a').forEach(link => link.addEventListener('click', () => document.querySelector('.main-nav').classList.remove('open')));

