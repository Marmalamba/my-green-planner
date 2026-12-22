
import { createClient } from '@supabase/supabase-js';
import './style.css';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

const pages = [
  ['day', '☀', 'Мой день'],
  ['events', '▦', 'События и напоминания'],
  ['photos', '▧', 'Фотодневник'],
  ['results', '✎', 'Небольшие итоги дня'],
  ['watched', '▷', 'Что я посмотрела'],
  ['read', '▤', 'Что я прочитала'],
  ['done', '✓', 'Что я сделала'],
  ['projects', '◇', 'Большие дела'],
  ['utilities', '⌂', 'Оплата коммунальных услуг'],
  ['archive', '▣', 'Архив']
];

const pageDescriptions = {
  day: 'Задачи, планы и этапы дня',
  events: 'Дни рождения, встречи и напоминания',
  photos: 'Фотографии и короткие заметки',
  results: 'Несколько строк о прошедшем дне',
  watched: 'Фильмы, сериалы и другие просмотры',
  read: 'Книги и прочитанные материалы',
  done: 'То, что удалось сделать',
  projects: 'Поездки, планы и большие задачи',
  utilities: 'Начисления и оплата двух квартир',
  archive: 'Сохранённые записи за прошлое время'
};

const stages = [
  ['morning', 'Утро'],
  ['day', 'День'],
  ['evening', 'Вечер']
];

let currentPage = 'home';
let entries = [];
let user = null;
let photoUrls = {};

const app = document.querySelector('#app');

const escapeHtml = value =>
  String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

function localDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDate(value) {
  if (!value) return '';
  const [year, month, day] = value.split('-').map(Number);
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    weekday: 'long'
  }).format(new Date(year, month - 1, day));
}

function formatShortDate(value) {
  if (!value) return '';
  const [year, month, day] = value.split('-').map(Number);
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(new Date(year, month - 1, day));
}

function getTasks() {
  return entries.filter(item =>
    item.section === 'day' && item.content?.kind === 'task'
  );
}

function getEvents() {
  return entries.filter(item =>
    item.section === 'events' && item.content?.kind === 'event'
  );
}

async function compressPhoto(file) {
  if (!file.type.startsWith('image/')) {
    throw new Error('Выбери файл изображения.');
  }

  if (file.type === 'image/gif') {
    throw new Error('GIF пока не поддерживается. Выбери JPG, PNG или WebP.');
  }

  let image;
  let objectUrl = '';

  try {
    try {
      image = await createImageBitmap(file);
    } catch {
      objectUrl = URL.createObjectURL(file);
      image = await new Promise((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error('Браузер не смог открыть этот формат. Попробуй выбрать фотографию в JPG.'));
        element.src = objectUrl;
      });
    }

    const width = image.width || image.naturalWidth;
    const height = image.height || image.naturalHeight;
    const maxSide = 1200;
    const scale = Math.min(1, maxSide / Math.max(width, height));
    const canvas = document.createElement('canvas');

    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));

    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Не удалось обработать изображение в браузере.');
    }

    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    return await new Promise((resolve, reject) => {
      canvas.toBlob(result => {
        if (result) resolve(result);
        else reject(new Error('Не удалось сжать фотографию.'));
      }, 'image/webp', 0.72);
    });
  } finally {
    if (image && typeof image.close === 'function') image.close();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

async function loadPhotoUrls() {
  photoUrls = {};
  const photos = entries.filter(item =>
    item.section === 'photos' && item.content?.kind === 'photo' && item.content?.path
  );

  if (!photos.length) return;

  const paths = photos.map(item => item.content.path);
  const { data, error } = await supabase.storage
    .from('planner-photos')
    .createSignedUrls(paths, 60 * 60);

  if (error) {
    console.error('Не удалось получить ссылки на фотографии:', error.message);
    return;
  }

  (data || []).forEach((result, index) => {
    if (result?.signedUrl) {
      photoUrls[photos[index].id] = result.signedUrl;
    }
  });
}

function renderPhotos() {
  const photos = entries
    .filter(item => item.section === 'photos' && item.content?.kind === 'photo')
    .sort((a, b) =>
      (b.entry_date || '').localeCompare(a.entry_date || '') ||
      (b.created_at || '').localeCompare(a.created_at || '')
    );

  return `
    <section class="panel photo-panel">
      <h2>Добавить фотографии</h2>
      <p class="photo-help">Фотографии автоматически уменьшаются и сохраняются в формате WebP.</p>
      <form id="photo-form" class="entry-form">
        <label>Выбрать фотографии
          <input name="photos" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple required>
        </label>
        <label>Дата
          <input name="entry_date" type="date" value="${localDate()}" required>
        </label>
        <label>Краткая заметка
          <textarea name="body" rows="2" maxlength="500" placeholder="Что хочется сохранить об этом дне?"></textarea>
        </label>
        <p class="photo-help">Можно выбрать несколько фотографий. Каждая будет сохранена отдельной записью.</p>
        <button class="primary" type="submit">Загрузить фотографии</button>
      </form>
    </section>

    <section class="entries photo-gallery-section">
      <div class="section-head">
        <h2>Мой фотодневник</h2>
        <span>${photos.length} фото</span>
      </div>
      ${photos.length
        ? `<div class="photo-gallery">
            ${photos.map(item => `
              <article class="photo-card">
                ${photoUrls[item.id]
                  ? `<button class="photo-open" type="button" data-photo-id="${item.id}" aria-label="Открыть фотографию">
                      <img src="${photoUrls[item.id]}" alt="Фотография из дневника" loading="lazy" decoding="async">
                    </button>`
                  : '<div class="photo-unavailable">Фотография временно недоступна</div>'}
                <button class="photo-delete" type="button" data-delete="${item.id}" aria-label="Удалить фотографию" title="Удалить">×</button>
                <div class="photo-card-info">
                  <small>${escapeHtml(formatShortDate(item.entry_date))}</small>
                  ${item.content?.body ? `<p>${escapeHtml(item.content.body)}</p>` : ''}
                </div>
              </article>
            `).join('')}
          </div>`
        : '<div class="empty">Фотографий пока нет. Добавь первую запись выше.</div>'}
    </section>`;
}

function openPhotoViewer(url) {
  const overlay = document.createElement('div');
  overlay.className = 'photo-viewer';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Просмотр фотографии');

  const image = document.createElement('img');
  image.src = url;
  image.alt = 'Фотография из фотодневника';

  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'photo-viewer-close';
  closeButton.textContent = '×';
  closeButton.setAttribute('aria-label', 'Закрыть просмотр');

  const close = () => {
    overlay.remove();
    document.removeEventListener('keydown', onKeyDown);
  };

  const onKeyDown = event => {
    if (event.key === 'Escape') close();
  };

  closeButton.addEventListener('click', close);
  overlay.addEventListener('click', event => {
    if (event.target === overlay) close();
  });

  overlay.append(image, closeButton);
  document.body.append(overlay);
  document.addEventListener('keydown', onKeyDown);
  closeButton.focus();
}

function getNextOccurrence(item) {
  const content = item.content || {};
  const originalDate = item.entry_date;

  if (!originalDate) return null;

  const today = localDate();
  const repeat = content.repeat || 'once';

  if (repeat === 'once') {
    return originalDate >= today ? originalDate : null;
  }

  const [year, month, day] = originalDate.split('-').map(Number);
  const current = new Date();
  const currentYear = current.getFullYear();
  const currentMonth = current.getMonth() + 1;

  if (repeat === 'yearly') {
    let candidate = `${currentYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

    if (candidate < today) {
      candidate = `${currentYear + 1}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }

    return candidate;
  }

  if (repeat === 'monthly') {
    let candidateYear = currentYear;
    let candidateMonth = currentMonth;
    let candidate = '';

    for (let i = 0; i < 24; i++) {
      const lastDay = new Date(candidateYear, candidateMonth, 0).getDate();
      const actualDay = Math.min(day, lastDay);

      candidate = `${candidateYear}-${String(candidateMonth).padStart(2, '0')}-${String(actualDay).padStart(2, '0')}`;

      if (candidate >= today) return candidate;

      candidateMonth++;

      if (candidateMonth > 12) {
        candidateMonth = 1;
        candidateYear++;
      }
    }
  }

  return originalDate >= today ? originalDate : null;
}

