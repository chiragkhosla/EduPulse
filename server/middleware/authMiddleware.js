import jwt from "jsonwebtoken";
import { getEnv } from "../config/env.js";
import { AppError } from "./errorHandler.js";
function getRequiredJwtSecret() {
  const { jwtSecret } = getEnv();
  if (!jwtSecret) {
    throw new AppError(
      500,
      "JWT_SECRET_MISSING",
      "JWT_SECRET is not configured in environment variables."
    );
  }
  return jwtSecret;
}
function signAuthToken(user) {
  const secret = getRequiredJwtSecret();
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      name: user.name
    },
    secret,
    { expiresIn: "24h" }
  );
}
function requireAuth(req, _res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new AppError(
        401,
        "UNAUTHORIZED",
        "Authorization Bearer token is required."
      );
    }
    const token = authHeader.slice("Bearer ".length).trim();
    if (!token) {
      throw new AppError(401, "UNAUTHORIZED", "Authentication token is empty.");
    }
    const secret = getRequiredJwtSecret();
    const decoded = jwt.verify(token, secret);
    if (!decoded?.sub || !decoded?.role) {
      throw new AppError(401, "UNAUTHORIZED", "Invalid token payload.");
    }
    req.user = {
      id: decoded.sub,
      email: decoded.email,
      role: decoded.role,
      name: decoded.name
    };
    next();
  } catch (err) {
    next(err);
  }
}
function requireRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      next(new AppError(401, "UNAUTHORIZED", "Authentication is required."));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          "FORBIDDEN",
          `Access denied. Required role: ${allowedRoles.join(" or ")}.`
        )
      );
      return;
    }
    next();
  };
}
export {
  getRequiredJwtSecret,
  requireAuth,
  requireRoles,
  signAuthToken
};
