// Calls the AI model through Vercel AI Gateway
// (OpenAI-compatible chat completions API) and returns parsed JSON.
const config = require("../Util/config");
const HttpError = require("../Util/httpError");

const GATEWAY_URL = "https://ai-gateway.vercel.sh/v1/chat/completions";

// Strip ```json fences in case the model wraps its answer in markdown.
const parseJson = (text) =>
  JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));

const generateJson = async (prompt, { temperature = 1, maxTokens = 8192 } = {}) => {
  if (!config.aiGatewayApiKey) {
    throw new HttpError(503, "AI_NOT_CONFIGURED", "AI service is not configured");
  }

  let response;
  try {
    response = await fetch(GATEWAY_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.aiGatewayApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: config.aiModel,
        messages: [{ role: "user", content: prompt }],
        temperature,
        top_p: 0.95,
        max_tokens: maxTokens,
        response_format: { type: "json_object" },
      }),
      signal: AbortSignal.timeout(config.aiTimeoutMs),
    });
  } catch (error) {
    const timedOut = error.name === "TimeoutError";
    console.error("AI Gateway request failed:", error.message);
    throw new HttpError(
      timedOut ? 504 : 502,
      timedOut ? "AI_TIMEOUT" : "AI_UNAVAILABLE",
      timedOut ? "The AI service took too long to respond" : "The AI service is unavailable"
    );
  }

  if (!response.ok) {
    const detail = await response.text();
    console.error(`AI Gateway error ${response.status}: ${detail.slice(0, 500)}`);
    throw new HttpError(502, "AI_ERROR", "The AI service returned an error");
  }

  const data = await response.json();
  const text = data.choices?.[0]?.message?.content;
  try {
    return parseJson(text || "");
  } catch {
    console.error("AI Gateway returned invalid JSON:", String(text).slice(0, 300));
    throw new HttpError(502, "AI_INVALID_RESPONSE", "The AI service returned an invalid response");
  }
};

module.exports = { generateJson };
