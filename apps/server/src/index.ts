import { ConfigError, loadConfig, type Config } from "./config.ts";
import { buildApp } from "./http/app.ts";
import { createServices } from "./services.ts";

/** How long shutdown may take before exiting non-zero. Stays under fly.toml's kill_timeout. */
const SHUTDOWN_TIMEOUT_MS = 25_000;

let config: Config;
try {
  config = loadConfig();
} catch (error) {
  if (error instanceof ConfigError) {
    console.error(error.message);
    process.exit(1);
  }
  throw error;
}

const services = createServices(config);
const app = buildApp(services);

/** Stops taking requests and lets in-flight ones finish, then releases the database. */
async function shutdown() {
  await app.close();
  await services.close();
}

let shuttingDown = false;
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    if (shuttingDown) return;
    shuttingDown = true;
    app.log.info({ signal }, "shutting down");

    const timer = setTimeout(() => {
      app.log.error("shutdown timed out");
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    timer.unref();

    shutdown().then(
      () => process.exit(0),
      (error: unknown) => {
        app.log.error(error, "error during shutdown");
        process.exit(1);
      },
    );
  });
}

try {
  // A broken catalog file would only show when it's first applied, so check it on boot. Only
  // the file: the table is in the database, which may be down.
  await services.catalog.source.getArtists();
  // Fastify logs the address it's listening on.
  await app.listen({ host: config.host, port: config.port });
  // Artists added before their years were looked up, or whose lookup a restart cut short.
  services.artistYears.catchUp(app.log);
  // Artists whose popularity is still a plain listener count, from before scrobbles counted.
  void services.listenerRescore.run(app.log);
} catch (error) {
  app.log.fatal(error, "failed to start");
  process.exit(1);
}
