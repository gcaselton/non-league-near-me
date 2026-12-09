export class ExternalApiError extends Error {
  constructor(
    public readonly service:
      | "GOAL"
      | "Postcodes.io"
      | "Non-League Grounds"
      | "Trident League websites",
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = "ExternalApiError";
  }
}

export class UserInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserInputError";
  }
}
