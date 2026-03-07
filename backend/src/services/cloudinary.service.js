import { v2 as cloudinary } from "cloudinary";
import multer from "multer";
import { env } from "../config/env.js";

cloudinary.config({
  cloud_name: env.cloudinaryCloudName,
  api_key: env.cloudinaryApiKey,
  api_secret: env.cloudinaryApiSecret,
});

export const upload = multer({ storage: multer.memoryStorage() });

export const uploadVideoBuffer = async (fileBuffer, fileName) => {
  if (!fileBuffer) throw new Error("No video file provided");

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        resource_type: "video",
        folder: "lms/videos",
        public_id: fileName,
      },
      (error, result) => {
        if (error) return reject(error);
        return resolve(result);
      },
    );

    stream.end(fileBuffer);
  });
};
