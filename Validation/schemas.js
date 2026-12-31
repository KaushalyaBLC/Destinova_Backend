const { z } = require("zod");

const EDUCATION_LEVELS = ["preol", "ol", "preal", "al", "degree"];

// Form fields may arrive empty; ratings may arrive as numbers.
const shortText = (max) => z.string().trim().max(max);
const answerValue = z
  .union([z.string(), z.number()])
  .transform(String)
  .pipe(z.string().trim().max(2000));

const subjectGrades = z.record(
  z.string().max(50),
  z.object({
    subject: shortText(100).default(""),
    grade: shortText(10).default(""),
  })
);

const answersShape = Object.fromEntries(
  Array.from({ length: 15 }, (_, i) => [`answer${i + 1}`, answerValue.optional()])
);

const novaRequestSchema = z.object({
  personalData: z.object({
    name: shortText(100).optional(),
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
    telNo: z
      .string()
      .trim()
      .regex(/^\+?[\d\s-]{7,20}$/, "Invalid phone number"),
    // The frontend sends "bday"; "bDay" is accepted too
    bday: z.string().trim().max(30).optional(),
    bDay: z.string().trim().max(30).optional(),
    education: z.enum(EDUCATION_LEVELS),
  }),
  educationDetails: z
    .object({
      ol: subjectGrades.optional(),
      al: subjectGrades.optional(),
      preal: shortText(1000).optional(),
      degree: shortText(1000).optional(),
    })
    .default({}),
  answers: z.object(answersShape),
});

const nameParam = (field) =>
  z.object({ [field]: z.string().trim().min(1).max(100) });

module.exports = {
  EDUCATION_LEVELS,
  novaRequestSchema,
  industryParamsSchema: nameParam("industry_name"),
  clusterParamsSchema: nameParam("cluster_name"),
  careerParamsSchema: nameParam("career"),
};
