import config from "../../playwright.config";
export default {
  ...config,
  workers: 1,
  testDir: ".",
  testMatch: /.*spec.ts/,
  webServer: {
    ...config.webServer,
    cwd: process.cwd(),
    reuseExistingServer: false,
  },
};
