const API_URL = 'http://localhost:3000/api';

function getGameIdFromURL() {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get('id');
}

function formatDate(dateString) {
    if (!dateString) return 'Неизвестно';
    const date = new Date(dateString);
    return date.toLocaleDateString('ru-RU', { year: 'numeric', month: 'long', day: 'numeric' });
}

async function loadGameInfo() {
    const gameId = getGameIdFromURL();
    const container = document.getElementById('game-content');
    
    if (!gameId) {
        container.innerHTML = `
            <div class="error-state">
                <i class='bx bx-error'></i>
                <p>Игра не найдена</p>
                <a href="../index.html" class="back-button" style="display: inline-flex; margin-top: 20px;">
                    <i class='bx bx-arrow-back'></i>
                    Вернуться на главную
                </a>
            </div>
        `;
        return;
    }
    
    try {
        const gameResponse = await fetch(`${API_URL}/games/${gameId}`);
        const gameData = await gameResponse.json();
        
        if (!gameData.success || !gameData.data) {
            throw new Error('Игра не найдена');
        }
        
        const game = gameData.data;
        
        const user = JSON.parse(localStorage.getItem('user'));
        let isFavorite = false;
        let userRating = null;
        let ratingStats = { total_ratings: 0, average_rating: 0 };
        
        if (user) {
            const favoriteCheck = await fetch(`${API_URL}/favorites/check/${user.id}/${gameId}`);
            const favoriteData = await favoriteCheck.json();
            if (favoriteData.success) {
                isFavorite = favoriteData.data.isFavorite;
            }
            
            const userRatingResponse = await fetch(`${API_URL}/ratings/user/${user.id}/${gameId}`);
            const userRatingData = await userRatingResponse.json();
            if (userRatingData.success) {
                userRating = userRatingData.data.userRating;
            }
        }
        
        const ratingResponse = await fetch(`${API_URL}/ratings/game/${gameId}`);
        const ratingData = await ratingResponse.json();
        if (ratingData.success) {
            ratingStats = ratingData.data;
        }
        
        const newsResponse = await fetch(`${API_URL}/news/game/${gameId}`);
        const newsData = await newsResponse.json();
        const news = newsData.success ? newsData.data : [];
        
        container.innerHTML = renderGamePage(game, news, isFavorite, userRating, ratingStats);
        
        const favoriteBtn = document.getElementById('game-favorite-btn');
        if (favoriteBtn) {
            favoriteBtn.addEventListener('click', handleFavoriteClick);
        }
        
        setupRatingStars();
        
    } catch (error) {
        container.innerHTML = `
            <div class="error-state">
                <i class='bx bx-error'></i>
                <p>Ошибка загрузки: ${error.message}</p>
                <a href="../index.html" class="back-button" style="display: inline-flex; margin-top: 20px;">
                    <i class='bx bx-arrow-back'></i>
                    Вернуться на главную
                </a>
            </div>
        `;
    }
}

