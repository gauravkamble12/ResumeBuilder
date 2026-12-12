const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, ".env") });
const app = require("./src/app");
const connectToDB = require("./src/config/database");
const { closePdfBrowser } = require("./src/services/ai.service");

const PORT = process.env.PORT || 3000;

async function startServer() {
    await connectToDB();
    const server = app.listen(PORT, () => {
        console.log(`Server is running on port ${PORT}`);
    });

    const shutdown = async () => {
        await closePdfBrowser();
        server.close(() => process.exit(0));
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
}

startServer().catch((err) => {
    console.error("Failed to start server:", err);
    process.exit(1);
});
