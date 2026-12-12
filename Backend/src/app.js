const express = require("express");
const cookieParser = require("cookie-parser");
const cors = require("cors");
const multer = require("multer");
const connectToDB = require("./config/database");

const app = express();

const allowedOrigins = (process.env.CORS_ORIGIN || "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

app.use(express.json());
app.use(cookieParser());
app.use(cors({
    origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        const normalized = origin.replace(/\/+$/, "");
        if (allowedOrigins.includes(normalized)) {
            return callback(null, true);
        }
        console.warn(`[CORS] Rejected origin "${origin}". Allowed: ${allowedOrigins.join(", ")}`);
        return callback(null, false);
    },
    credentials: true
}));

app.get("/", (req, res) => {
    res.status(200).json({ status: "ok", service: "ResumeAI Backend" });
});

app.get("/api/health", async (req, res) => {
    try {
        await connectToDB();
        return res.status(200).json({ status: "ok", db: "connected" });
    } catch (err) {
        return res.status(500).json({ status: "error", db: "disconnected", message: err?.message || "DB error" });
    }
});

async function ensureDbConnection(req, res, next) {
    if (req.method === "OPTIONS") {
        return next();
    }
    try {
        await connectToDB();
        return next();
    } catch (err) {
        console.error("Database connection failed:", err);
        return res.status(500).json({
            message: err?.message || "Database connection failed"
        });
    }
}

/* require all the routes here */
const authRouter = require("./routes/auth.routes");
const interviewRouter = require("./routes/interview.routes");

/* using all the routes here */
app.use("/api/auth", ensureDbConnection, authRouter);
app.use("/api/interview", ensureDbConnection, interviewRouter);

/* centralized error handler so multer/validation/async errors return JSON */
app.use((err, req, res, next) => {
    if (res.headersSent) {
        return next(err);
    }

    if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
            return res.status(400).json({ message: "Uploaded file exceeds the 5MB size limit" });
        }
        return res.status(400).json({ message: err.message || "File upload error" });
    }

    if (err?.statusCode) {
        return res.status(err.statusCode).json({ message: err.message });
    }

    console.error("Unhandled server error:", err);
    return res.status(500).json({ message: err?.message || "Internal server error" });
});

module.exports = app;