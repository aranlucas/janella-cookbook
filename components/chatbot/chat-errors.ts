import { toast } from "sonner";
import { jsonValueSchema, readJsonObject, readJsonString } from "@/lib/json";

export function handleChatError(chatError: Error) {
  console.error("Chat error:", chatError.message);

  // Try to parse structured error responses
  try {
    const jsonMatch = chatError.message.match(/\{.*\}/);

    if (jsonMatch) {
      const parsed = jsonValueSchema.parse(JSON.parse(jsonMatch[0]));
      const data = readJsonObject(parsed) ?? {};
      const authorizationUrl = readJsonString(data.authorizationUrl ?? null);

      if (data.error === "auth_required" && authorizationUrl !== undefined) {
        toast.info("Authentication required", {
          description: "Redirecting to login...",
        });
        window.location.href = authorizationUrl;

        return;
      }

      if (data.error === "rate_limit" || chatError.message.includes("rate limit")) {
        toast.error("Rate limit exceeded", {
          description: "Please wait a moment before sending another message.",
        });

        return;
      }

      // The API envelope nests the text as error.message.
      const envelope = readJsonObject(data.error ?? null);

      const message =
        readJsonString(envelope?.message ?? null) ?? readJsonString(data.message ?? null);

      if (message !== undefined) {
        toast.error("Error", {
          description: message,
        });

        return;
      }
    }
  } catch {
    // Not a JSON error, continue to default handling
  }

  if (chatError.message.includes("fetch") || chatError.message.includes("network")) {
    toast.error("Network error", {
      description: "Please check your internet connection and try again.",
    });

    return;
  }

  if (chatError.message.includes("timeout") || chatError.message.includes("timed out")) {
    toast.error("Request timed out", {
      description: "The server took too long to respond. Please try again.",
    });

    return;
  }

  // Default error message
  toast.error("Something went wrong", {
    description: "An error occurred while processing your message. Please try again.",
  });
}
