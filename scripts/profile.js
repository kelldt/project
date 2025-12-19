document.addEventListener('DOMContentLoaded', () => {
    const userProfile = document.getElementById('user-profile');
    const authContainer = document.getElementById('auth-container');
    const registerForm = document.getElementById('register-form');
    const loginForm = document.getElementById('login-form');
    const showLoginBtn = document.getElementById('show-login');
    const showRegisterBtn = document.getElementById('show-register');
    
    const registerFormElement = document.getElementById('registerForm');
    const loginFormElement = document.getElementById('loginForm');
    
    const registerMessage = document.getElementById('register-message');
    const loginMessage = document.getElementById('login-message');
    
    const logoutBtn = document.getElementById('logout-btn');

    checkAuth();

    function checkAuth() {
        const user = localStorage.getItem('user');
        
        if (user) {
            const userData = JSON.parse(user);
            showProfile(userData);
        } else {
            userProfile.classList.add('hidden');
            authContainer.style.display = 'flex';
        }
    }

    async function showProfile(user) {
        authContainer.style.display = 'none';
        userProfile.classList.remove('hidden');
        
        document.getElementById('profile-username').textContent = user.username;
        document.getElementById('profile-email').textContent = user.email;
        
        const firstLetter = user.username.charAt(0).toUpperCase();
        document.getElementById('avatar-letter').textContent = firstLetter;
        if (user.created_at) {
            const date = new Date(user.created_at);
            const options = { year: 'numeric', month: 'long', day: 'numeric' };
            document.getElementById('member-since').textContent = date.toLocaleDateString('ru-RU', options);
        }
        
        try {
            const response = await fetch(`http://localhost:3000/api/favorites/${user.id}`);
            const data = await response.json();
            
            if (data.success) {
                document.querySelector('.stat-value').textContent = data.data.length;
            }
        } catch (error) {
            console.error('Ошибка загрузки избранных игр:', error);
        }
    }

    logoutBtn.addEventListener('click', () => {
        localStorage.removeItem('user');
        userProfile.classList.add('hidden');
        authContainer.style.display = 'flex';
        loginForm.classList.add('hidden');
        registerForm.classList.remove('hidden');
        
        registerFormElement.reset();
        loginFormElement.reset();
        showMessage(registerMessage, '👋 Вы успешно вышли из аккаунта', 'success');
        setTimeout(() => {
            registerMessage.className = 'auth-message';
        }, 3000);
    });

    showLoginBtn.addEventListener('click', (e) => {
        e.preventDefault();
        registerForm.classList.add('hidden');
        loginForm.classList.remove('hidden');
        registerMessage.className = 'auth-message';
    });

    showRegisterBtn.addEventListener('click', (e) => {
        e.preventDefault();
        loginForm.classList.add('hidden');
        registerForm.classList.remove('hidden');
        loginMessage.className = 'auth-message';
    });

    registerFormElement.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const username = document.getElementById('register-username').value;
        const email = document.getElementById('register-email').value;
        const password = document.getElementById('register-password').value;

        if (username.length < 3) {
            showMessage(registerMessage, 'Логин должен содержать минимум 3 символа', 'error');
            return;
        }

        if (password.length < 6) {
            showMessage(registerMessage, 'Пароль должен содержать минимум 6 символов', 'error');
            return;
        }

        try {
            const response = await fetch('http://localhost:3000/api/auth/register', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ username, email, password }),
            });

            const result = await response.json();

            if (result.success) {
                showMessage(registerMessage, '✅ Регистрация успешна! Автоматический вход...', 'success');
                registerFormElement.reset();
                
                localStorage.setItem('user', JSON.stringify(result.data));
                
                setTimeout(() => {
                    registerMessage.className = 'auth-message';
                    showProfile(result.data);
                }, 1500);
            } else {
                showMessage(registerMessage, `❌ ${result.error}`, 'error');
            }
        } catch (error) {
            console.error('Ошибка регистрации:', error);
            showMessage(registerMessage, '❌ Не удалось подключиться к серверу', 'error');
        }
    });

    loginFormElement.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const username = document.getElementById('login-username').value;
        const password = document.getElementById('login-password').value;

        try {
            const response = await fetch('http://localhost:3000/api/auth/login', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ username, password }),
            });

            const result = await response.json();

            if (result.success) {
                showMessage(loginMessage, '✅ Вход выполнен успешно!', 'success');
                
                localStorage.setItem('user', JSON.stringify(result.data));
                
                setTimeout(() => {
                    loginMessage.className = 'auth-message';
                    showProfile(result.data);
                }, 1000);
            } else {
                showMessage(loginMessage, `❌ ${result.error}`, 'error');
            }
        } catch (error) {
            console.error('Ошибка входа:', error);
            showMessage(loginMessage, '❌ Не удалось подключиться к серверу', 'error');
        }
    });
});

function showMessage(element, message, type) {
    element.textContent = message;
    element.className = `auth-message ${type}`;
    
    if (type === 'error') {
        setTimeout(() => {
            element.className = 'auth-message';
        }, 5000);
    }
}