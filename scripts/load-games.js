const API_URL = 'http://localhost:3000/api';

async function loadGames() {
    const container = document.getElementById('games-container');
    container.innerHTML = `
        <div class="loading-state">
            <i class='bx bx-loader-alt bx-spin'></i>
            <p>Загрузка игр...</p>
        </div>
    `;
    
    try {
        const response = await fetch(`${API_URL}/games`);
        const data = await response.json();
        
        if (data.success && data.data.length > 0) {
            container.innerHTML = '';
            
            const user = JSON.parse(localStorage.getItem('user'));
            
            let favoriteGames = [];
            if (user) {
                const favResponse = await fetch(`${API_URL}/favorites/${user.id}`);
                const favData = await favResponse.json();
                if (favData.success) {
                    favoriteGames = favData.data;
                }
            }
            
            const ratingPromises = data.data.map(game => 
                fetch(`${API_URL}/ratings/game/${game.id}`)
                    .then(res => res.json())
                    .then(ratingData => ({
                        gameId: game.id,
                        rating: ratingData.success && ratingData.data.total_ratings > 0 
                            ? parseFloat(ratingData.data.average_rating).toFixed(1)
                            : '0.0'
                    }))
                    .catch(() => ({
                        gameId: game.id,
                        rating: '0.0'
                    }))
            );
            
            const ratings = await Promise.all(ratingPromises);
            const ratingMap = {};
            ratings.forEach(r => {
                ratingMap[r.gameId] = r.rating;
            });
            
            data.data.forEach(game => {
                const isFavorite = favoriteGames.some(fav => fav.id === game.id);
                const displayRating = ratingMap[game.id] || '0.0';
                const gameCard = createGameCard(game, isFavorite, displayRating);
                container.innerHTML += gameCard;
            });
            
            addEventListeners();
        } else {
            container.innerHTML = `
                <div class="empty-state">
                    <i class='bx bx-joystick'></i>
                    <p>Пока нет игр в базе данных</p>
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

function createGameCard(game, isFavorite = false, displayRating = null) {
    const favoriteClass = isFavorite ? 'favorite-active' : '';
    const favoriteIcon = isFavorite ? 'bxs-heart' : 'bx-heart';
    const rating = displayRating !== null ? displayRating : (game.rating || '0.0');
    
    return `
        <div class="game-card glass" data-game-id="${game.id}">
            <div class="game-image">
                <img src="${game.image_url}" alt="${game.title}" onerror="this.src='/images/games/placeholder.jpg'">
                <div class="game-rating">
                    <i class='bx bx-star'></i>
                    <span>${rating}</span>
                </div>
            </div>
            <div class="game-info">
                <div class="game-header">
                    <h3 class="game-title">${game.title}</h3>
                    <button class="favorite-btn ${favoriteClass}" data-game-id="${game.id}">
                        <i class='bx ${favoriteIcon}'></i>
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

function addEventListeners() {
    const favoriteBtns = document.querySelectorAll('.favorite-btn');
    
    favoriteBtns.forEach(btn => {
        btn.addEventListener('click', async (e) => {
            e.stopPropagation(); // Останавливаем всплытие, чтобы не сработал клик по карточке
            
            const user = JSON.parse(localStorage.getItem('user'));
            const gameId = btn.getAttribute('data-game-id');
            
            if (!user) {
                window.location.href = 'pages/profile.html';
                return;
            }
            
            const isCurrentlyFavorite = btn.classList.contains('favorite-active');
            
            try {
                if (isCurrentlyFavorite) {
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
                        btn.classList.remove('favorite-active');
                        btn.querySelector('i').className = 'bx bx-heart';
                        showFavoriteNotification('Игра удалена из избранного');
                    } else {
                        showFavoriteNotification('Ошибка: ' + result.error, true);
                    }
                } else {
                    const response = await fetch(`${API_URL}/favorites/add`, {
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
                        btn.classList.add('favorite-active');
                        btn.querySelector('i').className = 'bx bxs-heart';
                        showFavoriteNotification('Игра добавлена в избранное!');
                    } else {
                        showFavoriteNotification('Ошибка: ' + result.error, true);
                    }
                }
            } catch (error) {
                console.error('Ошибка при работе с избранным:', error);
                showFavoriteNotification('Ошибка сервера', true);
            }
        });
    });
    
    const gameCards = document.querySelectorAll('.game-card');
    
    gameCards.forEach(card => {
        card.addEventListener('click', (e) => {
            if (e.target.closest('.favorite-btn')) {
            }
            
            const gameId = card.getAttribute('data-game-id');
            window.location.href = `pages/game.html?id=${gameId}`;
        });
        
        card.style.cursor = 'pointer';
        
        card.addEventListener('mouseenter', () => {
            card.style.transform = 'translateY(-5px)';
            card.style.boxShadow = '0 10px 30px rgba(0, 0, 0, 0.2)';
        });
        
        card.addEventListener('mouseleave', () => {
            card.style.transform = 'translateY(0)';
            card.style.boxShadow = '0 4px 20px rgba(0, 0, 0, 0.1)';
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

if (document.getElementById('games-container')) {
    loadGames();
}