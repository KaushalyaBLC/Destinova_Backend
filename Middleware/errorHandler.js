const HttpError = require("../Util/httpError");

const notFound = (req, res, next) => {
  next(new HttpError(404, "NOT_FOUND", "Route not found"));
};

// Central error handler: every error ends up here and is returned as
// { error: { code, message, details? } } with a matching status code.
const errorHandler = (err, req, res, next) => {
  // Errors raised by body-parser (e.g. malformed JSON, body too large)
  if (err.type === "entity.parse.failed") {
    err = new HttpError(400, "INVALID_JSON", "Request body is not valid JSON");
  } else if (err.type === "entity.too.large") {
    err = new HttpError(413, "PAYLOAD_TOO_LARGE", "Request body is too large");
  }

  const status = err instanceof HttpError ? err.status : 500;
  if (status >= 500) {
    // Unexpected errors get a full stack trace; known ones (HttpError) one line
    const detail = err instanceof HttpError ? `${err.code}: ${err.message}` : err;
    console.error(`${req.method} ${req.originalUrl} failed:`, detail);
  }

  const body = {
    code: err instanceof HttpError ? err.code : "INTERNAL_ERROR",
    message: status >= 500 && !(err instanceof HttpError) ? "Internal server error" : err.message,
  };
  if (err.details) body.details = err.details;

  res.status(status).json({ error: body });
};

module.exports = { notFound, errorHandler };
