const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// MongoDB
mongoose.connect('mongodb://localhost:27017/carmarket')
    .then(() => console.log('✅ MongoDB подключена'))
    .catch(err => console.log('⚠️ MongoDB не подключена'));

// Модель пользователя
const UserSchema = new mongoose.Schema({
    name: String, email: String, password: String, role: { type: String, default: 'user' }
});
const User = mongoose.model('User', UserSchema);

// Модель автомобиля
const CarSchema = new mongoose.Schema({
    brand: String, model: String, year: Number, price: Number, 
    mileage: Number, fuel: String, transmission: String, location: String, imageUrl: String
});
const Car = mongoose.model('Car', CarSchema);

const PIXABAY_KEY = "55036554-ef33a722f4ea32c9f4528ec2e";

// МАРКИ
const MARKS = [
    { marka_id: 79, name: 'Toyota' }, { marka_id: 9, name: 'BMW' },
    { marka_id: 48, name: 'Mercedes-Benz' }, { marka_id: 6, name: 'Audi' },
    { marka_id: 84, name: 'Volkswagen' }, { marka_id: 28, name: 'Honda' },
    { marka_id: 29, name: 'Hyundai' }, { marka_id: 55, name: 'Nissan' },
];

// ДЕМО-АВТО ДЛЯ КАЖДОЙ МАРКИ
const CARS_BY_MARK = {
    '79': [{ id: 1, brand: 'Toyota', model: 'Camry', year: 2020, price: 25000, mileage: 45000, fuel: 'Бензин', location: 'Київ' }],
    '9': [{ id: 2, brand: 'BMW', model: 'X5', year: 2019, price: 45000, mileage: 60000, fuel: 'Дизель', location: 'Львів' }],
    '48': [{ id: 3, brand: 'Mercedes-Benz', model: 'E-Class', year: 2021, price: 55000, mileage: 30000, fuel: 'Бензин', location: 'Одеса' }],
    '6': [{ id: 4, brand: 'Audi', model: 'A4', year: 2018, price: 28000, mileage: 75000, fuel: 'Бензин', location: 'Харків' }],
    '84': [{ id: 5, brand: 'Volkswagen', model: 'Passat', year: 2019, price: 22000, mileage: 55000, fuel: 'Дизель', location: 'Дніпро' }],
    '28': [{ id: 6, brand: 'Honda', model: 'Accord', year: 2020, price: 26000, mileage: 40000, fuel: 'Гібрид', location: 'Запоріжжя' }],
    '29': [{ id: 7, brand: 'Hyundai', model: 'Tucson', year: 2020, price: 27000, mileage: 35000, fuel: 'Бензин', location: 'Київ' }],
    '55': [{ id: 8, brand: 'Nissan', model: 'Qashqai', year: 2020, price: 26000, mileage: 40000, fuel: 'Бензин', location: 'Львів' }],
};

// ===== МАРКИ =====
app.get('/api/marks', (req, res) => {
    res.json(MARKS);
});

app.get('/api/models', (req, res) => {
    res.json([]);
});

// ===== АВТОМОБИЛИ =====
app.get('/api/cars/real', async (req, res) => {
    const { marka_id } = req.query;
    let cars = CARS_BY_MARK[marka_id] || [];
    
    const carsWithImages = await Promise.all(cars.map(async (car) => {
        try {
            const query = `${car.brand} ${car.model} car`;
            const imgRes = await fetch(`https://pixabay.com/api/?key=${PIXABAY_KEY}&q=${encodeURIComponent(query)}&image_type=photo&per_page=1`);
            const imgData = await imgRes.json();
            return { ...car, imageUrl: imgData.hits?.[0]?.webformatURL || null };
        } catch (err) {
            return { ...car, imageUrl: null };
        }
    }));
    
    res.json(carsWithImages);
});

// ===== АДМИН МАРШРУТЫ =====
app.get('/api/admin/cars', async (req, res) => {
    try {
        const cars = await Car.find();
        res.json(cars);
    } catch (error) {
        res.json([]);
    }
});

app.post('/api/admin/cars', async (req, res) => {
    try {
        const car = new Car(req.body);
        await car.save();
        res.json(car);
    } catch (error) {
        res.status(500).json({ message: 'Ошибка' });
    }
});

app.put('/api/admin/cars/:id', async (req, res) => {
    try {
        const car = await Car.findByIdAndUpdate(req.params.id, req.body, { new: true });
        res.json(car);
    } catch (error) {
        res.status(500).json({ message: 'Ошибка' });
    }
});

app.delete('/api/admin/cars/:id', async (req, res) => {
    try {
        await Car.findByIdAndDelete(req.params.id);
        res.json({ message: 'Удалено' });
    } catch (error) {
        res.status(500).json({ message: 'Ошибка' });
    }
});

// ===== АВТОРИЗАЦИЯ =====
app.post('/api/auth/register', async (req, res) => {
    try {
        const { name, email, password } = req.body;
        const existing = await User.findOne({ email });
        if (existing) return res.status(400).json({ message: 'Користувач вже існує' });
        
        const hashed = await bcrypt.hash(password, 10);
        const user = await User.create({ name, email, password: hashed });
        const token = jwt.sign({ id: user._id, role: user.role }, 'secret');
        res.json({ token, user: { id: user._id, name, email, role: user.role } });
    } catch (error) {
        res.status(500).json({ message: 'Помилка' });
    }
});

app.post('/api/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        const user = await User.findOne({ email });
        if (!user) return res.status(401).json({ message: 'Невірний email або пароль' });
        
        const match = await bcrypt.compare(password, user.password);
        if (!match) return res.status(401).json({ message: 'Невірний email або пароль' });
        
        const token = jwt.sign({ id: user._id, role: user.role }, 'secret');
        res.json({ token, user: { id: user._id, name: user.name, email, role: user.role } });
    } catch (error) {
        res.status(500).json({ message: 'Помилка' });
    }
});

app.get('/api/auth/profile', async (req, res) => {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ message: 'Немає токена' });
    
    try {
        const decoded = jwt.verify(token, 'secret');
        const user = await User.findById(decoded.id).select('-password');
        res.json(user);
    } catch (error) {
        res.status(401).json({ message: 'Невірний токен' });
    }
});

// ===== СОЗДАНИЕ АДМИНА =====
const createAdmin = async () => {
    try {
        const adminExists = await User.findOne({ email: 'admin@example.com' });
        if (!adminExists) {
            const hashedPassword = await bcrypt.hash('admin123', 10);
            await User.create({
                name: 'Admin',
                email: 'admin@example.com',
                password: hashedPassword,
                role: 'admin'
            });
            console.log('✅ Админ создан: admin@example.com / admin123');
        }
    } catch (error) {}
};
setTimeout(createAdmin, 1000);

app.get('/api/test', (req, res) => {
    res.json({ message: 'Сервер работает!' });
});

const PORT = 5000;
app.listen(PORT, () => {
    console.log(`🚀 Сервер на порту ${PORT}`);
});