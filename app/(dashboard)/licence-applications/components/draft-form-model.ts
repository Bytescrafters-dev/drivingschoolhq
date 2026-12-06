import { z } from "zod";
import { dateToCalendarDate, isValidCalendarDate } from "@/lib/dates";
import {
  existingLicenceIssues,
  type ExistingLicenceForm,
} from "@/lib/licence-applications";

/** The editable parts of a draft: requested classes and the existing licence. */
export const draftFormSchema = z
  .object({
    vehicleClassCodes: z.array(z.string()).min(1, "Choose at least one class"),
    existingLicence: z.object({
      licenceNumber: z.string(),
      currentCardIssuedAt: z.string(),
      expiresAt: z.string(),
      classes: z.array(
        z.object({ vehicleClassCode: z.string(), firstObtainedAt: z.string() }),
      ),
    }),
  })
  .superRefine((values, ctx) => {
    const today = dateToCalendarDate(new Date());
    for (const issue of existingLicenceIssues(
      values.existingLicence as ExistingLicenceForm,
      today,
      isValidCalendarDate,
    )) {
      ctx.addIssue({
        code: "custom",
        path: ["existingLicence", ...issue.path],
        message: issue.message,
      });
    }
  });

export type DraftFormValues = z.infer<typeof draftFormSchema>;
