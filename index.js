const fs = require('fs');
const path = require('path');
const { program } = require('commander');
const express = require('express');
const multer = require('multer');
const swaggerUi = require('swagger-ui-express');
const swaggerJsdoc = require('swagger-jsdoc');

const app = express();

// 1. Налаштування Commander для аргументів [cite: 38-40]
program
  .requiredOption('-h, --host <host>', 'Server address')
  .requiredOption('-p, --port <port>', 'Server port')
  .requiredOption('-c, --cache <path>', 'Cache directory path');

program.parse(process.argv);
const options = program.opts();

// 2. Перевірка та створення папки кешу [cite: 41]
// (Переміщено вгору, щоб multer міг бачити cacheDir)
const cacheDir = path.resolve(options.cache);
if (!fs.existsSync(cacheDir)) {
  console.log(`Creating cache directory at: ${cacheDir}`);
  fs.mkdirSync(cacheDir, { recursive: true });
}

// Налаштування Swagger [cite: 91]
const swaggerOptions = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Inventory API',
      version: '1.0.0',
      description: 'Lab 6 Inventory Service API',
    },
    servers: [
      {
        url: `http://${options.host}:${options.port}`,
      },
    ],
  },
  apis: [__filename], // Читаємо документацію з цього ж файлу
};

const swaggerDocs = swaggerJsdoc(swaggerOptions);
app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerDocs));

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

// --- HTML Forms [cite: 60-65] ---
app.get('/RegisterForm.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'RegisterForm.html'));
});

app.get('/SearchForm.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'SearchForm.html'));
});

/**
 * @swagger
 * /register:
 * post:
 * summary: Register a new inventory item
 * description: Uploads a photo and creates a new inventory record.
 * requestBody:
 * required: true
 * content:
 * multipart/form-data:
 * schema:
 * type: object
 * properties:
 * inventory_name:
 * type: string
 * description:
 * type: string
 * photo:
 * type: string
 * format: binary
 * responses:
 * 201:
 * description: Created
 * 400:
 * description: Bad Request (missing name)
 */
// --- POST /register [cite: 48] ---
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

/**
 * @swagger
 * /inventory:
 * get:
 * summary: Get all inventory items
 * responses:
 * 200:
 * description: List of inventory items
 * content:
 * application/json:
 * schema:
 * type: array
 * items:
 * type: object
 */
// --- GET /inventory [cite: 48] ---
app.get('/inventory', (req, res) => {
  // Повертаємо JSON з посиланням на зображення
  const result = inventoryList.map(item => ({
    ...item,
    photoUrl: item.photo ? `/inventory/${item.id}/photo` : null
  }));
  res.json(result);
});

/**
 * @swagger
 * /inventory/{id}:
 * get:
 * summary: Get specific inventory item by ID
 * parameters:
 * - in: path
 * name: id
 * required: true
 * schema:
 * type: string
 * responses:
 * 200:
 * description: Item details
 * 404:
 * description: Not found
 */
// --- GET /inventory/:id [cite: 48] ---
app.get('/inventory/:id', (req, res) => {
  const item = inventoryList.find(i => i.id === req.params.id);
  if (!item) return res.status(404).send('Not found');
  
  res.json({
    ...item,
    photoUrl: item.photo ? `/inventory/${item.id}/photo` : null
  });
});

/**
 * @swagger
 * /inventory/{id}/photo:
 * get:
 * summary: Get photo of the inventory item
 * parameters:
 * - in: path
 * name: id
 * required: true
 * schema:
 * type: string
 * responses:
 * 200:
 * description: Image file
 * content:
 * image/jpeg:
 * schema:
 * type: string
 * format: binary
 * 404:
 * description: Not found
 */
// --- GET /inventory/:id/photo [cite: 48] ---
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

/**
 * @swagger
 * /inventory/{id}:
 * put:
 * summary: Update inventory item name or description
 * parameters:
 * - in: path
 * name: id
 * required: true
 * schema:
 * type: string
 * requestBody:
 * content:
 * application/json:
 * schema:
 * type: object
 * properties:
 * name:
 * type: string
 * description:
 * type: string
 * responses:
 * 200:
 * description: Updated
 * 404:
 * description: Not found
 */
// --- PUT /inventory/:id [cite: 48] ---
app.put('/inventory/:id', (req, res) => {
  const item = inventoryList.find(i => i.id === req.params.id);
  if (!item) return res.status(404).send('Not found');

  const { name, description } = req.body;
  if (name) item.name = name;
  if (description) item.description = description;

  res.send('Updated');
});

/**
 * @swagger
 * /inventory/{id}/photo:
 * put:
 * summary: Update photo of the inventory item
 * parameters:
 * - in: path
 * name: id
 * required: true
 * schema:
 * type: string
 * requestBody:
 * content:
 * multipart/form-data:
 * schema:
 * type: object
 * properties:
 * photo:
 * type: string
 * format: binary
 * responses:
 * 200:
 * description: Photo updated
 * 404:
 * description: Not found
 */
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

/**
 * @swagger
 * /inventory/{id}:
 * delete:
 * summary: Delete an inventory item
 * parameters:
 * - in: path
 * name: id
 * required: true
 * schema:
 * type: string
 * responses:
 * 200:
 * description: Deleted
 * 404:
 * description: Not found
 */
// --- DELETE /inventory/:id [cite: 57] ---
app.delete('/inventory/:id', (req, res) => {
  const index = inventoryList.findIndex(i => i.id === req.params.id);
  if (index === -1) return res.status(404).send('Not found');

  inventoryList.splice(index, 1);
  res.send('Deleted');
});

/**
 * @swagger
 * /search:
 * post:
 * summary: Search for an item by ID
 * requestBody:
 * content:
 * application/x-www-form-urlencoded:
 * schema:
 * type: object
 * properties:
 * id:
 * type: string
 * has_photo:
 * type: string
 * responses:
 * 200:
 * description: Found item
 * 404:
 * description: Not Found
 */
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
    res.status(404).send('Not Found or Method Not Allowed');
});

// Запуск сервера [cite: 43]
app.listen(options.port, options.host, () => {
  console.log(`Server is running at http://${options.host}:${options.port}`);
  console.log(`Swagger Docs available at http://${options.host}:${options.port}/docs`);
  console.log(`Cache directory: ${cacheDir}`);
});