const BAD_REQUEST = new Set(["CastError", "ValidationError", "MulterError"]);

const statusOf = (err, res) => {
  if (err.statusCode ?? err.status) return err.statusCode ?? err.status;
  if (BAD_REQUEST.has(err.name)) return 400;
  return res.statusCode !== 200 ? res.statusCode : 500;
};

const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  const status = statusOf(err, res);
  if (status >= 500) console.error(err.stack);

  // A 500 is our fault and its message may describe internals, so keep it out of the reply
  const message =
    err.name === "CastError" ? `Invalid ${err.path}`
    : status >= 500 && process.env.NODE_ENV === "production" ? "Internal Server Error"
    : err.message || "Internal Server Error";

  res.status(status).json({ message });
};

module.exports = errorHandler;
