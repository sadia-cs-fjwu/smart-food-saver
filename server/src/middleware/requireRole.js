function requireRole(role) {
  return function checkRole(req, res, next) {
    if (!req.user || req.user.role !== role) {
      return res.status(403).json({
        message: `This action is only available to ${role}s.`,
      });
    }
    return next();
  };
}

module.exports = requireRole;
