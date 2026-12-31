/** An error the client is told about. `code` lets it pick its own text. */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code: string
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class NotValid extends AppError {
  constructor(message: string, code: string) {
    super(400, message, code);
  }
}

export class Unauthorized extends AppError {
  constructor(message: string, code: string) {
    super(401, message, code);
  }
}

export class Forbidden extends AppError {
  constructor(message: string, code: string) {
    super(403, message, code);
  }
}

export class DataNotFound extends AppError {
  constructor(message: string, code: string) {
    super(404, message, code);
  }
}

export class ExistData extends AppError {
  constructor(message: string, code: string) {
    super(409, message, code);
  }
}
