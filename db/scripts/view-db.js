const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const dbPath = path.join(__dirname, '../gamewiki.db');

(async () => {
    console.log('Просмотр базы данных GameWiki\n');
    console.log('═══════════════════════════════════════\n');

    const SQL = await initSqlJs();
    const buffer = fs.readFileSync(dbPath);
    const db = new SQL.Database(buffer);

    console.log('ПОЛЬЗОВАТЕЛИ (users):');
    console.log('─────────────────────────────────────');
    const users = db.exec('SELECT * FROM users');
    if (users.length > 0 && users[0].values.length > 0) {
        console.table(users[0].values.map(row => ({
            ID: row[0],
            Username: row[1],
            Email: row[2],
            Password: row[3],
            Created: row[4],
            LastLogin: row[5]
        })));
    } else {
        console.log('   Таблица пуста\n');
    }

    console.log('\nИГРЫ (games):');
    console.log('─────────────────────────────────────');
    const games = db.exec('SELECT * FROM games');
    if (games.length > 0 && games[0].values.length > 0) {
        console.table(games[0].values.map(row => ({
            ID: row[0],
            Title: row[1],
            Genre: row[3],
            Platform: row[4],
            ReleaseDate: row[5],
            Developer: row[6],
            Rating: row[8],
            Image: row[9]
        })));
    } else {
        console.log('   Таблица пуста\n');
    }

    console.log('\nНОВОСТИ (news):');
    console.log('─────────────────────────────────────');
    const news = db.exec('SELECT * FROM news');
    if (news.length > 0 && news[0].values.length > 0) {
        console.table(news[0].values.map(row => ({
            ID: row[0],
            Title: row[1],
            Category: row[3],
            Author: row[4],
            Published: row[5]
        })));
    } else {
        console.log('   Таблица пуста\n');
    }

    console.log('\nИЗБРАННОЕ (favorites):');
    console.log('─────────────────────────────────────');
    try {
        const favorites = db.exec('SELECT * FROM favorites');
        if (favorites.length > 0 && favorites[0].values.length > 0) {
            console.table(favorites[0].values.map(row => ({
                ID: row[0],
                UserID: row[1],
                GameID: row[2],
                CreatedAt: row[3]
            })));
        } else {
            console.log('   Таблица пуста\n');
        }
    } catch (e) {
        console.log('   Таблица не существует или ошибка:', e.message);
    }

    console.log('\nРЕЙТИНГИ ПОЛЬЗОВАТЕЛЕЙ (user_ratings):');
    console.log('─────────────────────────────────────');
    try {
        const ratings = db.exec('SELECT * FROM user_ratings');
        if (ratings.length > 0 && ratings[0].values.length > 0) {
            console.table(ratings[0].values.map(row => ({
                ID: row[0],
                UserID: row[1],
                GameID: row[2],
                Rating: row[3],
                CreatedAt: row[4],
                UpdatedAt: row[5]
            })));
        } else {
            console.log('   Таблица пуста\n');
        }
    } catch (e) {
        console.log('   Таблица не существует или ошибка:', e.message);
    }

    console.log('\nСТАТИСТИКА РЕЙТИНГОВ:');
    console.log('─────────────────────────────────────');
    try {
        const stats = db.exec(`
            SELECT 
                g.id,
                g.title,
                COUNT(ur.id) as rating_count,
                AVG(ur.rating) as avg_rating
            FROM games g
            LEFT JOIN user_ratings ur ON g.id = ur.game_id
            GROUP BY g.id
            HAVING COUNT(ur.id) > 0
            ORDER BY avg_rating DESC
        `);
        if (stats.length > 0 && stats[0].values.length > 0) {
            console.table(stats[0].values.map(row => ({
                GameID: row[0],
                GameTitle: row[1],
                RatingCount: row[2],
                AvgRating: row[3] ? parseFloat(row[3]).toFixed(2) : '0.00'
            })));
        } else {
            console.log('   Нет рейтингов\n');
        }
    } catch (e) {
        console.log('   Ошибка при получении статистики:', e.message);
    }

    console.log('\nСТРУКТУРА ТАБЛИЦ:');
    console.log('─────────────────────────────────────');
    try {
        const tables = db.exec("SELECT name FROM sqlite_master WHERE type='table'");
        if (tables.length > 0 && tables[0].values.length > 0) {
            console.log('   Существующие таблицы:');
            tables[0].values.forEach(row => {
                console.log(`   - ${row[0]}`);
            });
        }
    } catch (e) {
        console.log('   Ошибка:', e.message);
    }

    db.close();
    console.log('\n═══════════════════════════════════════\n');
})();