function renderGamePage(game, news, isFavorite = false, userRating = null, ratingStats = { total_ratings: 0, average_rating: 0 }) {
    const platforms = game.platform ? game.platform.split(',').map(p => p.trim()) : [];
    const favoriteClass = isFavorite ? 'favorite-active' : '';
    const favoriteIcon = isFavorite ? 'bxs-heart' : 'bx-heart';
    const favoriteText = isFavorite ? 'В избранном' : 'В избранное';
    
    const userRatingPercent = userRating ? (userRating / 10) * 100 : 0;
    const avgRatingPercent = ratingStats.average_rating ? (ratingStats.average_rating / 10) * 100 : 0;
    
    const displayRating = ratingStats.total_ratings > 0 
        ? parseFloat(ratingStats.average_rating).toFixed(1) 
        : '0.0';
    
    return `
        <a href="../index.html" class="back-button">
            <i class='bx bx-arrow-back'></i>
            Назад к играм
        </a>
        
        <!-- Герой секция -->
        <div class="game-hero">
            <img src="${game.image_url}" alt="${game.title}" class="game-hero-bg">
            <div class="game-hero-content">
                <div class="game-hero-info">
                    <h1>${game.title}</h1>
                    <div class="game-hero-meta">
                        <div class="game-rating-big">
                            <i class='bx bx-star'></i>
                            <span>${displayRating}</span>
                        </div>
                        <span class="game-genre-tag">${game.genre}</span>
                        <button class="game-favorite-btn ${favoriteClass}" id="game-favorite-btn" data-game-id="${game.id}">
                            <i class='bx ${favoriteIcon}'></i>
                            <span>${favoriteText}</span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
        
        <!-- Рейтинг пользователей -->
        <div class="user-ratings-section">
            <div class="ratings-header">
                <h2>Рейтинг игроков</h2>
                <div class="ratings-stats">
                    <div class="rating-average">
                        <span class="rating-number">${ratingStats.average_rating || '0.0'}</span>
                        <span class="rating-total">/10</span>
                    </div>
                    <div class="rating-count">
                        <i class='bx bx-user'></i>
                        <span>${ratingStats.total_ratings} оценок</span>
                    </div>
                </div>
            </div>
            
            <div class="rating-container">
                <div class="rating-stars">
                    <div class="stars-static">
                        ${renderStars(10, avgRatingPercent, 'average')}
                    </div>
                    <div class="rating-text">Средняя оценка</div>
                </div>
                
                <div class="user-rating-container">
                    <div class="user-rating-header">
                        <h3>Ваша оценка</h3>
                        ${userRating ? `
                            <div class="user-rating-badge">
                                <span>${userRating}</span>/10
                            </div>
                        ` : ''}
                    </div>
                    
                    ${renderUserRatingStars(userRating)}
                    
                    <div class="rating-hint">
                        ${userRating ? 'Измените оценку, кликая по звёздам' : 'Поставьте оценку, кликая по звёздам'}
                    </div>
                </div>
            </div>
        </div>
        
        <!-- Основная информация -->
        <div class="game-main-info">
            <div class="game-description-section">
                <h2>Описание</h2>
                <p>${game.full_description || game.description}</p>
            </div>
            
            <div class="game-details-section">
                <h2>Информация</h2>
                <div class="game-detail-item">
                    <span class="game-detail-label">Разработчик</span>
                    <span class="game-detail-value">${game.developer}</span>
                </div>
                <div class="game-detail-item">
                    <span class="game-detail-label">Издатель</span>
                    <span class="game-detail-value">${game.publisher}</span>
                </div>
                <div class="game-detail-item">
                    <span class="game-detail-label">Дата релиза</span>
                    <span class="game-detail-value">${formatDate(game.release_date)}</span>
                </div>
                <div class="game-detail-item">
                    <span class="game-detail-label">Платформы</span>
                    <div class="platforms-list">
                        ${platforms.map(p => `<span class="platform-badge-small">${p}</span>`).join('')}
                    </div>
                </div>
            </div>
        </div>
        
        <!-- Новости -->
        <div class="game-news-section">
            <h2>Новости об игре</h2>
            ${renderNewsList(news)}
        </div>
    `;
}

function renderStars(totalStars, fillPercent = 0, type = 'user') {
    let starsHTML = '';
    const starWidth = 100 / totalStars;
    
    for (let i = 1; i <= totalStars; i++) {
        const starFill = Math.min(Math.max(fillPercent - ((i - 1) * starWidth), 0), starWidth);
        const fillPercentForStar = Math.min((starFill / starWidth) * 100, 100);
        
        const clipPath = fillPercentForStar > 0 && fillPercentForStar < 100 
            ? `clip-path: inset(0 ${100 - fillPercentForStar}% 0 0);`
            : fillPercentForStar >= 100 
                ? 'clip-path: none;'
                : 'clip-path: inset(0 100% 0 0);';
        
        starsHTML += `
            <div class="star-container" data-rating="${i}" data-type="${type}">
                <div class="star-empty">
                    <i class='bx bx-star'></i>
                </div>
                <div class="star-filled" style="${clipPath}">
                    <i class='bx bxs-star'></i>
                </div>
            </div>
        `;
    }
    
    return starsHTML;
}

function renderUserRatingStars(userRating) {
    const user = JSON.parse(localStorage.getItem('user'));
    
    if (!user) {
        return `
            <div class="rating-login-prompt">
                <a href="profile.html" class="login-link">
                    <i class='bx bx-log-in'></i>
                    Войдите, чтобы оценить игру
                </a>
            </div>
        `;
    }
    
    return `
        <div class="user-rating-stars" id="user-rating-stars">
            ${renderStars(10, userRating ? (userRating / 10) * 100 : 0, 'interactive')}
        </div>
    `;
}

