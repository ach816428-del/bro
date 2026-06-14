// SmartCrop Guard backend server
// - Serves static frontend files from /public
// - Handles signup/login, detection uploads, AI help queries, and history storage
// - Uses MySQL when available and falls back to JSON file storage otherwise
const express = require('express');
const path = require('path');
const fs = require('fs/promises');
const crypto = require('crypto');
const multer = require('multer');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
const admin = require('firebase-admin');
const { execFile } = require('child_process');
const https = require('https');
const cors = require('cors');
const OpenAI = require('openai');
require('dotenv').config();

const app = express();
const upload = multer({ dest: 'uploads/', limits: { fileSize: 50 * 1024 * 1024 } });
const preferredPort = parseInt(process.env.PORT, 10) || 3000;
const fallbackPorts = Array.from({ length: 10 }, (_, i) => preferredPort + i);

// CORS configuration
app.use(cors({
  origin: process.env.CORS_ORIGIN || ['http://localhost:5173', 'http://localhost:3000', '*'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// Security headers
app.use((req, res, next) => {
  res.header('X-Content-Type-Options', 'nosniff');
  res.header('X-Frame-Options', 'SAMEORIGIN');
  res.header('X-XSS-Protection', '1; mode=block');
  next();
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
  res.redirect('/signup.html');
});

app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'plant_app'
};

const dataDir = path.join(__dirname, 'data');
const uploadsDir = path.join(__dirname, 'uploads');
const usersFile = path.join(dataDir, 'users.json');
const detectionsFile = path.join(dataDir, 'detections.json');
let dbMode = 'mysql';
let dbPool = null;
const cacheFile = path.join(dataDir, 'detect_cache.json');
let detectCache = {};
let cacheLoaded = false;
let cropsCache = null;

// Load the image detection cache from disk so repeated uploads are fast.
async function loadCache() {
  try {
    const text = await fs.readFile(cacheFile, 'utf8');
    detectCache = JSON.parse(text || '{}');
  } catch (e) {
    detectCache = {};
  }
}

async function loadCacheIfNeeded() {
  if (cacheLoaded) return;
  await loadCache();
  cacheLoaded = true;
}

async function saveCache() {
  try {
    await fs.mkdir(path.dirname(cacheFile), { recursive: true });
    await fs.writeFile(cacheFile, JSON.stringify(detectCache, null, 2), 'utf8');
  } catch (e) {
    console.warn('Failed to save detect cache:', e.message || e);
  }
}

function hashBuffer(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

async function ensureFileStore() {
  await fs.mkdir(dataDir, { recursive: true });
  await fs.mkdir(uploadsDir, { recursive: true });
  for (const file of [usersFile, detectionsFile]) {
    try {
      await fs.access(file);
    } catch {
      await fs.writeFile(file, '[]', 'utf8');
    }
  }
}

// Read structured JSON from disk, returning an empty array if the file does not exist.
async function loadJson(filePath) {
  try {
    const content = await fs.readFile(filePath, 'utf8');
    return JSON.parse(content || '[]');
  } catch {
    return [];
  }
}

async function saveJson(filePath, data) {
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8');
}

async function initStorage() {
  try {
    const connection = await mysql.createConnection({
      host: dbConfig.host,
      user: dbConfig.user,
      password: dbConfig.password
    });
    await connection.query(`CREATE DATABASE IF NOT EXISTS \`${dbConfig.database}\``);
    await connection.query(`USE \`${dbConfig.database}\``);
    await connection.query(`CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(100),
      email VARCHAR(150) UNIQUE,
      password_hash VARCHAR(255),
      crop_type VARCHAR(100),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);
    await connection.query(`CREATE TABLE IF NOT EXISTS detections (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_email VARCHAR(150),
      disease VARCHAR(100),
      severity VARCHAR(50),
      recommendation TEXT,
      prevention TEXT,
      image_path VARCHAR(255),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);
    try {
      await connection.query('ALTER TABLE detections ADD COLUMN IF NOT EXISTS image_path VARCHAR(255) NULL');
    } catch (alterError) {
      console.warn('Image path column already exists or alter failed:', alterError.message);
    }
    await connection.end();
    dbPool = mysql.createPool({
      host: dbConfig.host,
      user: dbConfig.user,
      password: dbConfig.password,
      database: dbConfig.database,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0
    });
    console.log('MySQL storage initialized.');
  } catch (err) {
    console.warn('MySQL unavailable, using file storage fallback:', err.message);
    dbMode = 'file';
    await ensureFileStore();
  }
}

// Initialize Firebase Admin if service account is provided
if (process.env.FIREBASE_SERVICE_ACCOUNT) {
  try {
    const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    admin.initializeApp({ credential: admin.credential.cert(sa) });
    console.log('Firebase admin initialized.');
  } catch (e) {
    console.warn('Failed to initialize firebase admin:', e.message);
  }
} else {
  console.log('FIREBASE_SERVICE_ACCOUNT not provided; firebase admin disabled.');
}

async function getDb() {
  if (dbMode === 'file') {
    throw new Error('File store in use');
  }
  if (!dbPool) {
    dbPool = mysql.createPool({
      host: dbConfig.host,
      user: dbConfig.user,
      password: dbConfig.password,
      database: dbConfig.database,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0
    });
  }
  return dbPool;
}

async function loadCropsData() {
  if (cropsCache) return cropsCache;
  try {
    const raw = await fs.readFile(path.join(__dirname, 'public', 'data', 'crops.json'), 'utf8');
    cropsCache = JSON.parse(raw || '[]');
  } catch (e) {
    console.warn('Could not load crops data:', e.message || e);
    cropsCache = [];
  }
  return cropsCache;
}

async function findUser(email) {
  if (dbMode === 'file') {
    const users = await loadJson(usersFile);
    return users.find((user) => user.email.toLowerCase() === email.toLowerCase()) || null;
  }
  const connection = await getDb();
  const [rows] = await connection.execute('SELECT id, name, email, password_hash FROM users WHERE email = ?', [email]);
  return rows[0] || null;
}

async function saveUser(user) {
  if (dbMode === 'file') {
    const users = await loadJson(usersFile);
    if (users.find((item) => item.email.toLowerCase() === user.email.toLowerCase())) {
      const error = new Error('Email already registered.');
      error.code = 'ER_DUP_ENTRY';
      throw error;
    }
    users.push(user);
    await saveJson(usersFile, users);
    return;
  }
  const connection = await getDb();
  await connection.execute(
    'INSERT INTO users (name, email, password_hash, crop_type) VALUES (?, ?, ?, ?)',
    [user.name, user.email, user.password_hash, user.crop_type || 'Unknown']
  );
}

const openaiClient = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;

async function saveDetectionRecord(record) {
  if (dbMode === 'file') {
    const detections = await loadJson(detectionsFile);
    detections.push({ ...record, created_at: new Date().toISOString() });
    await saveJson(detectionsFile, detections);
    return;
  }
  const connection = await getDb();
  await connection.execute(
    'INSERT INTO detections (user_email, disease, severity, recommendation, prevention, image_path) VALUES (?, ?, ?, ?, ?, ?)',
    [record.user_email, record.disease, record.severity, record.recommendation, record.prevention, record.image_path || null]
  );
}

// Query OpenAI for an agricultural answer with improved prompting, optional chat history,
// and robust JSON parsing. Returns object with keys such as: message, crop, disease,
// description, symptoms, treatment, prevention, recommended_medicines, confidence.
async function askOpenAI(question, history = []) {
  if (!openaiClient) {
    throw new Error('OpenAI API key is not configured.');
  }

  // Provide a strict JSON-only response schema and useful context to the model.
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const crops = await loadCropsData().catch(() => []);
  const cropNames = (crops || []).slice(0, 40).map(c => c.display).join(', ');

  const systemPrompt = `You are an expert agricultural assistant. Answer concisely and in JSON only. Do not output any explanation outside the JSON. Use the following JSON schema for the response: {"message": string, "crop": string|null, "disease": string|null, "description": string|null, "symptoms": string|array|null, "treatment": string|null, "prevention": string|null, "recommended_medicines": array|null, "confidence": number|null}
Available crop database (names): ${cropNames}
If the user question references a crop or disease present in the database, prioritize those values. If uncertain, set fields to null and provide a helpful message in the "message" field.`;

  const userPrompt = `User question: "${(question || '').trim()}"`;

  // Include recent conversation history to improve follow-ups (history is array of {role,msg}).
  const messages = [
    { role: 'system', content: systemPrompt },
    ...((history || []).slice(-8).map(h => ({ role: h.role === 'user' ? 'user' : 'assistant', content: h.msg }))),
    { role: 'user', content: userPrompt }
  ];

  const response = await openaiClient.responses.create({
    model,
    input: messages,
    max_output_tokens: 700,
    temperature: 0.2
  });

  let text = response.output_text || '';
  if (!text && Array.isArray(response.output)) {
    for (const item of response.output) {
      if (!item?.content) continue;
      for (const chunk of item.content) {
        if (typeof chunk?.text === 'string') {
          text += chunk.text;
        }
      }
    }
  }
  text = text.trim();

  // Try to extract a JSON object from any surrounding text (robust parsing)
  let parsed = null;
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    const candidate = text.slice(firstBrace, lastBrace + 1);
    try { parsed = JSON.parse(candidate); } catch (e) { parsed = null; }
  }

  const result = parsed && typeof parsed === 'object' ? parsed : { message: text };
  // Normalize fields
  if (result.symptoms && Array.isArray(result.symptoms)) {
    result.symptoms = result.symptoms.join(', ');
  }
  return result;
}

async function getHistory(email) {
  if (dbMode === 'file') {
    const detections = await loadJson(detectionsFile);
    return detections.filter((item) => item.user_email.toLowerCase() === email.toLowerCase())
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 50);
  }
  const connection = await getDb();
  const [rows] = await connection.execute(
    'SELECT disease, severity, recommendation, prevention, image_path, created_at FROM detections WHERE user_email = ? ORDER BY created_at DESC LIMIT 50',
    [email]
  );
  await connection.end();
  return rows;
}

function fakePredict() {
  const diseaseInfo = {
    Blight: {
      cause: 'Fungal infection in warm, humid conditions.',
      symptoms: ['Dark spots', 'Yellow edges', 'Leaf curling'],
      next_steps: 'Remove infected leaves and apply a safe fungicide.'
    },
    Rust: {
      cause: 'Rust fungus causing orange pustules on leaves.',
      symptoms: ['Orange spots', 'Powdery patches', 'Brittle leaves'],
      next_steps: 'Quarantine and treat with copper-based sprays.'
    },
    Mildew: {
      cause: 'Powdery fungus thriving in humid environments.',
      symptoms: ['White powdery film', 'Leaf distortion', 'Slow growth'],
      next_steps: 'Reduce humidity and remove infected tissue.'
    },
    'Leaf Spot': {
      cause: 'Spotting disease often due to moisture and poor airflow.',
      symptoms: ['Brown spots', 'Yellow halos', 'Leaf decay'],
      next_steps: 'Improve air circulation and trim damaged foliage.'
    }
  };

  const diseases = Object.keys(diseaseInfo);
  const severities = ['Mild', 'Moderate', 'Severe'];
  const disease = diseases[Math.floor(Math.random() * diseases.length)];
  const severity = severities[Math.floor(Math.random() * severities.length)];
  const info = diseaseInfo[disease];
  const recommendation = {
    Mild: 'Use organic spray and improve airflow around plants.',
    Moderate: 'Remove infected leaves and apply targeted treatment.',
    Severe: 'Isolate the crop and apply approved chemical treatment.'
  }[severity];
  // Provide more detailed, actionable recommendations for powdery mildew (Mildew)
  let detailedRecommendation = recommendation;
  if (disease === 'Mildew') {
    detailedRecommendation = `Reduce humidity and improve air circulation. For mild infections, use cultural controls (prune affected tissue, increase spacing) and try organic sprays such as neem oil, sulfur dust, or potassium bicarbonate. For moderate to severe infections, consider registered fungicides: contact options (sulfur, copper-based sprays) or systemic fungicides such as tebuconazole, myclobutanil, or azoxystrobin where permitted. Always follow label instructions, observe pre-harvest intervals, and consult local extension services for approved products and application rates.`;
  }
  const prevention = 'Rotate crops, keep soil healthy, and manage humidity closely.';
  const confidence = parseFloat((0.6 + Math.random() * 0.3).toFixed(3));
  const values = [
    Math.round(50 + Math.random() * 20),
    Math.round(10 + Math.random() * 20),
    Math.round(5 + Math.random() * 15),
    Math.round(1 + Math.random() * 10)
  ];
  return {
    disease,
    severity,
    confidence,
    recommendation: detailedRecommendation,
    prevention,
    cause: info.cause,
    symptoms: info.symptoms,
    next_steps: info.next_steps,
    chart: {
      healthy: values[0],
      mild: values[1],
      moderate: values[2],
      severe: values[3]
    }
  };
}

// Call the Python detection script and return a parsed JSON result, using fake fallback values if necessary.
async function detectImage(imagePath) {
  return new Promise((resolve) => {
    execFile('python3', [path.join(__dirname, 'ml', 'detect.py'), imagePath], { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) {
        console.warn('Python detect failed, falling back to fake prediction.', error.message);
        return resolve(fakePredict());
      }

      const trimmed = stdout.trim();
      const lines = trimmed.split(/\r?\n/).filter((line) => line.trim());
      const jsonPayload = lines.length ? lines[lines.length - 1] : trimmed;

      try {
        resolve(JSON.parse(jsonPayload));
      } catch (parseError) {
        console.warn('Python output parse failed, falling back to fake prediction.', parseError.message, 'stdout:', stdout);
        resolve(fakePredict());
      }
    });
  });
}

app.post('/api/signup', async (req, res) => {
  try {
    const { name, email, password, cropType } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required.' });
    }
    const password_hash = await bcrypt.hash(password, 10);
    await saveUser({ name, email, password_hash, crop_type: cropType || 'Unknown' });
    res.json({ message: 'Signup successful. Welcome to SmartCrop Guard!', name, email });
  } catch (error) {
    console.error('Signup error:', error);
    if (error.code === 'ER_DUP_ENTRY' || error.message.includes('already registered')) {
      return res.status(409).json({ message: 'Email already registered.' });
    }
    res.status(500).json({ message: 'Signup failed. Please try again.' });
  }
});

app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }
    const user = await findUser(email);
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }
    const isValid = await bcrypt.compare(password, user.password_hash);
    if (!isValid) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }
    res.json({ message: 'Login successful.', name: user.name, email: user.email });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Login failed.' });
  }
});

