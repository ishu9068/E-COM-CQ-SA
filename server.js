const express = require("express");
const fs = require("fs");
const path = require("path");
const cors = require("cors");
const nodemailer = require("nodemailer");
require("dotenv").config();
const app = express();
const mongoose = require("mongoose");
const multer = require('multer');

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "pages")));
app.use(express.static('public'));
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(path.join(__dirname, 'public', 'uploads')));

const User = require("./models/users");
const Product = require("./models/products");       
const Order = require("./models/orders");


// const USERS_FILE = path.join(__dirname, "data", "users.json");
// const PRODUCTS_FILE = path.join(__dirname, "data", "products.json");
// const ORDERS_FILE = path.join(__dirname, "data", "orders.json");
  
// MongoDB Connection
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB connected"))
  .catch((err) => console.error("MongoDB connection failed:", err));
   
const otpStore = {};
 
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'public/uploads/');
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ storage: storage });
const uploadPath = path.join(__dirname, 'public', 'uploads');

if (!fs.existsSync(uploadPath)) {
  fs.mkdirSync(uploadPath, { recursive: true });
}


app.post("/send-otp", async (req, res) => {
  const { name, email, password, role } = req.body;

  if (!name || !email || !password || !role) {
    return res.status(400).json({ message: "All fields are required" });
  }

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    return res.status(409).json({ message: "User already exists" });
  }

  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  otpStore[email] = { otp, name, password, role };

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });

  const mailOptions = {
    from: process.env.EMAIL_USER,
    to: email,
    subject: "Signup OTP - Online Mobile World",
    text: `Your OTP is: ${otp}`,
  };

  try {
    await transporter.sendMail(mailOptions);
    console.log(`OTP sent to ${email}: ${otp}`);
    res.json({ message: "OTP sent to your email." });
  } catch (err) {
    console.error(" Failed to send OTP:", err);
    res.status(500).json({ message: "Failed to send OTP" });
  }
});

app.post("/verify-otp", async (req, res) => {
  const { email, otp } = req.body;
  const record = otpStore[email];
  if (!record) return res.status(400).json({ message: "No OTP found" });
  if (record.otp !== otp) return res.status(400).json({ message: "Invalid OTP" });

  // Check if user already exists
  const existing = await User.findOne({ email });
  if (existing) return res.status(409).json({ message: "User already exists" });

  const newUser = new User({
    name: record.name,
    email,
    password: record.password,
    role: record.role,
    approved: record.role === "admin" ? false : true,
    cart: record.role === "user" ? [] : undefined
  });

  await newUser.save();
  delete otpStore[email];

  res.json({ message: "Signup successful!" });
});

app.post("/login", async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email, password });
  if (!user) return res.status(401).json({ error: "Invalid credentials" });
  if (user.role === "admin" && user.approved === false) {
    return res.status(403).json({ error: "Approval is pending" });
  }
  res.json({ name: user.name, email: user.email, role: user.role });
});


app.post("/approve-admin", async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email, role: "admin" });
  if (!user) return res.status(404).json({ error: "Admin not found" });

  user.approved = true;
  await user.save();
  res.json({ message: "Admin approved" });
});


app.post("/delete-user", async (req, res) => {
  const { email } = req.body;
  await User.deleteOne({ email });
  res.json({ message: "User deleted" });
});


app.get("/users", async (req, res) => {
  const users = await User.find();
  res.json(users);
});
  


app.get("/products", async (req, res) => {
  const products = await Product.find();
  res.json(products);
});

app.post("/products", upload.single("image"), async (req, res) => {
  const { name, price, quantity, description, sellerEmail } = req.body;
  const image = req.file?.filename;

  if (!name || !price || !quantity || !description || !image) {
    return res.status(400).json({ error: "All fields required" });
  }

  const newProduct = new Product({
    name,
    price,
    quantity,
    description,
    sellerEmail,
    image,
  });

  await newProduct.save();
  res.status(200).json({ success: true });
});
  


