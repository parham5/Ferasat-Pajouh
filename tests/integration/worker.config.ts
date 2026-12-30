import {defineConfig} from "vitest/config";
import root from "../../vitest.config";
export default defineConfig({...root,test:{include:["tests/integration/worker.check.ts"]}});
