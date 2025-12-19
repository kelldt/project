document.addEventListener('DOMContentLoaded', () => {
    const burgerMenu = document.getElementById('burger-menu');
    const verticalHeader = document.getElementById('vertical-header');
    const menuOverlay = document.getElementById('menu-overlay');
    
    if (!burgerMenu || !verticalHeader || !menuOverlay) return;

    function toggleMenu() {
        burgerMenu.classList.toggle('active');
        verticalHeader.classList.toggle('active');
        menuOverlay.classList.toggle('active');
        
        if (verticalHeader.classList.contains('active')) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = '';
        }
    }

    burgerMenu.addEventListener('click', toggleMenu);

    menuOverlay.addEventListener('click', toggleMenu);

    const menuLinks = verticalHeader.querySelectorAll('a');
    menuLinks.forEach(link => {
        link.addEventListener('click', () => {
            if (verticalHeader.classList.contains('active')) {
                toggleMenu();
            }
        });
    });

    window.addEventListener('resize', () => {
        if (window.innerWidth > 768 && verticalHeader.classList.contains('active')) {
            burgerMenu.classList.remove('active');
            verticalHeader.classList.remove('active');
            menuOverlay.classList.remove('active');
            document.body.style.overflow = '';
        }
    });
});