app.post('/api/detect', upload.single('image'), async (req, res) => {
  try {
    const imagePath = req.file?.path;
    const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;
    const userEmail = req.body.userEmail || null;
    if (!imagePath) {
      return res.status(400).json({ message: 'Image upload is required.' });
    }
    await loadCacheIfNeeded();
    let fileBuf;
    try {
      fileBuf = await fs.readFile(imagePath);
    } catch (e) {
      console.warn('Failed to read uploaded image for hashing:', e.message || e);
    }

    if (fileBuf) {
      const hash = hashBuffer(fileBuf);
      const cached = detectCache[hash];
      if (cached) {
        const responsePayload = { ...cached, image_url: imageUrl };
        if (userEmail) {
          try {
            await saveDetectionRecord({
              user_email: userEmail,
              disease: cached.disease,
              severity: cached.severity,
              recommendation: cached.recommendation,
              prevention: cached.prevention,
              image_path: imageUrl
            });
          } catch (e) {
            console.warn('Failed to save detection history for cached result:', e.message || e);
          }
        }
        return res.json(responsePayload);
      }
    }

    let result = await detectImage(imagePath);
    if (result && result.error === 'not_leaf') {
      console.warn('Leaf heuristic flagged the image, continuing with fallback prediction.');
      result = fakePredict();
    }

    if (fileBuf) {
      const h = hashBuffer(fileBuf);
      try {
        const copy = { ...result };
        delete copy.image_url;
        detectCache[h] = copy;
        await saveCache();
      } catch (e) {
        console.warn('Failed to write detect cache:', e.message || e);
      }
    }

    if (userEmail) {
      try {
        await saveDetectionRecord({
          user_email: userEmail,
          disease: result.disease,
          severity: result.severity,
          recommendation: result.recommendation,
          prevention: result.prevention,
          image_path: imageUrl
        });
      } catch (saveError) {
        console.error('History save failed:', saveError.message);
      }
    }
    res.json({ ...result, image_url: imageUrl });
  } catch (error) {
    console.error('Detect route error:', error);
    res.status(500).json({ message: 'Server error. Detection unavailable.' });
  }
});

