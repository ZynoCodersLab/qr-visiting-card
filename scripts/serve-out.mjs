import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

function normalizeBasePath(value) {
  const trimmed = value?.trim();
  if (!trimmed || trimmed === "/") {
    return "";
  }

  const withLeadingSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return withLeadingSlash.replace(/\/+$/, "");
}

const outDirectory = resolve(fileURLToPath(new URL("../out", import.meta.url)));
const host = process.env.HOST ?? "127.0.0.1";
const port = Number(process.env.PORT ?? 4173);
const basePath = normalizeBasePath(process.env.NEXT_PUBLIC_BASE_PATH);

const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
  ".xml": "application/xml; charset=utf-8",
};

function sendFile(response, filePath, statusCode) {
  response.writeHead(statusCode, {
    "content-type":
      contentTypes[extname(filePath)] ?? "application/octet-stream",
  });
  createReadStream(filePath).pipe(response);
}

function sendNotFound(response) {
  const notFoundPath = join(outDirectory, "404.html");
  if (existsSync(notFoundPath)) {
    sendFile(response, notFoundPath, 404);
    return;
  }

  response.writeHead(404).end("Not found");
}

const server = createServer((request, response) => {
  const url = new URL(request.url ?? "/", `http://${host}:${port}`);
  let relativePath;
  try {
    relativePath = decodeURIComponent(url.pathname);
  } catch {
    response.writeHead(400).end("Bad request");
    return;
  }

  if (basePath) {
    if (relativePath === basePath) {
      response.writeHead(308, { location: `${basePath}/` }).end();
      return;
    }
    if (!relativePath.startsWith(`${basePath}/`)) {
      sendNotFound(response);
      return;
    }
    relativePath = relativePath.slice(basePath.length) || "/";
  }

  let filePath = normalize(join(outDirectory, relativePath));

  if (
    filePath !== outDirectory &&
    !filePath.startsWith(`${outDirectory}${sep}`)
  ) {
    response.writeHead(403).end("Forbidden");
    return;
  }

  if (existsSync(filePath) && statSync(filePath).isDirectory()) {
    filePath = join(filePath, "index.html");
  }

  if (existsSync(filePath) && statSync(filePath).isFile()) {
    sendFile(response, filePath, 200);
    return;
  }

  sendNotFound(response);
});

server.listen(port, host, () => {
  console.log(`Serving ${outDirectory} at http://${host}:${port}${basePath}/`);
});
