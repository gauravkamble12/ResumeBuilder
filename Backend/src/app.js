const express = require("express");
const cookieParser = require("cookie-parser");
const cors = require("cors");
const multer = require("multer");

const app = express();

const allowedOrigins = (process.env.CORS_ORIGIN || "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

app.use(express.json());
app.use(cookieParser());
app.use(cors({
    origin: allowedOrigins,
    credentials: true
}));

app.get("/", (req, res) => {
    res.status(200).json({ status: "ok", service: "ResumeAI Backend" });
});

app.get("/api/health", (req, res) => {
    res.status(200).json({ status: "ok" });
});

/* require all the routes here */
const authRouter = require("./routes/auth.routes");
const interviewRouter = require("./routes/interview.routes");

/* using all the routes here */
app.use("/api/auth", authRouter);
app.use("/api/interview", interviewRouter);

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