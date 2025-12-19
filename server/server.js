const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const initSqlJs = require('sql.js');

const app = express();
const PORT = process.env.PORT || 3000;
let db;
const dbPath = path.join(__dirname, '../db/gamewiki.db');
const logFilePath = path.join(__dirname, '../logs/server.log');

// Создание директории для логов если её нет
if (!fs.existsSync(path.join(__dirname, '../logs'))) {
    fs.mkdirSync(path.join(__dirname, '../logs'), { recursive: true });
}

// Функция для записи логов
function writeLog(level, module, message, data = null) {
    const timestamp = new Date().toISOString();
    let logEntry = `[${timestamp}] [${level}] [${module}] ${message}`;
    
    if (data) {
        if (typeof data === 'object') {
            logEntry += ` | Data: ${JSON.stringify(data)}`;
        } else {
            logEntry += ` | Data: ${data}`;
        }
    }
    
    // Запись в файл
    fs.appendFileSync(logFilePath, logEntry + '\n', 'utf8');
    
    // Вывод в консоль
    const consoleMessage = `[${level}] [${module}] ${message}`;
    if (level === 'ERROR') {
        console.error(consoleMessage);
    } else if (level === 'WARN') {
        console.warn(consoleMessage);
    } else {
        console.log(consoleMessage);
    }
}

// Функция для проверки занятости порта
function isPortInUse(port) {
    return new Promise((resolve) => {
        const net = require('net');
        const server = net.createServer();
        
        server.once('error', (err) => {
            if (err.code === 'EADDRINUSE') {
                resolve(true);
            } else {
                resolve(false);
            }
        });
        
        server.once('listening', () => {
            server.close();
            resolve(false);
        });
        
        server.listen(port);
    });
}

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..')));
app.use('/images', express.static(path.join(__dirname, '../db/images')));

// Middleware для логирования запросов
app.use((req, res, next) => {
    const start = Date.now();
    
    res.on('finish', () => {
        const duration = Date.now() - start;
        writeLog('INFO', 'REQUEST', `${req.method} ${req.url} ${res.statusCode} ${duration}ms`, {
            ip: req.ip,
            userAgent: req.get('User-Agent'),
            referer: req.get('Referer') || 'direct'
        });
    });
    
    next();
});

async function loadDatabase() {
    try {
        const SQL = await initSqlJs();
        if (fs.existsSync(dbPath)) {
            const buffer = fs.readFileSync(dbPath);
            db = new SQL.Database(buffer);
            writeLog('INFO', 'DATABASE', 'База данных загружена из файла', { path: dbPath });
            createFavoritesTable();
        } else {
            db = new SQL.Database();
            writeLog('INFO', 'DATABASE', 'Создана новая база данных');
            createFavoritesTable();
        }
    } catch (error) {
        writeLog('ERROR', 'DATABASE', 'Ошибка загрузки базы данных', error.message);
        throw error;
    }
}

function createFavoritesTable() {
    try {
        db.run(`
            CREATE TABLE IF NOT EXISTS favorites (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                game_id INTEGER NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id),
                FOREIGN KEY (game_id) REFERENCES games(id),
                UNIQUE(user_id, game_id)
            )
        `);
        db.run(`
            CREATE TABLE IF NOT EXISTS user_ratings (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                game_id INTEGER NOT NULL,
                rating INTEGER CHECK(rating >= 1 AND rating <= 10),
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME,
                UNIQUE(user_id, game_id),
                FOREIGN KEY (user_id) REFERENCES users(id),
                FOREIGN KEY (game_id) REFERENCES games(id)
            )
        `);
        writeLog('INFO', 'DATABASE', 'Таблицы избранного и рейтингов созданы/проверены');
    } catch (error) {
        writeLog('ERROR', 'DATABASE', 'Ошибка при создании таблиц', error.message);
    }
}

