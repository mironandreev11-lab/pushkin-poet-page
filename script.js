'use strict';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const store = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
  }
};

function fmt(n) {
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace('.', ',') + 'M';
  if (n >= 1e4) return Math.round(n / 1000) + 'K';
  if (n >= 1e3) return (n / 1000).toFixed(1).replace('.', ',') + 'K';
  return String(n);
}

/* ---------- toast ---------- */
const toastEl = $('#toast');
let toastTimer;
function toast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2800);
}

/* ---------- theme ---------- */
const root = document.documentElement;
const themeToggle = $('#themeToggle');

function savedTheme() {
  const stored = store.get('pushkin-theme', null);
  return stored === 'dark' ? 'dark' : 'light';
}
function applyTheme(theme) {
  root.dataset.theme = theme;
  const dark = theme === 'dark';
  themeToggle.innerHTML = `<svg class="icon"><use href="#i-${dark ? 'sun' : 'moon'}"/></svg>`;
  themeToggle.title = dark ? 'Светлая тема' : 'Тёмная тема';
  themeToggle.setAttribute('aria-label', dark ? 'Включить светлую тему' : 'Включить тёмную тему');
}
applyTheme(savedTheme());
themeToggle.addEventListener('click', () => {
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  store.set('pushkin-theme', next);
});

/* ---------- like buttons ---------- */
const likes = new Set(store.get('pushkin-likes', []));
$$('.like-btn').forEach((btn) => {
  const id = btn.dataset.id;
  const base = Number(btn.dataset.count) || 0;
  const count = $('.count', btn);

  const render = () => {
    btn.classList.toggle('liked', likes.has(id));
    count.textContent = fmt(base + (likes.has(id) ? 1 : 0));
    btn.setAttribute('aria-pressed', likes.has(id) ? 'true' : 'false');
  };
  render();

  btn.addEventListener('click', () => {
    if (likes.has(id)) likes.delete(id);
    else {
      likes.add(id);
      btn.classList.add('pop');
      setTimeout(() => btn.classList.remove('pop'), 340);
    }
    store.set('pushkin-likes', Array.from(likes));
    render();
  });
});

/* ---------- expand post text ---------- */
$$('.more-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const text = btn.previousElementSibling;
    const clamped = text.classList.toggle('clamped');
    btn.textContent = clamped ? 'Показать полностью' : 'Свернуть';
  });
});

/* ---------- detailed info ---------- */
const infoMore = $('#infoMore');
const infoExtra = $('#infoExtra');
if (infoMore && infoExtra) {
  infoMore.addEventListener('click', () => {
    const open = infoExtra.hidden;
    infoExtra.hidden = !open;
    infoMore.textContent = open ? 'Скрыть подробную информацию' : 'Показать подробную информацию';
  });
}

/* ---------- friends button ---------- */
const friendBtn = $('#friendBtn');
let isFriend = !!store.get('pushkin-friend', false);

function renderFriend() {
  const friendsCount = isFriend ? 9 : 8;
  const stat = $('.stats .stat b');
  if (stat) stat.textContent = friendsCount;
  const navCount = $('a[href="#friends-card"] .nav-count');
  if (navCount) navCount.textContent = friendsCount;
  friendBtn.classList.toggle('btn-secondary', !isFriend);
  friendBtn.classList.toggle('btn-ghost', isFriend);
  friendBtn.innerHTML = isFriend
    ? '<svg class="icon"><use href="#i-check"/></svg> Вы друзья'
    : '<svg class="icon"><use href="#i-friends"/></svg> Добавить в друзья';
}
renderFriend();
friendBtn.addEventListener('click', () => {
  isFriend = !isFriend;
  store.set('pushkin-friend', isFriend);
  renderFriend();
  toast(isFriend
    ? 'Пушкин принял заявку. Теперь вы в друзьях — не подведите.'
    : 'Пушкин удалил вас из друзей. Эпиграмму он уже написал.');
});

/* ---------- profile menu / copy link ---------- */
const profileMore = $('#profileMore');
const profileMenu = $('#profileMenu');

