import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.dailytodo.app",
  appName: "LumiTrack",
  webDir: "dist",
  plugins: {
    LocalNotifications: {
      smallIcon: "ic_stat_todo",
      iconColor: "#0A7D93",
    },
  },
};

export default config;
