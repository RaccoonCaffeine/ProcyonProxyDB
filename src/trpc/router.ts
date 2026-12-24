export { protectedProcedure, publicProcedure, router } from "./init.js";

// ── Router raiz que se exporta al server ──
import { router as trpcRouter } from "./init.js";
import { animationsRouter } from "./routes/animations.js";
import { clientsRouter } from "./routes/clients.js";
import { emailsRouter } from "./routes/emails.js";
import { pagesRouter } from "./routes/pages.js";
import { paymentsRouter } from "./routes/payments.js";
import { publicoRouter } from "./routes/publico.js";
import { themeRouter } from "./routes/theme.js";

export const appRouter = trpcRouter({
	clients: clientsRouter,
	pages: pagesRouter,
	payments: paymentsRouter,
	emails: emailsRouter,
	theme: themeRouter,
	animations: animationsRouter,
	publico: publicoRouter,
});

export type AppRouter = typeof appRouter;
