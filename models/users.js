const mongoose = require("mongoose");

const cartItemSchema = new mongoose.Schema({
  id: String,
  name: String,
  price: Number,
  quantity: Number,
  seller: String,
});

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: { type: String, enum: ["user", "admin", "superadmin"], required: true },
  approved: { type: Boolean, default: false },
  cart: [cartItemSchema], 
});

module.exports = mongoose.model("User", userSchema);
