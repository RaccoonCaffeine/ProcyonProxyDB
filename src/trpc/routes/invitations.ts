import { PyonActivateAccountSchema } from "@procyon/contracts";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
	activatePyonInvitation,
	validatePyonInvitationToken,
} from "../../services/PyonInvitationService.js";
import { publicProcedure, router } from "../init.js";

export const invitationsRouter = router({
	validar: publicProcedure
		.input(z.object({ token: z.string().trim().min(1).max(256) }))
		.query(async ({ ctx, input }) => {
			const result = await validatePyonInvitationToken(ctx.db, input.token);
			return { data: result };
		}),

	activar: publicProcedure
		.input(PyonActivateAccountSchema)
		.mutation(async ({ ctx, input }) => {
			const result = await activatePyonInvitation(ctx.db, input.token, {
				name: input.name,
				telefono: input.telefono,
				password: input.password,
			});
			if (!result.ok) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: result.reason,
				});
			}
			return { data: result };
		}),
});
