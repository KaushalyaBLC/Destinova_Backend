const Customer = require("../Models/customerModel");
const Answers = require("../Models/answersModel");

const EDUCATION_LABELS = {
  preol: "Following GCE O/L",
  ol: "Completed GCE O/L",
  preal: "Following GCE A/L",
  al: "Completed GCE A/L",
  degree: "Following/Completed a Degree",
};

// Creates or updates the customer (matched by phone number) and stores
// a new set of answers linked to them.
const saveSubmission = async (personalData, answers, ip) => {
  const bDay = personalData.bDay ?? personalData.bday;

  const customer = await Customer.findOneAndUpdate(
    { telNo: personalData.telNo },
    {
      $set: {
        name: personalData.name,
        email: personalData.email,
        bDay: bDay || undefined,
        education: EDUCATION_LABELS[personalData.education] ?? "N/A",
        ip,
      },
    },
    { upsert: true, returnDocument: "after", runValidators: true, setDefaultsOnInsert: true }
  );

  // customerId is set last so request data can never override it
  await Answers.create({ ...answers, customerId: customer._id });

  return customer._id;
};

module.exports = { saveSubmission, EDUCATION_LABELS };