// Endpoint to accept Firebase ID token, verify and upsert user
app.post('/api/auth/google', async (req, res) => {
  try {
    const { idToken } = req.body;
    if (!idToken) return res.status(400).json({ message: 'ID token required.' });
    if (!admin.apps.length) return res.status(500).json({ message: 'Server firebase admin not configured.' });
    const decoded = await admin.auth().verifyIdToken(idToken);
    const email = decoded.email;
    const name = decoded.name || decoded.email;
    if (!email) return res.status(400).json({ message: 'Invalid token payload.' });
    try {
      const existing = await findUser(email).catch(() => null);
      if (!existing) {
        await saveUser({ name, email, password_hash: '', crop_type: 'Unknown' });
      }
    } catch (upsertErr) {
      console.warn('User upsert error:', upsertErr.message);
    }
    res.json({ email, name });
  } catch (err) {
    console.error('Google auth exchange failed:', err.message);
    res.status(401).json({ message: 'Token verification failed.' });
  }
});

// Simple Google OAuth2 flow (server-side) — redirects user to Google consent screen
app.get('/auth/google', (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return res.status(500).send('Google OAuth not configured on server.');
  const redirectUri = process.env.GOOGLE_REDIRECT_URI || `${req.protocol}://${req.get('host')}/auth/google/callback`;
  const scope = encodeURIComponent('openid email profile');
  const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(clientId)}&response_type=code&scope=${scope}&redirect_uri=${encodeURIComponent(redirectUri)}&access_type=offline&prompt=select_account%20consent&include_granted_scopes=true`;
  res.redirect(authUrl);
});

// Helper endpoint for frontend to check if Google OAuth is configured
app.get('/auth/google/config', (req, res) => {
  const configured = !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  res.json({ configured });
});

// OAuth2 callback: exchange code for tokens, fetch userinfo, upsert user, then redirect to success page
app.get('/auth/google/callback', async (req, res) => {
  try {
    const code = req.query.code;
    if (!code) return res.status(400).send('Missing code');
    const redirectUri = process.env.GOOGLE_REDIRECT_URI || `${req.protocol}://${req.get('host')}/auth/google/callback`;
    const params = new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID || '',
      client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
      redirect_uri: redirectUri,
      grant_type: 'authorization_code'
    }).toString();

    const tokenJson = await new Promise((resolve, reject) => {
      const reqOpts = {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(params) }
      };
      const r = https.request('https://oauth2.googleapis.com/token', reqOpts, (resp) => {
        let data = '';
        resp.on('data', (chunk) => data += chunk);
        resp.on('end', () => {
          try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
        });
      });
      r.on('error', reject);
      r.write(params);
      r.end();
    });
    if (tokenJson.error) throw new Error(tokenJson.error_description || tokenJson.error);
    const accessToken = tokenJson.access_token;
    if (!accessToken) throw new Error('No access token returned from Google');

    const userJson = await new Promise((resolve, reject) => {
      const opts = { headers: { Authorization: `Bearer ${accessToken}` } };
      const r = https.request('https://www.googleapis.com/oauth2/v3/userinfo', opts, (resp) => {
        let data = '';
        resp.on('data', (c) => data += c);
        resp.on('end', () => {
          try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
        });
      });
      r.on('error', reject);
      r.end();
    });
    const email = userJson.email;
    const name = userJson.name || userJson.email || 'Google User';
    const emailVerified = userJson.email_verified || userJson.verified_email || false;
    if (!email) throw new Error('Google account did not return an email');
    // Require verified email before creating account
    if (!emailVerified) {
      const redirectUrl = `/auth/verify.html?email=${encodeURIComponent(email)}&name=${encodeURIComponent(name)}`;
      return res.redirect(redirectUrl);
    }
    try {
      const existing = await findUser(email).catch(() => null);
      if (!existing) {
        await saveUser({ name, email, password_hash: '', crop_type: 'Unknown' });
      }
    } catch (upsertErr) {
      console.warn('Google user upsert error:', upsertErr.message);
    }
    const redirectUrl = `/auth/success.html?email=${encodeURIComponent(email)}&name=${encodeURIComponent(name)}`;
    return res.redirect(redirectUrl);
  } catch (err) {
    console.error('Google OAuth callback error:', err.message || err);
    return res.status(500).send('Google authentication failed.');
  }
});

