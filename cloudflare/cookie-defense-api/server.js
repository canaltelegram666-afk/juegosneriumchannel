import { createServer } from "node:http";
import api from "./src/index.js";

const env = {
  DATABASE_URL: process.env.DATABASE_URL,
  SESSION_SECRET: process.env.SESSION_SECRET,
  SESSION_SECRET_V2: process.env.SESSION_SECRET_V2,
};

const missing = ["DATABASE_URL", "SESSION_SECRET", "SESSION_SECRET_V2"].filter((key) => !env[key]);
if (missing.length) {
  console.error("Missing required environment variables:", missing.join(", "));
  process.exit(1);
}

const port = Number(process.env.PORT || 8080);
const blockedHeaders = new Set([
  "connection",
  "content-length",
  "host",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

const server = createServer(async (incoming, outgoing) => {
  try {
    const method = incoming.method || "GET";
    const host = incoming.headers["x-forwarded-host"] || incoming.headers.host || "localhost";
    const forwardedProto = incoming.headers["x-forwarded-proto"] || "http";
    const protocol = String(forwardedProto).split(",")[0].trim();
    const url = new URL(incoming.url || "/", `${protocol}://${host}`);

    const headers = new Headers();
    for (const [name, value] of Object.entries(incoming.headers)) {
      if (value === undefined || blockedHeaders.has(name.toLowerCase())) continue;
      headers.set(name, Array.isArray(value) ? value.join(", ") : String(value));
    }

    let body;
    if (method !== "GET" && method !== "HEAD") {
      const chunks = [];
      let size = 0;
      for await (const chunk of incoming) {
        size += chunk.length;
        if (size > 1_100_000) {
          outgoing.writeHead(413, { "content-type": "application/json; charset=utf-8" });
          outgoing.end(JSON.stringify({ error: "La solicitud es demasiado grande." }));
          return;
        }
        chunks.push(chunk);
      }
      body = Buffer.concat(chunks);
    }

    const request = new Request(url, {
      method,
      headers,
      ...(body && body.length ? { body } : {}),
    });
    const response = await api.fetch(request, env);

    outgoing.statusCode = response.status;
    response.headers.forEach((value, name) => outgoing.setHeader(name, value));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error("Cookie Defense API server error:", error?.name || "Error", error?.message || "Unknown error");
    if (!outgoing.headersSent) {
      outgoing.writeHead(500, { "content-type": "application/json; charset=utf-8" });
    }
    outgoing.end(JSON.stringify({ error: "Error interno del servicio. Inténtalo de nuevo." }));
  }
});

server.requestTimeout = 30_000;
server.headersTimeout = 35_000;
server.listen(port, "0.0.0.0", () => {
  console.log(`Cookie Defense API listening on 0.0.0.0:${port}`);
});
