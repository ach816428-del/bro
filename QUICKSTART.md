# 🌾 SmartCrop Guard - Quick Start Guide

## Get Started in 5 Minutes

### 1️⃣ Install All Dependencies
```bash
npm run install-all
python3 -m pip install -r requirements.txt
```

### 2️⃣ Start Backend (Terminal 1)
```bash
npm start
# ✓ Server running on http://localhost:3000
```

### 3️⃣ Start Frontend (Terminal 2)
```bash
cd frontend
npm run dev
# ✓ Frontend running on http://localhost:5173
```

### 4️⃣ Open in Browser
- Go to **http://localhost:5173**
- Sign in with Google or create account
- Upload a plant leaf image
- Get instant disease detection! 🎯

---

## 🔧 Available Commands

| Command | Purpose |
|---------|---------|
| `npm start` | Start backend server |
| `npm run dev` | Start backend with auto-reload |
| `npm test` | Run API test suite |
| `npm run install-all` | Install all dependencies |
| `cd frontend && npm run dev` | Start frontend dev server |
| `cd frontend && npm run build` | Build production frontend |
| `python3 ml/detect.py train` | Train ML model |

---

## 📋 Project Features

✅ **User Authentication**
- Google Sign-in (OAuth)
- Email/Password signup
- Secure session management

✅ **Disease Detection**
- Real-time AI analysis
- 4 disease classes
- Confidence scoring

✅ **Smart Recommendations**
- Disease severity levels
- Treatment guidelines
- Prevention tips

✅ **History Management**
- Save scan records
- Track crop health
- Review past results

✅ **Modern UI**
- Responsive design
- Dark/Light theme
- Smooth animations
- Real-time feedback

---

## 🐛 Troubleshooting

### Port 3000 in use?
```bash
lsof -i :3000
kill -9 <PID>
```

### Port 5173 in use?
```bash
lsof -i :5173
kill -9 <PID>
```

### Python modules missing?
```bash
python3 -m pip install --upgrade -r requirements.txt
```

### CORS errors?
✓ Already configured in `.env` and `vite.config.js`

### Firebase not working?
- Optional feature - app works without it
- Comment out `FIREBASE_SERVICE_ACCOUNT` in `.env`

---

## 📊 API Endpoints

### Health & Status
```
GET /api/health
```

### Authentication
```
POST /api/signup
POST /api/login
POST /api/auth/google
POST /api/auth/verify
```

### Detection
```
POST /api/detect          (with image file)
POST /api/tf-detect       (TensorFlow specific)
POST /api/recheck         (re-analyze image)
```

### History
```
GET /api/history?email=user@email.com
```

---

## 💡 Example: Test API

```bash
# Test signup
curl -X POST http://localhost:3000/api/signup \
  -H "Content-Type: application/json" \
  -d '{"name":"John","email":"john@test.com","password":"Pass123","cropType":"Wheat"}'

# Test login
curl -X POST http://localhost:3000/api/login \
  -H "Content-Type: application/json" \
  -d '{"email":"john@test.com","password":"Pass123"}'

# Test health
curl http://localhost:3000/api/health
```

---

## 🚀 What's Next?

1. **Train your own model** (optional)
   ```bash
   python3 ml/detect.py train ./your-dataset
   ```

2. **Deploy to production**
   - See SETUP.md for deployment guide

3. **Customize UI**
   - Edit `frontend/src/` files
   - Change colors in `frontend/src/theme.js`
   - Add new pages in `frontend/src/pages/`

4. **Connect real database**
   - Update DB credentials in `.env`
   - Run SQL migrations

---

## 📝 Notes

- **Default Storage**: File-based (JSON)
- **ML Model**: Auto-trains if not found
- **Uploads**: Max 50MB per image
- **API Response**: ~1-2 seconds per detection

---

## 🆘 Need Help?

Check `SETUP.md` for detailed documentation or review the GitHub issues page.

**Happy crop monitoring! 🌱**
