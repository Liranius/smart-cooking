import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { Request, Response } from "express";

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

    if (exception instanceof HttpException) {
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
    } else if (exception instanceof Error) {
      status = HttpStatus.INTERNAL_SERVER_ERROR;
      body = {
        code: "INTERNAL_ERROR",
        message: exception.message,
      };
      this.logger.error(
        `Unhandled error: ${exception.message}`,
        exception.stack,
      );
    } else {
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
