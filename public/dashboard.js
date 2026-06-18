// ==========================================
// 1. ПЕРЕМЕННЫЕ И ПОЛУЧЕНИЕ ЭЛЕМЕНТОВ
// ==========================================
const logoutBtn = document.getElementById('logoutBtn');
const currentUsername = document.getElementById('currentUsername');
const addUserSection = document.getElementById('addUserSection');
const addUserForm = document.getElementById('addUserForm');
const newRoleToggle = document.getElementById('newRoleToggle');
const roleText = document.getElementById('roleText');
const usersTableBody = document.getElementById('usersTableBody');
const addUserMessage = document.getElementById('addUserMessage');

// Глобальная переменная для хранения роли текущего юзера
let currentUserRole = ''; 

// ==========================================
// 2. ИНИЦИАЛИЗАЦИЯ И ПРОВЕРКА АВТОРИЗАЦИИ
// ==========================================
async function initDashboard() {
    try {
        // Запрашиваем данные текущего юзера (проверяем сессию)
        const response = await fetch('/api/me');
        
        // Если бэкенд вернул 401 (не авторизован), кидаем на логин
        if (!response.ok) {
            window.location.href = '/login.html';
            return;
        }

        const user = await response.json();
        currentUserRole = user.role;
        currentUsername.textContent = `${user.login} (${user.role})`;

        // Если юзер НЕ админ, скрываем секцию добавления
        if (currentUserRole !== 'admin') {
            addUserSection.style.display = 'none';
        }

        // Загружаем таблицу пользователей
        loadUsers();
    } catch (error) {
        console.error('Ошибка инициализации:', error);
        alert('Ошибка соединения с сервером');
        window.location.href = '/login.html';
    }
}

// ==========================================
// 3. ЗАГРУЗКА И ОТРИСОВКА ТАБЛИЦЫ
// ==========================================
async function loadUsers() {
    try {
        const response = await fetch('/api/users');
        if (!response.ok) throw new Error('Ошибка загрузки пользователей');
        
        const users = await response.json();
        renderTable(users);
    } catch (error) {
        console.error(error);
        usersTableBody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:red;">Ошибка загрузки данных</td></tr>';
    }
}

function renderTable(users) {
    usersTableBody.innerHTML = ''; // Очищаем таблицу

    users.forEach(user => {
        const tr = document.createElement('tr');
        
        // Определяем, нужна ли кнопка сброса (только для админов и только если попытки <= 0)
        const isBlocked = user.captcha_attempts <= 0;
        const resetBtnDisabled = (!isBlocked || currentUserRole !== 'admin') ? 'disabled' : '';
        const resetBtnText = isBlocked ? 'Снять блок' : 'Активен';

        tr.innerHTML = `
            <td>${user.id}</td>
            <td>${user.login}</td>
            <td>${user.password}</td>
            <td>${user.role}</td>
            <td>${user.captcha_attempts}</td>
            <td>
                <button class="users-table__reset-btn" 
                        data-id="${user.id}" 
                        ${resetBtnDisabled}>
                    ${resetBtnText}
                </button>
            </td>
        `;
        usersTableBody.appendChild(tr);
    });

    // Вешаем обработчики на кнопки сброса блокировки
    document.querySelectorAll('.users-table__reset-btn').forEach(btn => {
        btn.addEventListener('click', handleResetAttempts);
    });
}

// ==========================================
// 4. ДОБАВЛЕНИЕ НОВОГО ПОЛЬЗОВАТЕЛЯ
// ==========================================

// Обновляем текст рядом с тумблером при переключении
newRoleToggle.addEventListener('change', () => {
    roleText.textContent = newRoleToggle.checked ? 'Администратор (Admin)' : 'Пользователь (User)';
});

addUserForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const login = document.getElementById('newLogin').value.trim();
    const password = document.getElementById('newPassword').value.trim();
    const role = newRoleToggle.checked ? 'admin' : 'user';

    if (!login || !password) {
        showMessage('Заполните все поля!', 'red');
        return;
    }

    try {
        const response = await fetch('/api/users', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ login, password, role })
        });

        const data = await response.json();

        if (response.ok && data.success) {
            showMessage('Пользователь успешно добавлен!', 'green');
            addUserForm.reset(); // Очищаем форму
            roleText.textContent = 'Пользователь (User)'; // Сбрасываем текст тумблера
            loadUsers(); // Перезагружаем таблицу
        } else {
            // Обработка ошибки (например, логин уже занят)
            showMessage(data.message || 'Ошибка добавления', 'red');
        }
    } catch (error) {
        console.error(error);
        showMessage('Ошибка соединения с сервером', 'red');
    }
});

// ==========================================
// 5. СБРОС БЛОКИРОВКИ (ДЛЯ АДМИНОВ)
// ==========================================
async function handleResetAttempts(event) {
    const userId = event.target.dataset.id;

    try {
        const response = await fetch(`/api/users/${userId}/reset-attempts`, {
            method: 'PUT'
        });

        const data = await response.json();

        if (response.ok && data.success) {
            loadUsers(); // Перезагружаем таблицу, чтобы обновить счетчик
        } else {
            alert(data.message || 'Ошибка сброса попыток');
        }
    } catch (error) {
        console.error(error);
        alert('Ошибка соединения с сервером');
    }
}

// ==========================================
// 6. ВЫХОД ИЗ СИСТЕМЫ
// ==========================================
logoutBtn.addEventListener('click', async () => {
    try {
        await fetch('/api/logout', { method: 'POST' });
        window.location.href = '/login.html';
    } catch (error) {
        console.error('Ошибка выхода:', error);
        // Даже если ошибка, просто кидаем на логин
        window.location.href = '/login.html'; 
    }
});

// ==========================================
// 7. ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
// ==========================================
function showMessage(text, color) {
    addUserMessage.textContent = text;
    addUserMessage.style.color = color;
    setTimeout(() => { addUserMessage.textContent = ''; }, 3000); // Через 3 сек убираем
}
// ==========================================
// 8. ЛОГИКА МОДУЛЯ 6 (ТЕСТИРОВАНИЕ API)
// ==========================================
const fetchApiBtn = document.getElementById('fetchApiBtn');
const validateApiBtn = document.getElementById('validateApiBtn');
const apiValue = document.getElementById('apiValue');
const apiStatus = document.getElementById('apiStatus');

let currentFio = ''; // Переменная для хранения полученного ФИО

// Кнопка "Получить данные"
fetchApiBtn.addEventListener('click', async () => {
    try {
        // Делаем запрос на наш бэкенд (который проксирует запрос к эмулятору)
        const response = await fetch('/api/simulator/fullname');
        const data = await response.json();

        if (data.success) {
            currentFio = data.value;
            apiValue.textContent = currentFio;
            apiStatus.textContent = 'Ожидание...';
            apiStatus.style.color = '#333';
            validateApiBtn.disabled = false; // Разблокируем кнопку валидации
        } else {
            apiValue.textContent = 'Ошибка';
            apiStatus.textContent = data.message;
            apiStatus.style.color = 'red';
            validateApiBtn.disabled = true;
        }
    } catch (error) {
        console.error('Ошибка сети:', error);
        apiStatus.textContent = 'Ошибка соединения с сервером';
        apiStatus.style.color = 'red';
    }
});

// Кнопка "Отправить результат теста" (Валидация)
validateApiBtn.addEventListener('click', () => {
    // Регулярное выражение из методички: ищем любые символы, КРОМЕ кириллицы, пробела и дефиса
    // /[^а-яА-я \-]/ — если найдется хоть один такой символ, тест вернет true
    const regex = /[^а-яА-я \-]/;
    
    if (regex.test(currentFio)) {
        apiStatus.textContent = 'ФИО содержит запрещенные символы';
        apiStatus.style.color = 'red';
    } else {
        apiStatus.textContent = 'ФИО не содержит запрещенные символы';
        apiStatus.style.color = 'green';
    }
});


// Запускаем инициализацию при загрузке страницы
initDashboard();