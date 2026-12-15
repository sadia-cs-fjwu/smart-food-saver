const express = require("express");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();
const rememberMeDuration = 30 * 24 * 60 * 60 * 1000;

function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

function setRememberMe(req, rememberMe) {
  req.session.cookie.maxAge = rememberMe ? rememberMeDuration : null;
}

router.post("/signup", async (req, res, next) => {
  try {
    const { name, email, password, role = "customer", rememberMe = false } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: "Name, email, and password are required." });
    }
    if (typeof password !== "string" || password.length < 8) {
      return res.status(400).json({ message: "Password must be at least 8 characters." });
    }
    if (!["customer", "seller"].includes(role)) {
      return res.status(400).json({ message: "Choose customer or seller for your account." });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(409).json({ message: "An account with this email already exists." });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      passwordHash,
      role,
    });

    setRememberMe(req, rememberMe === true);
    req.session.userId = user._id.toString();
    return req.session.save((error) => {
      if (error) return next(error);
      return res.status(201).json({ user: publicUser(user) });
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "An account with this email already exists." });
    }
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    return next(error);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const { email, password, rememberMe = false } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: "Enter your email and password." });
    }

    const user = await User.findOne({
      email: String(email).trim().toLowerCase(),
    }).select("+passwordHash");
    const passwordMatches =
      user && (await bcrypt.compare(String(password), user.passwordHash));

    if (!passwordMatches) {
      return res.status(401).json({ message: "Email or password is incorrect." });
    }
    if (user.isActive === false) {
      return res.status(403).json({ message: "This account has been disabled. Contact an administrator." });
    }

    setRememberMe(req, rememberMe === true);
    req.session.userId = user._id.toString();
    return req.session.save((error) => {
      if (error) return next(error);
      return res.json({ user: publicUser(user) });
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

router.post("/logout", (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie("smartfoodsaver.sid", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
    return res.json({ message: "You have been logged out." });
  });
});

module.exports = router;
