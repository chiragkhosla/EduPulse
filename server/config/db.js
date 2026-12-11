import mongoose from "mongoose";
import { getEnv } from "./env.js";
const READY_STATE_LABELS = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting"
};
const TARGET_DB_NAME = "edupulse";
const MAX_RETRY_ATTEMPTS = 3;
const RETRY_DELAY_MS = 3e3;
let lastSafeError = null;
let listenersBound = false;
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function sanitizeMongoError(err) {
  if (!err || typeof err !== "object") {
    return "database connection failed";
  }
  const errObj = err;
  const name = (errObj.name || "").toLowerCase();
  const msg = (errObj.message || "").toLowerCase();
  const code = errObj.code;
  if (name.includes("mongoparseerror") || msg.includes("invalid scheme") || msg.includes("invalid connection string") || msg.includes("cannot parse") || msg.includes("unescaped") || msg.includes("expected `mongodb`")) {
    return "invalid connection string";
  }
  if (code === 18 || code === 8e3 || msg.includes("authentication failed") || msg.includes("bad auth") || msg.includes("auth failed") || msg.includes("scram")) {
    return "authentication failed";
  }
  if (msg.includes("whitelist") || msg.includes("ip address") || msg.includes("not allowed") || msg.includes("tlsv1 alert") || msg.includes("econnrefused") || msg.includes("ehostunreach") || msg.includes("enetunreach")) {
    return "network/IP not allowed";
  }
  if (msg.includes("enotfound") || msg.includes("querysrv") || msg.includes("getaddrinfo")) {
    return "network/IP not allowed";
  }
  if (msg.includes("timed out") || msg.includes("etimedout") || name.includes("mongoserverselectionerror")) {
    return "timeout";
  }
  return "database connection failed";
}
function bindConnectionListeners() {
  if (listenersBound) return;
  listenersBound = true;
  mongoose.connection.on("connected", () => {
    lastSafeError = null;
  });
  mongoose.connection.on("error", (err) => {
    lastSafeError = sanitizeMongoError(err);
    console.error(`[EduPulse DB] Connection error: ${lastSafeError}`);
  });
  mongoose.connection.on("disconnected", () => {
    if (!lastSafeError) {
      lastSafeError = "disconnected from MongoDB";
    }
  });
}
async function connectDatabase() {
  bindConnectionListeners();
  const { mongodbUri } = getEnv();
  if (!mongodbUri) {
    lastSafeError = "MONGODB_URI is not configured";
    console.warn("[EduPulse DB] MONGODB_URI is not set. Skipping MongoDB connection.");
    return;
  }
  for (let attempt = 1; attempt <= MAX_RETRY_ATTEMPTS; attempt += 1) {
    try {
      await mongoose.connect(mongodbUri, {
        dbName: TARGET_DB_NAME,
        serverSelectionTimeoutMS: 5e3
      });
      lastSafeError = null;
      console.log(`[EduPulse DB] Connected to database "${TARGET_DB_NAME}".`);
      return;
    } catch (err) {
      lastSafeError = sanitizeMongoError(err);
      console.error(
        `[EduPulse DB] Connection attempt ${attempt}/${MAX_RETRY_ATTEMPTS} failed: ${lastSafeError}`
      );
      if (attempt < MAX_RETRY_ATTEMPTS) {
        await sleep(RETRY_DELAY_MS);
      }
    }
  }
}
function getDatabaseStatus() {
  const { mongodbUri } = getEnv();
  const readyState = mongoose.connection.readyState;
  const isConnected = readyState === 1;
  return {
    configured: Boolean(mongodbUri),
    readyState,
    state: !mongodbUri ? "not_configured" : READY_STATE_LABELS[readyState] || "unknown",
    databaseName: isConnected ? mongoose.connection.name || TARGET_DB_NAME : null,
    error: isConnected ? null : lastSafeError
  };
}
export {
  connectDatabase,
  getDatabaseStatus,
  sanitizeMongoError
};
