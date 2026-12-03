import { app } from "@azure/functions";
import { compose, type Services } from "../composition.js";
import { handler } from "./handler.js";
let services: Services | undefined;
app.http("api", {
  route: "{*path}",
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS"],
  authLevel: "function",
  handler: handler(() => (services ??= compose())),
});
