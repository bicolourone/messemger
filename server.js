const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');
const multer = require('multer');

const USERS_FILE = path.join(__dirname, 'users.json');
const MESSAGES_FILE = path.join(__dirname, 'messages.json');
const UPLOADS_DIR = path.join(__dirname, 'renderer', 'uploads');

// Создаем папки, если их нет
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
const FILES_DIR = path.join(__dirname, 'renderer', 'uploads', 'files');
// Создаем папку, если её нет
if (!fs.existsSync(FILES_DIR)) fs.mkdirSync(FILES_DIR, { recursive: true });
// Настройка загрузки файлов
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${req.body.username}_${Date.now()}${ext}`);
  }
});
const upload = multer({ storage });

const fileStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, FILES_DIR),
  filename: (req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9.\-]/g, '_');
    cb(null, `${Date.now()}-${safeName}`);
  }
});
const uploadFile = multer({ storage: fileStorage });

// --- РАБОТА С БАЗОЙ ПОЛЬЗОВАТЕЛЕЙ ---
function loadUsers() {
  if (!fs.existsSync(USERS_FILE)) {
    fs.writeFileSync(USERS_FILE, '[]');
    return [];
  }
  try {
    const data = fs.readFileSync(USERS_FILE, 'utf8');
    return JSON.parse(data || '[]');
  } catch (err) {
    console.error('Ошибка чтения users.json:', err);
    return [];
  }
}

function saveUsers(users) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
}

// --- РАБОТА С ИСТОРИЕЙ СООБЩЕНИЙ ---
function loadMessages() {
  if (!fs.existsSync(MESSAGES_FILE)) {
    fs.writeFileSync(MESSAGES_FILE, '[]');
    return [];
  }
  try {
    const data = fs.readFileSync(MESSAGES_FILE, 'utf8');
    return JSON.parse(data || '[]');
  } catch (err) {
    console.error('Ошибка чтения messages.json:', err);
    return [];
  }
}

function saveMessages(messages) {
  fs.writeFileSync(MESSAGES_FILE, JSON.stringify(messages, null, 2));
}

function startServer(port = 3000) {
   const app = express();
  const server = http.createServer(app);
  const io = new Server(server, { cors: { origin: "*" } });

  app.use(express.json());
  app.use(express.static(path.join(__dirname, 'renderer')));

  // --- API ДЛЯ АККАУНТОВ ---

  // 1. Регистрация
  app.post('/api/register', (req, res) => {
    const { username } = req.body;
    if (!username || username.trim().length < 2) {
      return res.status(400).json({ error: 'Логин слишком короткий' });
    }
    
    const users = loadUsers();
    if (users.find(u => u.username.toLowerCase() === username.trim().toLowerCase())) {
      return res.status(400).json({ error: 'Этот логин уже существует' });
    }
    
    const newUser = { 
      id: Date.now().toString(), 
      username: username.trim(), 
      avatar: 'default.png',
      theme: 'dark'
    };
    users.push(newUser);
    saveUsers(users);
    res.json({ ok: true, user: newUser });
  });

  // 2. Вход
  app.post('/api/login', (req, res) => {
    const { username } = req.body;
    const users = loadUsers();
    const user = users.find(u => u.username.toLowerCase() === username.trim().toLowerCase());
    if (!user) return res.status(400).json({ error: 'Пользователь не найден' });
    res.json({ ok: true, user });
  });

  // 3. Загрузка файлов в чат
  app.post('/api/upload-file', uploadFile.single('file'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'Файл не загружен' });
    res.json({ 
      ok: true, 
      file: { 
        name: req.file.originalname, 
        url: `/uploads/files/${req.file.filename}`,
        size: req.file.size
      } 
    });
  });

  // 4. Удаление аккаунта
  app.post('/api/delete', (req, res) => {
    const { username } = req.body;
    let users = loadUsers();
    users = users.filter(u => u.username.toLowerCase() !== username.toLowerCase());
    saveUsers(users);
    res.json({ ok: true });
  });

  // 5. Загрузка аватара
  app.post('/api/upload-avatar', upload.single('avatar'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'Файл не загружен' });
    const { username } = req.body;
    const users = loadUsers();
    const userIndex = users.findIndex(u => u.username === username);
    
    if (userIndex !== -1) {
      users[userIndex].avatar = req.file.filename;
      saveUsers(users);
      res.json({ ok: true, avatar: req.file.filename });
    } else {
      res.status(404).json({ error: 'Пользователь не найден' });
    }
  });

  // 6. Сохранение темы
  app.post('/api/save-theme', (req, res) => {
    const { username, theme } = req.body;
    const users = loadUsers();
    const userIndex = users.findIndex(u => u.username === username);
    if (userIndex !== -1) {
      users[userIndex].theme = theme;
      saveUsers(users);
      res.json({ ok: true });
    } else {
      res.status(404).json({ error: 'Пользователь не найден' });
    }
  });

  // --- ЧАТ ---
  const activeUsers = new Map(); 
  let messageHistory = loadMessages();

  io.on('connection', (socket) => {
    socket.on('join', (user) => {
      activeUsers.set(socket.id, user);
      socket.username = user.username;
      socket.emit('history', messageHistory);
      io.emit('system', `${user.username} присоединился к чату`);
      io.emit('users', Array.from(activeUsers.values()));
    });
    
    socket.on('message', (data) => {
      const user = activeUsers.get(socket.id);
      if (!user) return;
      
      // Если клиент прислал просто строку (для совместимости) или объект
      const msgText = typeof data === 'string' ? data : data.text;
      const msgFile = typeof data === 'string' ? null : data.file;

      const msg = {
        id: Date.now() + '-' + Math.random().toString(36).slice(2, 8),
        user: user.username,
        avatar: user.avatar,
        text: msgText ? msgText.trim() : '',
        file: msgFile || null,
        time: Date.now()
      };

      if (!msg.text && !msg.file) return;

      messageHistory.push(msg);
      if (messageHistory.length > 200) messageHistory.shift();
      
      saveMessages(messageHistory);
      io.emit('message', msg);
    });

    socket.on('disconnect', () => {
      if (socket.username) {
        activeUsers.delete(socket.id);
        io.emit('system', `${socket.username} покинул чат`);
        io.emit('users', Array.from(activeUsers.values()));
      }
    });
  });

  return new Promise((resolve, reject) => {
    server.listen(port, '0.0.0.0', () => resolve({ server, io, port }));
    server.on('error', reject);
  });
}

module.exports = { startServer };