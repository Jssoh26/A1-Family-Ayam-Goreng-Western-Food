import { z } from "zod";

export const EnquirySchema = z.object({
  name: z.string().trim().min(1, "Please enter your name").max(100),
  email: z.email("Please enter a valid email").trim().toLowerCase().max(254),
  phone: z.string().trim().max(30).regex(/^[+\d\s()-]*$/, "Phone number can contain digits, spaces and + only").optional().or(z.literal("")),
  topic: z.enum(["general", "feedback", "catering", "allergen", "media", "other"]),
  outletId: z.uuid().optional().or(z.literal("")),
  message: z.string().trim().min(10, "Please write at least 10 characters").max(3000),
  consent: z.literal("on", { message: "Please agree to the privacy notice so we can reply" }),
});
