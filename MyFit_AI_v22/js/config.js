/* App settings. foodAiEndpoint is the address of your food-scan proxy (see tools/food-proxy/README.md).
   Leave it empty to use the on-device scanner, which only knows general objects.
   window.MYFIT_CONFIG can override it for testing. */
const APP_CONFIG = Object.assign({ foodAiEndpoint: "https://myfit-food-api.gazzalyiqbal.workers.dev" }, (typeof window !== "undefined" && window.MYFIT_CONFIG) || {});

if (typeof module !== "undefined") module.exports = { APP_CONFIG };
