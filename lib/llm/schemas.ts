import { z } from "zod";

/** One deduped claim the model lifted from the raw opinion pool. */
export const clusterSchema = z.object({
  claims: z
    .array(
      z.object({
        canonicalText: z
          .string()
          .describe("The claim as a short neutral statement, e.g. 'Runs hot under load'"),
        field: z
          .string()
          .describe("The field key this claim speaks to, or 'other' if none fit"),
        polarity: z.enum(["pro", "con"]),
        supporting: z
          .array(z.number().int())
          .describe("Indices of the opinion units that express this claim"),
      }),
    )
    .describe("Distinct claims, each backed by one or more opinion units"),
});
export type ClusterOutput = z.infer<typeof clusterSchema>;

/** The synthesized rubric layer — clearly separate from the counted scores. */
export const synthSchema = z.object({
  narrative: z
    .string()
    .describe("2-4 sentences explaining the overall sentiment and what drives it"),
  rubric: z.array(
    z.object({
      field: z.string(),
      score: z.number().min(0).max(10),
      rationale: z.string().describe("One sentence justifying the score"),
    }),
  ),
});
export type SynthOutput = z.infer<typeof synthSchema>;