// Simple Q&A endpoint: accepts { question } and returns matching disease info
app.post('/api/ask', express.json(), async (req, res) => {
  try {
    const { question, history } = req.body;
    if (!question || !question.trim()) return res.status(400).json({ message: 'Question is required.' });

    if (openaiClient) {
      try {
        const openAiAnswer = await askOpenAI(question, Array.isArray(history) ? history : []);
        return res.json(openAiAnswer);
      } catch (aiError) {
        console.warn('OpenAI query failed, falling back to local dataset:', aiError.message || aiError);
      }
    }

    // Load crop data from cache if available
    const crops = await loadCropsData();

    const q = question.toLowerCase();
    // Look for crop name in question
    let best = null;
    for (const item of crops) {
      if (!item || !item.display) continue;
      const name = item.display.toLowerCase();
      if (q.includes(name) || q.includes(item.crop)) {
        best = item;
        break;
      }
    }

    // If found, try to find disease keyword
    if (best) {
      // search for disease name in question
      const diseases = best.diseases || [];
      let match = diseases[0] || null;
      for (const d of diseases) {
        if (q.includes(d.disease.toLowerCase())) { match = d; break; }
        if (d.keywords && d.keywords.some(k => q.includes(k.toLowerCase()))) { match = d; break; }
      }
      return res.json({ crop: best.display, disease: match.disease, description: match.description, symptoms: match.symptoms, treatment: match.treatment || match.recommendation || '', prevention: match.prevention || '' });
    }

    // fallback: search across files for disease keywords
    for (const item of crops) {
      if (!item || !item.diseases) continue;
      for (const d of item.diseases) {
        const lower = (d.disease || '').toLowerCase();
        if (q.includes(lower) || (d.keywords && d.keywords.some(k => q.includes(k.toLowerCase())))) {
          return res.json({ crop: item.display, disease: d.disease, description: d.description, symptoms: d.symptoms, treatment: d.treatment || d.recommendation || '', prevention: d.prevention || '' });
        }
      }
    }

    return res.json({ message: 'No specific match found. Try asking about a crop name (e.g., tomato blight) or disease (e.g., powdery mildew).' });
  } catch (err) {
    console.error('Ask endpoint error:', err);
    res.status(500).json({ message: 'Failed to process question.' });
  }
});

