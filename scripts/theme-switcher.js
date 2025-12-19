function getCurrentTheme() {
    return localStorage.getItem('theme') || 'dark';
}

function applyTheme(theme) {
    if (theme === 'light') {
        document.documentElement.setAttribute('data-theme', 'light');
    } else {
        document.documentElement.removeAttribute('data-theme');
    }
    localStorage.setItem('theme', theme);
}

function toggleTheme() {
    const currentTheme = getCurrentTheme();
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    applyTheme(newTheme);
    updateThemeToggle(newTheme);
}

function updateThemeToggle(theme) {
    const checkbox = document.getElementById('theme-toggle');
    if (checkbox) {
        checkbox.checked = theme === 'dark';
    }
}

document.addEventListener('DOMContentLoaded', function() {
    const currentTheme = getCurrentTheme();
    applyTheme(currentTheme);
    updateThemeToggle(currentTheme);
    
    const checkbox = document.getElementById('theme-toggle');
    if (checkbox) {
        checkbox.addEventListener('change', toggleTheme);
    }
});

window.themeManager = {
    getCurrentTheme,
    applyTheme,
    toggleTheme
};

