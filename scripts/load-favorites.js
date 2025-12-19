const API_URL = 'http://localhost:3000/api';

async function loadFavorites() {
    const container = document.getElementById('favorites-container');
    const user = JSON.parse(localStorage.getItem('user'));
    
    if (!user) {
        container.innerHTML = `
            <div class="empty-state">
                <i class='bx bx-log-in'></i>
                <p>Войдите в аккаунт, чтобы просмотреть избранное</p>
                <a href="profile.html" class="back-button" style="margin-top: 20px;">
                    <i class='bx bx-log-in'></i>
                    Войти в аккаунт
                </a>
            </div>
        `;
        return;
    }
    
    container.innerHTML = `
        <div class="loading-state">
            <i class='bx bx-loader-alt bx-spin'></i>
            <p>Загрузка избранных игр...</p>
        </div>
    `;
    
    try {
        const response = await fetch(`${API_URL}/favorites/${user.id}`);
        const data = await response.json();
        
        if (data.success && data.data.length > 0) {
            container.innerHTML = '';
            
            data.data.forEach(game => {
                const gameCard = createFavoriteGameCard(game);
                container.innerHTML += gameCard;
            });
            
            addFavoriteEventListeners();
        } else {
            container.innerHTML = `
                <div class="empty-state">
                    <i class='bx bx-heart'></i>
                    <p>У вас пока нет избранных игр</p>
                    <a href="../index.html" class="back-button" style="margin-top: 20px;">
                        <i class='bx bx-joystick'></i>
                        Перейти к играм
                    </a>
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

function createFavoriteGameCard(game) {
    return `
        <div class="game-card glass" data-game-id="${game.id}">
            <div class="game-image" onclick="window.location.href='game.html?id=${game.id}'">
                <img src="${game.image_url}" alt="${game.title}" onerror="this.src='/images/games/placeholder.jpg'">
                <div class="game-rating">
                    <i class='bx bx-star'></i>
                    <span>${game.rating}</span>
                </div>
            </div>
            <div class="game-info">
                <div class="game-header">
                    <h3 class="game-title" onclick="window.location.href='game.html?id=${game.id}'">${game.title}</h3>
                    <button class="favorite-btn favorite-active" data-game-id="${game.id}">
                        <i class='bx bxs-heart'></i>
                    </button>
                </div>
                <p class="game-genre">${game.genre}</p>
                <p class="game-description">${game.description}</p>
                <div class="game-meta">
                    <span><i class='bx bx-calendar'></i> ${formatDate(game.release_date)}</span>
                    <span><i class='bx bx-buildings'></i> ${game.developer}</span>
                </div>
                <div class="game-platforms">
                    ${formatPlatforms(game.platform)}
                </div>
                <div class="favorite-date">
                    <i class='bx bx-calendar-heart'></i>
                    Добавлено: ${formatDate(game.favorite_date)}
                </div>
            </div>
        </div>
    `;
}

function formatDate(dateString) {
    if (!dateString) return 'Неизвестно';
    const date = new Date(dateString);
    return date.toLocaleDateString('ru-RU', { year: 'numeric', month: 'long', day: 'numeric' });
}

function formatPlatforms(platformsString) {
    if (!platformsString) return '';
    
    const platforms = platformsString.split(',').map(p => p.trim());
    return platforms.slice(0, 3).map(platform => 
        `<span class="platform-badge">${platform}</span>`
    ).join('');
}

function addFavoriteEventListeners() {
    const favoriteBtns = document.querySelectorAll('.favorite-btn');
    
    favoriteBtns.forEach(btn => {
        btn.addEventListener('click', async (e) => {
            e.stopPropagation();
            
            const user = JSON.parse(localStorage.getItem('user'));
            const gameId = btn.getAttribute('data-game-id');
            
            try {
                const response = await fetch(`${API_URL}/favorites/remove`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        userId: user.id,
                        gameId: gameId
                    })
                });
                
                const result = await response.json();
                
                if (result.success) {
                    const gameCard = btn.closest('.game-card');
                    gameCard.style.opacity = '0';
                    gameCard.style.transform = 'translateY(20px)';
                    
                    setTimeout(() => {
                        gameCard.remove();
                        
                        const container = document.getElementById('favorites-container');
                        if (container.children.length === 0) {
                            container.innerHTML = `
                                <div class="empty-state">
                                    <i class='bx bx-heart'></i>
                                    <p>У вас пока нет избранных игр</p>
                                    <a href="../index.html" class="back-button" style="margin-top: 20px;">
                                        <i class='bx bx-joystick'></i>
                                        Перейти к играм
                                    </a>
                                </div>
                            `;
                        }
                    }, 300);
                    
                    showFavoriteNotification('Игра удалена из избранного');
                } else {
                    showFavoriteNotification('Ошибка: ' + result.error, true);
                }
            } catch (error) {
                console.error('Ошибка при удалении из избранного:', error);
                showFavoriteNotification('Ошибка сервера', true);
            }
        });
    });
}

function showFavoriteNotification(message, isError = false) {
    const oldNotification = document.querySelector('.favorite-notification');
    if (oldNotification) {
        oldNotification.remove();
    }
    
    const notification = document.createElement('div');
    notification.className = `favorite-notification ${isError ? 'error' : 'success'}`;
    notification.innerHTML = `
        <i class='bx ${isError ? 'bx-error' : 'bx-check'}'></i>
        <span>${message}</span>
    `;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.classList.add('show');
    }, 10);
    
    setTimeout(() => {
        notification.classList.remove('show');
        setTimeout(() => {
            if (notification.parentNode) {
                notification.remove();
            }
        }, 300);
    }, 3000);
}

if (document.getElementById('favorites-container')) {
    loadFavorites();
}