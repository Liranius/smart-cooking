import {
  Controller,
  Post,
  Get,
  HttpCode,
  HttpStatus,
  Body,
  Res,
  Req,
  UseGuards,
  UnauthorizedException,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBody, ApiResponse } from "@nestjs/swagger";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { Request, Response, CookieOptions } from "express";
import { AuthService } from "./auth.service";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";

interface LoginRequest {
  username: string;
  password: string;
}

@ApiTags("Auth")
@Controller("auth")
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  private cookieBaseOptions(): CookieOptions {
    const domain = this.config.get<string>("COOKIE_DOMAIN");
    const path = this.config.get<string>("COOKIE_PATH");
    const isProduction = this.config.get<string>("NODE_ENV") === "production";

    const opts: CookieOptions = {
      httpOnly: true,
      secure: isProduction,
      sameSite: "lax",
      path,
    };

    // RFC 6265: Domain without a dot is invalid, omit for localhost
    if (domain && domain !== "localhost") {
      opts.domain = domain;
    }

    return opts;
  }

  @Post("login")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "登录" })
  @ApiBody({
    schema: {
      type: "object",
      required: ["username", "password"],
      properties: {
        username: { type: "string", minLength: 1, maxLength: 50 },
        password: { type: "string", minLength: 1, maxLength: 200 },
      },
    },
  })
  @ApiResponse({ status: 200, description: "登录成功" })
  @ApiResponse({ status: 401, description: "用户名或密码错误" })
  async login(
    @Body() body: LoginRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const user = await this.authService.validateUser(
      body.username,
      body.password,
    );
    if (!user) {
      throw new UnauthorizedException({
        code: "AUTH_INVALID_CREDENTIALS",
        message: "用户名或密码错误",
      });
    }

    const token = this.jwtService.sign(
      { sub: user.username, username: user.username },
      { expiresIn: "7d" },
    );

    response.cookie("sc_token", token, {
      ...this.cookieBaseOptions(),
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });

    return { username: user.username };
  }

  @Post("logout")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "登出" })
  @ApiResponse({ status: 204, description: "已清除 cookie" })
  async logout(@Res({ passthrough: true }) response: Response) {
    response.clearCookie("sc_token", this.cookieBaseOptions());
  }

  @Get("me")
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: "获取当前用户" })
  @ApiResponse({ status: 200, description: "OK" })
  @ApiResponse({ status: 401, description: "未登录" })
  async me(@Req() request: Request) {
    const user = request.user as { username: string };
    return { username: user.username };
  }
}
