const ApiError = require('../utils/ApiError');

module.exports = (schema) => (req, res, next) => {
  const result = schema.safeParse({ body: req.body, params: req.params, query: req.query });
  if (!result.success) {
    if (req.method === 'POST' && req.path === '/order-requests') {
      console.log(req.body);
      console.error(result.error);
    }
    return next(new ApiError(400, 'Validation failed.', result.error.issues.map((issue) => ({
      field: issue.path[0] === 'body' ? issue.path.slice(1).join('.') || 'body' : issue.path.join('.'),
      msg: issue.message
    }))));
  }
  req.validated = result.data;
  if (result.data.body !== undefined) req.body = result.data.body;
  next();
};
