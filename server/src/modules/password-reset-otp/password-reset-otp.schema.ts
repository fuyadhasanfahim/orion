import { z } from "zod";

export const passwordResetOtpStatusQuerySchema = z.object({
    email: z.email(),
});
