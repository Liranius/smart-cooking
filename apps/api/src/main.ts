import { NestFactory } from "@nestjs/core";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import cookieParser from "cookie-parser";
import { AppModule } from "./app.module";
import { GlobalExceptionFilter } from "./common/filters/global-exception.filter";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.use(cookieParser());

  app.setGlobalPrefix("", { exclude: ["health"] });
  app.useGlobalFilters(new GlobalExceptionFilter());

  const nodeEnv = process.env.NODE_ENV ?? "development";
  if (nodeEnv !== "production") {
    const config = new DocumentBuilder()
      .setTitle("Smart Cooking API")
      .setVersion("0.1.0")
      .addCookieAuth("sc_token")
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup("docs", app, document);
  }

  const port = parseInt(process.env.PORT ?? "3001", 10);
  await app.listen(port, "127.0.0.1");

  console.log(`Smart Cooking API running on http://127.0.0.1:${port}`);

  if (typeof process.send === "function") {
    process.send("ready");
  }
}

void bootstrap();
