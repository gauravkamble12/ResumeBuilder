const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const app = require("../src/app");
const connectToDB = require("../src/config/database");

module.exports = async (req, res) => {
    try {
        await connectToDB();
        return app(req, res);
    } catch (err) {
        console.error("Serverless initialization error:", err);
        return res.status(500).json({
            message: err?.message || "Database connection failed"
        });
    }
};
