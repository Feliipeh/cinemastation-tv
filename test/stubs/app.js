let cb = null;
export const App = { addListener: (n, f) => { if (n === 'backButton') { cb = f; window.__back = () => cb({ canGoBack: false }); } return Promise.resolve({ remove() {} }); }, exitApp: () => { window.__exited = true; } };
