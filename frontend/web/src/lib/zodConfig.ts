import { config } from "zod";

/** Where it can, zod turns schemas into code with `new Function`, which our Content-Security-Policy forbids. */
config({ jitless: true });