async function copyLink() {
  try {
    await navigator.clipboard.writeText(location.href);
    toast('Ссылка скопирована. Пушкин польщён.');
  } catch {
    toast('Скопируйте адрес из строки браузера — Пушкин не обидится.');
  }
}

profileMore.addEventListener('click', (e) => {
  e.stopPropagation();
  const open = profileMenu.hidden;
  profileMenu.hidden = !open;
  profileMore.setAttribute('aria-expanded', String(open));
});
document.addEventListener('click', (e) => {
  if (!profileMenu.hidden && !e.target.closest('.menu-wrap')) {
    profileMenu.hidden = true;
    profileMore.setAttribute('aria-expanded', 'false');
  }
});
$('[data-copy]', profileMenu).addEventListener('click', copyLink);
$('[data-share]', profileMenu).addEventListener('click', copyLink);
$('[data-toast]', profileMenu).addEventListener('click', () => {
  profileMenu.hidden = true;
  profileMore.setAttribute('aria-expanded', 'false');
});
/* ---------- wall search & filters ---------- */
const posts = $$('.post');
const wallTabs = $$('.wall-tab');
const wallCount = $('#wallCount');
const searchNote = $('#searchNote');
const searchInput = $('#globalSearch');
const searchClear = $('#searchClear');
const wall = $('#wall');
let activeTab = 'all';
let query = '';

function updateTabs() {
  wallTabs.forEach((tab) => {
    const active = tab.dataset.tab === activeTab;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', active ? 'true' : 'false');
  });
}

function applyFilters() {
  const q = query.toLowerCase();
  let visible = 0;
  posts.forEach((post) => {
    const types = (post.dataset.type || 'life').split(' ');
    const byTab = activeTab === 'all' || types.includes(activeTab);
    const byQuery = !q || post.textContent.toLowerCase().includes(q);
    const show = byTab && byQuery;
    post.hidden = !show;
    if (show) visible += 1;
  });
  wallCount.textContent = String(visible);
  if (q) {
    searchNote.hidden = false;
    searchNote.textContent = visible
      ? `Найдено записей: ${visible} по запросу «${query}»`
      : 'Ничего не найдено. Попробуйте «Онегин», «лицей» или «осень».';
  } else {
    searchNote.hidden = true;
  }
  searchClear.hidden = !query;
}

wallTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    activeTab = tab.dataset.tab;
    updateTabs();
    applyFilters();
  });
});

searchInput.addEventListener('input', () => {
  query = searchInput.value.trim();
  if (query && activeTab !== 'all') {
    activeTab = 'all';
    updateTabs();
  }
  applyFilters();
});

searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    wall.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  if (e.key === 'Escape') {
    searchInput.value = '';
    query = '';
    applyFilters();
  }
});

searchClear.addEventListener('click', () => {
  searchInput.value = '';
  query = '';
  applyFilters();
  searchInput.focus();
});

/* ---------- comments ---------- */
$$('.comment-form').forEach((form) => {
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('input', form);
    const value = input.value.trim();
    if (!value) {
      input.focus();
      return;
    }
    const list = $('.comment-list', form.closest('.comments'));
    const comment = document.createElement('div');
    comment.className = 'comment';

    const avatar = document.createElement('span');
    avatar.className = 'avatar avatar-32 avatar-you';
    avatar.textContent = 'Вы';

    const main = document.createElement('div');
    main.className = 'comment-main';

    const text = document.createElement('div');
    text.className = 'comment-text';
    const author = document.createElement('a');
    author.className = 'comment-author';
    author.href = '#';
    author.textContent = 'Вы';
    author.addEventListener('click', (event) => event.preventDefault());
    text.append(author, document.createTextNode(' ' + value));

    const meta = document.createElement('div');
    meta.className = 'comment-meta';
    meta.textContent = 'только что';

    main.append(text, meta);
    comment.append(avatar, main);
    list.append(comment);
    input.value = '';

    const post = form.closest('.post');
    const counter = post ? $('[data-comment-count]', post) : null;
    if (counter) counter.textContent = String((Number(counter.textContent) || 0) + 1);

    comment.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    toast('Комментарий отправлен. Пушкин уже читает.');
  });
});

