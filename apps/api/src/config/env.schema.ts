import * as Joi from "joi";

export const envSchema = Joi.object({
  NODE_ENV: Joi.string().valid("development", "production", "test").default("development"),
  PORT: Joi.number().port().default(3001),
  JWT_SECRET: Joi.string().min(16).required(),
  OWNER_USERNAME: Joi.string().min(1).required(),
  OWNER_PASSWORD_HASH: Joi.string().required(),
  DEEPSEEK_API_KEY: Joi.string().required(),
  COOKIE_DOMAIN: Joi.string().default("localhost"),
  COOKIE_PATH: Joi.string().default("/"),
  LOG_DIR: Joi.string().default("./logs"),
});
