// Подключаем Express для создания роутера и наш пул БД
const express = require('express');
const pool = require('../db'); // Путь ../ потому что мы на уровень ниже (в папке routes)

// Создаем "мини-сервер" (роутер), который потом подключим к основному серверу
const router = express.Router();

// ==========================================
// 🔐 РОУТ 1: АВТОРИЗАЦИЯ (POST /api/login)
// ==========================================
// Этот роут вызывается, когда пользователь нажимает кнопку "Войти" на форме логина
router.post('/login', async (req, res) => {
    // Достаем данные из тела запроса (то, что прислал фронтенд через fetch)
    const { login, password, captchaPassed } = req.body;

    // --- ШАГ 1: Базовая проверка на пустые поля ---
    if (!login || !password) {
        return res.status(400).json({ 
            success: false, 
            message: 'Поля логин и пароль должны быть заполнены!' 
        });
    }

    // --- ШАГ 2: Проверка, что капча пройдена на фронтенде ---
    // Это защита от "умников", которые отправляют запросы напрямую через Postman
    if (!captchaPassed) {
        return res.status(400).json({ 
            success: false, 
            message: 'Вы не прошли капчу!' 
        });
    }

    try {
        // --- ШАГ 3: Ищем пользователя в БД по логину ---
        // Используем параметризованный запрос (?) — это защита от SQL-инъекций!
        // НИКОГДА не вставляй переменные напрямую в строку SQL (как в методичке с C#)
        const [rows] = await pool.query(
            'SELECT id, login, password, role, captcha_attempts FROM users WHERE login = ?',
            [login]
        );

        // Если массив пустой — пользователь не найден
        if (rows.length === 0) {
            return res.status(401).json({ 
                success: false, 
                message: 'Пользователя не существует!' 
            });
        }

        const user = rows[0]; // Берем первого (и единственного) найденного юзера

        // --- ШАГ 4: Проверяем, не заблокирован ли пользователь ---
        // По логике методички: 3 неудачи = блокировка (captcha_attempts становится 0 или меньше)
        if (user.captcha_attempts <= 0) {
            return res.status(403).json({ 
                success: false, 
                blocked: true, // Специальный флаг для фронтенда, чтобы он заблокировал форму
                message: 'Вы заблокированы! Обратитесь к администратору.' 
            });
        }

        // --- ШАГ 5: Сравниваем пароли ---
        // ⚠️ ВАЖНО: В методичке пароли хранятся в открытом виде, поэтому сравниваем напрямую.
        // В реальном проекте здесь должен быть bcrypt.compare()
        if (user.password !== password) {
            // Пароль неверный — уменьшаем счетчик попыток в БД
            await pool.query(
                'UPDATE users SET captcha_attempts = captcha_attempts - 1 WHERE id = ?',
                [user.id]
            );

            // Считаем, сколько попыток осталось после этого провала
            const attemptsLeft = user.captcha_attempts - 1;

            // Если попытки закончились — возвращаем флаг блокировки
            if (attemptsLeft <= 0) {
                return res.status(403).json({
                    success: false,
                    blocked: true,
                    message: 'Превышено количество попыток! Вы заблокированы.'
                });
            }

            return res.status(401).json({
                success: false,
                message: `Вы ввели неверный логин или пароль. Осталось попыток: ${attemptsLeft}`
            });
        }

        // --- ШАГ 6: Успешная авторизация! ---
        // Сохраняем данные пользователя в сессию.
        // Теперь при каждом следующем запросе мы будем знать, кто вошел.
        req.session.user = {
            id: user.id,
            login: user.login,
            role: user.role
        };

        // Возвращаем успех на фронтенд
        return res.json({ 
            success: true, 
            message: 'Вы успешно авторизовались!',
            user: req.session.user
        });

    } catch (error) {
        // Если произошла ошибка БД или сервера
        console.error('Ошибка авторизации:', error);
        return res.status(500).json({ 
            success: false, 
            message: 'Ошибка сервера. Попробуйте позже.' 
        });
    }
});


// ==========================================
// 👤 РОУТ 2: ПРОВЕРКА ТЕКУЩЕГО ПОЛЬЗОВАТЕЛЯ (GET /api/me)
// ==========================================
// Этот роут вызывается при загрузке dashboard.html, чтобы проверить:
// 1. Авторизован ли пользователь вообще (есть ли сессия)
// 2. Какая у него роль (чтобы скрыть/показать админские кнопки)
router.get('/me', (req, res) => {
    // Проверяем, есть ли в сессии данные о пользователе
    if (!req.session.user) {
        // Если сессии нет — возвращаем 401 (Unauthorized)
        // Фронтенд увидит это и редиректнет на login.html
        return res.status(401).json({ 
            success: false, 
            message: 'Требуется авторизация' 
        });
    }

    // Если сессия есть — отдаем данные пользователя
    return res.json(req.session.user);
});


// ==========================================
// 🚪 РОУТ 3: ВЫХОД ИЗ СИСТЕМЫ (POST /api/logout)
// ==========================================
// Уничтожаем сессию пользователя
router.post('/logout', (req, res) => {
    // destroy() полностью удаляет сессию из хранилища
    req.session.destroy((err) => {
        if (err) {
            console.error('Ошибка выхода:', err);
            return res.status(500).json({ success: false, message: 'Ошибка выхода' });
        }
        // Очищаем куку сессии в браузере (на всякий случай)
        res.clearCookie('connect.sid');
        return res.json({ success: true, message: 'Вы вышли из системы' });
    });
});


// Экспортируем роутер, чтобы подключить его в server.js
module.exports = router;