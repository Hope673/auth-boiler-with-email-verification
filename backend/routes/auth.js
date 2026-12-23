const express = require("express");
const router = express.Router();
const {
  signUp,
  login,
  logout,
  verifyEmail,
  forgotPassword,
  resetPassword,
  checkAuth,
  handleRefreshToken,
} = require("../controllers/auth");
const verifyJWT = require("../middleware/verifyJWT");

router.get("/check-auth", verifyJWT, checkAuth);
router.post("/register", signUp);
router.post("/auth", login);
router.post("/logout", logout);
router.post("/verify-email", verifyEmail);
router.get("/refresh", handleRefreshToken);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password/:token", resetPassword);

module.exports = router;