/* ---------- photo gallery ---------- */
const galleryImgs = $$('.photo-grid .js-photo');
const postImgs = $$('.post-image .js-photo');
const lightbox = $('#lightbox');
const lbImage = $('#lbImage');
const lbCaption = $('#lbCaption');
const lbCounter = $('#lbCounter');
let galleryIndex = 0;

function openGallery(index) {
  if (!galleryImgs.length) return;
  galleryIndex = (index + galleryImgs.length) % galleryImgs.length;
  const img = galleryImgs[galleryIndex];
  lbImage.src = img.dataset.full || img.src;
  lbImage.alt = img.alt || '';
  lbCaption.textContent = img.dataset.caption || '';
  lbCounter.textContent = `${galleryIndex + 1} / ${galleryImgs.length}`;
  openOverlay(lightbox);
}

galleryImgs.forEach((img, index) => {
  img.parentElement.addEventListener('click', () => openGallery(index));
});

postImgs.forEach((img) => {
  img.addEventListener('click', () => {
    const index = galleryImgs.findIndex((gridImg) => gridImg.dataset.full === img.dataset.full);
    openGallery(index >= 0 ? index : 0);
  });
});

$$('[data-gallery]').forEach((btn) => {
  btn.addEventListener('click', () => openGallery(0));
});

$('#lbClose').addEventListener('click', () => closeOverlay(lightbox));
$('#lbPrev').addEventListener('click', () => openGallery(galleryIndex - 1));
$('#lbNext').addEventListener('click', () => openGallery(galleryIndex + 1));
lightbox.addEventListener('click', (e) => {
  if (e.target === lightbox) closeOverlay(lightbox);
});
/* ---------- overlays ---------- */
function setLock() {
  document.body.classList.toggle('locked', $$('.overlay.open').length > 0);
}
function openOverlay(el) {
  el.classList.add('open');
  el.setAttribute('aria-hidden', 'false');
  setLock();
}
function closeOverlay(el) {
  el.classList.remove('open');
  el.setAttribute('aria-hidden', 'true');
  setLock();
}

/* ---------- chat ---------- */
const chatOverlay = $('#chatOverlay');
const chatBody = $('#chatBody');
const chatForm = $('#chatForm');
const chatInput = $('#chatInput');

function scrollChat() {
  chatBody.scrollTop = chatBody.scrollHeight;
}
function addBubble(text, mine = false) {
  const bubble = document.createElement('div');
  bubble.className = 'bubble' + (mine ? ' me' : '');
  bubble.textContent = text;
  chatBody.append(bubble);
  scrollChat();
  return bubble;
}
function openChat() {
  openOverlay(chatOverlay);
  setTimeout(() => { chatInput.focus(); scrollChat(); }, 60);
}

const fallbackReplies = [
  'Служенье муз не терпит суеты.',
  'И жить торопится, и чувствовать спешит.',
  'Привычка свыше нам дана: замена счастию она.',
  'Тьмы низких истин мне дороже нас возвышающий обман.',
  'Что день грядущий мне готовит?',
  'Всё это было бы смешно, когда бы не было так грустно.',
  'Мой друг, Отчизне посвятим души прекрасные порывы!',
  'О сколько нам открытий чудных готовит просвещенья дух…'
];

