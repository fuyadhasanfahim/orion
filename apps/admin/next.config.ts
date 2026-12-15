import path from "node:path";
import { createNextConfig } from "@orion/shared/next-config";

export default createNextConfig(path.resolve(__dirname, "../.."));
