require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const rateLimit = require('express-rate-limit');
const jwt = require('jsonwebtoken');
const { isIP } = require('node:net');

const app = express();

app.set('trust proxy', 1);

app.use(cors());
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_key';
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const DISCORD_WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL;
const DISCORD_USER_ID = process.env.DISCORD_USER_ID;

mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/waf_security')
    .then(() => console.log('Terhubung ke basis data MongoDB'))
    .catch(err => console.error('Gagal terhubung ke MongoDB:', err));

const logSchema = new mongoose.Schema({
    waktu: { type: Date, default: Date.now },
    jenisSerangan: String,
    alamatIP: String,
    targetURL: String
});

const CatatanKeamanan = mongoose.model('CatatanKeamanan', logSchema);

const blockedIPSchema = new mongoose.Schema({
    alamatIP: { type: String, required: true, trim: true },
    alasan: { type: String, required: true, trim: true },
    waktuBlokir: { type: Date, default: Date.now },
    aktif: { type: Boolean, default: true }
});

blockedIPSchema.index(
    { alamatIP: 1 },
    { unique: true, partialFilterExpression: { aktif: true } }
);

const BlockedIP = mongoose.model('BlockedIP', blockedIPSchema);

const detectionRuleSchema = new mongoose.Schema({
    nama: { type: String, required: true, trim: true },
    pattern: { type: String, required: true, trim: true },
    kategori: { type: String, required: true, trim: true },
    aktif: { type: Boolean, default: true },
    dibuatPada: { type: Date, default: Date.now }
});

const AturanDeteksi = mongoose.model('AturanDeteksi', detectionRuleSchema);

// Helper Function: Real-Time Discord Webhook Alerting dengan User Mention
const sendDiscordAlert = async (threatType, ip, targetUrl) => {
    if (!DISCORD_WEBHOOK_URL) return;

    const mentionText = DISCORD_USER_ID
        ? `<@${DISCORD_USER_ID}> Security alert triggered!`
        : '🚨 Security alert triggered!';

    const payload = {
        content: mentionText,
        allowed_mentions: {
            users: DISCORD_USER_ID ? [DISCORD_USER_ID] : []
        },
        embeds: [
            {
                title: "🚨 WAF Security Alert",
                color: 15548997,
                fields: [
                    { name: "Threat Type", value: `\`${threatType}\``, inline: true },
                    { name: "Source IP", value: `\`${ip}\``, inline: true },
                    { name: "Target Path", value: `\`${targetUrl}\``, inline: false }
                ],
                footer: { text: "WAF Command Center • Action: Blocked" },
                timestamp: new Date().toISOString()
            }
        ]
    };

    try {
        const response = await fetch(DISCORD_WEBHOOK_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            console.error('Discord Webhook error:', await response.text());
        }
    } catch (error) {
        console.error('Gagal mengirim alert ke Discord:', error.message);
    }
};

// Konfigurasi Rate Limiter
const wafRateLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 15,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.path === '/api/logs' || req.path === '/api/login',
    handler: async (req, res) => {
        const ip = req.ip || req.connection.remoteAddress;
        const target = req.originalUrl;

        try {
            await CatatanKeamanan.create({
                jenisSerangan: 'Rate Limit Exceeded',
                targetURL: target,
                alamatIP: ip,
                waktu: new Date()
            });
            console.log(`[RATE LIMIT] IP ${ip} melebihi batas request pada ${target}`);
        } catch (err) {
            console.error('Gagal menyimpan log rate limit:', err);
        }

        res.status(429).json({
            status: 'blocked',
            message: 'Too many requests. Access temporarily restricted by WAF.'
        });
    }
});

const ipBlacklistMiddleware = async (req, res, next) => {
    const exemptPaths = ['/api/login', '/api/logs', '/api/blocked-ips'];
    if (exemptPaths.includes(req.path) || req.path.startsWith('/api/blocked-ips/')) {
        return next();
    }

    const ip = req.ip || req.socket.remoteAddress;
    if (!ip) {
        return next();
    }

    try {
        const blockedIP = await BlockedIP.findOne({ alamatIP: ip, aktif: true });
        if (blockedIP) {
            return res.status(403).json({
                status: 'blocked',
                message: 'Access denied: this IP address is blocked.'
            });
        }
        return next();
    } catch (error) {
        console.error('Gagal memeriksa blacklist IP:', error);
        return res.status(500).json({ message: 'Unable to verify IP blacklist.' });
    }
};

