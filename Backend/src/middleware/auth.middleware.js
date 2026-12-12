const jwt = require("jsonwebtoken");
const tokenBlacklistModel = require("../models/blacklist.model");

async function authUser(req, res, next) {
    try {
        const token = req.cookies.token;
        if (!token) {
            return res.status(401).json({
                message: "token not provided"
            });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const isTokenBlacklisted = await tokenBlacklistModel.findOne({ token });
        if (isTokenBlacklisted) {
            return res.status(401).json({
                message: "token is invalid"
            });
        }

        req.user = decoded;
        next();
    } catch (err) {
        if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
            return res.status(401).json({
                message: "Invalid token"
            });
        }
        return res.status(500).json({
            message: "Authentication check failed"
        });
    }
}

module.exports = { authUser };