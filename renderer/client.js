const themeSelect = document.getElementById('theme-select');
const socket = io();

// Элементы экрана входа
const authScreen = document.getElementById('auth-screen');
const chatScreen = document.getElementById('chat-screen');
const tabLogin = document.getElementById('tab-login');
const tabRegister = document.getElementById('tab-register');
const btnLogin = document.getElementById('btn-login');
const btnRegister = document.getElementById('btn-register');
const btnDeleteAcc = document.getElementById('btn-delete-acc');
const nameInput = document.getElementById('name-input');
const authError = document.getElementById('auth-error');

// Элементы чата
const myNameEl = document.getElementById('my-name');
const myAvatarEl = document.getElementById('my-avatar');
const avatarUpload = document.getElementById('avatar-upload');
const usersList = document.getElementById('users-list');
const onlineCount = document.getElementById('online-count');
const messagesEl = document.getElementById('messages');
const messageForm = document.getElementById('message-form');
const attachBtn = document.getElementById('attach-btn');
const emojiBtn = document.getElementById('emoji-btn');
const emojiPicker = document.getElementById('emoji-picker');
const emojiUpload = document.getElementById('emoji-upload');
const fileInput = document.getElementById('file-input');
let selectedFile = null; 
const messageInput = document.getElementById('message-input');


let currentUser = null;
let authMode = 'login'; // 'login' или 'register'

// === ЛОГИКА АВТОРИЗАЦИИ ===
tabLogin.addEventListener('click', () => switchTab('login'));
tabRegister.addEventListener('click', () => switchTab('register'));

function switchTab(mode) {
  authMode = mode;
  authError.textContent = '';
  btnDeleteAcc.classList.add('hidden');
  
  if (mode === 'login') {
    tabLogin.classList.add('active');
    tabRegister.classList.remove('active');
    btnLogin.classList.remove('hidden');
    btnRegister.classList.add('hidden');
  } else {
    tabRegister.classList.add('active');
    tabLogin.classList.remove('active');
    btnRegister.classList.remove('hidden');
    btnLogin.classList.add('hidden');
  }
}
// ЛОГИКА ПРИКРЕПЛЕНИЯ ФАЙЛА
if (attachBtn && fileInput) {
  attachBtn.addEventListener('click', (e) => {
    e.preventDefault(); 
    fileInput.click(); 
  });

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    // Проверка размера (до 200 мб)
    if (file.size > 200* 1024 * 1024) {
      alert('Файл слишком большой (максимум 200 МБ)');
      fileInput.value = '';
      return;
    }

    selectedFile = file;
    messageInput.placeholder = `Файл выбран: ${file.name.slice(0, 15)}...`;
    messageInput.focus();
  });
}
// ЛОГИКА ЭМОДЗИ
if (emojiBtn && emojiPicker) {
  emojiBtn.addEventListener('click', (e) => {
    e.preventDefault(); 
    emojiPicker.classList.toggle('hidden');
  });
}

document.querySelectorAll('.emoji').forEach(emoji => {
  emoji.addEventListener('click', () => {
    messageInput.value += emoji.textContent;
    messageInput.focus();
  });
});

document.addEventListener('click', (e) => {
  if (emojiPicker && !emojiPicker.contains(e.target) && e.target !== emojiBtn) {
    emojiPicker.classList.add('hidden');
  }
});

if (emojiUpload) {
  emojiUpload.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target.result;
      const emojis = Array.from(content).filter(char => char.trim() !== '');
      
      if (emojis.length === 0) {
        alert('Файл пустой или в нём нет эмодзи!');
        return;
      }

      emojiPicker.innerHTML = '';
      
      emojis.forEach(emojiChar => {
        const span = document.createElement('span');
        span.className = 'emoji';
        span.textContent = emojiChar;
        span.addEventListener('click', () => {
          messageInput.value += emojiChar;
          messageInput.focus();
        });
        emojiPicker.appendChild(span);
      });

      // Возвращаем кнопку загрузки обратно
      const label = document.createElement('label');
      label.htmlFor = 'emoji-upload';
      label.className = 'emoji-upload-label';
      label.title = 'Загрузить свой набор';
      label.textContent = '➕'; // <-- Именно этот символ должен быть
      emojiPicker.appendChild(label);

      emojiUpload.value = ''; 
    };
    reader.readAsText(file);
  });
}
async function handleAuth() {
  const username = nameInput.value.trim();
  if (!username) return authError.textContent = 'Введите логин';

  const endpoint = authMode === 'login' ? '/api/login' : '/api/register';
  
  try {
    // Отправляем запрос на сервер
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username })
    });
    const data = await res.json();

    if (!res.ok) {
      authError.textContent = data.error;
      if (authMode === 'login' && data.error === 'Пользователь не найден') {
         btnDeleteAcc.classList.remove('hidden');
      }
      return; 
    }

    // Успешный вход. Сохраняем пользователя
   currentUser = data.user;
    myNameEl.textContent = currentUser.username;
    myAvatarEl.src = currentUser.avatar.startsWith('http') || currentUser.avatar.includes('/') 
      ? currentUser.avatar 
      : `uploads/${currentUser.avatar}`;

    //  Переключаем экраны СНАЧАЛА
    authScreen.classList.add('hidden');
    chatScreen.classList.remove('hidden');
    messagesEl.innerHTML = ''; 

    // Применяем тему к body
    const userTheme = currentUser.theme || 'dark';
    document.body.className = `theme-${userTheme}`;
    if (themeSelect) themeSelect.value = userTheme;

    messageInput.focus();
    socket.emit('join', currentUser);

  } catch (err) {
    console.error(err);
    authError.textContent = 'Ошибка сети';
  }
}

