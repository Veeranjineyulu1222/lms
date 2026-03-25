const INVALID_URL_FRAGMENTS = ["null", "undefined", "player.cloudinary.com"];

const toSafeString = (value) => String(value || "").trim();

export const hasInvalidUrlFragments = (value) => {
  const normalized = toSafeString(value).toLowerCase();
  if (!normalized) {
    return true;
  }

  return INVALID_URL_FRAGMENTS.some((fragment) => normalized.includes(fragment));
};

export const isDirectCloudinaryMp4Url = (value) => {
  const url = toSafeString(value);
  if (!url || hasInvalidUrlFragments(url)) {
    return false;
  }

  try {
    const parsed = new URL(url);
    const isHttp = parsed.protocol === "https:" || parsed.protocol === "http:";
    const host = parsed.hostname.toLowerCase();
    return isHttp && host.includes("res.cloudinary.com") && parsed.pathname.toLowerCase().endsWith(".mp4");
  } catch {
    return false;
  }
};

export const validateVideoRecordForTranscript = (video) => {
  if (!video || video.isDeleted) {
    return { ok: false, reason: "not_found" };
  }

  const secureUrl = toSafeString(video.secureUrl);

  if (!secureUrl || !isDirectCloudinaryMp4Url(secureUrl)) {
    return { ok: false, reason: "invalid_secure_url" };
  }

  return {
    ok: true,
    secureUrl,
  };
};
