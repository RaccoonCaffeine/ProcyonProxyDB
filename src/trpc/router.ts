export { publicProcedure, protectedProcedure } from "./init.js";
export { router } from "./init.js";

import { router as trpcRouter } from "./init.js";
import { clientsRouter } from "./routes/clients.js";
import { pagesRouter } from "./routes/pages.js";
import { paymentsRouter } from "./routes/payments.js";
import { emailsRouter } from "./routes/emails.js";
import { themeRouter } from "./routes/theme.js";

export const appRouter = trpcRouter({
  clients: clientsRouter,
  pages: pagesRouter,
  payments: paymentsRouter,
  emails: emailsRouter,
  theme: themeRouter,
});

export type AppRouter = typeof appRouter;
