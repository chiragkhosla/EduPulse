import rateLimit from "express-rate-limit";
const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1e3,
  limit: 200,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      error: {
        code: "RATE_LIMIT_EXCEEDED",
        message: "Too many API requests from this IP. Please try again later."
      }
    });
  }
});
const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1e3,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      error: {
        code: "LOGIN_RATE_LIMIT_EXCEEDED",
        message: "Too many login attempts. Please wait 15 minutes before trying again."
      }
    });
  }
});
export {
  apiRateLimiter,
  loginRateLimiter
};
