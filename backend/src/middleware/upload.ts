import type { RequestHandler } from "express";
import multer from "multer";
import { cloudinary } from "../config/cloudinary.js";
import { AppError } from "../utils/apiError.js";

const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

// Files stay in memory and go straight to Cloudinary; nothing is written to disk.
const receive = multer({
  storage: multer.memoryStorage(),
  limits: { files: 5, fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, done) =>
    TYPES.has(file.mimetype) ? done(null, true) : done(new AppError(400, "Images must be JPG, PNG or WebP")),
}).array("images", 5);

const send = (buffer: Buffer) =>
  new Promise<string>((resolve, reject) => {
    cloudinary.uploader
      .upload_stream(
        {
          folder: "shopcart-products",
          allowed_formats: ["jpg", "jpeg", "png", "webp"],
          transformation: [{ width: 1200, crop: "limit", quality: "auto" }],
        },
        (error, result) => (result ? resolve(result.secure_url) : reject(error ?? new Error("Upload failed"))),
      )
      .end(buffer);
  });

const forward: RequestHandler = async (req, res, next) => {
  const files = Array.isArray(req.files) ? req.files : [];
  res.locals.imageUrls = await Promise.all(files.map((file) => send(file.buffer)));
  next();
};

/** Uploads up to 5 images and leaves their URLs in `res.locals.imageUrls`. */
export const uploadImages: RequestHandler[] = [receive, forward];
