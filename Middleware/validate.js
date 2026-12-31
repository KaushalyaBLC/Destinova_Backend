const HttpError = require("../Util/httpError");

// Validates req[source] against a zod schema and stores the parsed,
// cleaned value on req.validated[source].
const validate = (schema, source = "body") => (req, res, next) => {
  const result = schema.safeParse(req[source] ?? {});
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
    return next(new HttpError(400, "VALIDATION_ERROR", "Invalid request data", details));
  }
  req.validated = { ...req.validated, [source]: result.data };
  next();
};

module.exports = validate;