function getReminderDate(eventDate, reminder) {
  const [year, month, day] = eventDate.split('-').map(Number);
  const date = new Date(year, month - 1, day);

  if (reminder === 'week') date.setDate(date.getDate() - 7);
  if (reminder === 'day') date.setDate(date.getDate() - 1);

  return localDate(date);
}

function getDueReminders() {
  const today = localDate();

  return getEvents()
    .map(item => {
      const date = getNextOccurrence(item);
      if (!date) return null;

      const reminder = item.content?.reminder || 'day';
      const reminderDate = getReminderDate(date, reminder);

      if (reminderDate > today) return null;

      return {
        ...item,
        nextDate: date,
        reminderDate
      };
    })
    .filter(Boolean)
    .sort((a, b) =>
      a.nextDate.localeCompare(b.nextDate)
    );
}

function renderAuth(message = '') {
  app.innerHTML = `
    <main class="auth-wrap">
      <section class="auth-card">
        <img class="brand-mark" src="/eto-plan-icon.png" alt="Кролик" style="object-fit: cover; padding: 0;">
        <h1>Здесь и сейчас</h1>
        <p class="eyebrow">Замечай важное. Сохраняй своё.</p>
        <p class="muted">Войди, чтобы открыть свои записи с любого устройства.</p>
        <form id="auth-form">
          <label>Электронная почта
            <input name="email" type="email" autocomplete="email" required placeholder="name@example.com">
          </label>
          <label>Пароль
            <input name="password" type="password" autocomplete="current-password" minlength="6" required placeholder="Не менее 6 символов">
          </label>
          <div class="auth-actions">
            <button class="primary" type="submit">Войти</button>
            <button class="secondary" type="button" id="signup">Создать аккаунт</button>
          </div>
        </form>
        <p class="notice" id="auth-message">${escapeHtml(message)}</p>
      </section>
    </main>`;

  document.querySelector('#auth-form').addEventListener('submit', async e => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);

    const { error } = await supabase.auth.signInWithPassword({
      email: data.get('email'),
      password: data.get('password')
    });

    if (error) renderAuth(error.message);
  });

  document.querySelector('#signup').addEventListener('click', async () => {
    const form = document.querySelector('#auth-form');
    const email = form.email.value.trim();
    const password = form.password.value;

    if (!email || password.length < 6) {
      document.querySelector('#auth-message').textContent =
        'Укажи почту и пароль не короче 6 символов.';
      return;
    }

    const { error } = await supabase.auth.signUp({ email, password });

    document.querySelector('#auth-message').textContent = error
      ? error.message
      : 'Проверь почту: если подтверждение включено, перейди по ссылке из письма, затем войди.';
  });
}

function renderTask(item) {
  const content = item.content || {};

  return `
    <article class="entry day-task ${content.completed ? 'task-completed' : ''}">
      <label class="task-check">
        <input
          type="checkbox"
          data-complete="${item.id}"
          ${content.completed ? 'checked' : ''}
          aria-label="Отметить выполнение"
        >
      </label>
      <div class="task-info">
        <h3>${escapeHtml(item.title || 'Без названия')}</h3>
        ${content.body ? `<p>${escapeHtml(content.body)}</p>` : ''}
        <small>
          ${escapeHtml(content.time || 'Время не указано')}
          · ${escapeHtml(stages.find(s => s[0] === content.stage)?.[1] || 'Без этапа')}
        </small>
      </div>
      <button class="delete" data-delete="${item.id}" aria-label="Удалить задачу">Удалить</button>
    </article>`;
}

function renderTaskGroup(title, tasks) {
  const completed = tasks.filter(task => task.content?.completed).length;

  return `
    <section class="task-group">
      <div class="section-head">
        <h2>${title}</h2>
        <span>${completed} из ${tasks.length}</span>
      </div>
      ${tasks.length
        ? tasks.map(renderTask).join('')
        : '<div class="empty">Задач пока нет.</div>'}
    </section>`;
}

