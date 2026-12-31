const mongoose = require("mongoose");

const customerSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    telNo: { type: String, required: true, unique: true, trim: true },
    bDay: { type: Date },
    education: { type: String },
    ip: { type: String },
  },
  { timestamps: true } // adds createdAt and updatedAt
);

const Customer = mongoose.model("Customers", customerSchema);

module.exports = Customer;
