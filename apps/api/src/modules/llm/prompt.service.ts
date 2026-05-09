import { Injectable } from "@nestjs/common";
import * as fs from "fs";
import * as path from "path";
import * as Mustache from "mustache";

@Injectable()
export class PromptService {
  private readonly parseSystem: string;
  private readonly parseUser: string;
  private readonly refineSystem: string;
  private readonly refineUser: string;

  constructor() {
    // Resolve prompts relative to this source file
    // In dev (ts-node): __dirname = src/modules/llm
    // In prod (compiled): __dirname = dist/modules/llm
    const promptsDir = path.join(__dirname, "prompts");

    this.parseSystem = fs.readFileSync(
      path.join(promptsDir, "parse.system.md"),
      "utf-8",
    );
    this.parseUser = fs.readFileSync(
      path.join(promptsDir, "parse.user.md"),
      "utf-8",
    );
    this.refineSystem = fs.readFileSync(
      path.join(promptsDir, "refine.system.md"),
      "utf-8",
    );
    this.refineUser = fs.readFileSync(
      path.join(promptsDir, "refine.user.md"),
      "utf-8",
    );
  }

  renderParseUser(view: Record<string, unknown>): string {
    return Mustache.render(this.parseUser, view);
  }

  renderParseSystem(): string {
    return this.parseSystem;
  }

  renderRefineUser(view: Record<string, unknown>): string {
    return Mustache.render(this.refineUser, view);
  }

  renderRefineSystem(): string {
    return this.refineSystem;
  }

  /**
   * Append Zod validation errors to the user prompt for retry (§9.5).
   */
  appendRetryErrors(userPrompt: string, zodErrorList: string): string {
    return (
      userPrompt +
      "\n\n# 上一次响应校验失败\n" +
      "你的上一次输出未能通过 Schema 校验，错误如下：\n\n" +
      zodErrorList +
      "\n\n请修正后重新输出完整菜谱（严格 JSON，无代码块）。"
    );
  }

  formatZodErrors(issues: Array<{ path: string; message: string }>): string {
    return issues
      .map((issue) => `- path[${issue.path}]: ${issue.message}`)
      .join("\n");
  }
}
