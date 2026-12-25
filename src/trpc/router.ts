export {
	adminProcedure,
	protectedProcedure,
	publicProcedure,
	router,
} from "./init.js";

// ── Router raiz que se exporta al server ──
import { router as trpcRouter } from "./init.js";
import { animationsRouter } from "./routes/animations.js";
import { clientsRouter } from "./routes/clients.js";
import { emailsRouter } from "./routes/emails.js";
import { invitationsRouter } from "./routes/invitations.js";
import { mediaRouter } from "./routes/media.js";
import { pagesRouter } from "./routes/pages.js";
import { paymentsRouter } from "./routes/payments.js";
import { profileRouter } from "./routes/profile.js";
import { publicoRouter } from "./routes/publico.js";
import { teamRouter } from "./routes/team.js";
import { themeRouter } from "./routes/theme.js";
import { usersRouter } from "./routes/users.js";

export const appRouter = trpcRouter({
	clients: clientsRouter,
	pages: pagesRouter,
	payments: paymentsRouter,
	emails: emailsRouter,
	media: mediaRouter,
	theme: themeRouter,
	animations: animationsRouter,
	publico: publicoRouter,
	team: teamRouter,
	profile: profileRouter,
	invitations: invitationsRouter,
	users: usersRouter,
});

export type AppRouter = typeof appRouter;
