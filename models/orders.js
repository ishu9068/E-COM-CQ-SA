const mongoose = require("mongoose");

const orderSchema = new mongoose.Schema({
  id: { type: String, required: true }, // You'll manually generate this
  productId: { type: String, required: true },
  productName: { type: String, required: true },
  buyer: { type: String, required: true }, // email
  seller: { type: String, required: true }, // email
  quantity: { type: Number, required: true },
  status: { type: String, enum: ["Pending", "Shipped", "Delivered"], default: "Pending" },
});

module.exports = mongoose.model("Order", orderSchema);
