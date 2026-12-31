const mongoose = require("mongoose");

const answerFields = Object.fromEntries(
  Array.from({ length: 15 }, (_, i) => [`answer${i + 1}`, String])
);

const answersSchema = new mongoose.Schema(
  {
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customers",
      required: true,
      index: true,
    },
    ...answerFields,
  },
  { timestamps: true } // adds createdAt and updatedAt
);

const Answers = mongoose.model("Answers", answersSchema);

module.exports = Answers;
