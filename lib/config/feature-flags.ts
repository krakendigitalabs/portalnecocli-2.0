export const dashboardPreviewsEnabled =
  process.env.VERCEL_ENV !== "production" &&
  process.env.ENABLE_DASHBOARD_PREVIEWS === "true";