function renderDay() {
  const today = localDate();

  const tasks = getTasks()
    .filter(task => task.entry_date >= today)
    .sort((a, b) =>
      a.entry_date.localeCompare(b.entry_date) ||
      (a.content?.time || '99:99').localeCompare(b.content?.time || '99:99')
    );

  const todayTasks = tasks.filter(task => task.entry_date === today);
  const upcoming = tasks.filter(task => task.entry_date > today);
  const completed = todayTasks.filter(task => task.content?.completed).length;
  const progress = todayTasks.length
    ? Math.round(completed / todayTasks.length * 100)
    : 0;

  const groups = stages.map(([id, label]) => {
    const group = todayTasks.filter(task => task.content?.stage === id);
    return `
      <div class="agenda-stage">
        <div class="agenda-stage-title">
          <h3>${label}</h3>
          <span>${group.filter(task => task.content?.completed).length} из ${group.length}</span>
        </div>
        ${group.length
          ? group.map(renderTask).join('')
          : '<p class="agenda-empty">Задач пока нет</p>'}
      </div>`;
  }).join('');

  const dates = [...new Set(upcoming.map(task => task.entry_date))];

  return `
    <section class="day-progress compact-progress">
      <div class="section-head">
        <h2>План на сегодня</h2>
        <span>${completed} из ${todayTasks.length} выполнено</span>
      </div>
      <div class="progress-track">
        <div class="progress-fill" style="width:${progress}%"></div>
      </div>
    </section>

    <section class="panel day-panel compact-day-panel">
      <h2>Добавить задачу</h2>
      <form id="task-form" class="task-form compact-task-form">
        <label>Что нужно сделать?
          <input name="title" required maxlength="180" placeholder="Например, сходить в магазин">
        </label>
        <div class="task-fields">
          <label>Дата
            <input name="entry_date" type="date" value="${today}" required>
          </label>
          <label>Время
            <input name="time" type="time">
          </label>
          <label>Этап дня
            <select name="stage">
              <option value="morning">Утро</option>
              <option value="day" selected>День</option>
              <option value="evening">Вечер</option>
            </select>
          </label>
        </div>
        <label>Подробности
          <textarea name="body" rows="1" placeholder="Дополнительная информация (необязательно)"></textarea>
        </label>
        <button class="primary" type="submit">+ Добавить задачу</button>
      </form>
    </section>

    <section class="entries day-agenda">
      ${groups}
    </section>

    <section class="entries upcoming-entries compact-upcoming">
      <div class="section-head">
        <h2>Ближайшие дни</h2>
        <span>${upcoming.length} задач</span>
      </div>
      ${dates.length
        ? dates.map(date => `
            <div class="upcoming-day">
              <h3>${escapeHtml(formatDate(date))}</h3>
              ${upcoming.filter(task => task.entry_date === date).map(renderTask).join('')}
            </div>
          `).join('')
        : '<p class="agenda-empty">Предстоящих задач пока нет</p>'}
    </section>`;
}

function renderEvent(item) {
  const content = item.content || {};
  const date = getNextOccurrence(item);

  const repeatLabels = {
    once: 'Один раз',
    yearly: 'Каждый год',
    monthly: 'Каждый месяц'
  };

  const reminderLabels = {
    week: 'За неделю',
    day: 'За день',
    today: 'В день события'
  };

  return `
    <article class="entry event-entry">
      <div>
        <h3>${escapeHtml(item.title || 'Без названия')}</h3>
        <p>
          ${escapeHtml(formatShortDate(date || item.entry_date))}
          ${content.time ? ' · ' + escapeHtml(content.time) : ''}
        </p>
        ${content.place ? `<p>Место: ${escapeHtml(content.place)}</p>` : ''}
        ${content.body ? `<p>${escapeHtml(content.body)}</p>` : ''}
        <small>
          ${escapeHtml(repeatLabels[content.repeat] || 'Один раз')}
          · напоминание: ${escapeHtml(reminderLabels[content.reminder] || 'За день')}
        </small>
      </div>
      <button class="delete" data-delete="${item.id}" aria-label="Удалить событие">Удалить</button>
    </article>`;
}

function renderEvents() {
  const events = getEvents()
    .map(item => ({
      ...item,
      nextDate: getNextOccurrence(item)
    }))
    .filter(item => item.nextDate)
    .sort((a, b) => a.nextDate.localeCompare(b.nextDate));

  const reminders = getDueReminders();

  return `
    ${reminders.length ? `
      <section class="panel">
        <h2>Напоминания</h2>
        ${reminders.map(item => `
          <article class="entry">
            <div>
              <h3>${escapeHtml(item.title)}</h3>
              <p>Событие: ${escapeHtml(formatShortDate(item.nextDate))}</p>
              <small>Пора вспомнить об этом событии.</small>
            </div>
          </article>
        `).join('')}
      </section>
    ` : ''}

    <section class="panel">
      <h2>Добавить событие</h2>
      <form id="event-form" class="entry-form">
        <label>Название события
          <input name="title" required maxlength="180" placeholder="Например, день рождения">
        </label>

        <div class="task-fields">
          <label>Дата
            <input name="entry_date" type="date" value="${localDate()}" required>
          </label>
          <label>Время
            <input name="time" type="time">
          </label>
        </div>

        <label>Место
          <input name="place" maxlength="180" placeholder="Адрес или название места">
        </label>

        <label>Подробности
          <textarea name="body" rows="2" placeholder="Дополнительная информация"></textarea>
        </label>

        <div class="task-fields">
          <label>Напомнить
            <select name="reminder">
              <option value="week">За неделю</option>
              <option value="day" selected>За день</option>
              <option value="today">В день события</option>
            </select>
          </label>

          <label>Повторение
            <select name="repeat">
              <option value="once" selected>Однократно</option>
              <option value="yearly">Ежегодно</option>
              <option value="monthly">Ежемесячно</option>
            </select>
          </label>
        </div>

        <button class="primary" type="submit">+ Добавить событие</button>
      </form>
    </section>

    <section class="entries">
      <div class="section-head">
        <h2>Предстоящие события</h2>
        <span>${events.length}</span>
      </div>

      ${events.length
        ? events.map(renderEvent).join('')
        : '<div class="empty">Пока нет предстоящих событий. Добавь первое событие выше.</div>'}
    </section>`;
}

function renderHome() {
  return `
    <div class="home-layout">
      <header class="home-header">
        <div class="home-brand">
          <img class="home-brand-mark" src="/eto-plan-icon.png" alt="Кролик">
          <div>
            <p class="eyebrow">Личное пространство</p>
            <h1>Здесь и сейчас</h1>
            <p class="home-tagline">Замечай важное. Сохраняй своё.</p>
          </div>
        </div>
        <div class="home-account">
          <span class="home-date">${escapeHtml(formatDate(localDate()))}</span>
          <span class="home-email">${escapeHtml(user.email)}</span>
          <button id="logout" class="logout-button" type="button">Выйти</button>
        </div>
      </header>

      <section class="home-intro">
        <h2>Твоё пространство</h2>
        <p>Выбери раздел, чтобы добавить запись или вернуться к своим планам.</p>
      </section>

      <section class="dashboard-grid" aria-label="Разделы планировщика">
        ${pages.map(([id, icon, label]) => `
          <button class="section-card" type="button" data-page="${id}">
            <span class="section-card-icon" aria-hidden="true">${icon}</span>
            <span class="section-card-title">${label}</span>
            <span class="section-card-description">${pageDescriptions[id]}</span>
            <span class="section-card-arrow" aria-hidden="true">↗</span>
          </button>
        `).join('')}
      </section>

      <footer class="home-footer">Твои записи доступны после входа с любого устройства.</footer>
    </div>`;
}

