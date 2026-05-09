import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { HealthModule } from "./modules/health/health.module";
import { AuthModule } from "./modules/auth/auth.module";
import { RecipeModule } from "./modules/recipe/recipe.module";
import { envSchema } from "./config/env.schema";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: envSchema,
      validationOptions: { allowUnknown: true, abortEarly: false },
      envFilePath: [".env.local", ".env"],
    }),
    HealthModule,
    AuthModule,
    RecipeModule,
  ],
})
export class AppModule {}
