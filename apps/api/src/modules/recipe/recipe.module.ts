import { Module } from "@nestjs/common";
import { LlmModule } from "../llm/llm.module";
import { RecipeController } from "./recipe.controller";

@Module({
  imports: [LlmModule],
  controllers: [RecipeController],
})
export class RecipeModule {}
