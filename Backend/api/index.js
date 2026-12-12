const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

let app = null;
let loadError = null;

try {
    app = require("../src/app");
} catch (err) {
    loadError = err;
    console.error("Failed to initialize Express app:", err);
}

module.exports = (req, res) => {
    if (loadError || !app) {
        return res.status(500).json({
            message: "Server initialization failed",
            error: loadError?.message || "Unknown initialization error"
        });
    }
    return app(req, res);
};
