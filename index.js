const fs = require('fs');
const path = require('path');
const { program } = require('commander');
const express = require('express');
const app = express();

// 1. Налаштування Commander для аргументів [cite: 38-40]
program
  .requiredOption('-h, --host <host>', 'Server address')
  .requiredOption('-p, --port <port>', 'Server port')
  .requiredOption('-c, --cache <path>', 'Cache directory path');

program.parse(process.argv);
const options = program.opts();

const multer = require('multer');

app.use(express.json());
app.use(express.urlencoded({ extended: true })); // Для x-www-form-urlencoded

// Налаштування сховища для Multer (збереження фото)
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, cacheDir);
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + '-' + file.originalname);
  }
});
const upload = multer({ storage: storage });

// "База даних" у пам'яті
let inventoryList = [];

// 2. Перевірка та створення папки кешу [cite: 41]
const cacheDir = path.resolve(options.cache);
if (!fs.existsSync(cacheDir)) {
  console.log(`Creating cache directory at: ${cacheDir}`);
  fs.mkdirSync(cacheDir, { recursive: true });
}

// Запуск сервера [cite: 43]
app.listen(options.port, options.host, () => {
  console.log(`Server is running at http://${options.host}:${options.port}`);
  console.log(`Cache directory: ${cacheDir}`);
});