function dbSelect(sql, params = []) {
    if (params.length === 0) {
        return db.exec(sql);
    }
    const stmt = db.prepare(sql);
    if (params.length > 0) {
        stmt.bind(params);
    }
    const result = [];
    while (stmt.step()) {
        result.push(stmt.getAsObject());
    }
    stmt.free();
    if (result.length === 0) return [];
    
    const firstRow = result[0];
    const columns = Object.keys(firstRow);
    
    const values = result.map(row => {
        return columns.map(col => {
            const value = row[col];
            if (typeof value === 'number') {
                return value;
            }
            if (typeof value === 'string' && !isNaN(value) && value !== '') {
                return parseFloat(value);
            }
            return value;
        });
    });
    
    return [{
        columns: columns,
        values: values
    }];
}

function dbRun(sql, params = []) {
    if (params.length === 0) {
        db.run(sql);
        return;
    }
    const stmt = db.prepare(sql);
    stmt.bind(params);
    stmt.step();
    stmt.free();
}

app.post('/api/ratings/set', (req, res) => {
    try {
        const { userId, gameId, rating } = req.body;
        
        if (!userId || !gameId || !rating) {
            writeLog('WARN', 'RATINGS', 'Отсутствуют обязательные поля', req.body);
            return res.status(400).json({ 
                success: false, 
                error: 'Требуется userId, gameId и rating',
                received: req.body
            });
        }
        
        if (rating < 1 || rating > 10) {
            writeLog('WARN', 'RATINGS', 'Некорректное значение рейтинга', { userId, gameId, rating });
            return res.status(400).json({ success: false, error: 'Рейтинг должен быть от 1 до 10' });
        }
        
        const userCheck = dbSelect('SELECT * FROM users WHERE id = ?', [userId]);
        if (userCheck.length === 0 || userCheck[0].values.length === 0) {
            writeLog('WARN', 'RATINGS', 'Пользователь не найден', { userId, gameId });
            return res.status(404).json({ success: false, error: 'Пользователь не найден' });
        }
        
        const gameCheck = dbSelect('SELECT * FROM games WHERE id = ?', [gameId]);
        if (gameCheck.length === 0 || gameCheck[0].values.length === 0) {
            writeLog('WARN', 'RATINGS', 'Игра не найдена', { userId, gameId });
            return res.status(404).json({ success: false, error: 'Игра не найдена' });
        }
        
        const existingCheck = dbSelect('SELECT * FROM user_ratings WHERE user_id = ? AND game_id = ?', [userId, gameId]);
        
        let message = '';
        let action = '';
        
        if (existingCheck.length > 0 && existingCheck[0].values.length > 0) {
            dbRun('UPDATE user_ratings SET rating = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ? AND game_id = ?', 
                [rating, userId, gameId]);
            message = 'Рейтинг обновлён';
            action = 'UPDATE';
            writeLog('INFO', 'RATINGS', 'Рейтинг обновлен', { userId, gameId, rating, action });
        } else {
            dbRun('INSERT INTO user_ratings (user_id, game_id, rating) VALUES (?, ?, ?)', 
                [userId, gameId, rating]);
            message = 'Рейтинг добавлен';
            action = 'INSERT';
            writeLog('INFO', 'RATINGS', 'Рейтинг добавлен', { userId, gameId, rating, action });
        }
        
        saveDatabase();
        
        const statsResult = dbSelect(`
            SELECT 
                COUNT(*) as total_ratings,
                AVG(rating) as average_rating
            FROM user_ratings 
            WHERE game_id = ?
        `, [gameId]);
        
        let stats;
        if (statsResult.length > 0 && statsResult[0].values && statsResult[0].values.length > 0) {
            const totalRatings = statsResult[0].values[0][0] || 0;
            const avgRating = statsResult[0].values[0][1];
            stats = {
                total_ratings: totalRatings,
                average_rating: avgRating ? parseFloat(avgRating).toFixed(1) : "0.0"
            };
        } else {
            stats = { 
                total_ratings: 0, 
                average_rating: "0.0" 
            };
        }
        
        writeLog('INFO', 'RATINGS', 'Статистика рейтингов обновлена', { gameId, stats });
        
        res.json({ 
            success: true, 
            message: message,
            data: { 
                rating: rating, 
                stats: stats 
            }
        });
    } catch (error) {
        writeLog('ERROR', 'RATINGS', 'Ошибка установки рейтинга', { error: error.message, stack: error.stack });
        console.error('Error in /api/ratings/set:', error);
        res.status(500).json({ 
            success: false, 
            error: error.message,
            stack: error.stack 
        });
    }
});