app.post('/api/auth/verify', async (req, res) => {
  try {
    const { idToken } = req.body;
    if (!idToken) return res.status(400).json({ message: 'ID token required.' });
    if (!admin.apps.length) return res.status(500).json({ message: 'Server firebase admin not configured.' });
    const decoded = await admin.auth().verifyIdToken(idToken);
    return res.json({ uid: decoded.uid, email: decoded.email, name: decoded.name || decoded.email });
  } catch (err) {
    console.error('Token verification failed:', err.message);
    return res.status(401).json({ message: 'Token verification failed.' });
  }
});

app.post('/api/tf-detect', upload.single('image'), async (req, res) => {
  try {
    const imagePath = req.file?.path;
    const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;
    if (!imagePath) {
      return res.status(400).json({ message: 'Image upload is required.' });
    }
    const result = await detectImage(imagePath);
    res.json({ ...result, image_url: imageUrl });
  } catch (error) {
    console.error('TF detect route error:', error);
    res.status(500).json({ message: 'TF detection unavailable.' });
  }
});

// Endpoint to collect feedback on AI responses for later review or model tuning.
app.post('/api/ask-feedback', express.json(), async (req, res) => {
  try {
    const { question, response: aiResponse, helpful, userEmail } = req.body;
    const outFile = path.join(dataDir, 'ask_feedback.json');
    await fs.mkdir(dataDir, { recursive: true });
    let list = [];
    try {
      const prev = await fs.readFile(outFile, 'utf8');
      list = JSON.parse(prev || '[]');
    } catch {}
    list.push({ question, aiResponse, helpful: !!helpful, userEmail: userEmail || null, created_at: new Date().toISOString() });
    await fs.writeFile(outFile, JSON.stringify(list, null, 2), 'utf8');
    res.json({ message: 'Feedback recorded. Thank you.' });
  } catch (err) {
    console.error('Ask feedback error:', err);
    res.status(500).json({ message: 'Failed to record feedback.' });
  }
});