app.use(ipBlacklistMiddleware);
app.use(wafRateLimiter);

// Middleware Deteksi Serangan WAF
const wafMiddleware = async (req, res, next) => {
    if (req.path === '/api/login' || req.path === '/api/logs') {
        return next();
    }

    const sqlInjectionPattern = /(\b(SELECT|UPDATE|DELETE|INSERT|DROP|ALTER)\b)|('|"|;|--)/i;
    const xssPattern = /(<script\b[^>]*>[\s\S]*?<\/script>|<[^>]*on\w+\s*=)/i;
    const pathTraversalPattern = /(\.\.\/|\.\.\\)/i;
    
    const url = decodeURIComponent(req.url);

    if (sqlInjectionPattern.test(url) || xssPattern.test(url) || pathTraversalPattern.test(url)) {
        const threatType = sqlInjectionPattern.test(url) ? 'SQL Injection' : (xssPattern.test(url) ? 'XSS' : 'Path Traversal');

        const logBaru = new CatatanKeamanan({
            jenisSerangan: threatType,
            alamatIP: req.ip,
            targetURL: url
        });
        await logBaru.save();
        
        sendDiscordAlert(threatType, req.ip, url);
        
        console.log(`[PERINGATAN] Serangan ${threatType} terdeteksi pada URL: ${url}`);
        return res.status(403).send("Akses Ditolak: Aktivitas mencurigakan terdeteksi.");
    }

    if (req.path === '/api/rules' || req.path.startsWith('/api/rules/')) {
        return next();
    }

    try {
        const activeRules = await AturanDeteksi.find({ aktif: true });
        const matchedRule = activeRules.find(rule => new RegExp(rule.pattern, 'i').test(url));
        if (matchedRule) {
            await CatatanKeamanan.create({
                jenisSerangan: matchedRule.kategori,
                alamatIP: req.ip,
                targetURL: url
            });

            sendDiscordAlert(matchedRule.kategori, req.ip, url);
            console.log(`[PERINGATAN] Aturan deteksi ${matchedRule.nama} (${matchedRule.kategori}) cocok pada URL: ${url}`);
            return res.status(403).send("Akses Ditolak: Aktivitas mencurigakan terdeteksi.");
        }
        return next();
    } catch (error) {
        console.error('Gagal mengevaluasi aturan deteksi:', error);
        return res.status(500).json({ message: 'Unable to evaluate detection rules.' });
    }
};

app.use(wafMiddleware);

// Middleware Verifikasi Token JWT
const verifyToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ message: 'Unauthorized: Access token required.' });
    }

    jwt.verify(token, JWT_SECRET, (err, decoded) => {
        if (err) {
            return res.status(403).json({ message: 'Forbidden: Invalid or expired token.' });
        }
        req.user = decoded;
        next();
    });
};

// Endpoint Login Admin
app.post('/api/login', (req, res) => {
    const { username, password } = req.body;

    if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
        const token = jwt.sign({ username, role: 'admin' }, JWT_SECRET, { expiresIn: '8h' });
        return res.json({ token, username });
    }

    return res.status(401).json({ message: 'Invalid credentials.' });
});

app.get('/api/blocked-ips', verifyToken, async (req, res) => {
    try {
        const blockedIPs = await BlockedIP.find({ aktif: true }).sort({ waktuBlokir: -1 });
        return res.json(blockedIPs);
    } catch (error) {
        console.error('Gagal mengambil blacklist IP:', error);
        return res.status(500).json({ message: 'Unable to retrieve IP blacklist.' });
    }
});

app.post('/api/blocked-ips', verifyToken, async (req, res) => {
    const requestBody = req.body && typeof req.body === 'object' ? req.body : {};
    const alamatIP = typeof requestBody.alamatIP === 'string' ? requestBody.alamatIP.trim() : '';
    const alasan = typeof requestBody.alasan === 'string' ? requestBody.alasan.trim() : '';

    if (!isIP(alamatIP)) {
        return res.status(400).json({ message: 'A valid IPv4 or IPv6 address is required.' });
    }
    if (!alasan) {
        return res.status(400).json({ message: 'A reason for blocking the IP is required.' });
    }

    try {
        const existingEntry = await BlockedIP.findOne({ alamatIP, aktif: true });
        if (existingEntry) {
            return res.status(409).json({ message: 'This IP address is already blocked.' });
        }

        const blockedIP = await BlockedIP.create({ alamatIP, alasan });
        return res.status(201).json(blockedIP);
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ message: 'This IP address is already blocked.' });
        }
        console.error('Gagal menambahkan IP ke blacklist:', error);
        return res.status(500).json({ message: 'Unable to add IP address to blacklist.' });
    }
});

