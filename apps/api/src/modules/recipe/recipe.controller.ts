import {
  Controller,
  Post,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBody, ApiResponse } from "@nestjs/swagger";
import { LlmService } from "../llm/llm.service";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import type { LlmConfig } from "@smart-cooking/shared-types";

interface RecipeRequest {
  llmConfig: LlmConfig;
  input: unknown;
}

@ApiTags("Recipes")
@Controller("recipes")
@UseGuards(JwtAuthGuard)
export class RecipeController {
  constructor(private readonly llmService: LlmService) {}

  @Post("parse")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "从菜名生成菜谱" })
  @ApiBody({
    schema: {
      type: "object",
      required: ["llmConfig", "input"],
      properties: {
        llmConfig: {
          type: "object",
          required: ["provider"],
          properties: {
            provider: { type: "string", enum: ["deepseek", "openai", "claude"] },
            model: { type: "string" },
            apiKey: { type: "string" },
            baseUrl: { type: "string" },
          },
        },
        input: { type: "object", description: "ParseRecipeInput" },
      },
    },
  })
  @ApiResponse({ status: 200, description: "OK" })
  @ApiResponse({ status: 400, description: "VALIDATION_ERROR / LLM_KEY_MISSING" })
  @ApiResponse({ status: 401, description: "未登录" })
  @ApiResponse({ status: 422, description: "LLM_VALIDATION_FAILED" })
  @ApiResponse({ status: 429, description: "LLM_RATE_LIMITED" })
  @ApiResponse({ status: 502, description: "LLM_PROVIDER_ERROR" })
  @ApiResponse({ status: 504, description: "LLM_TIMEOUT" })
  async parse(@Body() body: RecipeRequest) {
    return this.llmService.parseRecipe(body.input, body.llmConfig);
  }

  @Post("refine")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "调整食材后重生成菜谱" })
  @ApiBody({
    schema: {
      type: "object",
      required: ["llmConfig", "input"],
      properties: {
        llmConfig: {
          type: "object",
          required: ["provider"],
          properties: {
            provider: { type: "string", enum: ["deepseek", "openai", "claude"] },
            model: { type: "string" },
            apiKey: { type: "string" },
            baseUrl: { type: "string" },
          },
        },
        input: { type: "object", description: "RefineRecipeInput" },
      },
    },
  })
  @ApiResponse({ status: 200, description: "OK" })
  @ApiResponse({ status: 400, description: "VALIDATION_ERROR / LLM_KEY_MISSING" })
  @ApiResponse({ status: 401, description: "未登录" })
  @ApiResponse({ status: 422, description: "LLM_VALIDATION_FAILED" })
  @ApiResponse({ status: 429, description: "LLM_RATE_LIMITED" })
  @ApiResponse({ status: 502, description: "LLM_PROVIDER_ERROR" })
  @ApiResponse({ status: 504, description: "LLM_TIMEOUT" })
  async refine(@Body() body: RecipeRequest) {
    return this.llmService.refineRecipe(body.input, body.llmConfig);
  }
}
