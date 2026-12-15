const User = require("../models/User");

async function requireAuth(req, res, next) {
  if (!req.session.userId) {
    return res.status(401).json({ message: "Please log in to continue." });
  }

  try {
    const user = await User.findById(req.session.userId).select(
      "_id name email role isActive"
    );
    if (!user) {
      return res.status(401).json({ message: "Your session has expired. Please log in again." });
    }
    if (!user.isActive) {
      return res.status(403).json({ message: "This account has been disabled. Contact an administrator." });
    }

    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = requireAuth;
