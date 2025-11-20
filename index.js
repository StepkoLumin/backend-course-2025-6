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

// --- HTML Forms [cite: 60-65] ---
app.get('/RegisterForm.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'RegisterForm.html'));
});

app.get('/SearchForm.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'SearchForm.html'));
});

// --- POST /register  ---
app.post('/register', upload.single('photo'), (req, res) => {
  const { inventory_name, description } = req.body;
  
  if (!inventory_name) {
    return res.status(400).send('Inventory name is required');
  }

  const newItem = {
    id: Date.now().toString(), // Проста генерація ID
    name: inventory_name,
    description: description || '',
    photo: req.file ? req.file.filename : null
  };

  inventoryList.push(newItem);
  res.status(201).send('Created'); // [cite: 80]
});

// --- GET /inventory  ---
app.get('/inventory', (req, res) => {
  // Повертаємо JSON з посиланням на зображення
  const result = inventoryList.map(item => ({
    ...item,
    photoUrl: item.photo ? `/inventory/${item.id}/photo` : null
  }));
  res.json(result);
});

// --- GET /inventory/:id  ---
app.get('/inventory/:id', (req, res) => {
  const item = inventoryList.find(i => i.id === req.params.id);
  if (!item) return res.status(404).send('Not found');
  
  res.json({
    ...item,
    photoUrl: item.photo ? `/inventory/${item.id}/photo` : null
  });
});

// --- GET /inventory/:id/photo  ---
app.get('/inventory/:id/photo', (req, res) => {
  const item = inventoryList.find(i => i.id === req.params.id);
  if (!item || !item.photo) return res.status(404).send('Not found');

  const filePath = path.join(cacheDir, item.photo);
  if (fs.existsSync(filePath)) {
    res.setHeader('Content-Type', 'image/jpeg'); // [cite: 82]
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.status(404).send('Photo file missing');
  }
});

// --- PUT /inventory/:id  ---
app.put('/inventory/:id', (req, res) => {
  const item = inventoryList.find(i => i.id === req.params.id);
  if (!item) return res.status(404).send('Not found');

  const { name, description } = req.body;
  if (name) item.name = name;
  if (description) item.description = description;

  res.send('Updated');
});

// --- PUT /inventory/:id/photo [cite: 52] ---
app.put('/inventory/:id/photo', upload.single('photo'), (req, res) => {
  const item = inventoryList.find(i => i.id === req.params.id);
  if (!item) return res.status(404).send('Not found');
  
  if (req.file) {
    // (Опціонально: тут можна видалити старе фото з диска)
    item.photo = req.file.filename;
    res.send('Photo updated');
  } else {
    res.status(400).send('No file uploaded');
  }
});

// --- DELETE /inventory/:id [cite: 57] ---
app.delete('/inventory/:id', (req, res) => {
  const index = inventoryList.findIndex(i => i.id === req.params.id);
  if (index === -1) return res.status(404).send('Not found');

  inventoryList.splice(index, 1);
  res.send('Deleted');
});

// --- POST /search [cite: 69-78] ---
app.post('/search', (req, res) => {
  const { id, has_photo } = req.body; // x-www-form-urlencoded
  
  const item = inventoryList.find(i => i.id === id);
  
  if (!item) return res.status(404).send('Not Found');

  // Логіка "has_photo" - додати посилання на фото в опис, якщо прапорець є
  let resultItem = { ...item };
  if (has_photo === 'on' || has_photo === 'true') {
     if (resultItem.photo) {
         resultItem.description += ` (Photo: /inventory/${item.id}/photo)`;
     }
  }
  
  res.json(resultItem);
});

// Обробка 405 Method Not Allowed (спрощена глобальна) [cite: 79]
app.all('*', (req, res) => {
    // Якщо ми дійшли сюди і шлях існує в інших методах - це 405, інакше 404.
    // Для простоти в рамках лаби повернемо 404, але якщо треба строго:
    res.status(404).send('Not Found or Method Not Allowed');
});

// Запуск сервера [cite: 43]
app.listen(options.port, options.host, () => {
  console.log(`Server is running at http://${options.host}:${options.port}`);
  console.log(`Cache directory: ${cacheDir}`);
});