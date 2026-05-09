import { Module } from "@nestjs/common";
import { PromptService } from "./prompt.service";
import { LlmService } from "./llm.service";
import { DeepSeekProvider } from "./providers/deepseek.provider";
import { OpenAIProvider } from "./providers/openai.provider";
import { ClaudeProvider } from "./providers/claude.provider";

@Module({
  providers: [
    PromptService,
    LlmService,
    DeepSeekProvider,
    OpenAIProvider,
    ClaudeProvider,
  ],
  exports: [LlmService],
})
export class LlmModule {}