app.put("/products/:id", async (req, res) => {
  const { id } = req.params;
  const updated = req.body;

  const product = await Product.findOneAndUpdate({ id }, updated, { new: true });
  if (!product) return res.status(404).json({ error: "Product not found" });

  res.json({ message: "Product updated" });
});

app.delete("/products/:id", async (req, res) => {
  const { id } = req.params;
  await Product.deleteOne({ id });
  res.json({ message: "Product deleted" });
});


app.post("/cart", async (req, res) => {
  const { username, cartItem } = req.body;

  if (!username || !cartItem) {
    return res.status(400).json({ error: "Missing data" });
  }

  const user = await User.findOne({ email: username });
  if (!user) return res.status(404).json({ error: "User not found" });

  const index = user.cart.findIndex((item) => item.id === cartItem.id);
  if (index !== -1) {
    if (cartItem.quantity > 0) {
      user.cart[index].quantity = cartItem.quantity;
    } else {
      user.cart.splice(index, 1);
    }
  } else {
    if (cartItem.quantity > 0) {
      user.cart.push(cartItem);
    }
  }

  await user.save();
  res.json({ message: "Cart updated" });
});

app.delete("/cart", async (req, res) => {
  const { username, productId } = req.body;
  if (!username || !productId)
    return res.status(400).json({ error: "Missing data" });

  const user = await User.findOne({ email: username });
  if (!user) return res.status(404).json({ error: "User not found" });

  user.cart = user.cart.filter((item) => item.id !== productId);
  await user.save();

  res.json({ message: "Item removed from cart" });
});

app.get("/get-cart", async (req, res) => {
  const { email } = req.query;
  if (!email) return res.status(400).json({ error: "Missing email" });

  const user = await User.findOne({ email });
  if (!user) return res.status(404).json({ error: "User not found" });

  res.json({ cart: user.cart || [] });
});

app.post("/place-order", async (req, res) => {
  const { buyer, items } = req.body;
  const newOrders = items.map((item) => ({
    id: "ORD" + Math.floor(1000 + Math.random() * 9000),
    productId: item.id,
    productName: item.name,
    buyer,
    seller: item.seller,
    quantity: item.quantity,
    status: "Pending"
  }));

  await Order.insertMany(newOrders);
  res.json({ message: "Order placed" });
});

app.get("/orders", async (req, res) => {
  const email = req.query.email;
  const role = req.query.role;
  const orders = await Order.find();
  // const orders = fs.existsSync(ORDERS_FILE)
  //   ? JSON.parse(fs.readFileSync(ORDERS_FILE, "utf8"))
  //   : [];
  if (role === "superadmin") return res.json(orders);
  if (role === "admin")
    return res.json(orders.filter((o) => o.seller === email));
  if (role === "user") return res.json(orders.filter((o) => o.buyer === email));
  return res.status(400).json({ error: "Invalid role" });
});

app.post("/update-order", async (req, res) => {
  const { orderId, status } = req.body;
  const order = await Order.findOne({ id: orderId });
  if (!order) return res.status(404).json({ error: "Order not found" });
  order.status = status;
  await order.save();
  res.json({ message: "Order status updated" });
});

app.post("/update-cart", async (req, res) => {
  const { username, productId, quantity } = req.body;

  if (!username || !productId || quantity == null) {
    return res.status(400).json({ error: "Missing data" });
  }

  const user = await User.findOne({ email: username });
  if (!user) return res.status(404).json({ error: "User not found" });

  const index = user.cart.findIndex((item) => item.id === productId);
  if (index !== -1) {
    if (quantity > 0) {
      user.cart[index].quantity = quantity;
    } else {
      user.cart.splice(index, 1); // Remove if 0
    }
    await user.save();
    return res.json({ message: "Cart quantity updated" });
  }

  return res.status(400).json({ error: "Item not found in cart" });
});


const PORT = 4000;
app.listen(PORT, () => {
  console.log(` Server running at http://localhost:${PORT}`);
});