function render() {
  if (currentPage === 'home') {
    app.innerHTML = `<main class="app-shell">${renderHome()}</main>`;

    document.querySelectorAll('[data-page]').forEach(button => {
      button.addEventListener('click', () => {
        currentPage = button.dataset.page;
        render();
        window.scrollTo(0, 0);
      });
    });

    document.querySelector('#logout').addEventListener('click', async () => {
      await supabase.auth.signOut();
    });
    return;
  }

  const active = pages.find(p => p[0] === currentPage) || pages[0];
  const visible = entries.filter(item => item.section === currentPage);

  app.innerHTML = `
    <main class="app-shell">
      <div class="section-layout">
        <header class="section-header">
          <button id="back-home" class="back-home" type="button">← Все разделы</button>
          <div class="section-header-account">
            <span>${escapeHtml(formatDate(localDate()))}</span>
            <button id="logout" class="logout-button" type="button">Выйти</button>
          </div>
        </header>

        <header class="top">
          <div>
            <p class="eyebrow">Здесь и сейчас</p>
            <h1>${active[2]}</h1>
          </div>
        </header>

        ${currentPage === 'day'
          ? renderDay()
          : currentPage === 'events'
            ? renderEvents()
            : currentPage === 'photos'
              ? renderPhotos()
              : `
              <section class="welcome">
                <div>
                  <h2>Хорошего дня!</h2>
                  <p>Твои планы и записи хранятся в личном аккаунте.</p>
                </div>
                <span class="leaf">✿</span>
              </section>
              <section class="panel">
                <form id="entry-form" class="entry-form">
                  <label>Новая запись
                    <input name="title" required maxlength="180" placeholder="Напиши, что хочешь сохранить">
                  </label>
                  <label>Дата
                    <input name="entry_date" type="date">
                  </label>
                  <label>Подробности
                    <textarea name="body" rows="3" placeholder="Дополнительная информация (необязательно)"></textarea>
                  </label>
                  <button class="primary" type="submit">Сохранить запись</button>
                </form>
              </section>
              <section class="entries">
                <div class="section-head">
                  <h2>Записи</h2>
                  <span>${visible.length}</span>
                </div>
                ${visible.length
                  ? visible.map(item => `
                      <article class="entry">
                        <div>
                          <h3>${escapeHtml(item.title || 'Без названия')}</h3>
                          <p>${escapeHtml(item.content?.body || '')}</p>
                          <small>${escapeHtml(item.entry_date || '')}</small>
                        </div>
                        <button class="delete" data-delete="${item.id}" aria-label="Удалить запись">Удалить</button>
                      </article>
                    `).join('')
                  : '<div class="empty">Пока здесь нет записей. Добавь первую запись выше.</div>'}
              </section>`}
      </div>
    </main>`;

  document.querySelector('#back-home').addEventListener('click', () => {
    currentPage = 'home';
    render();
    window.scrollTo(0, 0);
  });

  document.querySelector('#logout').addEventListener('click', async () => {
    await supabase.auth.signOut();
  });

  document.querySelectorAll('[data-photo-id]').forEach(button => {
    button.addEventListener('click', () => {
      const url = photoUrls[button.dataset.photoId];
      if (url) openPhotoViewer(url);
    });
  });

  if (currentPage === 'day') {
    document.querySelector('#task-form').addEventListener('submit', async e => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);

      const { error } = await supabase.from('planner_entries').insert({
        user_id: user.id,
        section: 'day',
        title: data.get('title'),
        entry_date: data.get('entry_date'),
        content: {
          kind: 'task',
          time: data.get('time') || '',
          stage: data.get('stage'),
          body: data.get('body') || '',
          completed: false
        }
      });

      if (error) return alert('Не удалось добавить задачу: ' + error.message);

      await loadEntries();
      render();
    });

    document.querySelectorAll('[data-complete]').forEach(input => {
      input.addEventListener('change', async () => {
        const item = entries.find(entry => entry.id === input.dataset.complete);
        if (!item) return;

        const { error } = await supabase.from('planner_entries')
          .update({
            content: {
              ...item.content,
              completed: input.checked
            }
          })
          .eq('id', item.id);

        if (error) {
          alert('Не удалось обновить задачу: ' + error.message);
          return;
        }

        await loadEntries();
        render();
      });
    });
  } else if (currentPage === 'events') {
    document.querySelector('#event-form').addEventListener('submit', async e => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);

      const { error } = await supabase.from('planner_entries').insert({
        user_id: user.id,
        section: 'events',
        title: data.get('title'),
        entry_date: data.get('entry_date'),
        content: {
          kind: 'event',
          time: data.get('time') || '',
          place: data.get('place') || '',
          body: data.get('body') || '',
          reminder: data.get('reminder'),
          repeat: data.get('repeat')
        }
      });

      if (error) return alert('Не удалось добавить событие: ' + error.message);

      await loadEntries();
      render();
    });
  } else if (currentPage === 'photos') {
    document.querySelector('#photo-form').addEventListener('submit', async e => {
      e.preventDefault();
      const form = e.currentTarget;
      const data = new FormData(form);
      const files = Array.from(data.getAll('photos')).filter(file => file instanceof File && file.size);

      if (!files.length) {
        alert('Выбери хотя бы одну фотографию.');
        return;
      }

      const submitButton = form.querySelector('button[type="submit"]');
      submitButton.disabled = true;
      submitButton.textContent = 'Загрузка...';

      try {
        for (const file of files) {
          const blob = await compressPhoto(file);
          const path = `${user.id}/${crypto.randomUUID()}.webp`;

          const { error: uploadError } = await supabase.storage
            .from('planner-photos')
            .upload(path, blob, {
              contentType: 'image/webp',
              upsert: false
            });

          if (uploadError) {
            throw new Error(`Не удалось загрузить «${file.name}»: ${uploadError.message}`);
          }

          const body = String(data.get('body') || '').trim();

          const { error: insertError } = await supabase.from('planner_entries').insert({
            user_id: user.id,
            section: 'photos',
            title: '',
            entry_date: data.get('entry_date') || localDate(),
            content: {
              kind: 'photo',
              path,
              body
            }
          });

          if (insertError) {
            await supabase.storage.from('planner-photos').remove([path]);
            throw new Error(`Файл загружен, но запись не сохранилась: ${insertError.message}`);
          }
        }

        await loadEntries();
        render();
      } catch (error) {
        alert(error.message || 'Не удалось загрузить фотографии.');
        submitButton.disabled = false;
        submitButton.textContent = 'Загрузить фотографии';
      }
    });
  } else {
    document.querySelector('#entry-form').addEventListener('submit', async e => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);

      const { error } = await supabase.from('planner_entries').insert({
        user_id: user.id,
        section: currentPage,
        title: data.get('title'),
        entry_date: data.get('entry_date') || null,
        content: { body: data.get('body') || '' }
      });

      if (error) return alert('Не удалось сохранить запись: ' + error.message);

      await loadEntries();
      render();
    });
  }

  document.querySelectorAll('[data-delete]').forEach(button => {
    button.addEventListener('click', async () => {
      if (!confirm('Удалить эту запись?')) return;

      const item = entries.find(entry => entry.id === button.dataset.delete);
      if (!item) return;

      if (item.section === 'photos' && item.content?.path) {
        const { error: storageError } = await supabase.storage
          .from('planner-photos')
          .remove([item.content.path]);

        if (storageError) {
          alert('Не удалось удалить фотографию из хранилища: ' + storageError.message);
          return;
        }
      }

      const { error } = await supabase.from('planner_entries')
        .delete()
        .eq('id', button.dataset.delete);

      if (error) return alert('Не удалось удалить запись: ' + error.message);

      await loadEntries();
      render();
    });
  });
}

