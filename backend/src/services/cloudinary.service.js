import { v2 as cloudinary } from "cloudinary";
import multer from "multer";
import { env } from "../config/env.js";
import { isDirectCloudinaryMp4Url } from "./video-url.service.js";

cloudinary.config({
  cloud_name: env.cloudinaryCloudName,
  api_key: env.cloudinaryApiKey,
  api_secret: env.cloudinaryApiSecret,
});

export const upload = multer({ storage: multer.memoryStorage() });

export const uploadVideoBuffer = async (fileBuffer, fileName) => {
  if (!fileBuffer) throw new Error("No video file provided");

  const result = await new Promise((resolve, reject) => {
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

  console.log("[Cloudinary] upload response:", result);

  const publicId = String(result?.public_id || "").trim();
  const secureUrl = String(result?.secure_url || "").trim();

  if (!publicId || publicId.toLowerCase() === "null") {
    throw new Error("Cloudinary upload failed: public_id is null");
  }

  if (!secureUrl || !isDirectCloudinaryMp4Url(secureUrl)) {
    throw new Error("Cloudinary upload failed: secure_url is missing or invalid");
  }

  return {
    ...result,
    public_id: publicId,
    secure_url: secureUrl,
  };
};

export const buildCloudinaryVideoUrl = (publicId) => {
  if (!publicId) {
    return null;
  }

  return cloudinary.url(publicId, {
    secure: true,
    resource_type: "video",
    format: "mp4",
    transformation: [
      {
        quality: "auto",
        fetch_format: "mp4",
        video_codec: "h264",
        audio_codec: "aac",
      },
    ],
  });
};
