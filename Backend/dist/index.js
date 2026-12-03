"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const dotenv_1 = __importDefault(require("dotenv"));
const auth_1 = __importDefault(require("./routes/auth"));
const farmers_1 = __importDefault(require("./routes/farmers"));
const fields_1 = __importDefault(require("./routes/fields"));
const alerts_1 = __importDefault(require("./routes/alerts"));
const users_1 = __importDefault(require("./routes/users"));
const content_1 = __importDefault(require("./routes/content"));
const listings_1 = __importDefault(require("./routes/listings"));
const ai_1 = __importDefault(require("./routes/ai"));
const chat_1 = __importDefault(require("./routes/chat"));
const buyers_1 = __importDefault(require("./routes/buyers"));
const role_1 = __importDefault(require("./routes/role"));
const voice_1 = __importDefault(require("./routes/voice"));
const orders_1 = __importDefault(require("./routes/orders"));
const reviews_1 = __importDefault(require("./routes/reviews"));
const admin_1 = __importDefault(require("./routes/admin"));
const sellers_1 = __importDefault(require("./routes/sellers"));
const push_1 = __importDefault(require("./routes/push"));
const index_1 = __importDefault(require("./db/index"));
if (process.env.NODE_ENV !== "production") {
    dotenv_1.default.config();
}
// ── Fail fast on missing critical config ───────────────────────────
// Without this the server booted happily and then rejected every single
// login with a confusing "invalid token" error instead of telling anyone
// the secret was never set.
const REQUIRED_ENV = ["JWT_SECRET", "DATABASE_URL"];
const missingEnv = REQUIRED_ENV.filter((key) => !process.env[key]);
if (missingEnv.length > 0) {
    console.error(`❌ Missing required environment variables: ${missingEnv.join(", ")}`);
    process.exit(1);
}
const isProduction = process.env.NODE_ENV === "production";
const app = (0, express_1.default)();
const PORT = process.env.PORT || 5000;
// ── CORS: Allow specific origins from environment ──────────────────
// Entries are trimmed because "a.com, b.com" (with a space after the comma)
// silently failed to match the second origin.
const envOrigins = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
// localhost is only trusted outside production. Set ALLOW_LOCALHOST_CORS=true
// if you need to point a local frontend at the deployed API.
const allowLocalhost = !isProduction || process.env.ALLOW_LOCALHOST_CORS === "true";
const localhostOrigins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
];
const allowedOrigins = [
    ...envOrigins,
    ...(allowLocalhost ? localhostOrigins : []),
];
app.use((0, cors_1.default)({
    origin: (origin, callback) => {
        if (!origin)
            return callback(null, true);
        if (allowLocalhost && /^http:\/\/localhost:\d+$/.test(origin)) {
            return callback(null, true);
        }
        if (allowedOrigins.includes(origin))
            return callback(null, true);
        callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
}));
app.get("/health", (_req, res) => {
    res.json({ status: "AgroFlow+ backend is running", timestamp: new Date() });
});
app.use(express_1.default.json({ limit: "10mb" }));
app.use(express_1.default.urlencoded({ limit: "10mb", extended: true }));
app.use("/api/auth", auth_1.default);
app.use("/api/farmers", farmers_1.default);
app.use("/api/fields", fields_1.default);
app.use("/api/alerts", alerts_1.default);
app.use("/api/users", users_1.default);
app.use("/api/content", content_1.default);
app.use("/api/ai", ai_1.default);
app.use("/api/listings", listings_1.default);
app.use("/api/chat", chat_1.default);
app.use("/api/buyers", buyers_1.default);
app.use("/api/role", role_1.default);
app.use("/api/voice", voice_1.default);
app.use("/api/orders", orders_1.default);
app.use('/api/sellers', sellers_1.default);
app.use("/api/reviews", reviews_1.default);
app.use('/api/push', push_1.default);
app.use('/api/admin', admin_1.default);
app.use((_req, res) => {
    res.status(404).json({ error: "Route not found" });
});
app.use((err, _req, res, _next) => {
    console.error(err.stack);
    // Internal messages (stack traces, DB errors, driver details) must not
    // reach the client in production.
    res.status(500).json({
        error: "Something went wrong",
        ...(isProduction ? {} : { message: err.message }),
    });
});
app.listen(PORT, () => {
    console.log(`🌱 AgroFlow+ backend running on http://localhost:${PORT}`);
});
// Test database connection on startup
index_1.default
    .$connect()
    .then(() => console.log("✅ Database connected"))
    .catch((e) => console.error("❌ Database connection failed:", e.message));
// ── Global Error Handlers ──────────────────────────────────
// An uncaught exception leaves the process in an undefined state, so log it
// and let the platform restart us. Swallowing it (plus `process.stdin.resume()`
// to force the process to stay alive) kept a half-broken server serving
// traffic, which is much harder to diagnose than a clean restart.
process.on("uncaughtException", (err) => {
    console.error("Uncaught Exception — shutting down:", err);
    process.exit(1);
});
process.on("unhandledRejection", (reason) => {
    console.error("Unhandled Rejection:", reason);
});
// ── KEEP RENDER ALIVE ──────────────────────────────────────────────
// Render free tier spins down after 15 minutes of inactivity.
// This self-ping keeps the service awake by hitting the /health endpoint every 14 minutes.
if (isProduction) {
    console.log('🏓 Production mode detected — starting self-ping service');
    // Initial ping after 30 seconds to ensure server is fully started
    setTimeout(async () => {
        try {
            const baseUrl = process.env.RENDER_EXTERNAL_URL || 'https://ai-farmer-platform-backend-code.onrender.com';
            await fetch(`${baseUrl}/health`);
            console.log('🏓 Initial self-ping sent successfully');
        }
        catch (err) {
            console.error('❌ Initial self-ping failed:', err);
        }
    }, 30000); // 30 seconds
    // Set up recurring ping every 14 minutes
    setInterval(async () => {
        try {
            const baseUrl = process.env.RENDER_EXTERNAL_URL || 'https://ai-farmer-platform-backend-code.onrender.com';
            const response = await fetch(`${baseUrl}/health`);
            if (response.ok) {
                console.log(`🏓 Self-ping sent at ${new Date().toISOString()} - Status: ${response.status}`);
            }
            else {
                console.warn(`⚠️ Self-ping returned status: ${response.status}`);
            }
        }
        catch (err) {
            console.error('❌ Self-ping failed:', err);
        }
    }, 14 * 60 * 1000); // 14 minutes
}
exports.default = app;