async function loadEntries() {
  const { data, error } = await supabase.from('planner_entries')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;
  entries = data || [];
  await loadPhotoUrls();
}

supabase.auth.onAuthStateChange(async (_event, session) => {
  user = session?.user || null;

  if (!user) {
    currentPage = 'home';
    renderAuth();
    return;
  }

  try {
    await loadEntries();
    render();
  } catch (error) {
    app.innerHTML = `
      <main class="auth-wrap">
        <section class="auth-card">
          <h2>Не удалось загрузить записи</h2>
          <p>${escapeHtml(error.message)}</p>
        </section>
      </main>`;
  }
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

import { createClient } from '@supabase/supabase-js';
import './style.css';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

const pages = [
  ['day', '☀', 'Мой день'],
  ['events', '▦', 'События и напоминания'],
  ['photos', '▧', 'Фотодневник'],
  ['results', '✎', 'Небольшие итоги дня'],
  ['watched', '▷', 'Что я посмотрела'],
  ['read', '▤', 'Что я прочитала'],
  ['done', '✓', 'Что я сделала'],
  ['projects', '◇', 'Большие дела'],
  ['utilities', '⌂', 'Оплата коммунальных услуг'],
  ['archive', '▣', 'Архив']
];

const stages = [
  ['morning', 'Утро'],
  ['day', 'День'],
  ['evening', 'Вечер']
];

let currentPage = 'day';
let entries = [];
let user = null;
let photoUrls = {};

const app = document.querySelector('#app');

const escapeHtml = value =>
  String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

function localDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDate(value) {
  if (!value) return '';
  const [year, month, day] = value.split('-').map(Number);
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    weekday: 'long'
  }).format(new Date(year, month - 1, day));
}

function formatShortDate(value) {
  if (!value) return '';
  const [year, month, day] = value.split('-').map(Number);
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(new Date(year, month - 1, day));
}

function getTasks() {
  return entries.filter(item =>
    item.section === 'day' && item.content?.kind === 'task'
  );
}

function getEvents() {
  return entries.filter(item =>
    item.section === 'events' && item.content?.kind === 'event'
  );
}

async function compressPhoto(file) {
  if (!file.type.startsWith('image/')) {
    throw new Error('Выбери файл изображения.');
  }

  if (file.type === 'image/gif') {
    throw new Error('GIF пока не поддерживается. Выбери JPG, PNG или WebP.');
  }

  let image;
  let objectUrl = '';

  try {
    try {
      image = await createImageBitmap(file);
    } catch {
      objectUrl = URL.createObjectURL(file);
      image = await new Promise((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error('Телефон не смог открыть этот формат фотографии. Попробуй сохранить фото как JPG.'));
        element.src = objectUrl;
      });
    }

    const width = image.width || image.naturalWidth;
    const height = image.height || image.naturalHeight;
    const maxSide = 1200;
    const scale = Math.min(1, maxSide / Math.max(width, height));
    const canvas = document.createElement('canvas');

    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));

    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Не удалось обработать изображение в браузере.');
    }

    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(result => {
        if (result) resolve(result);
        else reject(new Error('Не удалось сжать фотографию.'));
      }, 'image/webp', 0.72);
    });

    return blob;
  } finally {
    if (image && typeof image.close === 'function') image.close();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

async function loadPhotoUrls() {
  photoUrls = {};
  const photos = entries.filter(item =>
    item.section === 'photos' && item.content?.kind === 'photo' && item.content?.path
  );

  await Promise.all(photos.map(async item => {
    const { data, error } = await supabase.storage
      .from('planner-photos')
      .createSignedUrl(item.content.path, 60 * 60);

    if (!error && data?.signedUrl) {
      photoUrls[item.id] = data.signedUrl;
    }
  }));
}

function renderPhotos() {
  const photos = entries
    .filter(item => item.section === 'photos' && item.content?.kind === 'photo')
    .sort((a, b) =>
      (b.entry_date || '').localeCompare(a.entry_date || '') ||
      (b.created_at || '').localeCompare(a.created_at || '')
    );

  return `
    <section class="panel photo-panel">
      <h2>Добавить фотографии</h2>
      <p class="photo-help">Фотографии автоматически уменьшаются и сохраняются в формате WebP.</p>
      <form id="photo-form" class="entry-form">
        <label>Выбрать фотографии
          <input name="photos" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple required>
        </label>
        <label>Дата
          <input name="entry_date" type="date" value="${localDate()}" required>
        </label>
        <label>Краткая заметка
          <textarea name="body" rows="2" maxlength="500" placeholder="Что хочется сохранить об этом дне?"></textarea>
        </label>
        <p class="photo-help">Можно выбрать несколько фотографий. Каждая будет сохранена отдельной записью.</p>
        <button class="primary" type="submit">Загрузить фотографии</button>
      </form>
    </section>

    <section class="entries photo-gallery-section">
      <div class="section-head">
        <h2>Мой фотодневник</h2>
        <span>${photos.length} фото</span>
      </div>
      ${photos.length
        ? `<div class="photo-gallery">
            ${photos.map(item => `
              <article class="photo-card">
                ${photoUrls[item.id]
                  ? `<button class="photo-open" type="button" data-photo-id="${item.id}" aria-label="Открыть фотографию">
                      <img src="${photoUrls[item.id]}" alt="Фотография из дневника" loading="lazy" decoding="async">
                    </button>`
                  : '<div class="photo-unavailable">Фотография временно недоступна</div>'}
                <div class="photo-card-info">
                  <small>${escapeHtml(formatShortDate(item.entry_date))}</small>
                  ${item.content?.body ? `<p>${escapeHtml(item.content.body)}</p>` : ''}
                  <button class="delete" data-delete="${item.id}" aria-label="Удалить фотографию">Удалить</button>
                </div>
              </article>
            `).join('')}
          </div>`
        : '<div class="empty">Фотографий пока нет. Добавь первую запись выше.</div>'}
    </section>`;
}

function openPhotoViewer(url) {
  const overlay = document.createElement('div');
  overlay.className = 'photo-viewer';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Просмотр фотографии');

  const image = document.createElement('img');
  image.src = url;
  image.alt = 'Фотография из фотодневника';

  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'photo-viewer-close';
  closeButton.textContent = '×';
  closeButton.setAttribute('aria-label', 'Закрыть просмотр');

  const close = () => {
    overlay.remove();
    document.removeEventListener('keydown', onKeyDown);
  };

  const onKeyDown = event => {
    if (event.key === 'Escape') close();
  };

  closeButton.addEventListener('click', close);
  overlay.addEventListener('click', event => {
    if (event.target === overlay) close();
  });

  overlay.append(image, closeButton);
  document.body.append(overlay);
  document.addEventListener('keydown', onKeyDown);
  closeButton.focus();
}

function getNextOccurrence(item) {
  const content = item.content || {};
  const originalDate = item.entry_date;

  if (!originalDate) return null;

  const today = localDate();
  const repeat = content.repeat || 'once';

  if (repeat === 'once') {
    return originalDate >= today ? originalDate : null;
  }

  const [year, month, day] = originalDate.split('-').map(Number);
  const current = new Date();
  const currentYear = current.getFullYear();
  const currentMonth = current.getMonth() + 1;

  if (repeat === 'yearly') {
    let candidate = `${currentYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

    if (candidate < today) {
      candidate = `${currentYear + 1}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }

    return candidate;
  }

  if (repeat === 'monthly') {
    let candidateYear = currentYear;
    let candidateMonth = currentMonth;
    let candidate = '';

    for (let i = 0; i < 24; i++) {
      const lastDay = new Date(candidateYear, candidateMonth, 0).getDate();
      const actualDay = Math.min(day, lastDay);

      candidate = `${candidateYear}-${String(candidateMonth).padStart(2, '0')}-${String(actualDay).padStart(2, '0')}`;

      if (candidate >= today) return candidate;

      candidateMonth++;

      if (candidateMonth > 12) {
        candidateMonth = 1;
        candidateYear++;
      }
    }
  }

  return originalDate >= today ? originalDate : null;
}