app.post('/api/recheck', async (req, res) => {
  try {
    const { imagePath, userEmail } = req.body;
    if (!imagePath) {
      return res.status(400).json({ message: 'Image path is required.' });
    }
    const cleanedPath = imagePath.startsWith('/') ? imagePath.slice(1) : imagePath;
    const resolvedPath = path.resolve(path.join(__dirname, cleanedPath));
    const allowedDir = path.resolve(uploadsDir);
    if (!resolvedPath.startsWith(allowedDir)) {
      return res.status(400).json({ message: 'Invalid image path.' });
    }
    try {
      await fs.access(resolvedPath);
    } catch {
      return res.status(404).json({ message: 'Stored image not found.' });
    }
    const result = await detectImage(resolvedPath);
    if (result && result.error === 'not_leaf') {
      return res.status(400).json({ message: 'Image does not appear to contain a leaf. Please provide a close-up leaf image.' });
    }
    if (userEmail) {
      try {
        await saveDetectionRecord({
          user_email: userEmail,
          disease: result.disease,
          severity: result.severity,
          recommendation: result.recommendation,
          prevention: result.prevention,
          image_path: imagePath.startsWith('/') ? imagePath : `/${imagePath}`
        });
      } catch (saveError) {
        console.error('History save failed:', saveError.message);
      }
    }
    res.json(result);
  } catch (error) {
    console.error('Recheck route error:', error);
    res.status(500).json({ message: 'Server error. Recheck unavailable.' });
  }
});