app.get('/api/ratings/game/:gameId', (req, res) => {
    try {
        const gameId = req.params.gameId;
        writeLog('INFO', 'RATINGS', 'Запрос статистики рейтингов игры', { gameId });
        
        const result = dbSelect(`
            SELECT 
                COUNT(*) as total_ratings,
                AVG(rating) as average_rating
            FROM user_ratings 
            WHERE game_id = ?
        `, [gameId]);
        
        let stats;
        if (result.length > 0 && result[0].values && result[0].values.length > 0) {
            const totalRatings = result[0].values[0][0] || 0;
            const avgRating = result[0].values[0][1];
            stats = {
                total_ratings: totalRatings,
                average_rating: avgRating ? parseFloat(avgRating).toFixed(1) : "0.0"
            };
        } else {
            stats = { total_ratings: 0, average_rating: "0.0" };
        }
        
        writeLog('INFO', 'RATINGS', 'Статистика рейтингов игры получена', { gameId, stats });
        res.json({ success: true, data: stats });
    } catch (error) {
        writeLog('ERROR', 'RATINGS', 'Ошибка получения статистики рейтингов', { gameId, error: error.message });
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/ratings/user/:userId/:gameId', (req, res) => {
    try {
        const { userId, gameId } = req.params;
        writeLog('INFO', 'RATINGS', 'Запрос рейтинга пользователя для игры', { userId, gameId });
        
        const result = dbSelect('SELECT rating FROM user_ratings WHERE user_id = ? AND game_id = ?', [userId, gameId]);
        
        const userRating = result.length > 0 && result[0].values.length > 0 ? 
            result[0].values[0][0] : null;
        
        writeLog('INFO', 'RATINGS', 'Рейтинг пользователя получен', { userId, gameId, userRating });
        res.json({ success: true, data: { userRating } });
    } catch (error) {
        writeLog('ERROR', 'RATINGS', 'Ошибка получения рейтинга пользователя', { userId, gameId, error: error.message });
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/ratings/top', (req, res) => {
    try {
        const limit = req.query.limit || 5;
        writeLog('INFO', 'RATINGS', 'Запрос топ-игр по рейтингу', { limit });
        
        const result = dbSelect(`
            SELECT 
                g.id,
                g.title,
                g.image_url,
                g.genre,
                AVG(ur.rating) as avg_rating,
                COUNT(ur.id) as rating_count
            FROM games g
            LEFT JOIN user_ratings ur ON g.id = ur.game_id
            GROUP BY g.id
            HAVING COUNT(ur.id) >= 3
            ORDER BY avg_rating DESC
            LIMIT ?
        `, [limit]);
        
        const topGames = result.length > 0 ? result[0].values.map(row => ({
            id: row[0],
            title: row[1],
            image_url: row[2],
            genre: row[3],
            avg_rating: row[4] ? parseFloat(row[4]).toFixed(1) : 0,
            rating_count: row[5]
        })) : [];
        
        writeLog('INFO', 'RATINGS', 'Топ-игры по рейтингу получены', { count: topGames.length });
        res.json({ success: true, data: topGames });
    } catch (error) {
        writeLog('ERROR', 'RATINGS', 'Ошибка получения топ-игр по рейтингу', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

function saveDatabase() {
    try {
        const data = db.export();
        const buffer = Buffer.from(data);
        fs.writeFileSync(dbPath, buffer);
        writeLog('INFO', 'DATABASE', 'База данных сохранена');
    } catch (error) {
        writeLog('ERROR', 'DATABASE', 'Ошибка сохранения базы данных', error.message);
    }
}

app.use('/api', (req, res, next) => {
    if (!db) {
        writeLog('ERROR', 'DATABASE', 'Попытка доступа к API без загруженной базы данных');
        return res.status(503).json({ success: false, error: 'База данных не загружена' });
    }
    next();
});

app.post('/api/auth/register', (req, res) => {
    try {
        const { username, email, password } = req.body;
        if (!username || !email || !password) {
            writeLog('WARN', 'AUTH', 'Регистрация: отсутствуют обязательные поля', { username, email });
            return res.status(400).json({ success: false, error: 'Все поля обязательны' });
        }
        
        const checkUser = dbSelect('SELECT * FROM users WHERE username = ? OR email = ?', [username, email]);
        if (checkUser.length > 0 && checkUser[0].values.length > 0) {
            writeLog('WARN', 'AUTH', 'Регистрация: пользователь уже существует', { username, email });
            return res.status(409).json({ success: false, error: 'Пользователь уже существует' });
        }
        
        dbRun('INSERT INTO users (username, email, password) VALUES (?, ?, ?)', [username, email, password]);
        const result = db.exec('SELECT last_insert_rowid()');
        const id = result[0].values[0][0];
        saveDatabase();
        
        const userResult = dbSelect('SELECT id, username, email, created_at FROM users WHERE id = ?', [id]);
        const userData = {
            id: userResult[0].values[0][0],
            username: userResult[0].values[0][1],
            email: userResult[0].values[0][2],
            created_at: userResult[0].values[0][3]
        };
        
        writeLog('INFO', 'AUTH', 'Успешная регистрация пользователя', { userId: id, username, email });
        
        res.status(201).json({ success: true, message: 'Регистрация успешна', data: userData });
    } catch (error) {
        writeLog('ERROR', 'AUTH', 'Ошибка регистрации пользователя', { error: error.message, stack: error.stack });
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/auth/login', (req, res) => {
    try {
        const { username, password } = req.body;
        if (!username || !password) {
            writeLog('WARN', 'AUTH', 'Вход: отсутствуют обязательные поля', { username });
            return res.status(400).json({ success: false, error: 'Логин и пароль обязательны' });
        }
        
        const result = dbSelect('SELECT * FROM users WHERE username = ?', [username]);
        if (result.length === 0 || result[0].values.length === 0) {
            writeLog('WARN', 'AUTH', 'Вход: пользователь не найден', { username });
            return res.status(401).json({ success: false, error: 'Неверный логин или пароль' });
        }
        
        const user = {
            id: result[0].values[0][0],
            username: result[0].values[0][1],
            email: result[0].values[0][2],
            password: result[0].values[0][3],
            created_at: result[0].values[0][4]
        };
        
        if (user.password !== password) {
            writeLog('WARN', 'AUTH', 'Вход: неверный пароль', { userId: user.id, username });
            return res.status(401).json({ success: false, error: 'Неверный логин или пароль' });
        }
        
        // Обновляем время последнего входа
        dbRun('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?', [user.id]);
        saveDatabase();
        
        writeLog('INFO', 'AUTH', 'Успешный вход пользователя', { 
            userId: user.id, 
            username: user.username, 
            email: user.email 
        });
        
        res.json({ 
            success: true, 
            message: 'Вход выполнен',
            data: { id: user.id, username: user.username, email: user.email, created_at: user.created_at }
        });
    } catch (error) {
        writeLog('ERROR', 'AUTH', 'Ошибка входа пользователя', { error: error.message, stack: error.stack });
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/games', (req, res) => {
    try {
        writeLog('INFO', 'GAMES', 'Запрос списка всех игр');
        const result = db.exec('SELECT * FROM games ORDER BY release_date DESC');
        const games = result.length > 0 ? result[0].values.map(row => ({
            id: row[0], title: row[1], description: row[2], full_description: row[3],
            genre: row[4], platform: row[5], release_date: row[6],
            developer: row[7], publisher: row[8], rating: row[9],
            image_url: row[10], created_at: row[11]
        })) : [];
        writeLog('INFO', 'GAMES', 'Список игр получен', { count: games.length });
        res.json({ success: true, data: games });
    } catch (error) {
        writeLog('ERROR', 'GAMES', 'Ошибка получения списка игр', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/games/:id', (req, res) => {
    try {
        const gameId = req.params.id;
        writeLog('INFO', 'GAMES', 'Запрос информации об игре', { gameId });
        
        const result = dbSelect('SELECT * FROM games WHERE id = ?', [gameId]);
        if (result.length > 0 && result[0].values.length > 0) {
            const row = result[0].values[0];
            const game = {
                id: row[0], title: row[1], description: row[2], full_description: row[3],
                genre: row[4], platform: row[5], release_date: row[6],
                developer: row[7], publisher: row[8], rating: row[9],
                image_url: row[10], created_at: row[11]
            };
            writeLog('INFO', 'GAMES', 'Информация об игре получена', { gameId, title: game.title });
            res.json({ success: true, data: game });
        } else {
            writeLog('WARN', 'GAMES', 'Игра не найдена', { gameId });
            res.status(404).json({ success: false, error: 'Игра не найдена' });
        }
    } catch (error) {
        writeLog('ERROR', 'GAMES', 'Ошибка получения информации об игре', { gameId, error: error.message });
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/news', (req, res) => {
    try {
        writeLog('INFO', 'NEWS', 'Запрос списка всех новостей');
        const result = db.exec('SELECT * FROM news ORDER BY published_date DESC');
        const news = result.length > 0 ? result[0].values.map(row => ({
            id: row[0], title: row[1], content: row[2], category: row[3],
            author: row[4], published_date: row[5], game_id: row[6], created_at: row[7]
        })) : [];
        writeLog('INFO', 'NEWS', 'Список новостей получен', { count: news.length });
        res.json({ success: true, data: news });
    } catch (error) {
        writeLog('ERROR', 'NEWS', 'Ошибка получения списка новостей', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/news/game/:gameId', (req, res) => {
    try {
        const gameId = req.params.gameId;
        writeLog('INFO', 'NEWS', 'Запрос новостей по игре', { gameId });
        
        const result = dbSelect('SELECT * FROM news WHERE game_id = ? ORDER BY published_date DESC', [gameId]);
        const news = result.length > 0 ? result[0].values.map(row => ({
            id: row[0], title: row[1], content: row[2], category: row[3],
            author: row[4], published_date: row[5], game_id: row[6], created_at: row[7]
        })) : [];
        writeLog('INFO', 'NEWS', 'Новости по игре получены', { gameId, count: news.length });
        res.json({ success: true, data: news });
    } catch (error) {
        writeLog('ERROR', 'NEWS', 'Ошибка получения новостей по игре', { gameId, error: error.message });
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/favorites/add', (req, res) => {
    try {
        const { userId, gameId } = req.body;
        
        if (!userId || !gameId) {
            writeLog('WARN', 'FAVORITES', 'Добавление в избранное: отсутствуют обязательные поля', req.body);
            return res.status(400).json({ success: false, error: 'Требуется userId и gameId' });
        }
        
        const userCheck = dbSelect('SELECT * FROM users WHERE id = ?', [userId]);
        if (userCheck.length === 0 || userCheck[0].values.length === 0) {
            writeLog('WARN', 'FAVORITES', 'Добавление в избранное: пользователь не найден', { userId, gameId });
            return res.status(404).json({ success: false, error: 'Пользователь не найден' });
        }
        
        const gameCheck = dbSelect('SELECT * FROM games WHERE id = ?', [gameId]);
        if (gameCheck.length === 0 || gameCheck[0].values.length === 0) {
            writeLog('WARN', 'FAVORITES', 'Добавление в избранное: игра не найдена', { userId, gameId });
            return res.status(404).json({ success: false, error: 'Игра не найдена' });
        }
        
        const existingCheck = dbSelect('SELECT * FROM favorites WHERE user_id = ? AND game_id = ?', [userId, gameId]);
        if (existingCheck.length > 0 && existingCheck[0].values.length > 0) {
            writeLog('WARN', 'FAVORITES', 'Добавление в избранное: игра уже в избранном', { userId, gameId });
            return res.status(409).json({ success: false, error: 'Игра уже в избранном' });
        }
        
        dbRun('INSERT INTO favorites (user_id, game_id) VALUES (?, ?)', [userId, gameId]);
        saveDatabase();
        
        writeLog('INFO', 'FAVORITES', 'Игра добавлена в избранное', { userId, gameId });
        
        res.json({ success: true, message: 'Игра добавлена в избранное' });
    } catch (error) {
        writeLog('ERROR', 'FAVORITES', 'Ошибка добавления в избранное', { userId, gameId, error: error.message });
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/favorites/remove', (req, res) => {
    try {
        const { userId, gameId } = req.body;
        
        if (!userId || !gameId) {
            writeLog('WARN', 'FAVORITES', 'Удаление из избранного: отсутствуют обязательные поля', req.body);
            return res.status(400).json({ success: false, error: 'Требуется userId и gameId' });
        }
        
        const check = dbSelect('SELECT * FROM favorites WHERE user_id = ? AND game_id = ?', [userId, gameId]);
        if (check.length === 0 || check[0].values.length === 0) {
            writeLog('WARN', 'FAVORITES', 'Удаление из избранного: игра не найдена в избранном', { userId, gameId });
            return res.status(404).json({ success: false, error: 'Игра не найдена в избранном' });
        }
        
        dbRun('DELETE FROM favorites WHERE user_id = ? AND game_id = ?', [userId, gameId]);
        saveDatabase();
        
        writeLog('INFO', 'FAVORITES', 'Игра удалена из избранного', { userId, gameId });
        
        res.json({ success: true, message: 'Игра удалена из избранного' });
    } catch (error) {
        writeLog('ERROR', 'FAVORITES', 'Ошибка удаления из избранного', { userId, gameId, error: error.message });
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/favorites/:userId', (req, res) => {
    try {
        const userId = req.params.userId;
        writeLog('INFO', 'FAVORITES', 'Запрос избранных игр пользователя', { userId });
        
        const result = dbSelect(`
            SELECT g.*, f.created_at as favorite_date 
            FROM games g 
            INNER JOIN favorites f ON g.id = f.game_id 
            WHERE f.user_id = ? 
            ORDER BY f.created_at DESC
        `, [userId]);
        
        const games = result.length > 0 ? result[0].values.map(row => ({
            id: row[0], title: row[1], description: row[2], full_description: row[3],
            genre: row[4], platform: row[5], release_date: row[6],
            developer: row[7], publisher: row[8], rating: row[9],
            image_url: row[10], created_at: row[11],
            favorite_date: row[12]
        })) : [];
        
        writeLog('INFO', 'FAVORITES', 'Избранные игры пользователя получены', { userId, count: games.length });
        res.json({ success: true, data: games });
    } catch (error) {
        writeLog('ERROR', 'FAVORITES', 'Ошибка получения избранных игр', { userId, error: error.message });
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/favorites/check/:userId/:gameId', (req, res) => {
    try {
        const { userId, gameId } = req.params;
        writeLog('INFO', 'FAVORITES', 'Проверка статуса избранного', { userId, gameId });
        
        const result = dbSelect('SELECT * FROM favorites WHERE user_id = ? AND game_id = ?', [userId, gameId]);
        const isFavorite = result.length > 0 && result[0].values.length > 0;
        
        writeLog('INFO', 'FAVORITES', 'Статус избранного проверен', { userId, gameId, isFavorite });
        res.json({ success: true, data: { isFavorite } });
    } catch (error) {
        writeLog('ERROR', 'FAVORITES', 'Ошибка проверки статуса избранного', { userId, gameId, error: error.message });
        res.status(500).json({ success: false, error: error.message });
    }
});

// Эндпоинт для просмотра логов
app.get('/api/logs', (req, res) => {
    try {
        if (fs.existsSync(logFilePath)) {
            const logs = fs.readFileSync(logFilePath, 'utf8');
            const lines = logs.split('\n').filter(line => line.trim() !== '');
            const lastLines = lines.slice(-100);
            writeLog('INFO', 'LOGS', 'Просмотр логов администратором');
            res.json({ success: true, logs: lastLines });
        } else {
            writeLog('INFO', 'LOGS', 'Файл логов не найден');
            res.json({ success: true, logs: [] });
        }
    } catch (error) {
        writeLog('ERROR', 'LOGS', 'Ошибка чтения логов', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Запуск сервера с обработкой ошибки занятого порта
loadDatabase().then(async () => {
    try {
        // Проверяем, занят ли порт
        const portInUse = await isPortInUse(PORT);
        
        if (portInUse) {
            writeLog('WARN', 'SERVER', `Порт ${PORT} уже занят, пробуем порт ${Number(PORT) + 1}`);
            
            // Пробуем следующий порт
            const newPort = Number(PORT) + 1;
            app.listen(newPort, () => {
                writeLog('INFO', 'SERVER', 'GameWiki Server Started', { 
                    port: newPort, 
                    originalPort: PORT,
                    url: `http://localhost:${newPort}` 
                });
                console.log(`⚠️  Порт ${PORT} был занят, сервер запущен на порту ${newPort}`);
                console.log(`🌐 URL: http://localhost:${newPort}`);
                console.log('🗄️  Database: SQLite (gamewiki.db)');
                console.log('📝 Logs: logs/server.log');
                console.log('✅ Status: Running');
            });
        } else {
            // Порт свободен, запускаем на указанном порту
            app.listen(PORT, () => {
                writeLog('INFO', 'SERVER', 'GameWiki Server Started', { 
                    port: PORT, 
                    url: `http://localhost:${PORT}` 
                });
                console.log('🚀 GameWiki Server Started');
                console.log(`🌐 URL: http://localhost:${PORT}`);
                console.log('🗄️  Database: SQLite (gamewiki.db)');
                console.log('📝 Logs: logs/server.log');
                console.log('✅ Status: Running');
            });
        }
    } catch (error) {
        writeLog('ERROR', 'SERVER', 'Ошибка запуска сервера', error.message);
        console.error('❌ Ошибка запуска сервера:', error.message);
        process.exit(1);
    }
}).catch(error => {
    writeLog('ERROR', 'SERVER', 'Критическая ошибка при загрузке базы данных', error.message);
    console.error('❌ Критическая ошибка:', error.message);
    process.exit(1);
});

// Обработка сигнала завершения
process.on('SIGINT', () => {
    try {
        saveDatabase();
        writeLog('INFO', 'SERVER', 'Сервер остановлен по сигналу SIGINT');
        console.log('\n👋 Сервер остановлен');
        process.exit(0);
    } catch (error) {
        writeLog('ERROR', 'SERVER', 'Ошибка при завершении работы', error.message);
        console.error('❌ Ошибка при завершении работы:', error.message);
        process.exit(1);
    }
});

// Обработка необработанных исключений
process.on('uncaughtException', (error) => {
    writeLog('ERROR', 'SERVER', 'Необработанное исключение', {
        message: error.message,
        stack: error.stack
    });
    console.error('💥 Необработанное исключение:', error);
    // Не завершаем процесс, чтобы сервер продолжал работать
});

process.on('unhandledRejection', (reason, promise) => {
    writeLog('ERROR', 'SERVER', 'Необработанный промис', {
        reason: reason instanceof Error ? reason.message : reason
    });
    console.error('💥 Необработанный промис:', reason);
});