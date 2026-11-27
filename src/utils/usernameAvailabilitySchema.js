const { z } = require("zod");

const usernameAvailabilitySchema = z.object({
  username: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_.]{3,20}$/)
    .transform((username) => username.toLowerCase()),
}).strict();

module.exports = usernameAvailabilitySchema;
