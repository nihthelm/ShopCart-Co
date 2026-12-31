// Logs to the console only. Render captures it, and its disk is wiped on every deploy.
const logger = (req, _res, next) => {
  console.log(`${new Date().toISOString()} | ${req.method} ${req.path} | ${req.headers.origin || "unknown"}`);
  next();
};

module.exports = logger;
