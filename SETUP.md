# SmartCrop Guard - Complete Setup Guide

## Project Overview
SmartCrop Guard is a full-stack plant disease detection application with:
- AI-powered crop disease detection (TensorFlow)
- User authentication (Google Sign-in + Email/Password)
- Upload/Camera capture for plant images
- Real-time disease identification with confidence scores
- Severity classification and treatment recommendations
- Scan history management
- Responsive web UI with modern design

## Prerequisites
- Node.js 16+ and npm
- Python 3.8+
- Git

## Installation Steps

### 1. Clone & Navigate
```bash
git clone <repo-url>
cd <project-folder>
```

### 2. Setup Environment
```bash
cp .env.example .env
# Edit .env with your configuration
nano .env
```

### 3. Install Backend Dependencies
```bash
npm install
```

### 4. Install Frontend Dependencies
```bash
cd frontend
npm install
cd ..
```

### 5. Install Python ML Dependencies
```bash
python3 -m pip install -r requirements.txt
```

### 6. Firebase Setup (Optional)
- Create a Firebase project at https://firebase.google.com
- Enable Google Authentication
- Copy credentials and set FIREBASE_SERVICE_ACCOUNT in .env

### 7. Database Setup (Optional - File storage is default)
- For MySQL: Create database and update .env with credentials
- For file storage (default): No additional setup needed

## Running the Application

### Terminal 1: Backend Server
```bash
npm start
# Server runs on http://localhost:3000
```

### Terminal 2: Frontend (Development)
```bash
cd frontend
npm run dev
# Frontend runs on http://localhost:5173
```

### Terminal 3: Python ML Model (Optional - for training)
```bash
python3 ml/detect.py train ./data
```

## API Endpoints

### Authentication
- `POST /api/signup` - User signup (email/password)
- `POST /api/login` - User login
- `POST /api/auth/google` - Google OAuth
- `POST /api/auth/verify` - Token verification

### Detection
- `POST /api/detect` - Upload image and detect disease
- `POST /api/tf-detect` - TensorFlow detection endpoint
- `POST /api/recheck` - Re-analyze stored image

### History
- `GET /api/history?email=user@email.com` - Get user scan history

### Health
- `GET /api/health` - Health check endpoint

## Features

### Disease Detection
Detects 4 plant disease classes:
- **Healthy** - Plant is healthy
- **Blight** - Fungal blight infection
- **Rust** - Rust fungus infection
- **Mildew** - Powdery mildew infection

### Severity Levels
- **Mild** - Initial stage (confidence 0.0 - 0.55)
- **Moderate** - Developing stage (confidence 0.55 - 0.80)
- **Severe** - Advanced stage (confidence 0.80 - 1.0)

### Recommendations
Each disease comes with:
- Confidence percentage
- Cause explanation
- Symptoms list
- Prevention methods
- Treatment recommendations

## Project Structure
```
├── server.js                 # Backend Express server
├── ml/
│   └── detect.py            # ML detection script
├── frontend/
│   ├── src/
│   │   ├── pages/           # Auth, Dashboard
│   │   ├── components/      # UI components
│   │   ├── firebase.js      # Firebase config
│   │   └── main.jsx         # App entry
│   ├── vite.config.js       # Frontend build config
│   └── package.json
├── public/                   # Static HTML files
├── data/
│   ├── users.json           # User data (file storage)
│   └── detections.json      # Detection records (file storage)
├── uploads/                 # User uploaded images
├── .env                     # Configuration (local)
├── .env.example             # Configuration template
├── requirements.txt         # Python dependencies
└── package.json             # Node dependencies
```

## Troubleshooting

### Port Already in Use
```bash
# Change port in .env or kill process
lsof -i :3000
kill -9 <PID>
```

### Python Module Not Found
```bash
python3 -m pip install --upgrade -r requirements.txt
```

### Firebase Not Configured
- Comment out FIREBASE_SERVICE_ACCOUNT in .env
- App will work with file-based storage

### CORS Issues
- Ensure vite.config.js has proxy for /api
- Check CORS_ORIGIN in .env

### Database Connection Failed
- Default uses file storage
- For MySQL: Ensure MySQL is running
- Check DB credentials in .env

## Testing

### Test API Endpoints
```bash
# Health check
curl http://localhost:3000/api/health

# Signup
curl -X POST http://localhost:3000/api/signup \
  -H "Content-Type: application/json" \
  -d '{"name":"John","email":"john@example.com","password":"pass123","cropType":"Wheat"}'

# Detection (requires image)
curl -X POST http://localhost:3000/api/detect \
  -F "image=@leaf.jpg" \
  -F "userEmail=john@example.com"
```

### Frontend Testing
1. Open http://localhost:5173
2. Sign in with Google or email
3. Upload a leaf image
4. View disease detection results

## Performance Optimization

### ML Model
- TensorFlow model caches after first run
- Synthetic dataset generated if no trained model found
- Predictions take ~1-2 seconds

### Frontend
- Vite provides fast HMR (Hot Module Reload)
- Tailwind CSS purges unused styles
- Chart.js optimized for real-time updates

## Security Considerations

- Passwords hashed with bcrypt (10 rounds)
- File uploads validated and size-limited
- Path traversal prevention in recheck endpoint
- CORS enabled for development
- Security headers set (X-Content-Type-Options, X-Frame-Options, X-XSS-Protection)

## Production Deployment

### Pre-deployment Checklist
- [ ] Set NODE_ENV=production
- [ ] Configure real database (MySQL recommended)
- [ ] Set up Firebase with production credentials
- [ ] Update CORS_ORIGIN to production domain
- [ ] Train ML model with real dataset
- [ ] Enable HTTPS
- [ ] Set up proper logging

### Build Frontend
```bash
cd frontend
npm run build
# Outputs to dist/
```

### Deployment Options
- AWS EC2 + RDS
- Heroku
- Docker + Kubernetes
- Firebase Hosting (frontend)

## Contributing
1. Create feature branch
2. Make changes
3. Test thoroughly
4. Submit PR

## Support
For issues, check the GitHub issues or contact the team.
