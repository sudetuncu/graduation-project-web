require('dotenv').config();

const express = require('express');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');
const bcrypt = require('bcrypt'); // ✅ bcrypt

let pool = null;
try {
  pool = require('./db');
  console.log('✅ DB module loaded');
} catch (e) {
  console.error('❌ DB load error:', e.message);
  pool = null;
}

const app = express();
const SESSION_SECRET = process.env.SESSION_SECRET || 'dev-secret-change-me';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@robocourier.io';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Sude123';
const PORT = process.env.PORT || 3000;

// Optional fallback JSON
const USERS_JSON = path.join(__dirname, 'data', 'users.json');

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// -------------------- HEALTH CHECK (DB TEST) --------------------
app.get('/health', async (req, res) => {
  try {
    if (!pool) return res.json({ ok: true, db: 'json-fallback', reason: 'pool is null' });
    const r = await pool.query('select now() as time');
    return res.json({ ok: true, db: 'supabase', time: r.rows[0].time });
  } catch (e) {
    return res.status(500).json({ ok: false, db: 'pool-exists-but-query-failed', error: e.message });
  }
});

// -------------------- SESSION & TOKEN HELPERS --------------------
function parseCookies(req) {
  const header = req.headers.cookie || '';
  return Object.fromEntries(
    header
      .split(';')
      .map((c) => {
        const i = c.indexOf('=');
        if (i === -1) return [c.trim(), ''];
        return [c.slice(0, i).trim(), decodeURIComponent(c.slice(i + 1))];
      })
      .filter(([k]) => k)
  );
}

function createToken(payload) {
  const data = { ...payload, exp: Date.now() + 1000 * 60 * 60 * 8 }; // 8 hours
  const json = JSON.stringify(data);
  const b64 = Buffer.from(json).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(b64).digest('base64url');
  return `${b64}.${sig}`;
}