btnLogin.addEventListener('click', handleAuth);
btnRegister.addEventListener('click', handleAuth);
nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') handleAuth(); });

// Удаление аккаунта
btnDeleteAcc.addEventListener('click', async () => {
  const username = nameInput.value.trim();
  if (!confirm(`Точно удалить аккаунт "${username}"?`)) return;
  await fetch('/api/delete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username })
  });
  alert('Аккаунт удален');
  btnDeleteAcc.classList.add('hidden');
  nameInput.value = '';
});

// === ЗАГРУЗКА АВАТАРКИ ===
avatarUpload.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const formData = new FormData();
  formData.append('avatar', file);
  formData.append('username', currentUser.username);

  try {
    const res = await fetch('/api/upload-avatar', { method: 'POST', body: formData });
    const data = await res.json();
    if (data.ok) {
      currentUser.avatar = data.avatar;
      myAvatarEl.src = `uploads/${data.avatar}`;
      alert('Аватар обновлен!');
    }
  } catch (e) {
    alert('Ошибка загрузки аватарки');
  }
});

// === ОТРИСОВКА ЧАТА ===

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function renderMessage(msg) {
  const isOwn = msg.user === currentUser.username;
  const avatarUrl = msg.avatar.startsWith('http') || msg.avatar.includes('/') 
    ? msg.avatar : `uploads/${msg.avatar}`;

  let contentHtml = '';
  
  // Текст
  if (msg.text) {
    contentHtml += `<div class="bubble" style="margin-bottom: ${msg.file ? '5px' : '0'};">${escapeHtml(msg.text)}</div>`;
  }

  // Файл
  if (msg.file) {
    const isImage = /\.(jpg|jpeg|png|gif|webp)$/i.test(msg.file.name);
    if (isImage) {
      contentHtml += `<img src="${msg.file.url}" class="msg-image" onclick="window.open('${msg.file.url}', '_blank')">`;
    } else {
      contentHtml += `
        <a href="${msg.file.url}" target="_blank" class="file-attachment" download>
          📄 ${escapeHtml(msg.file.name)}
        </a>
      `;
    }
  }

  const el = document.createElement('div');
  el.className = 'msg' + (isOwn ? ' own' : '');
  el.innerHTML = `
    <img class="msg-avatar" src="${avatarUrl}" alt="">
    <div class="msg-content">
      <div class="meta">${escapeHtml(msg.user)} · ${new Date(msg.time).toLocaleTimeString('ru-RU', {hour:'2-digit', minute:'2-digit'})}</div>
      ${contentHtml}
    </div>
  `;
  messagesEl.appendChild(el);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

socket.on('history', (history) => {
  messagesEl.innerHTML = '';
  history.forEach(renderMessage);
});

socket.on('message', renderMessage);

socket.on('system', (text) => {
  const el = document.createElement('div');
  el.className = 'system-msg';
  el.textContent = text;
  messagesEl.appendChild(el);
  messagesEl.scrollTop = messagesEl.scrollHeight;
});

socket.on('users', (users) => {
  usersList.innerHTML = '';
  onlineCount.textContent = users.length;
  
  users.forEach(u => {
    const li = document.createElement('li');
    li.className = 'online-user';
    const avatarUrl = u.avatar.startsWith('http') || u.avatar.includes('/') 
      ? u.avatar : `uploads/${u.avatar}`;
    li.innerHTML = `
      <img class="online-avatar" src="${avatarUrl}" alt="">
      <span>${escapeHtml(u.username)}</span>
    `;
    usersList.appendChild(li);
  });
});

// Отправка сообщений
messageForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = messageInput.value.trim();
  
  // Если нет ни текста, ни выбранного файла — не отправляем
  if (!text && !selectedFile) return;

  let fileData = null;

  // Если выбран файл, загружаем его на сервер
  if (selectedFile) {
    const formData = new FormData();
    formData.append('file', selectedFile);

    try {
      const res = await fetch('/api/upload-file', { method: 'POST', body: formData });
      const data = await res.json();
      if (data.ok) {
        fileData = data.file;
      } else {
        alert('Ошибка загрузки файла');
        return;
      }
    } catch (err) {
      console.error(err);
      alert('Ошибка сети при загрузке файла');
      return;
    }
  }

  // Отправляем сообщение через сокет (текст + файл)
  socket.emit('message', { text: text, file: fileData });
  
  // Сбрасываем форму
  messageInput.value = '';
  messageInput.placeholder = 'Введите сообщение...';
  selectedFile = null;
  fileInput.value = '';
});
// Смена темы (вызывается при изменении селектора)
themeSelect.addEventListener('change', async () => {
  const newTheme = themeSelect.value;
  
  // 1. Меняем тему визуально
  document.body.className = `theme-${newTheme}`;
  
  // 2. Сохраняем на сервере
  if (currentUser) {
    try {
      await fetch('/api/save-theme', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: currentUser.username, theme: newTheme })
      });
      currentUser.theme = newTheme; // обновляем локально
    } catch (e) {
      console.error('Ошибка сохранения темы', e);
    }
  }
});