function getReminderDate(eventDate, reminder) {
  const [year, month, day] = eventDate.split('-').map(Number);
  const date = new Date(year, month - 1, day);

  if (reminder === 'week') date.setDate(date.getDate() - 7);
  if (reminder === 'day') date.setDate(date.getDate() - 1);

  return localDate(date);
}

function getDueReminders() {
  const today = localDate();

  return getEvents()
    .map(item => {
      const date = getNextOccurrence(item);
      if (!date) return null;

      const reminder = item.content?.reminder || 'day';
      const reminderDate = getReminderDate(date, reminder);

      if (reminderDate > today) return null;

      return {
        ...item,
        nextDate: date,
        reminderDate
      };
    })
    .filter(Boolean)
    .sort((a, b) =>
      a.nextDate.localeCompare(b.nextDate)
    );
}

function renderAuth(message = '') {
  app.innerHTML = `
    <main class="auth-wrap">
      <section class="auth-card">
        <img class="brand-mark" src="/eto-plan-icon.png" alt="Кролик" style="object-fit: cover; padding: 0;">
        <h1>Здесь и сейчас</h1>
        <p class="eyebrow">Замечай важное. Сохраняй своё.</p>
        <p class="muted">Войди, чтобы открыть свои записи с любого устройства.</p>
        <form id="auth-form">
          <label>Электронная почта
            <input name="email" type="email" autocomplete="email" required placeholder="name@example.com">
          </label>
          <label>Пароль
            <input name="password" type="password" autocomplete="current-password" minlength="6" required placeholder="Не менее 6 символов">
          </label>
          <div class="auth-actions">
            <button class="primary" type="submit">Войти</button>
            <button class="secondary" type="button" id="signup">Создать аккаунт</button>
          </div>
        </form>
        <p class="notice" id="auth-message">${escapeHtml(message)}</p>
      </section>
    </main>`;

  document.querySelector('#auth-form').addEventListener('submit', async e => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);

    const { error } = await supabase.auth.signInWithPassword({
      email: data.get('email'),
      password: data.get('password')
    });

    if (error) renderAuth(error.message);
  });

  document.querySelector('#signup').addEventListener('click', async () => {
    const form = document.querySelector('#auth-form');
    const email = form.email.value.trim();
    const password = form.password.value;

    if (!email || password.length < 6) {
      document.querySelector('#auth-message').textContent =
        'Укажи почту и пароль не короче 6 символов.';
      return;
    }

    const { error } = await supabase.auth.signUp({ email, password });

    document.querySelector('#auth-message').textContent = error
      ? error.message
      : 'Проверь почту: если подтверждение включено, перейди по ссылке из письма, затем войди.';
  });
}

function renderTask(item) {
  const content = item.content || {};

  return `
    <article class="entry day-task ${content.completed ? 'task-completed' : ''}">
      <label class="task-check">
        <input
          type="checkbox"
          data-complete="${item.id}"
          ${content.completed ? 'checked' : ''}
          aria-label="Отметить выполнение"
        >
      </label>
      <div class="task-info">
        <h3>${escapeHtml(item.title || 'Без названия')}</h3>
        ${content.body ? `<p>${escapeHtml(content.body)}</p>` : ''}
        <small>
          ${escapeHtml(content.time || 'Время не указано')}
          · ${escapeHtml(stages.find(s => s[0] === content.stage)?.[1] || 'Без этапа')}
        </small>
      </div>
      <button class="delete" data-delete="${item.id}" aria-label="Удалить задачу">Удалить</button>
    </article>`;
}

function renderTaskGroup(title, tasks) {
  const completed = tasks.filter(task => task.content?.completed).length;

  return `
    <section class="task-group">
      <div class="section-head">
        <h2>${title}</h2>
        <span>${completed} из ${tasks.length}</span>
      </div>
      ${tasks.length
        ? tasks.map(renderTask).join('')
        : '<div class="empty">Задач пока нет.</div>'}
    </section>`;
}

