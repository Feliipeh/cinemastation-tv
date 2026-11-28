export const AppLauncher = { openUrl: async ({ url }) => { (window.__opened ||= []).push(url); return { completed: true }; } };
