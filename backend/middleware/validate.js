function formatZodIssues(issues = []) {
  return issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
  }));
}

function validate({ body, params, query } = {}) {
  return (req, res, next) => {
    try {
      if (body) {
        const parsed = body.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            message: parsed.error.issues[0]?.message || 'Invalid request body',
            errors: formatZodIssues(parsed.error.issues),
          });
        }
        req.body = parsed.data;
      }

      if (params) {
        const parsed = params.safeParse(req.params);
        if (!parsed.success) {
          return res.status(400).json({
            message: parsed.error.issues[0]?.message || 'Invalid route parameters',
            errors: formatZodIssues(parsed.error.issues),
          });
        }
        req.params = parsed.data;
      }

      if (query) {
        const parsed = query.safeParse(req.query);
        if (!parsed.success) {
          return res.status(400).json({
            message: parsed.error.issues[0]?.message || 'Invalid query parameters',
            errors: formatZodIssues(parsed.error.issues),
          });
        }
        req.query = parsed.data;
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = { validate };
