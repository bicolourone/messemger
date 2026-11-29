const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const path = require('path');
const { startServer } = require('./server');

let mainWindow = null;
let serverInstance = null;

app.whenReady().then(async () => {
  try {
    // Жестко стартуем на 3000 порту
    serverInstance = await startServer(3000);
    console.log('Сервер запущен на порту 3000');
  } catch (err) {
    console.error('КРИТИЧЕСКАЯ ОШИБКА СЕРВЕРА:', err);
    // Если 3000 занят, пробуем 3001
    try {
      serverInstance = await startServer(3001);
      console.log('Сервер запущен на порту 3001');
    } catch (err2) {
      console.error('Не удалось запустить сервер вообще:', err2);
    }
  }

  createWindow();
});

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1000,
    height: 720,
    title: 'Локальный мессенджер',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  // Загружаем страницу прямо с локального сервера
  mainWindow.loadURL(`http://localhost:3000`);
  Menu.setApplicationMenu(null);
  
  // Открываем консоль, чтобы видеть ошибки
  mainWindow.webContents.openDevTools(); 
}

app.on('window-all-closed', () => {
  if (serverInstance && serverInstance.server) serverInstance.server.close();
  if (process.platform !== 'darwin') app.quit();
});