app.delete('/api/blocked-ips/:id', verifyToken, async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ message: 'Invalid blacklist entry ID.' });
    }

    try {
        const blockedIP = await BlockedIP.findOneAndUpdate(
            { _id: req.params.id, aktif: true },
            { $set: { aktif: false } },
            { new: true, runValidators: true }
        );
        if (!blockedIP) {
            return res.status(404).json({ message: 'Active blacklist entry not found.' });
        }
        return res.json(blockedIP);
    } catch (error) {
        console.error('Gagal menonaktifkan IP dari blacklist:', error);
        return res.status(500).json({ message: 'Unable to unblock IP address.' });
    }
});

app.get('/api/rules', verifyToken, async (req, res) => {
    try {
        const rules = await AturanDeteksi.find().sort({ dibuatPada: -1 });
        return res.json(rules);
    } catch (error) {
        console.error('Gagal mengambil aturan deteksi:', error);
        return res.status(500).json({ message: 'Unable to retrieve detection rules.' });
    }
});

app.post('/api/rules', verifyToken, async (req, res) => {
    const requestBody = req.body && typeof req.body === 'object' ? req.body : {};
    const nama = typeof requestBody.nama === 'string' ? requestBody.nama.trim() : '';
    const pattern = typeof requestBody.pattern === 'string' ? requestBody.pattern.trim() : '';
    const kategori = typeof requestBody.kategori === 'string' ? requestBody.kategori.trim() : '';

    if (!nama || !pattern || !kategori) {
        return res.status(400).json({ message: 'Name, pattern, and category are required.' });
    }

    try {
        new RegExp(pattern, 'i');
    } catch {
        return res.status(400).json({ message: 'The detection pattern is not a valid regular expression.' });
    }

    try {
        const rule = await AturanDeteksi.create({ nama, pattern, kategori });
        return res.status(201).json(rule);
    } catch (error) {
        console.error('Gagal menambahkan aturan deteksi:', error);
        return res.status(500).json({ message: 'Unable to add detection rule.' });
    }
});

app.patch('/api/rules/:id/toggle', verifyToken, async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ message: 'Invalid detection rule ID.' });
    }

    try {
        const rule = await AturanDeteksi.findById(req.params.id);
        if (!rule) {
            return res.status(404).json({ message: 'Detection rule not found.' });
        }
        rule.aktif = !rule.aktif;
        await rule.save();
        return res.json(rule);
    } catch (error) {
        console.error('Gagal mengubah status aturan deteksi:', error);
        return res.status(500).json({ message: 'Unable to update detection rule.' });
    }
});

app.delete('/api/rules/:id', verifyToken, async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ message: 'Invalid detection rule ID.' });
    }

    try {
        const rule = await AturanDeteksi.findByIdAndDelete(req.params.id);
        if (!rule) {
            return res.status(404).json({ message: 'Detection rule not found.' });
        }
        return res.json(rule);
    } catch (error) {
        console.error('Gagal menghapus aturan deteksi:', error);
        return res.status(500).json({ message: 'Unable to delete detection rule.' });
    }
});

// Honeypot Trap
app.get('/wp-admin', async (req, res) => {
    const logBaru = new CatatanKeamanan({
        jenisSerangan: 'Honeypot Triggered',
        alamatIP: req.ip,
        targetURL: req.url
    });
    await logBaru.save();
    
    sendDiscordAlert('Honeypot Triggered', req.ip, req.url);
    
    console.log(`[HONEYPOT] Aktivitas peretasan tertangkap dari IP: ${req.ip}`);
    res.status(401).send("Unauthorized Access: Insiden ini telah dicatat dan dilaporkan.");
});

// Endpoint Logs yang Sudah Dilindungi JWT
app.get('/api/logs', verifyToken, async (req, res) => {
    try {
        const logs = await CatatanKeamanan.find().sort({ waktu: -1 }).limit(100);
        res.json(logs);
    } catch {
        res.status(500).json({ pesan: "Terjadi kesalahan saat mengambil data log" });
    }
});

app.get('/', (req, res) => {
    res.send("Server berjalan dengan aman.");
});

app.listen(3000, () => {
    console.log("Sistem beroperasi pada port 3000");
});