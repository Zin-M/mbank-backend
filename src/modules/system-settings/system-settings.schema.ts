import { z } from "zod";

const decimalInputSchema = z.union([
  z.number().nonnegative(),
  z.string().trim().min(1).regex(/^\d+(\.\d+)?$/, {
    message: "Value must be a non-negative decimal",
  }),
]);

const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, {
  message: "Time must be in HH:mm or HH:mm:ss format",
});

export const updateSystemSettingsSchema = z
  .object({
    maintenanceMode: z.boolean().optional(),
    defaultDailyCountLimit: z
      .number()
      .int()
      .min(1, { message: "Default daily count limit must be at least 1" })
      .optional(),
    defaultDailyAmountLimit: decimalInputSchema.optional(),
    maxAmountPerTransaction: decimalInputSchema.optional(),
    highValueAlertThreshold: decimalInputSchema.optional(),
    workingHoursStart: timeSchema.optional(),
    workingHoursEnd: timeSchema.optional(),
    noticeAnnouncement: z.string().trim().nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });

export type UpdateSystemSettingsInput = z.infer<typeof updateSystemSettingsSchema>;