function renderDay() {
  const today = localDate();

  const tasks = getTasks()
    .filter(task => task.entry_date >= today)
    .sort((a, b) =>
      a.entry_date.localeCompare(b.entry_date) ||
      (a.content?.time || '99:99').localeCompare(b.content?.time || '99:99')
    );

  const todayTasks = tasks.filter(task => task.entry_date === today);
  const upcoming = tasks.filter(task => task.entry_date > today);
  const completed = todayTasks.filter(task => task.content?.completed).length;
  const progress = todayTasks.length
    ? Math.round(completed / todayTasks.length * 100)
    : 0;

  const groups = stages.map(([id, label]) => {
    const group = todayTasks.filter(task => task.content?.stage === id);
    return `
      <div class="agenda-stage">
        <div class="agenda-stage-title">
          <h3>${label}</h3>
          <span>${group.filter(task => task.content?.completed).length} из ${group.length}</span>
        </div>
        ${group.length
          ? group.map(renderTask).join('')
          : '<p class="agenda-empty">Задач пока нет</p>'}
      </div>`;
  }).join('');

  const dates = [...new Set(upcoming.map(task => task.entry_date))];

  return `
    <section class="day-progress compact-progress">
      <div class="section-head">
        <h2>План на сегодня</h2>
        <span>${completed} из ${todayTasks.length} выполнено</span>
      </div>
      <div class="progress-track">
        <div class="progress-fill" style="width:${progress}%"></div>
      </div>
    </section>

    <section class="panel day-panel compact-day-panel">
      <h2>Добавить задачу</h2>
      <form id="task-form" class="task-form compact-task-form">
        <label>Что нужно сделать?
          <input name="title" required maxlength="180" placeholder="Например, сходить в магазин">
        </label>
        <div class="task-fields">
          <label>Дата
            <input name="entry_date" type="date" value="${today}" required>
          </label>
          <label>Время
            <input name="time" type="time">
          </label>
          <label>Этап дня
            <select name="stage">
              <option value="morning">Утро</option>
              <option value="day" selected>День</option>
              <option value="evening">Вечер</option>
            </select>
          </label>
        </div>
        <label>Подробности
          <textarea name="body" rows="1" placeholder="Дополнительная информация (необязательно)"></textarea>
        </label>
        <button class="primary" type="submit">+ Добавить задачу</button>
      </form>
    </section>

    <section class="entries day-agenda">
      ${groups}
    </section>

    <section class="entries upcoming-entries compact-upcoming">
      <div class="section-head">
        <h2>Ближайшие дни</h2>
        <span>${upcoming.length} задач</span>
      </div>
      ${dates.length
        ? dates.map(date => `
            <div class="upcoming-day">
              <h3>${escapeHtml(formatDate(date))}</h3>
              ${upcoming.filter(task => task.entry_date === date).map(renderTask).join('')}
            </div>
          `).join('')
        : '<p class="agenda-empty">Предстоящих задач пока нет</p>'}
    </section>`;
}

function renderEvent(item) {
  const content = item.content || {};
  const date = getNextOccurrence(item);

  const repeatLabels = {
    once: 'Один раз',
    yearly: 'Каждый год',
    monthly: 'Каждый месяц'
  };

  const reminderLabels = {
    week: 'За неделю',
    day: 'За день',
    today: 'В день события'
  };

  return `
    <article class="entry event-entry">
      <div>
        <h3>${escapeHtml(item.title || 'Без названия')}</h3>
        <p>
          ${escapeHtml(formatShortDate(date || item.entry_date))}
          ${content.time ? ' · ' + escapeHtml(content.time) : ''}
        </p>
        ${content.place ? `<p>Место: ${escapeHtml(content.place)}</p>` : ''}
        ${content.body ? `<p>${escapeHtml(content.body)}</p>` : ''}
        <small>
          ${escapeHtml(repeatLabels[content.repeat] || 'Один раз')}
          · напоминание: ${escapeHtml(reminderLabels[content.reminder] || 'За день')}
        </small>
      </div>
      <button class="delete" data-delete="${item.id}" aria-label="Удалить событие">Удалить</button>
    </article>`;
}

function renderEvents() {
  const events = getEvents()
    .map(item => ({
      ...item,
      nextDate: getNextOccurrence(item)
    }))
    .filter(item => item.nextDate)
    .sort((a, b) => a.nextDate.localeCompare(b.nextDate));

  const reminders = getDueReminders();

  return `
    ${reminders.length ? `
      <section class="panel">
        <h2>Напоминания</h2>
        ${reminders.map(item => `
          <article class="entry">
            <div>
              <h3>${escapeHtml(item.title)}</h3>
              <p>Событие: ${escapeHtml(formatShortDate(item.nextDate))}</p>
              <small>Пора вспомнить об этом событии.</small>
            </div>
          </article>
        `).join('')}
      </section>
    ` : ''}

    <section class="panel">
      <h2>Добавить событие</h2>
      <form id="event-form" class="entry-form">
        <label>Название события
          <input name="title" required maxlength="180" placeholder="Например, день рождения">
        </label>

        <div class="task-fields">
          <label>Дата
            <input name="entry_date" type="date" value="${localDate()}" required>
          </label>
          <label>Время
            <input name="time" type="time">
          </label>
        </div>

        <label>Место
          <input name="place" maxlength="180" placeholder="Адрес или название места">
        </label>

        <label>Подробности
          <textarea name="body" rows="2" placeholder="Дополнительная информация"></textarea>
        </label>

        <div class="task-fields">
          <label>Напомнить
            <select name="reminder">
              <option value="week">За неделю</option>
              <option value="day" selected>За день</option>
              <option value="today">В день события</option>
            </select>
          </label>

          <label>Повторение
            <select name="repeat">
              <option value="once" selected>Однократно</option>
              <option value="yearly">Ежегодно</option>
              <option value="monthly">Ежемесячно</option>
            </select>
          </label>
        </div>

        <button class="primary" type="submit">+ Добавить событие</button>
      </form>
    </section>

    <section class="entries">
      <div class="section-head">
        <h2>Предстоящие события</h2>
        <span>${events.length}</span>
      </div>

      ${events.length
        ? events.map(renderEvent).join('')
        : '<div class="empty">Пока нет предстоящих событий. Добавь первое событие выше.</div>'}
    </section>`;
}

