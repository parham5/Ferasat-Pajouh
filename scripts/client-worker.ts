// Background worker for periodic tasks
// This runs in a separate thread and handles background sync, notifications, etc.

self.addEventListener("message", (event: MessageEvent) => {
  const { type } = event.data as { type: string; data: unknown };

  switch (type) {
    case "SYNC_NOTIFICATIONS":
      syncNotifications();
      break;
    case "SYNC_GAMIFICATION":
      syncGamification();
      break;
    case "CHECK_UPDATES":
      checkForUpdates();
      break;
  }
});

async function syncNotifications() {
  // Sync notifications with the server
  try {
    const response = await fetch("/api/v1/notifications", {
      method: "GET",
      credentials: "same-origin"
    });
    if (response.ok) {
      const notifications = await response.json();
      self.postMessage({
        type: "NOTIFICATIONS_SYNCED",
        data: notifications
      });
    }
  } catch (error) {
    console.error("Failed to sync notifications:", error);
  }
}

async function syncGamification() {
  // Sync gamification data with the server
  try {
    const response = await fetch("/api/v1/student/gamification", {
      method: "GET",
      credentials: "same-origin"
    });
    if (response.ok) {
      const gamification = await response.json();
      self.postMessage({
        type: "GAMIFICATION_SYNCED",
        data: gamification
      });
    }
  } catch (error) {
    console.error("Failed to sync gamification:", error);
  }
}

async function checkForUpdates() {
  // Check for app updates
  try {
    const response = await fetch("/manifest.webmanifest");
    if (response.ok) {
      self.postMessage({
        type: "UPDATE_CHECKED",
        data: await response.json()
      });
    }
  } catch (error) {
    console.error("Failed to check for updates:", error);
  }
}
