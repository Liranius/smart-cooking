import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import * as argon2 from "argon2";

@Injectable()
export class AuthService {
  constructor(private readonly config: ConfigService) {}

  async validateUser(username: string, password: string): Promise<{ username: string } | null> {
    const ownerUsername = this.config.get<string>("OWNER_USERNAME");
    const ownerPasswordHash = this.config.get<string>("OWNER_PASSWORD_HASH");

    if (!ownerUsername || !ownerPasswordHash) {
      throw new Error("OWNER_USERNAME or OWNER_PASSWORD_HASH not configured");
    }

    if (username !== ownerUsername) {
      return null;
    }

    const valid = await argon2.verify(ownerPasswordHash, password);
    if (!valid) {
      return null;
    }

    return { username };
  }
}
