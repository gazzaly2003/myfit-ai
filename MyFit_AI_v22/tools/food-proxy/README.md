# Food-scan proxy (free)

The app sends a resized photo here, and this small Cloudflare Worker asks Google's Gemini API which foods are in it. The Gemini key stays on the server, not in the app.

## Set it up (about 15 minutes, free)

1. **Get a Gemini API key** at https://aistudio.google.com (Get API key). Use the free tier. Check that the model `gemini-3.5-flash-lite` is available to your key, or set another model in `GEMINI_MODEL`.
2. **Create a Cloudflare account** (free) at https://dash.cloudflare.com and open Workers & Pages.
3. **Create a Worker**, paste the contents of `worker.js`, and deploy it. You will get an address like `https://myfit-scan.yourname.workers.dev`.
4. **Add settings** (Worker > Settings > Variables and secrets):
   - `GEMINI_API_KEY` as a *secret*: your Gemini key.
   - `ALLOWED_ORIGIN`: the address your app is hosted on, for example `https://myfit.netlify.app` (no trailing slash).
5. **Turn the scan on in the app:** in `js/config.js`, set `foodAiEndpoint` to your Worker address, then redeploy the app and bump the cache version in `service-worker.js`.

## Limits and things to know

- **Free-tier rules:** Google's free tier has daily request limits, and it may use the content you send to improve its products. The privacy page says so. Do not turn the scan on for photos you would not want Google to see.
- **Region:** check that the free tier is available where your users are. Google lists this on its regions page.
- **Abuse:** the origin check stops other websites from using your proxy, but a determined person can still call it directly. Add a rate-limit rule in Cloudflare (Security > WAF > Rate limiting rules) so one visitor cannot use up your quota.
- **Estimates only:** the answers are estimates from the photo. The app labels them that way and lets users choose what to log.
- If the Worker is unreachable, the scan screen says the scan is unavailable and users can pick the food from the list.