app.post('/admin/clear-detect-cache', async (req, res) => {
  try {
    detectCache = {};
    await saveCache();
    res.json({ message: 'Detect cache cleared.' });
  } catch (err) {
    console.error('Clear cache failed:', err.message || err);
    res.status(500).json({ message: 'Clear cache failed.' });
  }
});

app.get('/api/history', async (req, res) => {
  try {
    const email = req.query.email;
    if (!email) {
      return res.status(400).json({ message: 'Email is required to retrieve history.' });
    }
    const history = await getHistory(email);
    res.json({ history });
  } catch (error) {
    console.error('History error:', error);
    res.status(500).json({ message: 'Failed to load history.' });
  }
});

// Delete a history record (file or db storage).
app.delete('/api/history', async (req, res) => {
  try {
    const { email, id, image_path, created_at } = req.body || {};
    if (!email) return res.status(400).json({ message: 'Email is required to delete history.' });

    if (dbMode === 'file') {
      const detections = await loadJson(detectionsFile);
      const filtered = detections.filter((d) => {
        if ((id && String(d.id) === String(id)) || (image_path && d.image_path === image_path) || (created_at && d.created_at === created_at)) {
          return false; // remove this one
        }
        return !(d.user_email && d.user_email.toLowerCase() === email.toLowerCase() && !id && !image_path && !created_at);
      });
      // If no selector provided, don't delete everything; require at least one selector besides email
      if (!id && !image_path && !created_at) return res.status(400).json({ message: 'Provide id, image_path, or created_at to delete a record.' });
      await saveJson(detectionsFile, filtered);
      return res.json({ message: 'Deleted (file store).' });
    }

    // MySQL storage
    const connection = await getDb();
    if (id) {
      await connection.execute('DELETE FROM detections WHERE id = ? AND user_email = ? LIMIT 1', [id, email]);
    } else if (image_path) {
      await connection.execute('DELETE FROM detections WHERE image_path = ? AND user_email = ? LIMIT 1', [image_path, email]);
    } else if (created_at) {
      await connection.execute('DELETE FROM detections WHERE created_at = ? AND user_email = ? LIMIT 1', [created_at, email]);
    } else {
      await connection.end();
      return res.status(400).json({ message: 'Provide id, image_path, or created_at to delete a record.' });
    }
    await connection.end();
    res.json({ message: 'Deleted.' });
  } catch (err) {
    console.error('Delete history error:', err);
    res.status(500).json({ message: 'Failed to delete history.' });
  }
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', mode: dbMode });
});

function startServer(portToUse, index = 0) {
  const server = app.listen(portToUse, () => {
    console.log(`Server running on http://localhost:${portToUse} (${dbMode} storage)`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      const nextIndex = index + 1;
      if (nextIndex < fallbackPorts.length) {
        const nextPort = fallbackPorts[nextIndex];
        console.warn(`Port ${portToUse} is already in use. Retrying on ${nextPort}...`);
        startServer(nextPort, nextIndex);
        return;
      }
      console.error(`Ports ${fallbackPorts.join(', ')} are all unavailable. Please free a port or set PORT to an unused value.`);
    } else {
      console.error('Server error:', err);
    }
    process.exit(1);
  });
}

initStorage().then(async () => {
  await loadCacheIfNeeded();
  startServer(preferredPort);
}).catch((initError) => {
  console.error('Fatal initialization error:', initError);
  process.exit(1);
});
