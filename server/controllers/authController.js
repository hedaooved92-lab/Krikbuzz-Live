const db = require("../config/db");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

function signup(req, res) {
  try {
    const { name, email, password } = req.body || {};
    if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 60) {
      return res.status(400).json({ message: "Name must contain 2-60 characters" });
    }
    if (typeof email !== "string" || email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ message: "Enter a valid email address" });
    }
    if (typeof password !== "string" || password.length < 8 || password.length > 128) {
      return res.status(400).json({ message: "Password must contain 8-128 characters" });
    }
    const normalizedEmail = email.trim().toLowerCase();
    const existing = db.prepare("SELECT id FROM users WHERE email=?").get(normalizedEmail);
    if (existing) return res.status(409).json({ message: "Email already registered" });
    const hashedPassword = bcrypt.hashSync(password, 12);
    const adminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
    const role = adminEmail && normalizedEmail === adminEmail ? "admin" : "fan";
    const result = db.prepare("INSERT INTO users (name,email,password,role) VALUES (?,?,?,?)").run(name.trim(), normalizedEmail, hashedPassword, role);
    return res.status(201).json({ message: "Signup successful", user: { id: result.lastInsertRowid, name: name.trim(), email: normalizedEmail, role } });
  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") return res.status(409).json({ message: "Email already registered" });
    console.error("Signup error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

function login(req, res) {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password || password.length > 128) {
      return res.status(400).json({ message: "Email and password are required" });
    }
    const user = db.prepare("SELECT * FROM users WHERE email=?").get(email.trim().toLowerCase());
    if (!user || !bcrypt.compareSync(password, user.password)) return res.status(401).json({ message: "Invalid email or password" });
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error("JWT_SECRET must contain at least 32 characters");
    const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, process.env.JWT_SECRET, { expiresIn: "24h" });
    return res.status(200).json({ message: "Login successful", token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

module.exports = { signup, login };