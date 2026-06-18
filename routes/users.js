// Подключаем Express для создания роутера и наш пул подключений к БД
const express = require('express');
const pool = require('../db'); // Путь ../ потому что мы на уровень ниже (в папке routes)

// Создаем "мини-сервер" (роутер), который потом подключим к основному серверу
const router = express.Router();

// ==========================================
// ️ ВСПОМОГАТЕЛЬНАЯ ФУНКЦИЯ: ПРОВЕРКА АДМИНА (MIDDLEWARE)
// ==========================================
// Чтобы не дублировать код проверки роли в каждом роуте, вынесем её в отдельную функцию.
// Она будет вызываться ПЕРЕД выполнением основного кода роута.
// Если пользователь не админ — запрос оборвётся с ошибкой 403.
function requireAdmin(req, res, next) {
    // Проверяем, есть ли сессия и является ли пользователь админом
    if (!req.session.user || req.session.user.role !== 'admin') {
        return res.status(403).json({ 
            success: false, 
            message: 'Доступ запрещен. Требуются права администратора.' 
        });
    }
    // Если всё ок, передаем управление следующему обработчику (next)
    next();
}


// ==========================================
// 📋 РОУТ 1: ПОЛУЧИТЬ ВСЕХ ПОЛЬЗОВАТЕЛЕЙ (GET /api/users)
// ==========================================
// Вызывается при загрузке dashboard.html для отрисовки таблицы
// ВАЖНО: функция ОБЯЗАНА быть async, так как внутри используется await
router.get('/users', async (req, res) => {
    
    // Сначала проверяем, авторизован ли пользователь вообще
    if (!req.session.user) {
        return res.status(401).json({ success: false, message: 'Требуется авторизация' });
    }

    try {
        // Достаем всех пользователей из БД
        // Мы НЕ используем requireAdmin здесь, потому что таблицу должны видеть и обычные юзеры
        const [rows] = await pool.query(
            'SELECT id, login, password, role, captcha_attempts FROM users ORDER BY id ASC'
        );
        
        // Возвращаем массив пользователей на фронтенд в формате JSON
        return res.json(rows);
    } catch (error) {
        console.error('Ошибка получения пользователей:', error);
        return res.status(500).json({ success: false, message: 'Ошибка сервера' });
    }
});


// ==========================================
// ➕ РОУТ 2: ДОБАВИТЬ НОВОГО ПОЛЬЗОВАТЕЛЯ (POST /api/users)
// ==========================================
// Доступно ТОЛЬКО администраторам (используем нашу функцию requireAdmin как middleware)
// requireAdmin сработает первым, и только если пользователь админ — выполнится async функция ниже
router.post('/users', requireAdmin, async (req, res) => {
    
    // Достаем данные из тела запроса (то, что прислал фронтенд через fetch)
    const { login, password, role } = req.body;

    // Базовая валидация на пустые поля
    if (!login || !password || !role) {
        return res.status(400).json({ success: false, message: 'Заполните все поля!' });
    }

    // Проверка, что роль валидна (защита от подмены данных через DevTools браузера)
    if (role !== 'admin' && role !== 'user') {
        return res.status(400).json({ success: false, message: 'Некорректная роль' });
    }

    try {
        // 1. Проверяем, не занят ли уже этот логин в БД
        const [existingUser] = await pool.query(
            'SELECT id FROM users WHERE login = ?', 
            [login]
        );

        if (existingUser.length > 0) {
            // Если пользователь с таким логином уже есть — возвращаем ошибку 409 (Conflict)
            return res.status(409).json({ 
                success: false, 
                message: 'Пользователь с таким логином уже существует!' 
            });
        }

        // 2. Добавляем нового пользователя
        // captcha_attempts = 3 (даем ему 3 попытки по умолчанию, как в методичке)
        await pool.query(
            'INSERT INTO users (login, password, role, captcha_attempts) VALUES (?, ?, ?, 3)',
            [login, password, role]
        );

        return res.json({ 
            success: true, 
            message: 'Пользователь успешно добавлен!' 
        });

    } catch (error) {
        console.error('Ошибка добавления пользователя:', error);
        return res.status(500).json({ success: false, message: 'Ошибка сервера' });
    }
});


// ==========================================
// 🔓 РОУТ 3: СНЯТЬ БЛОКИРОВКУ (PUT /api/users/:id/reset-attempts)
// ==========================================
// Админ кликает "Снять блок" в таблице. ID пользователя берется из URL (параметр :id)
// Например: PUT /api/users/5/reset-attempts
router.put('/users/:id/reset-attempts', requireAdmin, async (req, res) => {
    
    // Достаем ID из адреса запроса (параметр :id)
    const userId = req.params.id;

    try {
        // Обновляем счетчик попыток до 3 (разблокируем пользователя)
        const [result] = await pool.query(
            'UPDATE users SET captcha_attempts = 3 WHERE id = ?',
            [userId]
        );

        // Проверяем, изменилась ли вообще хоть одна строка в БД
        if (result.affectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Пользователь не найден' });
        }

        return res.json({ 
            success: true, 
            message: 'Блокировка успешно снята!' 
        });

    } catch (error) {
        console.error('Ошибка сброса попыток:', error);
        return res.status(500).json({ success: false, message: 'Ошибка сервера' });
    }
});


// Экспортируем роутер, чтобы подключить его в server.js
module.exports = router;