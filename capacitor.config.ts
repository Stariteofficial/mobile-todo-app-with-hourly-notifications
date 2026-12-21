import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.dailytodo.app",
  appName: "Daily Todo",
  webDir: "dist",
  plugins: {
    LocalNotifications: {
      smallIcon: "ic_stat_todo",
      iconColor: "#5B5BD6",
    },
  },
};

export default config;
