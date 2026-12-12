const multer = require("multer");

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: MAX_FILE_SIZE_BYTES
    },
    fileFilter: (req, file, cb) => {
        const isPdfMime = file.mimetype === "application/pdf";
        const isPdfExtension = file.originalname?.toLowerCase().endsWith(".pdf");
        if (isPdfMime || isPdfExtension) {
            return cb(null, true);
        }
        const err = new Error("Only PDF files are supported for resume upload");
        err.statusCode = 400;
        return cb(err);
    }
});

module.exports = upload;