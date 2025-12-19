const API_URL = 'http://localhost:3000/api';

function formatDate(dateString) {
    if (!dateString) return 'Неизвестно';
    const date = new Date(dateString);
    return date.toLocaleDateString('ru-RU', { year: 'numeric', month: 'long', day: 'numeric' });
}

async function loadNews() {
    const container = document.getElementById('news-container');
    
    if (!container) return;
    container.innerHTML = `
        <div class="loading-state">
            <i class='bx bx-loader-alt bx-spin'></i>
            <p>Загрузка новостей...</p>
        </div>
    `;
    
    try {
        const response = await fetch(`${API_URL}/news`);
        const data = await response.json();
        
        if (data.success && data.data.length > 0) {
            container.innerHTML = '';
            container.className = 'news-grid';
            
            data.data.forEach(newsItem => {
                const newsCard = createNewsCard(newsItem);
                container.innerHTML += newsCard;
            });
        } else {
            container.innerHTML = `
                <div class="empty-state">
                    <i class='bx bx-news'></i>
                    <p>Пока нет новостей в базе данных</p>
                </div>
            `;
        }
    } catch (error) {
        container.innerHTML = `
            <div class="error-state">
                <i class='bx bx-error'></i>
                <p>Ошибка загрузки: ${error.message}</p>
                <p style="font-size: 14px; margin-top: 10px;">Убедитесь, что сервер запущен (npm start)</p>
            </div>
        `;
    }
}

function createNewsCard(newsItem) {
    const gameNames = {
        1: 'Dota 2',
        2: 'CS:GO',
        3: 'The Witcher 3'
    };
    
    const gameName = gameNames[newsItem.game_id] || 'Общее';
    const gameLink = newsItem.game_id ? `game.html?id=${newsItem.game_id}` : '#';
    
    return `
        <article class="news-card glass">
            <div class="news-header">
                <div class="news-meta">
                    <span class="news-date"><i class='bx bx-time'></i> ${formatDate(newsItem.published_date)}</span>
                    ${newsItem.game_id ? `<a href="${gameLink}" class="news-game-link"><i class='bx bx-joystick'></i> ${gameName}</a>` : ''}
                </div>
                <span class="news-category ${getCategoryClass(newsItem.category)}">${newsItem.category}</span>
            </div>
            <h2 class="news-title">${newsItem.title}</h2>
            <p class="news-content">${newsItem.content}</p>
            <div class="news-footer">
                <span class="news-author"><i class='bx bx-user'></i> ${newsItem.author}</span>
            </div>
        </article>
    `;
}

function getCategoryClass(category) {
    const classes = {
        'Обновление': 'category-update',
        'Киберспорт': 'category-esports',
        'Новость': 'category-news',
        'Анонс': 'category-announcement'
    };
    return classes[category] || '';
}

if (document.getElementById('news-container')) {
    loadNews();
}

