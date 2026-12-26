import { z } from "zod";

const exampleTaskFields = {
  title: z.string().trim().min(1, "Enter a title").max(200, "Use 200 characters or fewer"),
  description: z.string().trim().max(2000, "Use 2,000 characters or fewer"),
  completed: z.boolean(),
};

export const createExampleTaskSchema = z
  .object({
    title: exampleTaskFields.title,
    description: exampleTaskFields.description.default(""),
    completed: exampleTaskFields.completed.default(false),
  })
  .strict();

// Built from the bare fields, not `create.partial()`: a default would overwrite omitted columns.
export const updateExampleTaskSchema = z.object(exampleTaskFields).partial().strict();

export type ICreateExampleTask = z.infer<typeof createExampleTaskSchema>;
export type IUpdateExampleTask = z.infer<typeof updateExampleTaskSchema>;
