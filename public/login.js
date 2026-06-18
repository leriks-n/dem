// ==========================================
// ⚠️ ВАЖНОЕ НАПОМИНАНИЕ ПО БД (ДЛЯ БЭКЕНДА) ⚠️
// ==========================================
// Название БД: dem
// Пароль: root
// IP: localhost (127.0.0.1)
// Эти данные мы пропишем в файле конфигурации Node.js (db.js). 
// В браузерном JS пароли от БД хранить НЕЛЬЗЯ! Мы отправляем только логин/пароль юзера.

// ==========================================
// 1. ПОЛУЧАЕМ ЭЛЕМЕНТЫ СО СТРАНИЦЫ
// ==========================================
const loginForm = document.getElementById('loginForm');
const loginInput = document.getElementById('loginInput');
const passwordInput = document.getElementById('passwordInput');
const captchaButtonsContainer = document.getElementById('captchaButtons');
const errorMessage = document.getElementById('errorMessage');

// ==========================================
// 2. ПЕРЕМЕННЫЕ ДЛЯ КАПЧИ И БЛОКИРОВКИ
// ==========================================
let currentExpectedNumber = 1; // Какую цифру ждем сейчас (начинаем с 1)
let isCaptchaPassed = false;   // Флаг успешного прохождения капчи
let captchaFailCount = 0;      // Счетчик неверных попыток ввода капчи
const MAX_FAILS = 3;           // Максимальное количество попыток до блокировки

// ==========================================
// 3. ЛОГИКА КАПЧИ (БЕЗ РАНДОМИЗАЦИИ)
// ==========================================

// Функция отрисовки кнопок капчи (просто 1, 2, 3, 4 по порядку)
function renderCaptcha() {
    captchaButtonsContainer.innerHTML = ''; // Очищаем контейнер
    currentExpectedNumber = 1;              // Сбрасываем ожидаемую цифру
    isCaptchaPassed = false;                // Сбрасываем флаг прохождения
    clearError();                           // Убираем текст ошибки

    // Создаем 4 кнопки без перемешивания
    for (let i = 1; i <= 4; i++) {
        const btn = document.createElement('button');
        btn.type = 'button'; // type="button", чтобы не сабмитить форму при клике!
        btn.textContent = i;
        btn.classList.add('login__captcha-btn');
        btn.dataset.value = i; // Сохраняем значение в data-атрибут

        btn.addEventListener('click', handleCaptchaClick);
        captchaButtonsContainer.appendChild(btn);
    }
}

// Обработчик клика по кнопке капчи
function handleCaptchaClick(event) {
    // Если форма уже заблокирована, игнорируем клики
    if (loginForm.classList.contains('login__form--blocked')) return;

    const clickedBtn = event.target;
    const clickedValue = parseInt(clickedBtn.dataset.value);

    if (clickedValue === currentExpectedNumber) {
        // ✅ Если цифра верная
        clickedBtn.classList.add('login__captcha-btn--active');
        clickedBtn.disabled = true; // Блокируем повторный клик
        currentExpectedNumber++;

        // Если дошли до 5, значит нажали 1, 2, 3 и 4 по порядку
        if (currentExpectedNumber > 4) {
            isCaptchaPassed = true;
            clearError();
        }
    } else {
        // ❌ Если цифра неверная
        captchaFailCount++;
        
        // Проверяем лимит попыток
        if (captchaFailCount >= MAX_FAILS) {
            blockForm("Вы заблокированы! Обратитесь к администратору.");
            return;
        }

        showError(`Капча собрана неверно! Осталось попыток: ${MAX_FAILS - captchaFailCount}`);
        renderCaptcha(); // Перерисовываем капчу (сбрасываем состояние)
    }
}

// Инициализируем капчу при загрузке страницы
renderCaptcha();

// ==========================================
// 4. ОБРАБОТКА ОТПРАВКИ ФОРМЫ (ЛОГИН)
// ==========================================

loginForm.addEventListener('submit', async (event) => {
    event.preventDefault(); // Отменяем стандартную перезагрузку

    const login = loginInput.value.trim();
    const password = passwordInput.value.trim();

    // --- КЛИЕНТСКАЯ ВАЛИДАЦИЯ ---
    if (!login || !password) {
        showError('Поля логин и пароль должны быть заполнены!');
        return;
    }

    if (!isCaptchaPassed) {
        showError('Пожалуйста, пройдите капчу!');
        return;
    }

    // --- ОТПРАВКА ДАННЫХ НА БЭКЕНД ---
    try {
        // Блокируем кнопку на время запроса
        const submitBtn = loginForm.querySelector('.login__button');
        submitBtn.disabled = true;
        submitBtn.textContent = 'Проверка...';

        // POST запрос на наш Node.js сервер
        const response = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ login, password, captchaPassed: isCaptchaPassed })
        });

        const data = await response.json();

        if (response.ok && data.success) {
            // ✅ Успешный вход
            alert('Вы успешно авторизовались!');
            window.location.href = '/dashboard.html'; // Редирект на главную
        } else {
            // ❌ Ошибка авторизации (неверный пароль или бэкенд нас заблокировал)
            const errorMsg = data.message || 'Ошибка авторизации';
            
            // Если бэкенд вернул флаг блокировки (например, 3 неверных пароля)
            if (data.blocked) {
                blockForm(errorMsg);
            } else {
                showError(errorMsg);
                renderCaptcha(); // Сбрасываем капчу
                passwordInput.value = ''; // Очищаем пароль
            }
        }
    } catch (error) {
        console.error('Ошибка сети:', error);
        showError('Ошибка соединения с сервером. Проверьте, запущен ли Node.js бэкенд.');
    } finally {
        // Разблокируем кнопку (если форма не заблокирована полностью)
        if (!loginForm.classList.contains('login__form--blocked')) {
            const submitBtn = loginForm.querySelector('.login__button');
            submitBtn.disabled = false;
            submitBtn.textContent = 'Войти';
        }
    }
});

// ==========================================
// 5. ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
// ==========================================

// Функция полной блокировки формы (при 3 неверных капчах или блокировке с бэка)
function blockForm(text) {
    showError(text);
    loginForm.classList.add('login__form--blocked'); // Добавляем класс для стилей (опционально)
    
    // Делаем все поля и кнопки неактивными
    loginInput.disabled = true;
    passwordInput.disabled = true;
    const submitBtn = loginForm.querySelector('.login__button');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Заблокировано';
    
    // Блокируем кнопки капчи
    const captchaBtns = captchaButtonsContainer.querySelectorAll('button');
    captchaBtns.forEach(btn => btn.disabled = true);
}

// Показать ошибку
function showError(text) {
    errorMessage.textContent = text;
    errorMessage.style.color = '#dc3545'; // Красный для ошибок
}

// Скрыть ошибку
function clearError() {
    errorMessage.textContent = '';
}