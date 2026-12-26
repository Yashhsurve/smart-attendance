import { z } from "zod";

export const scanRequestSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("scan"),
    qrToken: z.string().min(10, "Invalid QR code."),
    deviceToken: z.string().min(32, "Invalid device token.").max(256),
    deviceLabel: z.string().trim().max(120).optional(),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    accuracy: z.number().min(0).max(10000),
  }),
  z.object({
    mode: z.literal("confirm_checkout"),
    confirmToken: z.string().min(10, "Invalid confirmation token."),
    deviceToken: z.string().min(32, "Invalid device token.").max(256),
  }),
]);