function replyTo(message) {
  const t = message.toLowerCase();
  if (/стих|стихот|прочт|почита|рифм/.test(t)) {
    return 'Извольте:\n\nМороз и солнце; день чудесный!\nЕщё ты дремлешь, друг прелестный…\n\nДальше — в моей стене. Там весь текст.';
  }
  if (/дуэл|дантес|смерт|убил|пистолет/.test(t)) {
    return 'Не будем об этом. Я уже имел неосторожность обсуждать это с пистолетом — и, как видите, остался в учебниках.';
  }
  if (/жен|гончаров|натал|любов|влюб/.test(t)) {
    return 'Наталья Николаевна — моя жена. И, поверьте, она прекрасно знает, что я пишу не только ей. Но посвящаю — ей.';
  }
  if (/лицей|царск|учеб|школ/.test(t)) {
    return 'Лицей — это братство. Дельвиг, Пущин, Кюхельбекер. Мы до сих пор пьём за 19 октября — мысленно, но искренне.';
  }
  if (/онегин|татьян|роман/.test(t)) {
    return '«Я к вам пишу — чего же боле?» Лучшее письмо в русской литературе. Моё, конечно. Скромность — не мой жанр.';
  }
  if (/осен|болдин/.test(t)) {
    return 'Осень — моё время. В Болдине за три месяца я написал больше, чем иной за жизнь. И никто не спрашивал, что я ел.';
  }
  if (/деньг|долг|карт|пиков/.test(t)) {
    return 'Карты — да, слабость. Долги — тоже. Зато «Пиковую даму» написал. Хоть какая-то компенсация.';
  }
  if (/свобод|цензур|власт/.test(t)) {
    return 'Свобода — это когда можно писать что думаешь. Цензура — это когда думаешь, что можно писать. Разница существенная.';
  }
  if (/привет|здравств|добрый|хай/.test(t)) {
    return 'И вам здравствуйте. Давно не виделись — века два.';
  }
  if (/спасибо|благодар/.test(t)) {
    return 'Не стоит. Спасибо скажите тем, кто всё ещё читает стихи без повода.';
  }
  return fallbackReplies[Math.floor(Math.random() * fallbackReplies.length)];
}

function scheduleReply(userText) {
  const typing = document.createElement('div');
  typing.className = 'typing';
  typing.innerHTML = '<i></i><i></i><i></i>';
  chatBody.append(typing);
  scrollChat();
  const delay = 750 + Math.random() * 750;
  setTimeout(() => {
    typing.remove();
    addBubble(replyTo(userText));
  }, delay);
}

chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const value = chatInput.value.trim();
  if (!value) return;
  addBubble(value, true);
  chatInput.value = '';
  scheduleReply(value);
});
$('#chatClose').addEventListener('click', () => closeOverlay(chatOverlay));
chatOverlay.addEventListener('click', (e) => {
  if (e.target === chatOverlay) closeOverlay(chatOverlay);
});

/* ---------- chat entry points ---------- */
$('#messageBtn').addEventListener('click', openChat);
$('#topMessages').addEventListener('click', openChat);
$$('[data-chat]').forEach((el) => {
  el.addEventListener('click', (e) => {
    e.preventDefault();
    openChat();
  });
});
$('#congratsBtn').addEventListener('click', () => {
  openChat();
  setTimeout(() => {
    addBubble('Спасибо! 227 лет — а я всё ещё в форме. Стихи, правда, пишу по старинке.');
  }, 500);
});

/* ---------- small interactions ---------- */
$('#topAvatar').addEventListener('click', () => {
  window.scrollTo({ top: 0, behavior: 'smooth' });
});
$('#notifyBtn').addEventListener('click', () => {
  toast('Новых уведомлений нет. С 1837 года — ни одного.');
});
$('#morePosts').addEventListener('click', () => {
  toast('Это все записи. Архив — в собрании сочинений.');
});
$$('.share-btn').forEach((btn) => btn.addEventListener('click', copyLink));
$$('.comment-btn:not(.disabled)').forEach((btn) => {
  btn.addEventListener('click', () => {
    const input = $('.comment-form input', btn.closest('.post'));
    if (!input) return;
    input.focus();
    input.scrollIntoView({ block: 'center', behavior: 'smooth' });
  });
});

document.addEventListener('click', (e) => {
  const target = e.target.closest('[data-toast]');
  if (!target) return;
  if (target.tagName === 'A') e.preventDefault();
  toast(target.dataset.toast);
});

/* ---------- keyboard ---------- */
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (lightbox.classList.contains('open')) closeOverlay(lightbox);
    if (chatOverlay.classList.contains('open')) closeOverlay(chatOverlay);
    if (!profileMenu.hidden) {
      profileMenu.hidden = true;
      profileMore.setAttribute('aria-expanded', 'false');
    }
  }
  if (lightbox.classList.contains('open')) {
    if (e.key === 'ArrowLeft') openGallery(galleryIndex - 1);
    if (e.key === 'ArrowRight') openGallery(galleryIndex + 1);
  }
});

applyFilters();