function setupRatingStars() {
    const user = JSON.parse(localStorage.getItem('user'));
    if (!user) return;
    
    const interactiveStars = document.querySelectorAll('.star-container[data-type="interactive"]');
    const gameId = getGameIdFromURL();
    
    interactiveStars.forEach(star => {
        star.addEventListener('click', async () => {
            const rating = parseInt(star.getAttribute('data-rating'));
            const userId = user.id;
            
            try {
                const response = await fetch(`${API_URL}/ratings/set`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        userId: userId,
                        gameId: gameId,
                        rating: rating
                    })
                });
                
                const result = await response.json();
                
                if (result.success) {
                    updateUserRatingStars(rating);
                    updateRatingStats(result.data.stats);
                    const notificationMessage = result.message || 'Оценка сохранена';
                    showFavoriteNotification(notificationMessage);
                } else {
                    showFavoriteNotification('Ошибка: ' + result.error, true);
                    console.error('Server error:', result);
                }
            } catch (error) {
                console.error('Ошибка при установке рейтинга:', error);
                showFavoriteNotification('Ошибка сервера', true);
            }
        });
        
        star.addEventListener('mouseenter', () => {
            const rating = parseInt(star.getAttribute('data-rating'));
            highlightStarsUpTo(rating);
        });
        
        star.addEventListener('mouseleave', () => {
            const currentRating = getCurrentUserRating();
            if (currentRating) {
                highlightStarsUpTo(currentRating);
            } else {
                resetStarsHighlight();
            }
        });
    });
}

function updateUserRatingStars(rating) {
    const starsContainer = document.getElementById('user-rating-stars');
    if (!starsContainer) return;
    
    starsContainer.innerHTML = renderStars(10, (rating / 10) * 100, 'interactive');
    
    const ratingBadge = document.querySelector('.user-rating-badge');
    if (ratingBadge) {
        ratingBadge.innerHTML = `<span>${rating}</span>/10`;
    } else {
        const userRatingHeader = document.querySelector('.user-rating-header');
        if (userRatingHeader) {
            userRatingHeader.innerHTML += `
                <div class="user-rating-badge">
                    <span>${rating}</span>/10
                </div>
            `;
        }
    }
    
    setupRatingStars();
}

function updateRatingStats(stats) {
    const avgRatingEl = document.querySelector('.rating-number');
    if (avgRatingEl) {
        avgRatingEl.textContent = stats.average_rating;
    }
    
    const ratingCountEl = document.querySelector('.rating-count span');
    if (ratingCountEl) {
        ratingCountEl.textContent = `${stats.total_ratings} оценок`;
    }
    
    const heroRatingEl = document.querySelector('.game-rating-big span');
    if (heroRatingEl && stats.total_ratings > 0) {
        heroRatingEl.textContent = parseFloat(stats.average_rating).toFixed(1);
    }
    
    const avgStarsContainer = document.querySelector('.stars-static');
    if (avgStarsContainer && stats.average_rating) {
        const avgRatingPercent = (parseFloat(stats.average_rating) / 10) * 100;
        avgStarsContainer.innerHTML = renderStars(10, avgRatingPercent, 'average');
    }
}

function highlightStarsUpTo(rating) {
    const stars = document.querySelectorAll('.star-container[data-type="interactive"]');
    stars.forEach((star, index) => {
        if (index < rating) {
            star.classList.add('highlighted');
        } else {
            star.classList.remove('highlighted');
        }
    });
}

function resetStarsHighlight() {
    const stars = document.querySelectorAll('.star-container[data-type="interactive"]');
    stars.forEach(star => {
        star.classList.remove('highlighted');
    });
}

function getCurrentUserRating() {
    const userRatingBadge = document.querySelector('.user-rating-badge span');
    return userRatingBadge ? parseInt(userRatingBadge.textContent) : null;
}

function renderNewsList(news) {
    if (!news || news.length === 0) {
        return `
            <div class="no-news">
                <i class='bx bx-news'></i>
                <p>Пока нет новостей об этой игре</p>
            </div>
        `;
    }
    
    return `
        <div class="news-list">
            ${news.map(item => `
                <div class="news-item">
                    <div class="news-item-header">
                        <span class="news-item-date">${formatDate(item.published_date)}</span>
                        <span class="news-item-category">${item.category}</span>
                    </div>
                    <h3>${item.title}</h3>
                    <p>${item.content}</p>
                </div>
            `).join('')}
        </div>
    `;
}

async function handleFavoriteClick(e) {
    const btn = e.currentTarget;
    const gameId = btn.getAttribute('data-game-id');
    const user = JSON.parse(localStorage.getItem('user'));
    
    if (!user) {
        window.location.href = 'profile.html';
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
                btn.querySelector('span').textContent = 'В избранное';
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
                btn.querySelector('span').textContent = 'В избранном';
                showFavoriteNotification('Игра добавлена в избранное!');
            } else {
                showFavoriteNotification('Ошибка: ' + result.error, true);
            }
        }
    } catch (error) {
        console.error('Ошибка при работе с избранным:', error);
        showFavoriteNotification('Ошибка сервера', true);
    }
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

loadGameInfo();