const defaultSiteUrl = "https://2-bsit-2-alt-f4-project.vercel.app";

export const siteUrl = new URL(process.env.APP_BASE_URL || defaultSiteUrl);
