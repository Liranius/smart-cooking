import { Controller, Get } from "@nestjs/common";
import { ApiTags, ApiOperation } from "@nestjs/swagger";

@ApiTags("Health")
@Controller("health")
export class HealthController {
  private readonly startTime = Date.now();

  @Get()
  @ApiOperation({ summary: "健康检查" })
  check() {
    return {
      status: "ok" as const,
      version: "0.1.0",
      uptimeSec: Math.floor((Date.now() - this.startTime) / 1000),
    };
  }
}