function verifyToken(token) {
  if (!token || !token.includes('.')) return null;
  const [b64, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(b64).digest('base64url');
  if (expected !== sig) return null;
  try {
    const data = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
    if (Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

function setSession(res, user) {
  const sid = crypto.randomUUID();
  const token = createToken({
    id: user.id,
    email: user.email,
    role: user.role,
    sid,
  });

  const secure = process.env.NODE_ENV === 'production';
  res.setHeader(
    'Set-Cookie',
    `session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax${secure ? '; Secure' : ''}`
  );
  return { sid };
}

function clearSession(res) {
  const secure = process.env.NODE_ENV === 'production';
  res.setHeader(
    'Set-Cookie',
    `session=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax${secure ? '; Secure' : ''}`
  );
}

function requireAuth(role) {
  return (req, res, next) => {
    const cookies = parseCookies(req);
    const payload = verifyToken(cookies.session);
    if (!payload) return res.status(401).send('Unauthorized');
    if (role && payload.role !== role) return res.status(403).send('Forbidden');
    req.user = payload;
    next();
  };
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

// -------------------- PASSWORD HELPERS (friend-compatible) --------------------
const BCRYPT_ROUNDS = Number(process.env.BCRYPT_ROUNDS || 10);

function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function isBcryptHash(value) {
  return typeof value === 'string' && /^\$2[aby]\$/.test(value);
}

// ✅ New registrations will use bcrypt
async function hashPassword(password) {
  return await bcrypt.hash(String(password), BCRYPT_ROUNDS);
}

// ✅ Login verification: bcrypt OR sha256 fallback (friend's logic)
function verifyPassword(storedHash, plainPassword) {
  if (!storedHash) return false;

  if (isBcryptHash(storedHash)) {
    return bcrypt.compareSync(String(plainPassword), String(storedHash));
  }

  // fallback: sha256(plain) == storedHash
  return sha256Hex(plainPassword) === String(storedHash);
}

// -------------------- USERS (PG OR JSON FALLBACK) --------------------
async function getUserByEmail(email) {
  const e = normalizeEmail(email);

  if (pool) {
    try {
      const { rows } = await pool.query(
        'SELECT * FROM users WHERE email=$1 AND is_active=true',
        [e]
      );
      return rows[0] || null;
    } catch (err) {
      console.error('❌ getUserByEmail PG error:', err.message);
    }
  }

  // JSON fallback (optional)
  try {
    const raw = fs.readFileSync(USERS_JSON, 'utf8');
    const arr = JSON.parse(raw || '[]');
    return arr.find((u) => normalizeEmail(u.email) === e) || null;
  } catch {
    return null;
  }
}

async function createUser({ full_name, email, password, phone_number, role }) {
  const password_hash = await hashPassword(password);
  const e = normalizeEmail(email);

  if (pool) {
    try {
      // role is enum user_role; only pass if you are sure it matches enum values
      if (role) {
        const { rows } = await pool.query(
          `INSERT INTO users(full_name,email,password_hash,phone_number,role)
           VALUES($1,$2,$3,$4,$5)
           RETURNING id`,
          [full_name, e, password_hash, phone_number || null, role]
        );
        return rows[0]?.id;
      } else {
        // ✅ Let DB default role ('sender') apply
        const { rows } = await pool.query(
          `INSERT INTO users(full_name,email,password_hash,phone_number)
           VALUES($1,$2,$3,$4)
           RETURNING id`,
          [full_name, e, password_hash, phone_number || null]
        );
        return rows[0]?.id;
      }
    } catch (err) {
      console.error('❌ createUser PG error:', err.message);
    }
  }

  // JSON fallback (optional)
  let arr = [];
  try {
    arr = JSON.parse(fs.readFileSync(USERS_JSON, 'utf8') || '[]');
  } catch {}

  const id = (arr.reduce((m, u) => Math.max(m, u.id || 0), 0) || 0) + 1;
  arr.push({
    id,
    full_name,
    email: e,
    password_hash, // bcrypt string
    phone_number: phone_number || null,
    role: role || 'sender',
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  fs.mkdirSync(path.join(__dirname, 'data'), { recursive: true });
  fs.writeFileSync(USERS_JSON, JSON.stringify(arr, null, 2));
  return id;
}

// ✅ optional: upgrade sha256 users to bcrypt on successful login
async function upgradePasswordHashIfNeeded(user, plainPassword) {
  try {
    if (!pool) return;
    const stored = String(user.password_hash || '');

    // only upgrade non-bcrypt hashes
    if (isBcryptHash(stored)) return;

    // only upgrade if it matched by sha256
    if (sha256Hex(plainPassword) !== stored) return;

    const newHash = await hashPassword(plainPassword);
    await pool.query(
      'UPDATE users SET password_hash=$1, updated_at=NOW() WHERE id=$2',
      [newHash, user.id]
    );
    console.log(`✅ upgraded password_hash to bcrypt for user id=${user.id}`);
  } catch (e) {
    console.error('❌ upgradePasswordHashIfNeeded error:', e.message);
  }
}

async function validateUserPassword(email, password) {
  const u = await getUserByEmail(email);
  if (!u) return null;

  const ok = verifyPassword(u.password_hash, password);
  if (!ok) return null;

  // upgrade sha256 -> bcrypt automatically (best of both worlds)
  await upgradePasswordHashIfNeeded(u, password);

  return u;
}

// -------------------- REGISTER & LOGIN --------------------
app.post('/api/register', async (req, res) => {
  try {
    // Support both "name" (web form) and "full_name" (mobile schema)
    const { name, full_name, email, password, phone_number } = req.body || {};
    const fn = String(full_name || name || '').trim();

    if (!fn || !email || !password) return res.status(400).send('Missing fields');

    const existing = await getUserByEmail(email);
    if (existing) return res.status(409).send('Email already exists');

    await createUser({ full_name: fn, email, password, phone_number }); // role default: sender
    res.json({ ok: true });
  } catch (e) {
    console.error('❌ /api/register error:', e.message);
    res.status(500).send('Server error');
  }
});

app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).send('Missing fields');

    const e = normalizeEmail(email);
    const isAdminEmail = e === normalizeEmail(ADMIN_EMAIL);
    const isAdminPass = String(password) === String(ADMIN_PASSWORD);

    if (isAdminEmail && isAdminPass) {
      const { sid } = setSession(res, { id: 'admin', email: ADMIN_EMAIL, role: 'admin' });
      return res.json({ ok: true, sid, role: 'admin' });
    }

    const user = await validateUserPassword(email, password);
    if (!user) return res.status(401).send('Invalid credentials');

    const { sid } = setSession(res, { id: user.id, email: user.email, role: String(user.role) });
    res.json({ ok: true, sid, role: String(user.role) });
  } catch (e) {
    console.error('❌ /api/login error:', e.message);
    res.status(500).send('Server error');
  }
});

// ADMIN-ONLY AUTH (hardcoded admin)
app.post('/api/admin/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).send('Missing fields');

  const okEmail = String(email).toLowerCase() === String(ADMIN_EMAIL).toLowerCase();
  const okPass = String(password) === String(ADMIN_PASSWORD);
  if (!okEmail || !okPass) return res.status(401).send('Invalid credentials');

  setSession(res, { id: 'admin', email: ADMIN_EMAIL, role: 'admin' });
  res.json({ ok: true });
});

// LOGOUT
app.post('/api/logout', (req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

// CURRENT USER
app.get('/api/me', async (req, res) => {
  const cookies = parseCookies(req);
  const payload = verifyToken(cookies.session);
  if (!payload) return res.status(401).send('Unauthorized');

  try {
    const u = await getUserByEmail(payload.email);
    const user = {
      id: payload.id,
      email: payload.email,
      role: payload.role,
      full_name: u?.full_name || null,
      phone_number: u?.phone_number || null,
    };
    return res.json({ ok: true, user });
  } catch {
    return res.json({ ok: true, user: payload });
  }
});

// -------------------- STATIC FILES & PAGES --------------------
app.use('/assets', express.static(path.join(__dirname, 'assets')));
app.use(express.static(__dirname));

app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'login.html')));
app.get('/register', (req, res) => res.redirect('/login#register-card'));
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'admin.html')));

app.get('/admin-dashboard.html', requireAuth('admin'), (req, res) => {
  res.sendFile(path.join(__dirname, 'admin-dashboard.html'));
});


app.get('/user-dashboard.html', requireAuth(), (req, res) => {
  res.sendFile(path.join(__dirname, 'user-dashboard.html'));
});

// -------------------- ADMIN ROBOT STATUS API --------------------
app.get('/api/admin/robot-status', requireAuth('admin'), async (req, res) => {
  if (!pool) return res.status(500).json({ ok: false, error: 'DB bağlantısı yok' });
  try {
    const { rows } = await pool.query('SELECT id, delivery_id, event_type, event_data, created_at FROM delivery_events ORDER BY created_at DESC LIMIT 100');
    res.json({ ok: true, events: rows });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// -------------------- START SERVER --------------------
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
