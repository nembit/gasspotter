/** Local record ID. crypto.randomUUID only exists over HTTPS, and phones on a home network use HTTP. */
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
