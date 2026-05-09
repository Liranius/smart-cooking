import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { Request, Response } from "express";
import { LlmValidationError } from "@smart-cooking/recipe-schema";
import { APIError as OpenAIError } from "openai";
import { APIError as AnthropicError } from "@anthropic-ai/sdk";

interface ErrorBody {
  code: string;
  message: string;
  details?: unknown;
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status: number;
    let body: ErrorBody;

    // §9.6: LlmValidationError → 422
    if (exception instanceof LlmValidationError) {
      status = HttpStatus.UNPROCESSABLE_ENTITY;
      body = {
        code: "LLM_VALIDATION_FAILED",
        message: exception.message,
        details: exception.zodErrors,
      };
    }
    // §9.6: AbortError (timeout) → 504
    else if (isAbortError(exception)) {
      status = HttpStatus.GATEWAY_TIMEOUT;
      body = {
        code: "LLM_TIMEOUT",
        message: "LLM request timed out after 90 seconds",
      };
    }
    // §9.6: Provider API errors
    else if (exception instanceof OpenAIError || exception instanceof AnthropicError) {
      const statusCode = exception.status;
      if (statusCode === 429) {
        status = 429;
        body = { code: "LLM_RATE_LIMITED", message: exception.message };
      } else {
        status = HttpStatus.BAD_GATEWAY;
        body = { code: "LLM_PROVIDER_ERROR", message: exception.message };
      }
    }
    // NestJS HttpException
    else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();

      if (typeof res === "object" && res !== null) {
        const r = res as Record<string, unknown>;
        body = {
          code: (r.code as string) ?? this.statusToCode(status),
          message: (r.message as string) ?? exception.message,
          details: r.details ?? r.message,
        };
      } else {
        body = {
          code: this.statusToCode(status),
          message: typeof res === "string" ? res : exception.message,
        };
      }
    }
    // Generic Error → 500
    else if (exception instanceof Error) {
      status = HttpStatus.INTERNAL_SERVER_ERROR;
      body = {
        code: "INTERNAL_ERROR",
        message: exception.message,
      };
      this.logger.error(
        `Unhandled error: ${exception.message}`,
        exception.stack,
      );
    }
    // Unknown → 500
    else {
      status = HttpStatus.INTERNAL_SERVER_ERROR;
      body = {
        code: "INTERNAL_ERROR",
        message: "An unexpected error occurred",
      };
    }

    this.logger.warn(
      `${request.method} ${request.url} → ${status} ${body.code}`,
    );

    response.status(status).json(body);
  }

  private statusToCode(status: number): string {
    switch (status) {
      case 400:
        return "VALIDATION_ERROR";
      case 401:
        return "AUTH_TOKEN_INVALID";
      case 404:
        return "NOT_FOUND";
      case 429:
        return "LLM_RATE_LIMITED";
      case 502:
        return "LLM_PROVIDER_ERROR";
      case 504:
        return "LLM_TIMEOUT";
      default:
        return "INTERNAL_ERROR";
    }
  }
}

function isAbortError(err: unknown): boolean {
  if (err instanceof DOMException && err.name === "AbortError") return true;
  if (err instanceof Error && err.name === "AbortError") return true;
  if (
    err instanceof Error &&
    "code" in err &&
    (err as NodeJS.ErrnoException).code === "ABORT_ERR"
  )
    return true;
  return false;
}
