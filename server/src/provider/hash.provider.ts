import bcrypt from 'bcrypt';

const SALT_ROUNDS = 10;

export interface IHashProvider {
  hashString(plainText: string): Promise<string>;
  compareHash(plainText: string, hashed: string): Promise<boolean>;
}

export class BcryptHashProvider implements IHashProvider {
  async hashString(plainText: string): Promise<string> {
    return await bcrypt.hash(plainText, SALT_ROUNDS);
  }

  async compareHash(plainText: string, hashed: string): Promise<boolean> {
    return await bcrypt.compare(plainText, hashed);
  }
}
