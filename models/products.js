const mongoose = require("mongoose");

const productSchema = new mongoose.Schema({
  name: String,
  description: String,
  price: Number,
  quantity: Number,
  sellerEmail: String,
  image: String
});

module.exports = mongoose.model("Product", productSchema);
