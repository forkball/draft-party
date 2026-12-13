/**
 * The part of the Fastify (pino) logger services use. Each takes only the
 * levels it logs at, with `Pick`, so a test can pass a smaller fake.
 */
export interface Logger {
  info(details: object, message: string): void;
  warn(details: object, message: string): void;
  error(details: object, message: string): void;
}
