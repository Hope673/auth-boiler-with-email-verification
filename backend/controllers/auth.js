const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const {
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendResetSuccessEmail,
} = require("../message/email");

const isProd = process.env.NODE_ENV === "production";

const cookieOptions = {
  httpOnly: true,
  sameSite: isProd ? "None" : "Lax",
  secure: isProd,
  maxAge: 24 * 60 * 60 * 1000,
  path: "/",
};
const sanitizeUser = (user) => ({
  _id: user._id,
  email: user.email,
  name: user.name,
  isVerified: user.isVerified,
  lastLogin: user.lastLogin,
  createdAt: user.createdAt,
});
const clearCookieOptions = {
  httpOnly: true,
  sameSite: isProd ? "None" : "Lax",
  secure: isProd,
  path: "/",
};

const signUp = async (req, res) => {
  const { email, password, name } = req.body;

  try {
    if (!email || !password || !name) {
      return res.status(400).json({ message: "All fields are required" });
    }

    const duplicate = await User.findOne({ email });
    if (duplicate) {
      return res.status(409).json({ message: "User already exists" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const verificationToken = Math.floor(
      100000 + Math.random() * 900000,
    ).toString();

    const user = new User({
      email,
      password: hashedPassword,
      name,
      verificationToken,
      verificationTokenExpiresAt: Date.now() + 24 * 60 * 60 * 1000,
    });

    const accessToken = jwt.sign(
      { userId: user._id },
      process.env.ACCESS_TOKEN_SECRET,
      { expiresIn: "30m" },
    );

    const refreshToken = jwt.sign(
      { userId: user._id },
      process.env.REFRESH_TOKEN_SECRET,
      { expiresIn: "1d" },
    );

    user.refreshToken = refreshToken;
    await user.save();

    res.cookie("jwt", refreshToken, cookieOptions);
    await sendVerificationEmail(user.email, verificationToken);
    // Helper so you don't repeat yourself

    return res.status(201).json({
      accessToken,
      user: sanitizeUser(user),
    });
  } catch (err) {
    console.error("SignUp Error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
};

const login = async (req, res) => {
  const { email, password } = req.body;
  try {
    if (!email || !password) {
      return res
        .status(400)
        .json({ message: "Email and password are required." });
    }

    // 1. Fixed: search by `email`, not `username`
    const foundUser = await User.findOne({ email }).exec();
    if (!foundUser) {
      return res.status(401).json({ message: "Invalid credentials." });
    }

    const match = await bcrypt.compare(password, foundUser.password);
    if (!match) {
      return res.status(401).json({ message: "Invalid credentials." });
    }

    const accessToken = jwt.sign(
      { userId: foundUser._id },
      process.env.ACCESS_TOKEN_SECRET,
      { expiresIn: "30m" },
    );

    const refreshToken = jwt.sign(
      { userId: foundUser._id },
      process.env.REFRESH_TOKEN_SECRET,
      { expiresIn: "1d" },
    );

    foundUser.refreshToken = refreshToken;
    foundUser.lastLogin = new Date();
    await foundUser.save();

    res.cookie("jwt", refreshToken, cookieOptions);

    return res.status(200).json({
      accessToken,
      user: sanitizeUser(foundUser),
    });
  } catch (err) {
    console.error("Login Error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
};

const logout = async (req, res) => {
  try {
    const cookies = req.cookies;
    if (!cookies?.jwt) return res.sendStatus(204);

    const refreshToken = cookies.jwt;
    const foundUser = await User.findOne({ refreshToken }).exec();

    if (!foundUser) {
      res.clearCookie("jwt", clearCookieOptions);
      return res.sendStatus(204);
    }

    foundUser.refreshToken = "";
    await foundUser.save();

    res.clearCookie("jwt", clearCookieOptions);
    return res.sendStatus(204);
  } catch (err) {
    console.error("Logout Error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
};

const verifyEmail = async (req, res) => {
  const { code } = req.body;
  try {
    if (!code) {
      return res.status(400).json({ message: "Please provide the code" });
    }

    const user = await User.findOne({
      verificationToken: code,
      verificationTokenExpiresAt: { $gt: Date.now() },
    });

    if (!user) {
      return res
        .status(400)
        .json({ message: "Invalid or expired verification token" });
    }

    user.isVerified = true;
    user.verificationToken = undefined;
    user.verificationTokenExpiresAt = undefined;
    await user.save();

    return res.status(200).json({
      message: "Email verification successful",
      user: sanitizeUser(user),
    });
  } catch (err) {
    console.error("VerifyEmail Error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
};

const forgotPassword = async (req, res) => {
  const { email } = req.body;
  try {
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: "User not found" });
    }

    const resetToken = crypto.randomBytes(20).toString("hex");
    const resetTokenExpiresAt = Date.now() + 1 * 60 * 60 * 1000;

    user.resetPasswordToken = resetToken;
    user.resetPasswordExpiresAt = resetTokenExpiresAt;
    await user.save();
    const client = process.env.CLIENT_URL;
    await sendPasswordResetEmail(
      user.email,
      `${client}/reset-password/${resetToken}`,
    );
    res.status(200).json({ message: "Password reset link sent succesfully" });
  } catch (err) {
    console.log(err.message);
  }
};

const resetPassword = async (req, res) => {
  try {
    const { token } = req.params;
    const { password } = req.body;

    const user = await User.findOne({
      resetPasswordToken: token,
      resetPasswordExpiresAt: { $gt: Date.now() },
    });
    if (!user) {
      return res
        .status(400)
        .json({ message: "Invalid or expired reset token" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    user.password = hashedPassword;
    user.resetPasswordExpiresAt = undefined;
    user.resetPasswordToken = undefined;

    await user.save();
    await sendResetSuccessEmail(user.email);
    res.status(200).json({ message: "Password reset succesful" });
  } catch (error) {
    console.log(error.message);
  }
};

const checkAuth = async (req, res) => {
  try {
    const user = await User.findById(req.userId).select(
      "-password -refreshToken",
    );
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    return res.status(200).json({ user });
  } catch (err) {
    console.error("CheckAuth Error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
};

const handleRefreshToken = async (req, res) => {
  try {
    const cookies = req.cookies;
    if (!cookies?.jwt) {
      return res
        .status(401)
        .json({ message: "Unauthorized - No refresh token" });
    }

    const refreshToken = cookies.jwt;

    // 1. Find the user who owns this refresh token
    const foundUser = await User.findOne({ refreshToken }).exec();
    if (!foundUser) {
      return res.status(403).json({ message: "Forbidden" });
    }

    // 2. Verify the refresh token
    jwt.verify(
      refreshToken,
      process.env.REFRESH_TOKEN_SECRET,
      (err, decoded) => {
        if (err || foundUser._id.toString() !== decoded.userId) {
          return res.status(403).json({ message: "Forbidden" });
        }

        // 3. Issue a new access token
        const accessToken = jwt.sign(
          { userId: foundUser._id },
          process.env.ACCESS_TOKEN_SECRET,
          { expiresIn: "30m" },
        );

        return res.status(200).json({
          accessToken,
          user: sanitizeUser(foundUser),
        });
      },
    );
  } catch (err) {
    console.error("RefreshToken Error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
};
module.exports = {
  signUp,
  login,
  logout,
  verifyEmail,
  forgotPassword,
  resetPassword,
  checkAuth,
  handleRefreshToken,
};