function render() {
  const active = pages.find(p => p[0] === currentPage) || pages[0];
  const visible = entries.filter(item => item.section === currentPage);

  app.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar">
        <div class="brand">
          <img class="brand-mark" src="/eto-plan-icon.png" alt="Кролик" style="object-fit: cover; padding: 0;">
          <div>
            <b>Здесь и сейчас</b>
            <small>Замечай важное. Сохраняй своё.</small>
          </div>
          <button id="menu-toggle" class="menu-toggle" aria-label="Открыть меню" aria-expanded="false">☰</button>
        </div>

        <nav id="main-nav">
          ${pages.map(([id, icon, label]) =>
            `<button data-page="${id}" class="${id === currentPage ? 'active' : ''}">
              <span>${icon}</span>${label}
            </button>`
          ).join('')}
        </nav>

        <div class="side-bottom">
          <span>${escapeHtml(user.email)}</span>
          <button id="logout" class="logout">Выйти</button>
        </div>
      </aside>

      <main class="main">
        <header class="top">
          <div>
            <p class="eyebrow">Личное пространство</p>
            <h1>${active[2]}</h1>
          </div>
          <div class="date">${formatDate(localDate())}</div>
        </header>

        ${currentPage === 'day'
          ? renderDay()
          : currentPage === 'events'
            ? renderEvents()
            : currentPage === 'photos'
              ? renderPhotos()
              : `
              <section class="welcome">
                <div>
                  <h2>Хорошего дня!</h2>
                  <p>Твои планы и записи хранятся в личном аккаунте.</p>
                </div>
                <span class="leaf">✿</span>
              </section>
              <section class="panel">
                <form id="entry-form" class="entry-form">
                  <label>Новая запись
                    <input name="title" required maxlength="180" placeholder="Напиши, что хочешь сохранить">
                  </label>
                  <label>Дата
                    <input name="entry_date" type="date">
                  </label>
                  <label>Подробности
                    <textarea name="body" rows="3" placeholder="Дополнительная информация (необязательно)"></textarea>
                  </label>
                  <button class="primary" type="submit">Сохранить запись</button>
                </form>
              </section>
              <section class="entries">
                <div class="section-head">
                  <h2>Записи</h2>
                  <span>${visible.length}</span>
                </div>
                ${visible.length
                  ? visible.map(item => `
                      <article class="entry">
                        <div>
                          <h3>${escapeHtml(item.title || 'Без названия')}</h3>
                          <p>${escapeHtml(item.content?.body || '')}</p>
                          <small>${escapeHtml(item.entry_date || '')}</small>
                        </div>
                        <button class="delete" data-delete="${item.id}" aria-label="Удалить запись">Удалить</button>
                      </article>
                    `).join('')
                  : '<div class="empty">Пока здесь нет записей. Добавь первую запись выше.</div>'}
              </section>`}
      </main>
    </div>`;

  document.querySelectorAll('[data-photo-id]').forEach(button => {
    button.addEventListener('click', () => {
      const url = photoUrls[button.dataset.photoId];
      if (url) openPhotoViewer(url);
    });
  });

  document.querySelectorAll('[data-page]').forEach(button => {
    button.addEventListener('click', () => {
      currentPage = button.dataset.page;
      render();
    });
  });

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

  if (currentPage === 'day') {
    document.querySelector('#task-form').addEventListener('submit', async e => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);

      const { error } = await supabase.from('planner_entries').insert({
        user_id: user.id,
        section: 'day',
        title: data.get('title'),
        entry_date: data.get('entry_date'),
        content: {
          kind: 'task',
          time: data.get('time') || '',
          stage: data.get('stage'),
          body: data.get('body') || '',
          completed: false
        }
      });

      if (error) return alert('Не удалось добавить задачу: ' + error.message);

      await loadEntries();
      render();
    });

    document.querySelectorAll('[data-complete]').forEach(input => {
      input.addEventListener('change', async () => {
        const item = entries.find(entry => entry.id === input.dataset.complete);
        if (!item) return;

        const { error } = await supabase.from('planner_entries')
          .update({
            content: {
              ...item.content,
              completed: input.checked
            }
          })
          .eq('id', item.id);

        if (error) {
          alert('Не удалось обновить задачу: ' + error.message);
          return;
        }

        await loadEntries();
        render();
      });
    });
  } else if (currentPage === 'events') {
    document.querySelector('#event-form').addEventListener('submit', async e => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);

      const { error } = await supabase.from('planner_entries').insert({
        user_id: user.id,
        section: 'events',
        title: data.get('title'),
        entry_date: data.get('entry_date'),
        content: {
          kind: 'event',
          time: data.get('time') || '',
          place: data.get('place') || '',
          body: data.get('body') || '',
          reminder: data.get('reminder'),
          repeat: data.get('repeat')
        }
      });

      if (error) return alert('Не удалось добавить событие: ' + error.message);

      await loadEntries();
      render();
    });
  } else if (currentPage === 'photos') {
    document.querySelector('#photo-form').addEventListener('submit', async e => {
      e.preventDefault();
      const form = e.currentTarget;
      const data = new FormData(form);
      const files = Array.from(data.getAll('photos')).filter(file => file instanceof File && file.size);

      if (!files.length) {
        alert('Выбери хотя бы одну фотографию.');
        return;
      }

      const submitButton = form.querySelector('button[type="submit"]');
      submitButton.disabled = true;
      submitButton.textContent = 'Загрузка...';

      try {
        for (const file of files) {
          const blob = await compressPhoto(file);
          const path = `${user.id}/${crypto.randomUUID()}.webp`;

          const { error: uploadError } = await supabase.storage
            .from('planner-photos')
            .upload(path, blob, {
              contentType: 'image/webp',
              upsert: false
            });

          if (uploadError) {
            throw new Error(`Не удалось загрузить «${file.name}»: ${uploadError.message}`);
          }

          const body = String(data.get('body') || '').trim();

          const { error: insertError } = await supabase.from('planner_entries').insert({
            user_id: user.id,
            section: 'photos',
            title: '',
            entry_date: data.get('entry_date') || localDate(),
            content: {
              kind: 'photo',
              path,
              body
            }
          });

          if (insertError) {
            await supabase.storage.from('planner-photos').remove([path]);
            throw new Error(`Файл загружен, но запись не сохранилась: ${insertError.message}`);
          }
        }

        await loadEntries();
        render();
      } catch (error) {
        alert(error.message || 'Не удалось загрузить фотографии.');
        submitButton.disabled = false;
        submitButton.textContent = 'Загрузить фотографии';
      }
    });
  } else {
    document.querySelector('#entry-form').addEventListener('submit', async e => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);

      const { error } = await supabase.from('planner_entries').insert({
        user_id: user.id,
        section: currentPage,
        title: data.get('title'),
        entry_date: data.get('entry_date') || null,
        content: { body: data.get('body') || '' }
      });

      if (error) return alert('Не удалось сохранить запись: ' + error.message);

      await loadEntries();
      render();
    });
  }

  document.querySelectorAll('[data-delete]').forEach(button => {
    button.addEventListener('click', async () => {
      if (!confirm('Удалить эту запись?')) return;

      const item = entries.find(entry => entry.id === button.dataset.delete);
      if (!item) return;

      if (item.section === 'photos' && item.content?.path) {
        const { error: storageError } = await supabase.storage
          .from('planner-photos')
          .remove([item.content.path]);

        if (storageError) {
          alert('Не удалось удалить фотографию из хранилища: ' + storageError.message);
          return;
        }
      }

      const { error } = await supabase.from('planner_entries')
        .delete()
        .eq('id', button.dataset.delete);

      if (error) return alert('Не удалось удалить запись: ' + error.message);

      await loadEntries();
      render();
    });
  });
}

async function loadEntries() {
  const { data, error } = await supabase.from('planner_entries')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;
  entries = data || [];
  await loadPhotoUrls();
}

supabase.auth.onAuthStateChange(async (_event, session) => {
  user = session?.user || null;

  if (!user) {
    renderAuth();
    return;
  }

  try {
    await loadEntries();
    render();
  } catch (error) {
    app.innerHTML = `
      <main class="auth-wrap">
        <section class="auth-card">
          <h2>Не удалось загрузить записи</h2>
          <p>${escapeHtml(error.message)}</p>
        </section>
      </main>`;
  }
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
