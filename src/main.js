import { createClient } from '@supabase/supabase-js';
import './style.css';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

const pages = [
  ['day', '☀', 'Мой день'], ['events', '▦', 'События и напоминания'],
  ['photos', '▧', 'Фотодневник'], ['results', '✎', 'Небольшие итоги дня'],
  ['watched', '▷', 'Что я посмотрела'], ['read', '▤', 'Что я прочитала'],
  ['done', '✓', 'Что я сделала'], ['projects', '◇', 'Большие дела'],
  ['utilities', '⌂', 'Оплата коммунальных услуг'], ['archive', '▣', 'Архив']
];
let currentPage = 'day';
let entries = [];
let user = null;

const app = document.querySelector('#app');
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
}[c]));

function renderAuth(message = '') {
  app.innerHTML = `
    <main class="auth-wrap">
      <section class="auth-card">
        <div class="brand-mark">М</div>
        <p class="eyebrow">Замечай важное. Сохраняй своё.</p>
        <h1>Здесь и сейчас</h1>
        <p class="muted">Войди, чтобы открыть свои записи с любого устройства.</p>
        <form id="auth-form">
          <label>Электронная почта<input name="email" type="email" autocomplete="email" required placeholder="name@example.com"></label>
          <label>Пароль<input name="password" type="password" autocomplete="current-password" minlength="6" required placeholder="Не менее 6 символов"></label>
          <div class="auth-actions"><button class="primary" type="submit">Войти</button><button class="secondary" type="button" id="signup">Создать аккаунт</button></div>
        </form>
        <p class="notice" id="auth-message">${escapeHtml(message)}</p>
      </section>
    </main>`;
  document.querySelector('#auth-form').addEventListener('submit', async e => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const { error } = await supabase.auth.signInWithPassword({
      email: data.get('email'), password: data.get('password')
    });
    if (error) return renderAuth(error.message);
  });
  document.querySelector('#signup').addEventListener('click', async () => {
    const form = document.querySelector('#auth-form');
    const email = form.email.value.trim(), password = form.password.value;
    if (!email || password.length < 6) {
      document.querySelector('#auth-message').textContent = 'Укажи почту и пароль не короче 6 символов.';
      return;
    }
    const { error } = await supabase.auth.signUp({ email, password });
    document.querySelector('#auth-message').textContent = error
      ? error.message
      : 'Проверь почту: если подтверждение включено, перейди по ссылке из письма, затем войди.';
  });
}

function render() {
  const active = pages.find(p => p[0] === currentPage) || pages[0];
  const visible = entries.filter(item => item.section === currentPage);
  app.innerHTML = `
    <div class="app-shell">      
<aside class="sidebar">
  <div class="brand">
    <div class="brand-mark">М</div>
    <div>
      <b>Здесь и сейчас</b>
      <small>личное пространство</small>
    </div>
    <button id="menu-toggle" class="menu-toggle" aria-label="Открыть меню" aria-expanded="false">☰</button>
  </div>

  <nav id="main-nav">
    ${pages.map(([id, icon, label]) => `<button data-page="${id}" class="${id === currentPage ? 'active' : ''}"><span>${icon}</span>${label}</button>`).join('')}
  </nav>

  <div class="side-bottom">
    <span>${escapeHtml(user.email)}</span>
    <button id="logout" class="logout">Выйти</button>
  </div>
</aside>
      <main class="main">
        <header class="top"><div><p class="eyebrow">Личное пространство</p><h1>${active[2]}</h1></div><div class="date">${new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',weekday:'long'}).format(new Date())}</div></header>
        <section class="welcome"><div><h2>Хорошего дня!</h2><p>Твои планы и записи хранятся в личном аккаунте.</p></div><span class="leaf">✿</span></section>
        <section class="panel">
          <form id="entry-form" class="entry-form">
            <label>Новая запись<input name="title" required maxlength="180" placeholder="Напиши, что хочешь сохранить"></label>
            <label>Дата<input name="entry_date" type="date"></label>
            <label>Подробности<textarea name="body" rows="3" placeholder="Дополнительная информация (необязательно)"></textarea></label>
            <button class="primary" type="submit">Сохранить запись</button>
          </form>
        </section>
        <section class="entries">
          <div class="section-head"><h2>Записи</h2><span>${visible.length}</span></div>
          ${visible.length ? visible.map(item => `<article class="entry"><div><h3>${escapeHtml(item.title || 'Без названия')}</h3><p>${escapeHtml(item.content?.body || '')}</p><small>${escapeHtml(item.entry_date || '')}</small></div><button class="delete" data-delete="${item.id}" aria-label="Удалить запись">Удалить</button></article>`).join('') : '<div class="empty">Пока здесь нет записей. Добавь первую запись выше.</div>'}
        </section>
      </main>
    </div>`;
document.querySelectorAll('[data-page]').forEach(button => button.addEventListener('click', async () => {
  currentPage = button.dataset.page;
  await loadEntries();
  render();
}));
document.querySelector('#menu-toggle').addEventListener('click', () => {
  const nav = document.querySelector('#main-nav');
  const toggle = document.querySelector('#menu-toggle');
  const isOpen = nav.classList.toggle('menu-open');
  toggle.setAttribute('aria-expanded', String(isOpen));
  toggle.setAttribute('aria-label', isOpen ? 'Закрыть меню' : 'Открыть меню');
});
  document.querySelector('#logout').addEventListener('click', async () => {
    await supabase.auth.signOut();
  });
  document.querySelector('#entry-form').addEventListener('submit', async e => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const { error } = await supabase.from('planner_entries').insert({
      user_id: user.id, section: currentPage,
      title: data.get('title'), entry_date: data.get('entry_date') || null,
      content: { body: data.get('body') || '' }
    });
    if (error) return alert('Не удалось сохранить запись: ' + error.message);
    await loadEntries(); render();
  });
  document.querySelectorAll('[data-delete]').forEach(button => button.addEventListener('click', async () => {
    if (!confirm('Удалить эту запись?')) return;
    const { error } = await supabase.from('planner_entries').delete().eq('id', button.dataset.delete);
    if (error) return alert('Не удалось удалить запись: ' + error.message);
    await loadEntries(); render();
  }));
}

async function loadEntries() {
  const { data, error } = await supabase.from('planner_entries')
    .select('*').order('created_at', { ascending: false });
  if (error) throw error;
  entries = data || [];
}

supabase.auth.onAuthStateChange(async (_event, session) => {
  user = session?.user || null;
  if (!user) return renderAuth();
  try { await loadEntries(); render(); }
  catch (error) { app.innerHTML = `<main class="auth-wrap"><section class="auth-card"><h2>Не удалось загрузить записи</h2><p>${escapeHtml(error.message)}</p></section></main>`; }
});

async function initializeApp() {
  const { data: { session }, error } = await supabase.auth.getSession();

  if (error) {
    renderAuth(error.message);
    return;
  }

  if (session?.user) {
    user = session.user;
    try {
      await loadEntries();
      render();
    } catch (error) {
      renderAuth(error.message);
    }
  } else {
    renderAuth();
  }
}

initializeApp().catch(error => renderAuth(error.message));
