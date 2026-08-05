// Ten minutes comfortably outlives any burst of activity against one cluster,
// while still reclaiming pools opened for connection strings the user has
// since edited or abandoned.
const IDLE_CLIENT_THRESHOLD_MS = 10 * 60 * 1000;

const SWEEP_INTERVAL_MS = 2 * 60 * 1000;

export default defineNitroPlugin((nitroApp) => {
  const sweepTimer = setInterval(
    () => closeIdleMongoClients(IDLE_CLIENT_THRESHOLD_MS),
    SWEEP_INTERVAL_MS,
  );

  // The sweep must never be the thing keeping the process alive.
  sweepTimer.unref();

  nitroApp.hooks.hook("close", async () => {
    clearInterval(sweepTimer);

    await closeAllMongoClients();
  });
});
